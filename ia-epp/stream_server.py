import os
import time
import threading
import cv2
import requests
from dotenv import load_dotenv
from ultralytics import YOLO
from fastapi import FastAPI
from fastapi.responses import StreamingResponse, JSONResponse
import uvicorn

load_dotenv()

API_URL = os.getenv("API_URL", "http://localhost:3000").rstrip("/")
API_KEY = os.getenv("API_KEY", "")
PUNTO_CONTROL_ID = int(os.getenv("PUNTO_CONTROL_ID", "1"))
MODELO_PATH = os.getenv("MODELO_PATH", "best_v2.pt")
FUENTE = os.getenv("FUENTE_VIDEO", "0")
CONFIANZA = float(os.getenv("CONFIANZA", "0.5"))
PUERTO_IA = int(os.getenv("PUERTO_IA", "8001"))
MOSTRAR_VENTANA = os.getenv("MOSTRAR_VENTANA", "0") == "1"

ESPERA_SEGUNDOS = 30
FRAMES_CONFIRMACION = 8
INTERVALO_SYNC_CONFIG = 5
INTERVALO_HEARTBEAT = 10

model = YOLO(MODELO_PATH)
app = FastAPI()

# Variables globales para compartir estado entre el hilo de video y la API
frame_actual = None
estado_actual = {
    "conectado": True,
    "detecciones": [],
    "ultimaInfraccion": None,
    "fps": 0,
    "activo": True,
    "eppActivos": [],
}

config_ia = {
    "activo": True,
    "eppYolo": [],
    "eppManual": [],
}
ultima_sync_config = 0
ultimo_heartbeat = 0


def obtener_config_ia():
    global config_ia, ultima_sync_config, estado_actual
    ahora = time.time()
    if ahora - ultima_sync_config < INTERVALO_SYNC_CONFIG:
        return
    ultima_sync_config = ahora

    if not API_KEY:
        return

    try:
        r = requests.get(
            f"{API_URL}/puntos-control/{PUNTO_CONTROL_ID}/ia-config",
            headers={"x-api-key": API_KEY},
            timeout=5,
        )
        if r.ok:
            data = r.json()
            config_ia = data
            estado_actual["activo"] = bool(data.get("activo", True))
            estado_actual["eppActivos"] = [
                item.get("nombreBD")
                for item in data.get("eppYolo", [])
                if item.get("nombreBD")
            ]
        else:
            print(f"No se pudo obtener ia-config -> {r.status_code}")
    except Exception as e:
        print("Error consultando ia-config:", e)


def enviar_heartbeat():
    global ultimo_heartbeat
    ahora = time.time()
    if ahora - ultimo_heartbeat < INTERVALO_HEARTBEAT:
        return
    ultimo_heartbeat = ahora

    if not API_KEY:
        return

    try:
        requests.post(
            f"{API_URL}/puntos-control/{PUNTO_CONTROL_ID}/heartbeat",
            headers={"x-api-key": API_KEY},
            timeout=5,
        )
    except Exception as e:
        print("No se pudo enviar heartbeat:", e)


def construir_reglas_activas():
    """
    Devuelve:
    - clases_permitidas: set de etiquetas YOLO a dibujar/considerar según la actividad activa
    - mapa_infracciones: dict {'NO-<claseYolo>': '<nombreBD>'} según eppYolo
    """
    clases_permitidas = set()
    mapa_infracciones = {}

    if not config_ia.get("activo", True):
        return clases_permitidas, mapa_infracciones

    for item in config_ia.get("eppYolo", []):
        clase_yolo = (item.get("claseYolo") or "").strip()
        nombre_bd = (item.get("nombreBD") or clase_yolo).strip().lower()
        if not clase_yolo:
            continue

        clases_permitidas.add(clase_yolo)
        etiqueta_no = f"NO-{clase_yolo}"
        clases_permitidas.add(etiqueta_no)
        mapa_infracciones[etiqueta_no] = nombre_bd

    return clases_permitidas, mapa_infracciones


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
        print(f"Evento enviado {faltantes} -> {r.status_code}")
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


