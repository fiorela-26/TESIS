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
API_KEY = os.getenv("API_KEY") or os.getenv("IA_API_KEY", "")
# Si PUNTO_CONTROL_ID está definido, el detector queda fijo a ese punto (modo manual).
# Si NO está definido, sigue automáticamente el punto que esté ACTIVO en el panel.
PUNTO_FIJO = os.getenv("PUNTO_CONTROL_ID", "").strip()
FUENTE = os.getenv("FUENTE_VIDEO", "0")
CONFIANZA = float(os.getenv("CONFIANZA", "0.5"))
PUERTO = int(os.getenv("PUERTO_IA", "8001"))
MOSTRAR_VENTANA = os.getenv("MOSTRAR_VENTANA", "0") == "1"
INTERVALO_CONFIG_S = float(os.getenv("INTERVALO_CONFIG_S", "2.0"))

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

MODELO_PATH = os.getenv("MODELO_PATH", "best_v2.pt")
model = YOLO(MODELO_PATH)
app = FastAPI(title="SystemSafety IA - Detector")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
)

# Mapeo en minúsculas para que no falle si el modelo usa mayúsculas, guiones o singular/plural
EPP_MODELO = {
    "helmet":         ("casco",   "presente"),
    "no_helmet":      ("casco",   "ausente"),
    "no-helmet":      ("casco",   "ausente"),
    "hardhat":        ("casco",   "presente"),
    "no-hardhat":     ("casco",   "ausente"),
    "no_hardhat":     ("casco",   "ausente"),
    "vest":           ("chaleco", "presente"),
    "no_vest":        ("chaleco", "ausente"),
    "no-vest":        ("chaleco", "ausente"),
    "safety vest":    ("chaleco", "presente"),
    "no-safety vest": ("chaleco", "ausente"),
    "gloves":         ("guantes", "presente"),
    "no_gloves":      ("guantes", "ausente"),
    "no-gloves":      ("guantes", "ausente"),
    "boots":          ("botas",   "presente"),
    "no_boots":       ("botas",   "ausente"),
    "no-boots":       ("botas",   "ausente"),
    "goggles":        ("lentes",  "presente"),
    "no_goggle":      ("lentes",  "ausente"),
    "no_goggles":     ("lentes",  "ausente"),
    "no-goggle":      ("lentes",  "ausente"),
    "no-goggles":     ("lentes",  "ausente"),
}
# Clases del modelo que NO son EPP (se ignoran para evaluación de EPP)
CLASES_IGNORE = {"person", "forklift"}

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

# Punto de control que se está vigilando ahora (lo decide el panel; ver elegir_punto)
punto_actual = {
    "id": int(PUNTO_FIJO) if PUNTO_FIJO else None,
    "nombre": None,
}

