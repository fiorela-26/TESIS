"use client";

import { useEffect, useRef, useState } from "react";
import { api, leerSesion } from "@/lib/api";

interface Mensaje {
  emisor: "COVI" | "USUARIO";
  texto: string;
}

interface Props {
  /** Sube la burbuja para no tapar la barra inferior del trabajador */
  elevado?: boolean;
}

export default function ChatBubble({ elevado = false }: Props) {
  // Todos los hooks se llaman siempre; la sesión se lee en el navegador, no durante el render
  const [listo, setListo] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [cargando, setCargando] = useState(false);
  const [ojosCerrados, setOjosCerrados] = useState(false);
  const [historial, setHistorial] = useState<Mensaje[]>([
    { emisor: "COVI", texto: "¡Hola! Soy Covi, tu búho guardián. ¿En qué te ayudo hoy?" },
  ]);
  const fin = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setListo(!!leerSesion());
  }, []);

  // Permite abrir a Covi desde cualquier pantalla: window.dispatchEvent(new Event("covi:abrir"))
  useEffect(() => {
    const abrir = () => setAbierto(true);
    window.addEventListener("covi:abrir", abrir);
    return () => window.removeEventListener("covi:abrir", abrir);
  }, []);

  useEffect(() => {
    if (abierto) return;
    let cierre: ReturnType<typeof setTimeout>;
    const id = setInterval(() => {
      setOjosCerrados(true);
      cierre = setTimeout(() => setOjosCerrados(false), 200);
    }, 4500);
    return () => {
      clearInterval(id);
      clearTimeout(cierre);
    };
  }, [abierto]);

  useEffect(() => {
    fin.current?.scrollIntoView({ behavior: "smooth" });
  }, [historial, cargando, abierto]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const texto = mensaje.trim();
    if (!texto || cargando) return;

    const nuevo: Mensaje[] = [...historial, { emisor: "USUARIO", texto }];
    setHistorial(nuevo);
    setMensaje("");
    setCargando(true);
    try {
      const res = await api<{ respuesta: string }>("/agente/preguntar", {
        method: "POST",
        body: JSON.stringify({ mensaje: texto }),
      });
      setHistorial([...nuevo, { emisor: "COVI", texto: res.respuesta }]);
    } catch {
      setHistorial([...nuevo, { emisor: "COVI", texto: "Ups, tuve un problema al pensar. ¿Puedes repetirme la pregunta?" }]);
    } finally {
      setCargando(false);
    }
  }

  if (!listo) return null;

  const abajo = elevado ? "bottom-[calc(4.5rem+env(safe-area-inset-bottom))]" : "bottom-4 md:bottom-6";

  return (
    <>
      {abierto && (
        <div
          className={`fixed inset-x-3 ${elevado ? "bottom-[calc(8rem+env(safe-area-inset-bottom))]" : "bottom-24"} z-50 flex max-h-[70vh] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl sm:inset-x-auto sm:right-6 sm:w-96`}
          role="dialog"
          aria-label="Chat con Covi"
        >
          <div className="flex items-center justify-between bg-[#252f3a] p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border-2 border-[#c97b32] bg-white">
                <img src="/coviAgente.png" alt="Covi" className="h-full w-full object-contain" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Covi</h3>
                <p className="text-[10px] text-gray-300">Tu búho guardián</p>
              </div>
            </div>
            <button onClick={() => setAbierto(false)} aria-label="Cerrar chat" className="p-2 text-gray-400 hover:text-white">
              ✕
            </button>
          </div>

          <div className="flex min-h-[14rem] flex-1 flex-col gap-3 overflow-y-auto bg-[#f4f5f6] p-4">
            {historial.map((m, i) => (
              <div key={i} className={`flex ${m.emisor === "USUARIO" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-xl p-3 text-sm ${
                    m.emisor === "USUARIO"
                      ? "rounded-br-none bg-[#c97b32] text-white"
                      : "rounded-bl-none border border-gray-200 bg-white text-gray-800 shadow-sm"
                  }`}
                >
                  {m.texto}
                </div>
              </div>
            ))}
            {cargando && (
              <div className="flex justify-start">
                <div className="rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-500">Covi está observando…</div>
              </div>
            )}
            <div ref={fin} />
          </div>

          <form onSubmit={enviar} className="flex gap-2 border-t border-gray-100 bg-white p-3">
            <input
              type="text"
              value={mensaje}
              onChange={(e) => setMensaje(e.target.value)}
              placeholder="Escribe tu duda aquí…"
              className="h-11 flex-1 rounded-lg border border-gray-200 bg-gray-50 px-3 text-base focus:border-[#c97b32] focus:outline-none sm:text-sm"
            />
            <button type="submit" disabled={cargando || !mensaje.trim()} className="h-11 rounded-lg bg-[#252f3a] px-4 text-sm font-semibold text-white hover:bg-[#34414c] disabled:opacity-50">
              Enviar
            </button>
          </form>
        </div>
      )}

      <button
        onClick={() => setAbierto(!abierto)}
        aria-label={abierto ? "Cerrar Covi" : "Abrir Covi"}
        className={`fixed right-3 ${abajo} z-50 flex h-20 w-20 items-center justify-center transition-transform hover:scale-110 sm:right-6 ${abierto ? "" : "animate-float"}`}
      >
        {abierto ? (
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#252f3a] shadow-lg">
            <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
        ) : (
          <img src={ojosCerrados ? "/coviOjosCerrados.png" : "/coviAgente.png"} alt="" className="h-full w-full object-contain drop-shadow-2xl" />
        )}
      </button>
    </>
  );
}
