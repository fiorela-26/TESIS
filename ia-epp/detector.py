import os
import threading
import time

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

ESPERA_SEGUNDOS = int(os.getenv("ESPERA_SEGUNDOS", "30"))
FRAMES_CONFIRMACION = int(os.getenv("FRAMES_CONFIRMACION", "8"))

INFRACCIONES = {
    "NO-Hardhat": "casco",
    "NO-Safety Vest": "chaleco",
}

model = YOLO("best.pt")
app = FastAPI(title="SystemSafety IA - Detector")

app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"])

lock = threading.Lock()
detener = threading.Event()
frame_actual = None
frame_id = 0

# 👇 NUEVO: Variable global para la configuración dinámica
configuracion_actual = {
    "clases_yolo": [], # Ej: ['NO-Hardhat']
    "epp_manual": []
}

estado_actual = {
    "detecciones": [],
    "faltantes": [],
    "ultimaInfraccion": None,
    "fps": 0,
    "ultimoFrame": 0.0,
}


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
    foto_url = subir_foto(imagen)
    enviar_evento(faltantes, foto_url)


def abrir_fuente():
    if FUENTE.isdigit():
        indice = int(FUENTE)
        if os.name == "nt":
            return cv2.VideoCapture(indice, cv2.CAP_DSHOW)
        return cv2.VideoCapture(indice)
    return cv2.VideoCapture(FUENTE)


# 👇 NUEVO: Hilo que actualiza la configuración cada 30 segundos
def actualizar_configuracion_periodicamente():
    global configuracion_actual
    while not detener.is_set():
        try:
            res = requests.get(
                f"{API_URL}/puntos-control/{PUNTO_CONTROL_ID}/ia-config",
                headers={"x-api-key": API_KEY},
                timeout=5,
            )
            res.raise_for_status()
            config = res.json()
            
            # La nueva config viene como: [{"nombreBD": "casco", "claseYolo": "NO-Hardhat"}]
            nuevas_clases = [item["claseYolo"] for item in config.get("eppYolo", [])]
            
            with lock:
                configuracion_actual["clases_yolo"] = nuevas_clases
                configuracion_actual["epp_manual"] = config.get("eppManual", [])

            print(f"⚙️ Configuración actualizada: {nuevas_clases} (Manuales: {config.get('eppManual', [])})")

        except Exception as e:
            print("⚠️ Error actualizando configuración:", e)
        
        # Esperamos 30 segundos antes de volver a consultar
        time.sleep(30)


def procesar_video():
    global frame_actual, frame_id
    cap = abrir_fuente()
    ultimo_envio = 0.0
    frames_con_infraccion = 0
    fps_contador = 0
    tiempo_inicio = time.time()
    ultimo_latido = 0.0

    while not detener.is_set():
        ok, frame = cap.read()
        if not ok:
            print("Sin señal de la fuente de video, reintentando en 2 s...")
            cap.release()
            time.sleep(2)
            cap = abrir_fuente()
            continue

        ahora = time.time()
        if ahora - ultimo_latido >= 10:
            threading.Thread(target=enviar_latido, daemon=True).start()
            ultimo_latido = ahora

        resultado = model(frame, conf=CONFIANZA, verbose=False)[0]
        imagen = resultado.plot()

        detectadas = {model.names[int(c)] for c in resultado.boxes.cls}
        
        # 👇 MODIFICADO: Leemos de la configuración dinámica
        with lock:
            clases_habilitadas = set(configuracion_actual["clases_yolo"])

        faltantes = sorted({
            INFRACCIONES[n]
            for n in detectadas
            if n in clases_habilitadas and n in INFRACCIONES
        })

        if faltantes:
            frames_con_infraccion += 1
        else:
            frames_con_infraccion = 0

        enviar = (
            frames_con_infraccion >= FRAMES_CONFIRMACION
            and ahora - ultimo_envio >= ESPERA_SEGUNDOS
        )
        if enviar:
            threading.Thread(
                target=reportar, args=(imagen.copy(), faltantes), daemon=True
            ).start()
            ultimo_envio = ahora
            frames_con_infraccion = 0

        ret, buffer = cv2.imencode(".jpg", imagen)
        fps_contador += 1
        with lock:
            if ret:
                frame_actual = buffer.tobytes()
                frame_id += 1
            estado_actual["detecciones"] = sorted(detectadas)
            estado_actual["faltantes"] = faltantes
            estado_actual["ultimoFrame"] = ahora
            if enviar:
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
    # Iniciamos el hilo de video
    hilo_video = threading.Thread(target=procesar_video, daemon=True)
    hilo_video.start()

    # 👇 NUEVO: Iniciamos el hilo que actualiza la configuración
    hilo_config = threading.Thread(target=actualizar_configuracion_periodicamente, daemon=True)
    hilo_config.start()

    print(f"Detector corriendo en http://localhost:{PUERTO}")
    print(f"Video en vivo: http://localhost:{PUERTO}/video")
    print(f"Estado JSON:   http://localhost:{PUERTO}/estado")

    try:
        uvicorn.run(app, host="0.0.0.0", port=PUERTO, log_level="warning")
    finally:
        detener.set()