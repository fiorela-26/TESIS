"use client";

import { useEffect, useState } from 'react';

export default function LiveMonitor() {
  const [estado, setEstado] = useState<any>(null);
  const detectorUrl = 'http://localhost:8001';

  useEffect(() => {
    const fetchEstado = async () => {
      try {
        const res = await fetch(`${detectorUrl}/estado`);
        if (res.ok) {
          const data = await res.json();
          setEstado(data);
        }
      } catch (error) {
        setEstado({ conectado: false });
      }
    };

    fetchEstado();
    const interval = setInterval(fetchEstado, 2000);
    return () => clearInterval(interval);
  }, []);

  return (
    <section className="bg-[#202a33] border border-[#34414c] rounded-lg overflow-hidden flex flex-col">
      {/* Topbar */}
      <div className="flex items-center justify-between border-b border-[#34414c] px-4 py-3 text-white">
        <div className="flex items-center gap-3">
          <span className="bg-[#34414b] text-[#c5cdd3] text-[10px] font-bold px-2 py-1 rounded tracking-widest">
            CAM-01
          </span>
          <strong className="text-[12px] font-semibold">Acceso Principal · SystemSafety AI</strong>
        </div>
        <div className="flex items-center gap-2 text-[#9ca8b2] text-[10px]">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          {new Date().toLocaleTimeString('es-PE')}
        </div>
      </div>

      {/* Visor */}
      <div className="relative w-full aspect-video bg-[#0d1216] overflow-hidden">
        <img 
          src={`${detectorUrl}/video`} 
          alt="Stream YOLO" 
          className="w-full h-full object-cover"
        />

        {/* HUD Táctico */}
        <div className="absolute inset-0 shadow-[inset_0_0_80px_18px_rgba(7,12,16,0.62)] pointer-events-none" />
        <div className="absolute top-4 left-4 w-6 h-6 border-t border-l border-white/40 pointer-events-none" />
        <div className="absolute top-4 right-4 w-6 h-6 border-t border-r border-white/40 pointer-events-none" />
        <div className="absolute bottom-4 left-4 w-6 h-6 border-b border-l border-white/40 pointer-events-none" />
        <div className="absolute bottom-4 right-4 w-6 h-6 border-b border-r border-white/40 pointer-events-none" />
        
        <div className="absolute bottom-6 left-6 right-6 flex justify-between text-[#d8dee2] text-[9px] tracking-widest font-bold">
          <span className="flex items-center gap-2">
            <span className={`w-1.5 h-1.5 rounded-full ${estado?.conectado ? 'bg-[#c97b32] animate-pulse' : 'bg-red-500'}`}></span> 
            {estado?.conectado ? 'ANÁLISIS EN VIVO' : 'SIN SEÑAL'}
          </span>
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-[#34414c] px-4 py-3 text-[#aab4bc] text-[10px]">
        <div className="flex items-center gap-2">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
          Vista de detección
        </div>
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1"><span className="w-3.5 h-0.5 bg-[#648675]"></span> EPP detectado</span>
          <span className="flex items-center gap-1"><span className="w-3.5 h-0.5 bg-[#c65b56]"></span> Observación</span>
        </div>
      </div>
    </section>
  );
}