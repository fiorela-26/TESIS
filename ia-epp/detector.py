import os
import threading
import time
import unicodedata
from collections import deque

import cv2
import requests
import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from ultralytics import YOLO

load_dotenv()

API_URL = os.getenv("API_URL", "http://localhost:3000")
API_KEY = os.getenv("API_KEY", "")
PUNTO_CONTROL_ID = int(os.getenv("PUNTO_CONTROL_ID", "1"))
FUENTE = os.getenv("FUENTE_VIDEO", "0")
CONFIANZA = float(os.getenv("CONFIANZA", "0.5"))
PUERTO = int(os.getenv("PUERTO_IA", "8001"))
MOSTRAR_VENTANA = os.getenv("MOSTRAR_VENTANA", "0") == "1"

# ---- Control de registros: un evento por visita ----
VENTANA_S = float(os.getenv("VENTANA_S", "2.5"))
MIN_FRAMES = int(os.getenv("MIN_FRAMES", "5"))
VOTO = float(os.getenv("VOTO", "0.6"))
AUSENCIA_S = float(os.getenv("AUSENCIA_S", "5"))
MIN_ENTRE_CAMBIOS = float(os.getenv("MIN_ENTRE_CAMBIOS", "10"))
REITERAR_S = float(os.getenv("REITERAR_S", "30"))

# Colores BGR (OpenCV)
ROJO = (70, 70, 220)
VERDE = (80, 175, 76)
GRIS = (150, 150, 150)
AMBAR = (30, 160, 235)
FUENTE_TXT = cv2.FONT_HERSHEY_SIMPLEX

model = YOLO(os.getenv("MODELO_PATH", "best.pt"))
app = FastAPI(title="SystemSafety IA - Detector")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
)

# Solo se usa si esa clase existe en model.names; si no, el EPP se evalua como antes.
PRESENCIA = {
    "NO-Hardhat": "Hardhat",
    "NO-Safety Vest": "Safety Vest",
    "no_helmet": "helmet",
    "no_vest": "vest",
    "no_goggle": "goggles",
    "no_gloves": "gloves",
    "no_boots": "boots",
}

lock = threading.Lock()
detener = threading.Event()

frame_actual = None
frame_limpio = None
frame_id = 0

# Configuración dinámica según la actividad del punto de control
configuracion_actual = {
    "cargada": False,
    "clases": {},       # {"NO-Hardhat": "casco"}
    "epp_manual": [],   # EPP que la cámara no puede verificar
    "camara_url": "",   # fuente de video definida en el panel ("" = usar FUENTE_VIDEO del .env)
}

estado_actual = {
    "detecciones": [],
    "faltantes": [],
    "personas": 0,
    "resultado": "SIN_PERSONA",
    "ultimaInfraccion": None,
    "ultimoEvento": None,
    "fps": 0,
    "ultimoFrame": 0.0,
}


def sin_acentos(texto):
    return "".join(
        c
        for c in unicodedata.normalize("NFD", str(texto))
        if unicodedata.category(c) != "Mn"
    )


def nombre_manual(m):
    if isinstance(m, str):
        return m

    return str(
        m.get("nombreBD")
        or m.get("nombreEpp")
        or m.get("etiqueta")
        or ""
    )


# ----------------------------------------------------------------------
# Envío al backend
# ----------------------------------------------------------------------
def enviar_evento(faltantes, foto_url):
    payload = {
        "puntoControlId": PUNTO_CONTROL_ID,
        "eppFaltantes": faltantes,
    }

    if foto_url:
        payload["fotoUrl"] = foto_url

    try:
        r = requests.post(
            f"{API_URL}/eventos-epp",
            json=payload,
            headers={"x-api-key": API_KEY},
            timeout=5,
        )

        tipo = "INFRACCION" if faltantes else "CONFORME"
        print(f"Evento {tipo} {faltantes} -> {r.status_code}")

    except Exception as e:
        print("No se pudo enviar el evento:", e)


