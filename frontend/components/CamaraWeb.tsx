"use client";

import { useEffect, useRef, useState } from "react";

interface Deteccion {
  clase: string;
  es_falta: boolean;
  box: [number, number, number, number];
}

export default function CamaraWeb({ wsUrl }: { wsUrl: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const [conectado, setConectado] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // 1. Iniciar cámara
    navigator.mediaDevices.getUserMedia({ video: true })
      .then((stream) => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch(() => setError("No se pudo acceder a la cámara. Verifica los permisos."));

    // 2. Conectar WebSocket
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => setConectado(true);
    ws.onclose = () => setConectado(false);
    ws.onerror = () => setError("Error de conexión con el servidor de IA.");

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      dibujarDetecciones(data.detecciones);
    };

    return () => {
      ws.close();
      if (videoRef.current?.srcObject) {
        (videoRef.current.srcObject as MediaStream).getTracks().forEach(t => t.stop());
      }
    };
  }, [wsUrl]);

  // Bucle para enviar frames cada 200ms
  useEffect(() => {
    const interval = setInterval(() => {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
      if (!videoRef.current || !canvasRef.current) return;

      const canvas = document.createElement("canvas");
      canvas.width = 320; // Reducir tamaño para no saturar la red
      canvas.height = 240;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const base64 = canvas.toDataURL("image/jpeg", 0.6);
      wsRef.current.send(base64);
    }, 200);

    return () => clearInterval(interval);
  }, []);

  const dibujarDetecciones = (detecciones: Deteccion[]) => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    detecciones.forEach((det) => {
      const [x1, y1, x2, y2] = det.box;
      const color = det.es_falta ? "red" : "lime";
      
      // Ajustar escala si es necesario (aquí asumimos que el video se ve igual)
      const scaleX = canvas.width / 320;
      const scaleY = canvas.height / 240;

      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.strokeRect(x1 * scaleX, y1 * scaleY, (x2 - x1) * scaleX, (y2 - y1) * scaleY);

      // Etiqueta
      ctx.fillStyle = color;
      ctx.font = "14px sans-serif";
      ctx.fillText(det.clase, x1 * scaleX, y1 * scaleY - 5);
    });
  };

  return (
    <div className="relative w-full max-w-2xl mx-auto bg-black rounded-lg overflow-hidden">
      <video ref={videoRef} autoPlay playsInline muted className="hidden" />
      <canvas ref={canvasRef} className="w-full h-auto" />
      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70 text-white p-4 text-center">
          {error}
        </div>
      )}
      {!conectado && !error && (
        <div className="absolute top-2 right-2 bg-yellow-500 text-black px-2 py-1 text-xs font-bold rounded">
          Conectando...
        </div>
      )}
      {conectado && (
        <div className="absolute top-2 right-2 bg-green-500 text-white px-2 py-1 text-xs font-bold rounded">
          En vivo
        </div>
      )}
    </div>
  );
}