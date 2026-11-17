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

# ---- Control de registros: un evento por "visita", no por frame ----
VENTANA_S = float(os.getenv("VENTANA_S", "2.5"))          # tiempo que se observa antes de decidir
MIN_FRAMES = int(os.getenv("MIN_FRAMES", "5"))            # minimo de frames con persona en la ventana
VOTO = float(os.getenv("VOTO", "0.6"))                    # % de frames que deben coincidir
AUSENCIA_S = float(os.getenv("AUSENCIA_S", "5"))          # sin persona este tiempo = visita terminada
MIN_ENTRE_CAMBIOS = float(os.getenv("MIN_ENTRE_CAMBIOS", "10"))  # separacion minima entre dos eventos de una visita
REITERAR_S = float(os.getenv("REITERAR_S", "30"))         # si la infraccion persiste, se reenvia cada X s
                                                          # (el backend la agrupa en la misma fila y re-emite MQTT)

# Solo se usa si todavia no se pudo leer la configuracion del backend
CLASES_POR_DEFECTO = {"NO-Hardhat": "casco", "NO-Safety Vest": "chaleco"}

# Colores BGR (OpenCV)
ROJO = (70, 70, 220)
VERDE = (80, 175, 76)
GRIS = (150, 150, 150)
FUENTE_TXT = cv2.FONT_HERSHEY_SIMPLEX

model = YOLO("best.pt")
app = FastAPI(title="SystemSafety IA - Detector")

app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"])

lock = threading.Lock()
detener = threading.Event()
frame_actual = None
frame_id = 0

# Configuracion dinamica segun la actividad del punto de control
configuracion_actual = {
    "cargada": False,
    "clases": {},        # {"NO-Hardhat": "casco", ...}  claseYolo -> nombre en BD
    "epp_manual": [],    # EPP que la camara no puede verificar
}

estado_actual = {
    "detecciones": [],
    "faltantes": [],
    "personas": 0,
    "resultado": "SIN_PERSONA",   # SIN_PERSONA | CONFORME | INFRACCION | SIN_EVALUACION
    "ultimaInfraccion": None,
    "ultimoEvento": None,
    "fps": 0,
    "ultimoFrame": 0.0,
}


def sin_acentos(texto):
    # cv2.putText no dibuja acentos ni enes
    return "".join(
        c for c in unicodedata.normalize("NFD", str(texto)) if unicodedata.category(c) != "Mn"
    )


def nombre_manual(m):
    if isinstance(m, str):
        return m
    return str(m.get("nombreBD") or m.get("nombreEpp") or m.get("etiqueta") or "")


# ----------------------------------------------------------------------
# Envio al backend
# ----------------------------------------------------------------------
def enviar_evento(faltantes, foto_url):
    payload = {"puntoControlId": PUNTO_CONTROL_ID, "eppFaltantes": faltantes}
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
            files={"foto": ("evento.jpg", buf.tobytes(), "image/jpeg")},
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
    # Solo las infracciones llevan foto de evidencia; los conformes no (ahorra disco)
    foto_url = subir_foto(imagen) if faltantes else None
    enviar_evento(faltantes, foto_url)


def abrir_fuente():
    if FUENTE.isdigit():
        indice = int(FUENTE)
        if os.name == "nt":
            return cv2.VideoCapture(indice, cv2.CAP_DSHOW)
        return cv2.VideoCapture(indice)
    return cv2.VideoCapture(FUENTE)


# ----------------------------------------------------------------------
# Configuracion segun la actividad del punto (se refresca cada 30 s)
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

            # Viene como: [{"nombreBD": "casco", "claseYolo": "NO-Hardhat"}, ...]
            clases = {item["claseYolo"]: item["nombreBD"] for item in config.get("eppYolo", [])}

            with lock:
                configuracion_actual["cargada"] = True
                configuracion_actual["clases"] = clases
                configuracion_actual["epp_manual"] = config.get("eppManual", [])

            print(f"Configuracion actualizada: {clases} (manuales: {config.get('eppManual', [])})")
        except Exception as e:
            print("Error actualizando configuracion (se mantiene la anterior):", e)

        detener.wait(30)


