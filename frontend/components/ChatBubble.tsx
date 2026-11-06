"use client";

import { useState, useEffect } from "react";
import { api, leerSesion } from "@/lib/api"; // Unifiqué los imports

interface Mensaje {
    emisor: "COVI" | "USUARIO";
    texto: string;
}

export default function ChatBubble() {
    // 1. Verificamos el rol antes de renderizar
    const sesion = leerSesion();
    
    // Si es trabajador, retornamos null (no se muestra Covi)
    if (sesion?.usuario.rol === "TRABAJADOR") {
        return null;
    }

    // 2. Estados (si pasó la validación de rol)
    const [abierto, setAbierto] = useState(false);
    const [mensaje, setMensaje] = useState("");
    const [cargando, setCargando] = useState(false);
    const [ojosCerrados, setOjosCerrados] = useState(false);

    const [historial, setHistorial] = useState<Mensaje[]>([
        { emisor: "COVI", texto: "¡Hola! Soy Covi, tu búho guardián. ¿Qué tarea vas a realizar hoy?" }
    ]);

    // Efecto para el parpadeo
    useEffect(() => {
        const parpadear = () => {
            setOjosCerrados(true);
            setTimeout(() => setOjosCerrados(false), 200);
        };

        const interval = setInterval(() => {
            if (!abierto) parpadear();
        }, Math.random() * 3000 + 3000);

        return () => clearInterval(interval);
    }, [abierto]);

    const enviar = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!mensaje.trim()) return;

        const nuevoHistorial: Mensaje[] = [...historial, { emisor: "USUARIO", texto: mensaje }];
        setHistorial(nuevoHistorial);
        setMensaje("");
        setCargando(true);

        try {
            const res = await api<{ respuesta: string }>("/agente/preguntar", {
                method: "POST",
                body: JSON.stringify({ mensaje }),
            });
            setHistorial([...nuevoHistorial, { emisor: "COVI", texto: res.respuesta }]);
        } catch (error) {
            setHistorial([...nuevoHistorial, { emisor: "COVI", texto: "Ups, tuve un problema al pensar. ¿Puedes repetirme la pregunta?" }]);
        } finally {
            setCargando(false);
        }
    };

    return (
        <>
            {/* VENTANA DE CHAT */}
            {abierto && (
                <div className="fixed bottom-24 right-6 w-80 md:w-96 bg-white rounded-2xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden z-50 animate-in slide-in-from-bottom-5">
                    <div className="bg-[#252f3a] p-4 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-full bg-white flex items-center justify-center overflow-hidden border-2 border-[#c97b32]">
                                <img src="/coviAgente.png" alt="Covi" className="h-full w-full object-contain" />
                            </div>
                            <div>
                                <h3 className="text-white font-bold text-sm">Covi</h3>
                                <p className="text-[10px] text-gray-300">Tu búho guardián</p>
                            </div>
                        </div>
                        <button onClick={() => setAbierto(false)} className="text-gray-400 hover:text-white">✕</button>
                    </div>

                    <div className="flex-1 h-80 p-4 bg-[#f4f5f6] overflow-y-auto flex flex-col gap-3">
                        {historial.map((msg, i) => (
                            <div key={i} className={`flex ${msg.emisor === "USUARIO" ? "justify-end" : "justify-start"}`}>
                                <div className={`max-w-[85%] p-3 rounded-xl text-sm ${msg.emisor === "USUARIO"
                                    ? "bg-[#c97b32] text-white rounded-br-none"
                                    : "bg-white text-gray-800 border border-gray-200 rounded-bl-none shadow-sm"
                                    }`}>
                                    {msg.texto}
                                </div>
                            </div>
                        ))}
                        {cargando && (
                            <div className="flex justify-start">
                                <div className="bg-white p-3 rounded-xl border border-gray-200 text-gray-500 text-sm">
                                    Covi está observando...
                                </div>
                            </div>
                        )}
                    </div>

                    <form onSubmit={enviar} className="p-3 bg-white border-t border-gray-100 flex gap-2">
                        <input
                            type="text" value={mensaje} onChange={(e) => setMensaje(e.target.value)}
                            placeholder="Escribe tu duda aquí..."
                            className="flex-1 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#c97b32]"
                        />
                        <button type="submit" disabled={cargando} className="bg-[#252f3a] text-white px-4 rounded-lg text-sm font-semibold hover:bg-[#34414c] disabled:opacity-50">
                            Enviar
                        </button>
                    </form>
                </div>
            )}

            {/* BURBUJA FLOTANTE (CON ANIMACIÓN Y PARPADEO) */}
            <button
                onClick={() => setAbierto(!abierto)}
                className="fixed bottom-6 right-6 h-24 w-24 flex items-center justify-center z-50 hover:scale-110 transition-transform animate-float"
            >
                {abierto ? (
                    <div className="h-16 w-16 bg-[#252f3a] rounded-full shadow-lg flex items-center justify-center">
                        <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                    </div>
                ) : (
                    <img
                        src={ojosCerrados ? "/coviOjosCerrados.png" : "/coviAgente.png"}
                        alt="Covi"
                        className="h-full w-full object-contain drop-shadow-2xl"
                    />
                )}
            </button>
        </>
    );
}