def subir_foto(imagen):
    ok, buf = cv2.imencode(".jpg", imagen)

    if not ok:
        return None

    try:
        r = requests.post(
            f"{API_URL}/eventos-epp/foto",
            files={
                "foto": ("evento.jpg", buf.tobytes(), "image/jpeg")
            },
            headers={"x-api-key": API_KEY},
            timeout=10,
        )

        r.raise_for_status()
        return r.json().get("fotoUrl")

    except requests.RequestException as e:
        print("No se pudo subir la foto:", e)
        return None


def enviar_latido():
    try:
        requests.post(
            f"{API_URL}/puntos-control/{PUNTO_CONTROL_ID}/heartbeat",
            headers={"x-api-key": API_KEY},
            timeout=3,
        )
    except Exception:
        pass


def reportar(imagen, faltantes):
    # Solo las infracciones llevan foto de evidencia
    foto_url = subir_foto(imagen) if faltantes else None
    enviar_evento(faltantes, foto_url)


def abrir_fuente(fuente=None):
    fuente = FUENTE if fuente is None else fuente

    if fuente.isdigit():
        indice = int(fuente)

        if os.name == "nt":
            return cv2.VideoCapture(indice, cv2.CAP_DSHOW)

        return cv2.VideoCapture(indice)

    return cv2.VideoCapture(fuente)


def ocultar_credenciales(fuente):
    """rtsp://usuario:clave@host/... -> rtsp://***@host/... (para no imprimir claves)."""
    if "@" in fuente and "://" in fuente:
        esquema, resto = fuente.split("://", 1)
        return f"{esquema}://***@{resto.split('@', 1)[1]}"
    return fuente


# ----------------------------------------------------------------------
# Configuración según la actividad del punto
# Se actualiza cada 30 segundos
# ----------------------------------------------------------------------
def actualizar_configuracion_periodicamente():
    while not detener.is_set():
        try:
            res = requests.get(
                f"{API_URL}/puntos-control/{PUNTO_CONTROL_ID}/ia-config",
                headers={"x-api-key": API_KEY},
                timeout=5,
            )

            res.raise_for_status()
            config = res.json()

            # Clases que el backend indica que debe comprobar la IA
            clases = {
                item["claseYolo"]: item["nombreBD"]
                for item in config.get("eppYolo", [])
            }

            manuales = config.get("eppManual", [])
            camara_url = (config.get("camaraUrl") or "").strip()

            with lock:
                configuracion_actual["cargada"] = True
                configuracion_actual["clases"] = clases
                configuracion_actual["epp_manual"] = manuales
                configuracion_actual["camara_url"] = camara_url

            print(
                f"Configuracion actualizada: {clases} "
                f"(manuales: {manuales}) "
                f"[origen: {config.get('origen', '?')}, "
                f"camara: {ocultar_credenciales(camara_url) or 'del .env'}]"
            )

        except Exception as e:
            # Si falla la consulta, se pausa la evaluación.
            # No se utilizan requisitos predeterminados ni antiguos.
            with lock:
                configuracion_actual["cargada"] = False
                configuracion_actual["clases"] = {}
                configuracion_actual["epp_manual"] = []

            print(
                "Error actualizando configuracion. "
                f"Evaluacion pausada: {e}"
            )

        detener.wait(30)


# ----------------------------------------------------------------------
# Análisis por persona y dibujo
# ----------------------------------------------------------------------
def clases_presencia(clases):
    """{nombreBD: clase de presencia real del modelo} solo para los EPP que el modelo puede ver puestos."""
    nombres = {str(n).lower(): str(n) for n in model.names.values()}
    res = {}
    for clase_no, epp in clases.items():
        p = PRESENCIA.get(clase_no)
        if p and p.lower() in nombres:
            res[epp] = nombres[p.lower()]
    return res


def nueva_persona(box):
    return {"box": box, "faltantes": set(), "presentes": set(), "sin_verificar": set()}


def persona_que_contiene(personas, box):
    cx = (box[0] + box[2]) / 2
    cy = (box[1] + box[3]) / 2
    return next(
        (
            p
            for p in personas
            if p["box"][0] <= cx <= p["box"][2] and p["box"][1] <= cy <= p["box"][3]
        ),
        None,
    )