estado_actual = {
    "puntoControlId": None,
    "puntoControlNombre": None,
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
def enviar_evento(faltantes, foto_url, punto_id):
    payload = {
        "puntoControlId": punto_id,
        "eppFaltantes": faltantes,
    }

    if foto_url:
        payload["fotoUrl"] = foto_url

    # Reintento simple si el backend no responde (evita perder eventos por caídas breves)
    intentos = 3
    for intento in range(1, intentos + 1):
        try:
            r = requests.post(
                f"{API_URL}/eventos-epp",
                json=payload,
                headers={"x-api-key": API_KEY},
                timeout=5,
            )
            tipo = "INFRACCION" if faltantes else "CONFORME"
            print(f"Evento {tipo} {faltantes} -> {r.status_code}")
            return
        except Exception as e:
            print(f"No se pudo enviar el evento (intento {intento}/{intentos}):", e)
            if intento < intentos:
                time.sleep(2)
            else:
                print("Evento perdido tras agotar reintentos.")


def subir_foto(imagen):
    ok, buf = cv2.imencode(".jpg", imagen)

    if not ok:
        return None

    intentos = 3
    for intento in range(1, intentos + 1):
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
            print(f"No se pudo subir la foto (intento {intento}/{intentos}):", e)
            if intento < intentos:
                time.sleep(2)
            else:
                return None


def enviar_latido(punto_id):
    intentos = 3
    for intento in range(1, intentos + 1):
        try:
            requests.post(
                f"{API_URL}/puntos-control/{punto_id}/heartbeat",
                headers={"x-api-key": API_KEY},
                timeout=3,
            )
            return
        except Exception:
            if intento < intentos:
                time.sleep(1)
            else:
                pass


def reportar(imagen, faltantes, punto_id):
    # Solo las infracciones llevan foto de evidencia
    foto_url = subir_foto(imagen) if faltantes else None
    enviar_evento(faltantes, foto_url, punto_id)


def fuente_valida(fuente):
    """True si parece una fuente real: indice de webcam, URL de camara o archivo de video."""
    f = str(fuente).strip()
    if not f:
        return False
    return (
        f.isdigit()
        or f.lower().startswith(("rtsp://", "rtmp://", "http://", "https://"))
        or os.path.isfile(f)
    )


def abrir_fuente(fuente=None):
    fuente = str(FUENTE if fuente is None else fuente)

    # Si es dígito -> webcam local; si es URL (rtsp://, http://, etc.) -> cámara IP / seguridad
    if fuente.isdigit():
        indice = int(fuente)

        if os.name == "nt":
            return cv2.VideoCapture(indice, cv2.CAP_DSHOW)

        return cv2.VideoCapture(indice)

    # Fuente remota (RTSP, HTTP MJPEG, etc.) — cámaras de seguridad
    cap = cv2.VideoCapture(fuente)
    # Intentar estabilizar la conexión de red
    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
    return cap


def ocultar_credenciales(fuente):
    """rtsp://usuario:clave@host/... -> rtsp://***@host/... (para no imprimir claves)."""
    if "@" in fuente and "://" in fuente:
        esquema, resto = fuente.split("://", 1)
        return f"{esquema}://***@{resto.split('@', 1)[1]}"
    return fuente


# ----------------------------------------------------------------------
# Qué punto vigilar y con qué configuración
# Se actualiza cada INTERVALO_CONFIG_S segundos (2 por defecto). El panel manda: el punto ACTIVO es el que se evalúa.
# ----------------------------------------------------------------------
def elegir_punto():
    """Devuelve (id, nombre) del punto a vigilar, o (None, None) si no hay ninguno activo."""
    if PUNTO_FIJO:
        return int(PUNTO_FIJO), None

    res = requests.get(
        f"{API_URL}/puntos-control/ia/seleccion",
        headers={"x-api-key": API_KEY},
        timeout=5,
    )
    res.raise_for_status()
    puntos = res.json().get("puntos", [])

    if not puntos:
        return None, None

    if len(puntos) > 1:
        nombres = ", ".join(p.get("nombre", str(p["id"])) for p in puntos)
        print(
            f"Aviso: hay {len(puntos)} puntos activos ({nombres}). "
            "Este detector vigila solo el primero; desactiva los demas o usa un detector por camara."
        )

    return puntos[0]["id"], puntos[0].get("nombre")


def pausar_evaluacion(motivo):
    with lock:
        configuracion_actual["cargada"] = False
        configuracion_actual["clases"] = {}
        configuracion_actual["epp_manual"] = []
        configuracion_actual["camara_url"] = ""
        estado_actual["puntoControlId"] = punto_actual["id"]
        estado_actual["puntoControlNombre"] = punto_actual["nombre"]
    print(f"Evaluacion pausada: {motivo}")


def actualizar_configuracion_periodicamente():
    ultimo_motivo_pausa = None

    while not detener.is_set():
        try:
            pid, nombre = elegir_punto()

            if pid is None:
                with lock:
                    punto_actual["id"] = None
                    punto_actual["nombre"] = None
                if ultimo_motivo_pausa != "sin_activo":
                    pausar_evaluacion("ningun punto de control esta activo en el panel")
                    ultimo_motivo_pausa = "sin_activo"
                detener.wait(INTERVALO_CONFIG_S)
                continue

            res = requests.get(
                f"{API_URL}/puntos-control/{pid}/ia-config",
                headers={"x-api-key": API_KEY},
                timeout=5,
            )

            res.raise_for_status()
            config = res.json()

            nombre = nombre or config.get("nombrePunto")

            # Si el punto fue desactivado en el panel, no se evalua
            if config.get("activo") is False:
                with lock:
                    punto_actual["id"] = pid
                    punto_actual["nombre"] = nombre
                if ultimo_motivo_pausa != f"inactivo_{pid}":
                    pausar_evaluacion(f"el punto de control {pid} esta desactivado en el panel")
                    ultimo_motivo_pausa = f"inactivo_{pid}"
                detener.wait(INTERVALO_CONFIG_S)
                continue

            ultimo_motivo_pausa = None

            # Clases que el backend indica que debe comprobar la IA
            clases = {
                item["claseYolo"]: item["nombreBD"]
                for item in config.get("eppYolo", [])
            }

            manuales = config.get("eppManual", [])
            camara_url = (config.get("camaraUrl") or "").strip()

            with lock:
                cambio_punto = punto_actual["id"] != pid
                cambio_config = (
                    configuracion_actual["clases"] != clases
                    or configuracion_actual["epp_manual"] != manuales
                    or configuracion_actual["camara_url"] != camara_url
                    or not configuracion_actual["cargada"]
                )
                punto_actual["id"] = pid
                punto_actual["nombre"] = nombre
                configuracion_actual["cargada"] = True
                configuracion_actual["clases"] = clases
                configuracion_actual["epp_manual"] = manuales
                configuracion_actual["camara_url"] = camara_url
                estado_actual["puntoControlId"] = pid
                estado_actual["puntoControlNombre"] = nombre
                if cambio_punto or cambio_config:
                    estado_actual["faltantes"] = []
                    estado_actual["resultado"] = "SIN_EVALUACION"

            if cambio_punto:
                print(f"Punto de control vigilado: {nombre or pid} (id {pid})")

            if cambio_punto or cambio_config:
                print(
                    f"Configuracion actualizada: {clases} "
                    f"(manuales: {manuales}) "
                    f"[punto: {nombre or pid}, "
                    f"origen: {config.get('origen', '?')}, "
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

        detener.wait(INTERVALO_CONFIG_S)


# ----------------------------------------------------------------------
# Análisis por persona y dibujo
# ----------------------------------------------------------------------
def clases_presencia(clases):
    requiere = set(clases.values()) if clases else set()
    presente_map = {nombreBD: set() for nombreBD in requiere}
    ausente_map = {nombreBD: set() for nombreBD in requiere}

    for clase_yolo, nombreBD in (clases or {}).items():
        if nombreBD not in requiere:
            continue
        clase_lower = str(clase_yolo).strip().lower()
        info = EPP_MODELO.get(clase_lower)
        if info:
            _, tipo = info
            if tipo == "presente":
                presente_map[nombreBD].add(clase_lower)
            else:
                ausente_map[nombreBD].add(clase_lower)
        else:
            presente_map[nombreBD].add(clase_lower)

    for nombreBD in requiere:
        nombre_lower = str(nombreBD).strip().lower()
        for clase_modelo, (epp_esp, tipo) in EPP_MODELO.items():
            if epp_esp == nombre_lower:
                if tipo == "presente":
                    presente_map[nombreBD].add(clase_modelo)
                else:
                    ausente_map[nombreBD].add(clase_modelo)

    return requiere, presente_map, ausente_map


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


def analizar(resultado, requiere, presente_map, ausente_map):
    personas = []
    todas_presentes = set().union(*presente_map.values()) if presente_map else set()
    todas_ausentes = set().union(*ausente_map.values()) if ausente_map else set()

    for box, cls in zip(
        resultado.boxes.xyxy.tolist(),
        resultado.boxes.cls.tolist(),
    ):
        nombre_lower = str(model.names[int(cls)]).strip().lower()

        if nombre_lower == "person":
            personas.append(nueva_persona(box))
        elif nombre_lower in CLASES_IGNORE:
            continue
        elif nombre_lower in todas_presentes:
            for nombreBD, clases_pres in presente_map.items():
                if nombre_lower in clases_pres:
                    dueno = persona_que_contiene(personas, box)
                    if dueno is None:
                        dueno = nueva_persona(box)
                        personas.append(dueno)
                    dueno["presentes"].add(nombreBD)
                    break
        elif nombre_lower in todas_ausentes:
            for nombreBD, clases_aus in ausente_map.items():
                if nombre_lower in clases_aus:
                    dueno = persona_que_contiene(personas, box)
                    if dueno is None:
                        dueno = nueva_persona(box)
                        personas.append(dueno)
                    dueno["faltantes"].add(nombreBD)
                    break

    for p in personas:
        p["sin_verificar"] = {
            epp
            for epp in requiere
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
            if p.get("sin_verificar"):
                texto += " | No se ve: " + ", ".join(
                    sorted(p["sin_verificar"])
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
    punto_en_uso = None

    while not detener.is_set():
        # Fuente deseada: la del panel si existe y no fue rechazada; si no, la del .env
        with lock:
            url_panel = configuracion_actual["camara_url"]

        if url_panel != fuente_rechazada:
            fuente_rechazada = None

        deseada = url_panel if (url_panel and url_panel != fuente_rechazada) else FUENTE

        # Valor basura en el panel (por ejemplo "dwqd"): no se intenta abrir, se usa la fuente del .env
        if deseada != FUENTE and not fuente_valida(deseada):
            print(
                f"Camara del panel no valida ({ocultar_credenciales(deseada)}); "
                "se usa la fuente del .env"
            )
            fuente_rechazada = deseada
            deseada = FUENTE

        if deseada != fuente_en_uso:
            print(f"Cambiando fuente de video a: {ocultar_credenciales(deseada)}")
            cap.release()
            fuente_en_uso = deseada
            fallos_fuente = 0
            cap = abrir_fuente(fuente_en_uso)
            continue

        ok, frame = cap.read() if cap.isOpened() else (False, None)

        if not ok:
            fallos_fuente += 1

            # Camara del panel que no responde tras 3 intentos rapidos: se vuelve de inmediato al .env
            if fuente_en_uso != FUENTE and fallos_fuente >= 3:
                print(
                    f"La camara del panel no responde ({ocultar_credenciales(fuente_en_uso)}); "
                    "se usa la fuente del .env"
                )
                fuente_rechazada = fuente_en_uso
                cap.release()
                fuente_en_uso = FUENTE
                fallos_fuente = 0
                cap = abrir_fuente(fuente_en_uso)
                continue

            print(
                "Sin senal de la fuente de video "
                f"({ocultar_credenciales(fuente_en_uso)}), reintentando..."
            )
            cap.release()
            time.sleep(0.5 if fallos_fuente <= 3 else 2)
            cap = abrir_fuente(fuente_en_uso)
            continue

        fallos_fuente = 0

        ahora = time.time()

        with lock:
            pid = punto_actual["id"]
            firma_config = (
                pid,
                tuple(sorted(configuracion_actual["clases"].items())),
                tuple(nombre_manual(m) for m in configuracion_actual["epp_manual"]),
            )

        # Si el panel cambio el punto o la actividad/EPP, se empieza de cero sin arrastrar votos
        if firma_config != punto_en_uso:
            episodio = EpisodioPunto()
            punto_en_uso = firma_config

        if pid is not None and ahora - ultimo_latido >= 10:
            threading.Thread(
                target=enviar_latido,
                args=(pid,),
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
        evaluable = cargada

        requiere, presente_map, ausente_map = (
            clases_presencia(clases) if cargada else (set(), {}, {})
        )

        personas = analizar(resultado, requiere, presente_map, ausente_map)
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

        if decision is not None and pid is not None:
            threading.Thread(
                target=reportar,
                args=(imagen.copy(), sorted(decision), pid),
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
    print(f"Modelo cargado: {MODELO_PATH} -> clases: {model.names}")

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