# ----------------------------------------------------------------------
# Analisis por persona y dibujo
# ----------------------------------------------------------------------
def analizar(resultado, clases):
    """Devuelve una lista de personas: {"box": (x1,y1,x2,y2), "faltantes": set()}.
    Cada caja NO-<EPP> se asigna a la persona que la contiene."""
    personas = []
    infracciones = []

    for box, cls in zip(resultado.boxes.xyxy.tolist(), resultado.boxes.cls.tolist()):
        nombre = model.names[int(cls)]
        if nombre.lower() == "person":
            personas.append({"box": box, "faltantes": set()})
        elif nombre in clases:
            infracciones.append((box, clases[nombre]))

    for box, epp in infracciones:
        cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
        dueno = next(
            (
                p
                for p in personas
                if p["box"][0] <= cx <= p["box"][2] and p["box"][1] <= cy <= p["box"][3]
            ),
            None,
        )
        if dueno is None:
            # Se vio la infraccion pero no la persona completa: se trata como persona
            dueno = {"box": box, "faltantes": set()}
            personas.append(dueno)
        dueno["faltantes"].add(epp)

    return personas


def dibujar(imagen, personas, evaluable, manuales):
    for p in personas:
        x1, y1, x2, y2 = (int(v) for v in p["box"])
        if not evaluable:
            color, texto = GRIS, "Revision manual"
        elif p["faltantes"]:
            color, texto = ROJO, "Falta: " + ", ".join(sorted(p["faltantes"]))
        else:
            color, texto = VERDE, "EPP completo"
        texto = sin_acentos(texto)

        cv2.rectangle(imagen, (x1, y1), (x2, y2), color, 3)
        (w, h), _ = cv2.getTextSize(texto, FUENTE_TXT, 0.6, 2)
        arriba = max(y1 - h - 12, 0)
        cv2.rectangle(imagen, (x1, arriba), (x1 + w + 10, arriba + h + 12), color, -1)
        cv2.putText(imagen, texto, (x1 + 5, arriba + h + 4), FUENTE_TXT, 0.6, (255, 255, 255), 2)

    if manuales:
        txt = "Verificar manual: " + ", ".join(sin_acentos(nombre_manual(m)) for m in manuales)
        cv2.rectangle(imagen, (0, 0), (imagen.shape[1], 28), (40, 40, 40), -1)
        cv2.putText(imagen, txt, (8, 20), FUENTE_TXT, 0.55, (200, 220, 255), 1)