def analizar(resultado, clases):
    """
    Devuelve personas con:
      faltantes     EPP con caja NO-<EPP> dentro de la persona (infraccion).
      presentes     EPP vistos puestos (caja de presencia dentro de la persona).
      sin_verificar EPP que el modelo puede ver puesto, pero no se vio ni puesto ni ausente.
    Una persona solo esta "completa" si no falta nada Y no queda nada sin verificar.
    """
    presencia = clases_presencia(clases)               # nombreBD -> clase de presencia
    inverso = {v: k for k, v in presencia.items()}     # clase de presencia -> nombreBD

    personas = []
    infracciones = []
    puestos = []

    for box, cls in zip(
        resultado.boxes.xyxy.tolist(),
        resultado.boxes.cls.tolist(),
    ):
        nombre = model.names[int(cls)]

        if nombre.lower() == "person":
            personas.append(nueva_persona(box))
        elif nombre in clases:
            infracciones.append((box, clases[nombre]))
        elif nombre in inverso:
            puestos.append((box, inverso[nombre]))

    for box, epp in infracciones:
        dueno = persona_que_contiene(personas, box)
        if dueno is None:
            # Infraccion sin persona completa: se conserva para revision
            dueno = nueva_persona(box)
            personas.append(dueno)
        dueno["faltantes"].add(epp)

    for box, epp in puestos:
        dueno = persona_que_contiene(personas, box)
        if dueno is not None:
            dueno["presentes"].add(epp)

    for p in personas:
        p["sin_verificar"] = {
            epp
            for epp in presencia
            if epp not in p["faltantes"] and epp not in p["presentes"]
        }

    return personas


def dibujar(imagen, personas, evaluable, manuales, cargada):
    for p in personas:
        x1, y1, x2, y2 = (
            int(v) for v in p["box"]
        )

        if not cargada:
            color = GRIS
            texto = "Esperando configuracion"

        elif not evaluable:
            color = GRIS
            texto = "Revision manual"

        elif p["faltantes"]:
            color = ROJO
            texto = "Falta: " + ", ".join(
                sorted(p["faltantes"])
            )

        elif p.get("sin_verificar"):
            color = AMBAR
            texto = "Verificando: " + ", ".join(
                sorted(p["sin_verificar"])
            )

        else:
            color = VERDE
            texto = "EPP completo"

        texto = sin_acentos(texto)

        cv2.rectangle(
            imagen,
            (x1, y1),
            (x2, y2),
            color,
            3,
        )

        (w, h), _ = cv2.getTextSize(
            texto,
            FUENTE_TXT,
            0.6,
            2,
        )

        arriba = max(y1 - h - 12, 0)

        cv2.rectangle(
            imagen,
            (x1, arriba),
            (x1 + w + 10, arriba + h + 12),
            color,
            -1,
        )

        cv2.putText(
            imagen,
            texto,
            (x1 + 5, arriba + h + 4),
            FUENTE_TXT,
            0.6,
            (255, 255, 255),
            2,
        )

    if manuales:
        txt = "Verificar manual: " + ", ".join(
            sin_acentos(nombre_manual(m))
            for m in manuales
        )

        cv2.rectangle(
            imagen,
            (0, 0),
            (imagen.shape[1], 28),
            (40, 40, 40),
            -1,
        )

        cv2.putText(
            imagen,
            txt,
            (8, 20),
            FUENTE_TXT,
            0.55,
            (200, 220, 255),
            1,
        )


