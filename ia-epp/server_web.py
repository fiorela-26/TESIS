import os
import cv2
import base64
import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from ultralytics import YOLO
from dotenv import load_dotenv

load_dotenv()

# Cargar el modelo (usa el mismo que ya tienes)
model = YOLO(os.getenv("MODELO_PATH", "best_v2.pt"))

app = FastAPI()

# Mapeo de clases (el mismo que usas en tu detector.py)
EPP_MODELO = {
    "helmet": "casco", "no_helmet": "casco",
    "vest": "chaleco", "no_vest": "chaleco",
    "gloves": "guantes", "no_gloves": "guantes",
    "boots": "botas", "no_boots": "botas",
    "goggles": "lentes", "no_goggle": "lentes"
}

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    print("Cliente conectado al WebSocket")
    try:
        while True:
            # Recibir la imagen en base64 desde el frontend
            data = await websocket.receive_text()
            
            # Decodificar la imagen
            img_data = base64.b64decode(data.split(",")[1])
            np_arr = np.frombuffer(img_data, np.uint8)
            frame = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
            
            # Correr YOLO
            results = model(frame, conf=0.5, verbose=False)[0]
            
            detections = []
            for box in results.boxes:
                cls_id = int(box.cls[0])
                nombre_clase = model.names[cls_id]
                x1, y1, x2, y2 = map(int, box.xyxy[0])
                
                # Traducir a EPP en español
                epp_nombre = EPP_MODELO.get(nombre_clase, nombre_clase)
                es_falta = nombre_clase.startswith("no_") or nombre_clase in ["NO-Hardhat", "NO-Safety Vest"]
                
                detections.append({
                    "clase": epp_nombre,
                    "es_falta": es_falta,
                    "box": [x1, y1, x2, y2]
                })
            
            # Enviar los resultados al frontend
            await websocket.send_json({"detecciones": detections})
            
    except WebSocketDisconnect:
        print("Cliente desconectado")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8002)