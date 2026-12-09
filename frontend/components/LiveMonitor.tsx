"use client";

import { useEffect, useState } from "react";

/* Pasa por el proxy de Next (ver next.config.ts), así funciona igual en PC, celular y con HTTPS */
const DETECTOR = process.env.NEXT_PUBLIC_DETECTOR_URL ?? "/detector";

type Resultado = "SIN_PERSONA" | "CONFORME" | "INFRACCION" | "SIN_EVALUACION";

interface EstadoDetector {
  conectado: boolean;
  resultado?: Resultado;
  personas?: number;
  faltantes?: string[];
}

export default function LiveMonitor() {
  const [estado, setEstado] = useState<EstadoDetector | null>(null);
  const [hora, setHora] = useState("");
  const [reintento, setReintento] = useState(0);
  const [sinVideo, setSinVideo] = useState(false);
  /* Por defecto se ve la cámara limpia, como una cámara de vigilancia */
  const [verDeteccion, setVerDeteccion] = useState(false);

  useEffect(() => {
    let activo = true;
    const cargar = async () => {
      try {
        const res = await fetch(`${DETECTOR}/estado`, { cache: "no-store" });
        if (res.ok && activo) setEstado(await res.json());
      } catch {
        if (activo) setEstado({ conectado: false });
      }
    };
    cargar();
    const id = setInterval(cargar, 2000);
    return () => {
      activo = false;
      clearInterval(id);
    };
  }, []);

  /* El reloj se arma en el navegador para no desincronizar con el servidor */
  useEffect(() => {
    const tick = () => setHora(new Date().toLocaleTimeString("es-PE"));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  /* Si el video se corta, reintenta solo cada 3 s */
  useEffect(() => {
    if (!sinVideo) return;
    const t = setTimeout(() => {
      setSinVideo(false);
      setReintento((r) => r + 1);
    }, 3000);
    return () => clearTimeout(t);
  }, [sinVideo]);

  const enVivo = !!estado?.conectado && !sinVideo;

  const lectura = (() => {
    if (!enVivo) return null;
    switch (estado?.resultado) {
      case "CONFORME":
        return { texto: "EPP completo", color: "#648675" };
      case "INFRACCION":
        return { texto: `Falta: ${(estado.faltantes ?? []).join(", ") || "EPP"}`, color: "#c65b56" };
      case "SIN_EVALUACION":
        return { texto: "Revisión manual", color: "#8a949d" };
      default:
        return { texto: "Sin persona en cuadro", color: "#8a949d" };
    }
  })();

  return (
    <section className="flex flex-col overflow-hidden rounded-lg border border-[#34414c] bg-[#202a33]">
      {/* Barra superior */}
      <div className="flex items-center justify-between gap-3 border-b border-[#34414c] px-4 py-3 text-white">
        <div className="flex min-w-0 items-center gap-3">
          <span className="shrink-0 rounded bg-[#34414b] px-2 py-1 text-[10px] font-bold tracking-widest text-[#c5cdd3]">
            CAM-01
          </span>
          <strong className="truncate text-xs font-semibold">Acceso Principal · SystemSafety AI</strong>
        </div>
        <div className="flex shrink-0 items-center gap-2 font-mono text-[10px] text-[#9ca8b2]">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          {hora}
        </div>
      </div>

      {/* Visor */}
      <div className="relative aspect-video w-full overflow-hidden bg-[#0d1216]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={`${verDeteccion}-${reintento}`}
          src={`${DETECTOR}/video?modo=${verDeteccion ? "deteccion" : "limpio"}&r=${reintento}`}
          alt="Video en vivo con detección de EPP"
          className="h-full w-full object-cover"
          onError={() => setSinVideo(true)}
        />

        {!enVivo && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-[#0d1216]/90 text-center">
            <p className="text-sm font-semibold text-white">Sin señal del detector</p>
            <p className="max-w-[260px] text-xs text-[#9ca8b2]">
              Revisa que <code className="font-mono">detector.py</code> esté corriendo. Se reintenta solo.
            </p>
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_80px_18px_rgba(7,12,16,0.62)]" />
        <div className="pointer-events-none absolute left-4 top-4 h-6 w-6 border-l border-t border-white/40" />
        <div className="pointer-events-none absolute right-4 top-4 h-6 w-6 border-r border-t border-white/40" />
        <div className="pointer-events-none absolute bottom-4 left-4 h-6 w-6 border-b border-l border-white/40" />
        <div className="pointer-events-none absolute bottom-4 right-4 h-6 w-6 border-b border-r border-white/40" />

        <div className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-3 text-[9px] font-bold tracking-widest text-[#d8dee2]">
          <span className="flex items-center gap-2">
            <span className={`h-1.5 w-1.5 rounded-full ${enVivo ? "animate-pulse bg-[#c97b32]" : "bg-red-500"}`} />
            {enVivo ? (verDeteccion ? "ANÁLISIS EN VIVO" : "EN VIVO") : "SIN SEÑAL"}
          </span>
          {verDeteccion && lectura && (
            <span className="rounded px-2 py-1 text-white" style={{ background: lectura.color }}>
              {lectura.texto.toUpperCase()}
            </span>
          )}
        </div>
      </div>

      {/* Leyenda */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[#34414c] px-4 py-3 text-[10px] text-[#aab4bc]">
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={verDeteccion}
            onChange={(e) => setVerDeteccion(e.target.checked)}
            className="h-4 w-4 accent-[#c97b32]"
          />
          Mostrar detección de EPP
        </label>
        {verDeteccion && (
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5"><span className="h-0.5 w-3.5 bg-[#648675]" /> EPP completo</span>
          <span className="flex items-center gap-1.5"><span className="h-0.5 w-3.5 bg-[#c65b56]" /> Falta EPP</span>
        </div>
        )}
      </div>
    </section>
  );
}