def procesar_video():
    global frame_actual, estado_actual
    cap = cv2.VideoCapture(int(FUENTE) if FUENTE.isdigit() else FUENTE)
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
    ultimo_envio = 0
    frames_con_infraccion = 0
    fps_contador = 0
    tiempo_inicio = time.time()

    obtener_config_ia()
    enviar_heartbeat()

    while True:
        ok, frame = cap.read()
        if not ok:
            estado_actual["conectado"] = False
            break

        obtener_config_ia()
        enviar_heartbeat()
        clases_permitidas, mapa_infracciones = construir_reglas_activas()

        resultado = model(frame, conf=CONFIANZA, verbose=False)[0]
        imagen = frame.copy()

        COLORES = {
            "Hardhat": (57, 255, 20),
            "Safety Vest": (255, 255, 0),
            "NO-Hardhat": (0, 0, 255),
            "NO-Safety Vest": (0, 0, 255),
            "Gloves": (0, 255, 255),
        }
        COLOR_DEFECTO = (200, 200, 200)

        detectadas_filtradas = set()

        for box in resultado.boxes:
            clase_id = int(box.cls[0])
            nombre_clase = model.names[clase_id]

            if nombre_clase not in clases_permitidas:
                continue

            detectadas_filtradas.add(nombre_clase)

            x1, y1, x2, y2 = map(int, box.xyxy[0])
            confianza = float(box.conf[0])
            color = COLORES.get(nombre_clase, COLOR_DEFECTO)

            cv2.rectangle(imagen, (x1, y1), (x2, y2), color, 3)

            texto = f"{nombre_clase.upper()} {int(confianza * 100)}%"
            (ancho_texto, alto_texto), _ = cv2.getTextSize(
                texto, cv2.FONT_HERSHEY_SIMPLEX, 0.6, 2
            )

            cv2.rectangle(
                imagen,
                (x1, y1 - alto_texto - 10),
                (x1 + ancho_texto + 10, y1),
                (0, 0, 0),
                -1,
            )
            cv2.putText(
                imagen,
                texto,
                (x1 + 5, y1 - 5),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.6,
                color,
                2,
                cv2.LINE_AA,
            )

            overlay = imagen.copy()
            cv2.rectangle(overlay, (x1, y1), (x2, y2), color, -1)
            cv2.addWeighted(overlay, 0.1, imagen, 0.9, 0, imagen)

        ret, buffer = cv2.imencode(".jpg", imagen)
        if ret:
            frame_actual = buffer.tobytes()

        faltantes = sorted(
            {mapa_infracciones[n] for n in detectadas_filtradas if n in mapa_infracciones}
        )
        estado_actual["detecciones"] = list(detectadas_filtradas)

        if faltantes:
            frames_con_infraccion += 1
        else:
            frames_con_infraccion = 0

        ahora = time.time()
        if (
            frames_con_infraccion >= FRAMES_CONFIRMACION
            and ahora - ultimo_envio >= ESPERA_SEGUNDOS
        ):
            foto_url = subir_foto(imagen)
            enviar_evento(faltantes, foto_url)
            ultimo_envio = ahora
            frames_con_infraccion = 0
            estado_actual["ultimaInfraccion"] = time.time()

        fps_contador += 1
        if ahora - tiempo_inicio >= 1.0:
            estado_actual["fps"] = fps_contador
            fps_contador = 0
            tiempo_inicio = ahora

        if MOSTRAR_VENTANA:
            cv2.imshow("SystemSafety AI - Detector (q para salir)", imagen)
            if cv2.waitKey(1) & 0xFF == ord("q"):
                break

    cap.release()
    if MOSTRAR_VENTANA:
        cv2.destroyAllWindows()


def generar_video():
    while True:
        if frame_actual is not None:
            yield (
                b"--frame\r\n"
                b"Content-Type: image/jpeg\r\n\r\n" + frame_actual + b"\r\n"
            )
        time.sleep(0.05)


@app.get("/video")
def video_feed():
    return StreamingResponse(
        generar_video(), media_type="multipart/x-mixed-replace; boundary=frame"
    )


@app.get("/estado")
def obtener_estado():
    return JSONResponse(content=estado_actual)


if __name__ == "__main__":
    hilo_video = threading.Thread(target=procesar_video, daemon=True)
    hilo_video.start()

    print(f"Modelo cargado: {MODELO_PATH} -> clases: {model.names}")
    print(f"Servidor de streaming corriendo en http://localhost:{PUERTO_IA}")
    print(f"Video en vivo: http://localhost:{PUERTO_IA}/video")
    print(f"Estado JSON: http://localhost:{PUERTO_IA}/estado")

    uvicorn.run(app, host="0.0.0.0", port=PUERTO_IA, log_level="warning")