# ----------------------------------------------------------------------
# Un evento por visita
# ----------------------------------------------------------------------
class EpisodioPunto:
    def __init__(self):
        self.muestras = deque()
        self.ultima_persona = 0.0
        self.ultimo_registro = 0.0
        self.ultimo_resultado = None

    def procesar(self, faltantes, ahora):
        """
        faltantes=None: no hay persona.
        set(): persona sin faltantes detectados.
        set con elementos: infracción.

        Devuelve un frozenset a registrar o None.
        """
        if faltantes is None:
            if ahora - self.ultima_persona > AUSENCIA_S:
                self.muestras.clear()
                self.ultimo_resultado = None

            return None

        self.ultima_persona = ahora
        self.muestras.append(
            (ahora, frozenset(faltantes))
        )

        while (
            self.muestras
            and ahora - self.muestras[0][0] > VENTANA_S
        ):
            self.muestras.popleft()

        if len(self.muestras) < MIN_FRAMES:
            return None

        conteo = {}

        for _, f in self.muestras:
            conteo[f] = conteo.get(f, 0) + 1

        ganador, n = max(
            conteo.items(),
            key=lambda x: x[1],
        )

        if n / len(self.muestras) < VOTO:
            return None

        if ganador == self.ultimo_resultado:
            if (
                ganador
                and ahora - self.ultimo_registro >= REITERAR_S
            ):
                self.ultimo_registro = ahora
                return ganador

            return None

        if ahora - self.ultimo_registro < MIN_ENTRE_CAMBIOS:
            return None

        self.ultimo_resultado = ganador
        self.ultimo_registro = ahora

        return ganador


# ----------------------------------------------------------------------
# Bucle principal de video
# ----------------------------------------------------------------------
def procesar_video():
    global frame_actual, frame_limpio, frame_id

    fuente_en_uso = FUENTE
    cap = abrir_fuente(fuente_en_uso)
    episodio = EpisodioPunto()
    fallos_fuente = 0
    fuente_rechazada = None   # URL del panel que no se pudo abrir; se ignora hasta que cambie

    fps_contador = 0
    tiempo_inicio = time.time()
    ultimo_latido = 0.0

    while not detener.is_set():
        # Fuente deseada: la del panel si existe y no fue rechazada; si no, la del .env
        with lock:
            url_panel = configuracion_actual["camara_url"]

        if url_panel != fuente_rechazada:
            fuente_rechazada = None

        deseada = url_panel if (url_panel and url_panel != fuente_rechazada) else FUENTE

        if deseada != fuente_en_uso:
            print(f"Cambiando fuente de video a: {ocultar_credenciales(deseada)}")
            cap.release()
            fuente_en_uso = deseada
            fallos_fuente = 0
            cap = abrir_fuente(fuente_en_uso)
            continue

        ok, frame = cap.read()

        if not ok:
            fallos_fuente += 1
            print(
                "Sin senal de la fuente de video "
                f"({ocultar_credenciales(fuente_en_uso)}), reintentando en 2 s..."
            )

            # Si la URL del panel no abre tras varios intentos, se vuelve a la del .env
            if fallos_fuente >= 5 and fuente_en_uso != FUENTE:
                print("La camara del panel no responde; se usa la fuente del .env")
                fuente_rechazada = fuente_en_uso

            cap.release()
            time.sleep(2)
            cap = abrir_fuente(fuente_en_uso)
            continue

        fallos_fuente = 0

        ahora = time.time()

        if ahora - ultimo_latido >= 10:
            threading.Thread(
                target=enviar_latido,
                daemon=True,
            ).start()

            ultimo_latido = ahora

        resultado = model(
            frame,
            conf=CONFIANZA,
            verbose=False,
        )[0]

        with lock:
            cargada = configuracion_actual["cargada"]

            clases = (
                dict(configuracion_actual["clases"])
                if cargada
                else {}
            )

            manuales = (
                list(configuracion_actual["epp_manual"])
                if cargada
                else []
            )

        # Solo se evalúa cuando ya se recibió la configuración real.
        evaluable = cargada and bool(clases)

        personas = analizar(resultado, clases)
        imagen = resultado.orig_img.copy()

        dibujar(
            imagen,
            personas,
            evaluable,
            manuales,
            cargada,
        )

        faltantes_frame = (
            sorted(
                set().union(
                    *[p["faltantes"] for p in personas]
                )
            )
            if personas
            else []
        )

        # Hay personas sin infraccion pero con EPP que no se pudo ver puesto:
        # el frame no es concluyente y NO se registra como conforme.
        sin_verificar_frame = any(
            p["sin_verificar"] for p in personas if not p["faltantes"]
        )

        if evaluable:
            if personas and not faltantes_frame and sin_verificar_frame:
                muestra = None
            else:
                muestra = set(faltantes_frame) if personas else None

            decision = episodio.procesar(muestra, ahora)
        else:
            episodio.procesar(None, ahora)
            decision = None

        if decision is not None:
            threading.Thread(
                target=reportar,
                args=(imagen.copy(), sorted(decision)),
                daemon=True,
            ).start()

        if not cargada or not evaluable:
            estado = "SIN_EVALUACION"

        elif not personas:
            estado = "SIN_PERSONA"

        elif faltantes_frame:
            estado = "INFRACCION"

        elif sin_verificar_frame:
            estado = "SIN_EVALUACION"

        else:
            estado = "CONFORME"

        ret, buffer = cv2.imencode(".jpg", imagen)
        ret_limpio, buffer_limpio = cv2.imencode(".jpg", frame)

        fps_contador += 1

        with lock:
            if ret and ret_limpio:
                frame_actual = buffer.tobytes()
                frame_limpio = buffer_limpio.tobytes()
                frame_id += 1

            estado_actual["detecciones"] = sorted({
                model.names[int(c)]
                for c in resultado.boxes.cls
            })

            estado_actual["faltantes"] = faltantes_frame
            estado_actual["personas"] = len(personas)
            estado_actual["resultado"] = estado
            estado_actual["ultimoFrame"] = ahora

            if decision is not None:
                estado_actual["ultimoEvento"] = ahora

                if decision:
                    estado_actual["ultimaInfraccion"] = ahora

            if ahora - tiempo_inicio >= 1.0:
                estado_actual["fps"] = fps_contador
                fps_contador = 0
                tiempo_inicio = ahora

        if MOSTRAR_VENTANA:
            cv2.imshow(
                "SystemSafety AI - Detector (q para salir)",
                imagen,
            )

            if cv2.waitKey(1) & 0xFF == ord("q"):
                detener.set()
                break

    cap.release()
    cv2.destroyAllWindows()


