# Dockerfile for IA‑EPP (detector & streaming)
# -------------------------------------------------
# Base image: Python 3.11 slim – lightweight and includes pip.
FROM python:3.12-slim

# Instalar dependencias del sistema necesarias para OpenCV / YOLO
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 libglib2.0-0 ffmpeg && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copiar fichero de dependencias y resolverlas
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copiar el resto del código (modelos, scripts, etc.)
COPY . .

# Exponer el puerto que usa stream_server.py (ajústalo si es otro)
EXPOSE 8000

# Comando por defecto: lanzar el servidor de streaming
CMD ["python", "stream_server.py"]