# ----------------------------------------------------------------------
# Un evento por visita (votacion por frames + control de repeticion)
# ----------------------------------------------------------------------
class EpisodioPunto:
    def __init__(self):
        self.muestras = deque()
        self.ultima_persona = 0.0
        self.ultimo_registro = 0.0
        self.ultimo_resultado = None

    def procesar(self, faltantes, ahora):
        """faltantes=None si no hay persona; set() si cumple.
        Devuelve un frozenset a registrar (vacio = CONFORME) o None."""
        if faltantes is None:
            if ahora - self.ultima_persona > AUSENCIA_S:
                self.muestras.clear()
                self.ultimo_resultado = None
            return None

        self.ultima_persona = ahora
        self.muestras.append((ahora, frozenset(faltantes)))
        while self.muestras and ahora - self.muestras[0][0] > VENTANA_S:
            self.muestras.popleft()
        if len(self.muestras) < MIN_FRAMES:
            return None

        conteo = {}
        for _, f in self.muestras:
            conteo[f] = conteo.get(f, 0) + 1
        ganador, n = max(conteo.items(), key=lambda x: x[1])
        if n / len(self.muestras) < VOTO:
            return None

        if ganador == self.ultimo_resultado:
            # Misma situacion: solo se reitera una infraccion que persiste
            if ganador and ahora - self.ultimo_registro >= REITERAR_S:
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
    global frame_actual, frame_id
    cap = abrir_fuente()
    episodio = EpisodioPunto()
    fps_contador = 0
    tiempo_inicio = time.time()
    ultimo_latido = 0.0

    while not detener.is_set():
        ok, frame = cap.read()
        if not ok:
            print("Sin senal de la fuente de video, reintentando en 2 s...")
            cap.release()
            time.sleep(2)
            cap = abrir_fuente()
            continue

        ahora = time.time()
        if ahora - ultimo_latido >= 10:
            threading.Thread(target=enviar_latido, daemon=True).start()
            ultimo_latido = ahora

        resultado = model(frame, conf=CONFIANZA, verbose=False)[0]

        with lock:
            cargada = configuracion_actual["cargada"]
            clases = dict(configuracion_actual["clases"]) if cargada else dict(CLASES_POR_DEFECTO)
            manuales = list(configuracion_actual["epp_manual"])

        # Si la actividad no tiene EPP verificables por camara, no hay nada que evaluar
        evaluable = bool(clases)

        personas = analizar(resultado, clases)
        imagen = resultado.orig_img.copy()
        dibujar(imagen, personas, evaluable, manuales)

        faltantes_frame = sorted(set().union(*[p["faltantes"] for p in personas])) if personas else []

        if evaluable:
            decision = episodio.procesar(set(faltantes_frame) if personas else None, ahora)
        else:
            episodio.procesar(None, ahora)
            decision = None

        if decision is not None:
            threading.Thread(
                target=reportar, args=(imagen.copy(), sorted(decision)), daemon=True
            ).start()

        if not evaluable:
            estado = "SIN_EVALUACION"
        elif not personas:
            estado = "SIN_PERSONA"
        elif faltantes_frame:
            estado = "INFRACCION"
        else:
            estado = "CONFORME"

        ret, buffer = cv2.imencode(".jpg", imagen)
        fps_contador += 1
        with lock:
            if ret:
                frame_actual = buffer.tobytes()
                frame_id += 1
            estado_actual["detecciones"] = sorted({model.names[int(c)] for c in resultado.boxes.cls})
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
            cv2.imshow("SystemSafety AI - Detector (q para salir)", imagen)
            if cv2.waitKey(1) & 0xFF == ord("q"):
                detener.set()
                break

    cap.release()
    cv2.destroyAllWindows()


def generar_video():
    ultimo_id = -1
    while True:
        with lock:
            jpeg, fid = frame_actual, frame_id
        if jpeg is None or fid == ultimo_id:
            time.sleep(0.03)
            continue
        ultimo_id = fid
        yield (b"--frame\r\nContent-Type: image/jpeg\r\n\r\n" + jpeg + b"\r\n")


@app.get("/video")
def video_feed():
    return StreamingResponse(
        generar_video(), media_type="multipart/x-mixed-replace; boundary=frame"
    )


@app.get("/estado")
def obtener_estado():
    with lock:
        datos = dict(estado_actual)
    datos["conectado"] = (time.time() - datos["ultimoFrame"]) < 3
    return JSONResponse(content=datos)


if __name__ == "__main__":
    hilo_video = threading.Thread(target=procesar_video, daemon=True)
    hilo_video.start()

    hilo_config = threading.Thread(target=actualizar_configuracion_periodicamente, daemon=True)
    hilo_config.start()

    print(f"Detector corriendo en http://localhost:{PUERTO}")
    print(f"Video en vivo: http://localhost:{PUERTO}/video")
    print(f"Estado JSON:   http://localhost:{PUERTO}/estado")

    try:
        uvicorn.run(app, host="0.0.0.0", port=PUERTO, log_level="warning")
    finally:
        detener.set()