# ----------------------------------------------------------------------
# Transmisión de video
# ----------------------------------------------------------------------
def generar_video(limpio=False):
    ultimo_id = -1

    while True:
        with lock:
            jpeg = frame_limpio if limpio else frame_actual
            fid = frame_id

        if jpeg is None or fid == ultimo_id:
            time.sleep(0.03)
            continue

        ultimo_id = fid

        yield (
            b"--frame\r\n"
            b"Content-Type: image/jpeg\r\n\r\n"
            + jpeg
            + b"\r\n"
        )


@app.get("/video")
def video_feed(modo: str = "deteccion"):
    return StreamingResponse(
        generar_video(limpio=(modo == "limpio")),
        media_type="multipart/x-mixed-replace; boundary=frame",
    )


@app.get("/estado")
def obtener_estado():
    with lock:
        datos = dict(estado_actual)

    datos["conectado"] = (
        time.time() - datos["ultimoFrame"]
    ) < 3

    return JSONResponse(content=datos)


# ----------------------------------------------------------------------
# Inicio
# ----------------------------------------------------------------------
if __name__ == "__main__":
    hilo_video = threading.Thread(
        target=procesar_video,
        daemon=True,
    )
    hilo_video.start()

    hilo_config = threading.Thread(
        target=actualizar_configuracion_periodicamente,
        daemon=True,
    )
    hilo_config.start()

    print(
        f"Detector corriendo en http://localhost:{PUERTO}"
    )
    print(
        f"Video en vivo: http://localhost:{PUERTO}/video"
    )
    print(
        f"Estado JSON: http://localhost:{PUERTO}/estado"
    )

    try:
        uvicorn.run(
            app,
            host="0.0.0.0",
            port=PUERTO,
            log_level="warning",
        )

    finally:
        detener.set()