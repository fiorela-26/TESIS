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

API_URL = os.getenv("API_URL", "http://localhost:3000")
API_KEY = os.getenv("API_KEY", "")
PUNTO_CONTROL_ID = int(os.getenv("PUNTO_CONTROL_ID", "1"))
FUENTE = os.getenv("FUENTE_VIDEO", "0")
CONFIANZA = float(os.getenv("CONFIANZA", "0.5"))

ESPERA_SEGUNDOS = 30
FRAMES_CONFIRMACION = 8

INFRACCIONES = {
    "NO-Hardhat": "casco",
    "NO-Safety Vest": "chaleco",
}

model = YOLO("best.pt")
app = FastAPI()

# Variables globales para compartir estado entre el hilo de video y la API
frame_actual = None
estado_actual = {
    "conectado": True,
    "detecciones": [],
    "ultimaInfraccion": None,
    "fps": 0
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

def procesar_video():
    global frame_actual, estado_actual
    cap = cv2.VideoCapture(int(FUENTE) if FUENTE.isdigit() else FUENTE)
    # Forzar resolución 1280x720 para que se vea nítido en la web
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
    ultimo_envio = 0
    frames_con_infraccion = 0
    fps_contador = 0
    tiempo_inicio = time.time()

    while True:
        ok, frame = cap.read()
        if not ok:
            estado_actual["conectado"] = False
            break

        resultado = model(frame, conf=CONFIANZA, verbose=False)[0]
                # --- INICIO DEL DIBUJO PERSONALIZADO (ESTILO AI SAFETY MONITOR) ---
        imagen = frame.copy()
        
        # Colores en BGR (Azul, Verde, Rojo)
        COLORES = {
            "Hardhat": (57, 255, 20),       
            "Safety Vest": (255, 255, 0),   
            "NO-Hardhat": (0, 0, 255),      
            "NO-Safety Vest": (0, 0, 255),  
            "Gloves": (0, 255, 255),        
        }
        COLOR_DEFECTO = (200, 200, 200) # Gris

        for box in resultado.boxes:
            x1, y1, x2, y2 = map(int, box.xyxy[0])
            clase_id = int(box.cls[0])
            nombre_clase = model.names[clase_id]
            confianza = float(box.conf[0])
            
            color = COLORES.get(nombre_clase, COLOR_DEFECTO)
            
            # 1. Rectángulo con grosor
            cv2.rectangle(imagen, (x1, y1), (x2, y2), color, 3)
            
            # 2. Texto con fondo negro
            texto = f"{nombre_clase.upper()} {int(confianza*100)}%"
            (ancho_texto, alto_texto), _ = cv2.getTextSize(texto, cv2.FONT_HERSHEY_SIMPLEX, 0.6, 2)
            
            # Fondo del texto
            cv2.rectangle(imagen, (x1, y1 - alto_texto - 10), (x1 + ancho_texto + 10, y1), (0, 0, 0), -1)
            
            # Poner el texto
            cv2.putText(imagen, texto, (x1 + 5, y1 - 5), cv2.FONT_HERSHEY_SIMPLEX, 0.6, color, 2, cv2.LINE_AA)
            
            # 3. Relleno sutil dentro de la caja
            overlay = imagen.copy()
            cv2.rectangle(overlay, (x1, y1), (x2, y2), color, -1)
            cv2.addWeighted(overlay, 0.1, imagen, 0.9, 0, imagen)

    
        
        # Codificar para el stream web
        ret, buffer = cv2.imencode('.jpg', imagen)
        if ret:
            frame_actual = buffer.tobytes()

        detectadas = {model.names[int(c)] for c in resultado.boxes.cls}
        faltantes = sorted({INFRACCIONES[n] for n in detectadas if n in INFRACCIONES})
        
        estado_actual["detecciones"] = list(detectadas)

        if faltantes:
            frames_con_infraccion += 1
        else:
            frames_con_infraccion = 0

        ahora = time.time()
        if frames_con_infraccion >= FRAMES_CONFIRMACION and ahora - ultimo_envio >= ESPERA_SEGUNDOS:
            foto_url = subir_foto(imagen)
            enviar_evento(faltantes, foto_url)
            ultimo_envio = ahora
            frames_con_infraccion = 0
            estado_actual["ultimaInfraccion"] = time.time()

        # Cálculo simple de FPS
        fps_contador += 1
        if ahora - tiempo_inicio >= 1.0:
            estado_actual["fps"] = fps_contador
            fps_contador = 0
            tiempo_inicio = ahora

        # Opcional: mostrar ventana local (puedes comentar estas 2 líneas si no la quieres)
        cv2.imshow("SystemSafety AI - Detector (q para salir)", imagen)
        if cv2.waitKey(1) & 0xFF == ord("q"):
            break

    cap.release()
    cv2.destroyAllWindows()

def generar_video():
    while True:
        if frame_actual is not None:
            yield (b'--frame\r\n'
                   b'Content-Type: image/jpeg\r\n\r\n' + frame_actual + b'\r\n')
        time.sleep(0.05) # Aproximadamente 20 FPS para el navegador

@app.get("/video")
def video_feed():
    return StreamingResponse(generar_video(), media_type="multipart/x-mixed-replace; boundary=frame")

@app.get("/estado")
def obtener_estado():
    return JSONResponse(content=estado_actual)

if __name__ == "__main__":
    # Iniciar el procesamiento de video en un hilo separado
    hilo_video = threading.Thread(target=procesar_video, daemon=True)
    hilo_video.start()
    
    print("Servidor de streaming corriendo en http://localhost:8001")
    print("Video en vivo: http://localhost:8001/video")
    print("Estado JSON: http://localhost:8001/estado")
    
    # Iniciar el servidor FastAPI
    uvicorn.run(app, host="0.0.0.0", port=8001, log_level="warning")