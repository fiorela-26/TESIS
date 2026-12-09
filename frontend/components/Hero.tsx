"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import LoginForm from "@/components/LoginForm";

/* Paleta: la del panel de administración + verde/rojo solo para estados */
const CARBON = "#252f3a";
const FONDO = "#161d25";
const NARANJA = "#c97b32";
const NARANJA_OSC = "#b06a2a";
const OK = "#84CC16";
const ALERTA = "#EF4444";

const VIDRIO = "rounded-xl border border-white/10 bg-[#161d25]/65 backdrop-blur-md";

/* ───────────── Logo ───────────── */

function Logo({ small = false }: { small?: boolean }) {
    const caja = small ? "h-7 w-7 rounded-md" : "h-9 w-9 rounded-lg";
    const icono = small ? "h-4 w-4" : "h-5 w-5";
    return (
        <span className="flex items-center gap-2.5">
            <span className={`flex items-center justify-center text-white ${caja}`} style={{ background: NARANJA }}>
                <svg className={icono} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2.5}
                        d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                    />
                </svg>
            </span>
            <span className={`font-bold tracking-tight ${small ? "text-sm" : "text-xl"}`}>
                SystemSafety <span className="font-light opacity-70">AI</span>
            </span>
        </span>
    );
}

/* ───────────── Contenido ───────────── */

const PUNTOS = ["Casco y chaleco", "Alerta con buzzer", "Foto de evidencia"];

const PASOS = [
    {
        titulo: "Detección en vivo",
        texto: "El modelo YOLO revisa cada acceso y reconoce en segundos si falta el casco o el chaleco.",
        icono: (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
        ),
    },
    {
        titulo: "Alerta inmediata",
        texto: "Una infracción activa el buzzer del ESP32 y queda registrada en el panel con su foto.",
        icono: (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        ),
    },
    {
        titulo: "Papeletas digitales",
        texto: "El trabajador solicita su salida y el supervisor la aprueba desde el panel.",
        icono: (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        ),
    },
];

/* ───────────── Marco de visor de cámara ───────────── */

function VisorEsquinas() {
    const c = "absolute h-6 w-6 border-white/45";
    return (
        <div aria-hidden className="pointer-events-none absolute inset-5 hidden sm:block">
            <span className={`${c} left-0 top-0 border-l-2 border-t-2`} />
            <span className={`${c} right-0 top-0 border-r-2 border-t-2`} />
            <span className={`${c} bottom-0 left-0 border-b-2 border-l-2`} />
            <span className={`${c} bottom-0 right-0 border-b-2 border-r-2`} />
        </div>
    );
}

/* ───────────── Tarjetas flotantes (ciclo de 10 s) ───────────── */

function TarjetasDeteccion() {
    return (
        <div className="flex w-full flex-col gap-3 lg:items-end">
            {/* Estado de la cámara */}
            <div className={`ss-entrada ${VIDRIO} w-full p-4 lg:w-[390px]`}>
                <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-gray-300">Cámara 1 · Acceso principal</span>
                    <span className="relative inline-flex h-5 items-center font-semibold">
                        <span className="ss-estado-a absolute right-0 flex items-center gap-1.5 whitespace-nowrap text-emerald-300">
                            <span className="h-2 w-2 rounded-full bg-emerald-400" />
                            Analizando
                        </span>
                        <span className="ss-estado-b absolute right-0 flex items-center gap-1.5 whitespace-nowrap opacity-0" style={{ color: "#fca5a5" }}>
                            <span className="h-2 w-2 rounded-full" style={{ background: ALERTA }} />
                            Infracción detectada
                        </span>
                        <span className="invisible whitespace-nowrap">Infracción detectada</span>
                    </span>
                </div>
            </div>

            {/* Evento correcto */}
            <div className={`ss-entrada ${VIDRIO} flex w-full items-center justify-between px-4 py-3.5 text-[13px] lg:mr-8 lg:w-[390px]`} style={{ animationDelay: "0.12s" }}>
                <span className="flex items-center gap-2.5 text-gray-100">
                    <span className="h-2 w-2 rounded-full" style={{ background: OK }} />
                    Casco y chaleco correctos
                </span>
                <span className="text-xs text-gray-400">hace 4 s</span>
            </div>

            {/* Alerta */}
            <div
                role="status"
                className="ss-alerta flex w-full items-start gap-3 rounded-xl p-4 opacity-0 lg:mr-16 lg:w-[390px]"
                style={{ background: ALERTA, boxShadow: "0 14px 50px -10px rgba(239,68,68,0.65)" }}
            >
                <svg className="mt-0.5 h-5 w-5 shrink-0 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <div className="text-white">
                    <p className="text-sm font-semibold leading-tight">Trabajador sin chaleco</p>
                    <p className="mt-1 text-xs leading-snug text-white/90">Alerta enviada al panel, buzzer activado y evidencia guardada.</p>
                </div>
            </div>
        </div>
    );
}

/* ───────────── Página ───────────── */

export default function Hero() {
    const [abierto, setAbierto] = useState(false);
    const [hora, setHora] = useState("");

    useEffect(() => {
        const alTeclear = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);
        window.addEventListener("keydown", alTeclear);
        return () => window.removeEventListener("keydown", alTeclear);
    }, []);

    useEffect(() => {
        document.body.style.overflow = abierto ? "hidden" : "";
        return () => {
            document.body.style.overflow = "";
        };
    }, [abierto]);

    useEffect(() => {
        const pintar = () => setHora(new Date().toLocaleTimeString("es-PE", { hour12: false }));
        pintar();
        const id = setInterval(pintar, 1000);
        return () => clearInterval(id);
    }, []);

    return (
        <div className="min-h-screen font-sans text-white" style={{ background: FONDO }}>
            <style>{`
        @keyframes ss-entrada {
          from { opacity: 0; transform: translateY(18px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .ss-entrada { animation: ss-entrada 0.8s ease-out both; }
        .ss-texto-1 { animation: ss-entrada 0.8s ease-out both; }
        .ss-texto-2 { animation: ss-entrada 0.8s ease-out 0.1s both; }
        .ss-texto-3 { animation: ss-entrada 0.8s ease-out 0.2s both; }
        .ss-texto-4 { animation: ss-entrada 0.8s ease-out 0.3s both; }

        /* Ciclo de 10 s: escaneo 0-3.4 s · alerta 4.6-9 s · reinicio */
        @keyframes ss-escaneo {
          0%        { top: 3%;  opacity: 0; }
          3%        { opacity: 1; }
          32%       { top: 97%; opacity: 1; }
          36%, 100% { top: 97%; opacity: 0; }
        }
        .ss-escaneo { animation: ss-escaneo 10s linear infinite; }

        @keyframes ss-alerta {
          0%, 44%   { opacity: 0; transform: translateX(26px); }
          50%, 90%  { opacity: 1; transform: translateX(0); }
          96%, 100% { opacity: 0; transform: translateX(26px); }
        }
        .ss-alerta { animation: ss-alerta 10s ease-out infinite; }

        @keyframes ss-vineta {
          0%, 44%   { opacity: 0; }
          50%, 90%  { opacity: 1; }
          96%, 100% { opacity: 0; }
        }
        .ss-vineta { animation: ss-vineta 10s ease-in-out infinite; }

        @keyframes ss-estado-a { 0%, 44% { opacity: 1; } 48%, 92% { opacity: 0; } 96%, 100% { opacity: 1; } }
        @keyframes ss-estado-b { 0%, 44% { opacity: 0; } 48%, 92% { opacity: 1; } 96%, 100% { opacity: 0; } }
        .ss-estado-a { animation: ss-estado-a 10s linear infinite; }
        .ss-estado-b { animation: ss-estado-b 10s linear infinite; }

        @media (prefers-reduced-motion: reduce) {
          .ss-entrada, .ss-texto-1, .ss-texto-2, .ss-texto-3, .ss-texto-4 { animation: none; }
          .ss-escaneo, .ss-estado-a { animation: none; opacity: 0; }
          .ss-alerta, .ss-estado-b, .ss-vineta { animation: none; opacity: 1; transform: none; }
        }
      `}</style>

            {/* Encabezado: mismo carbón que el menú del panel */}
            <header className="sticky top-0 z-30 border-b border-white/10" style={{ background: CARBON }}>
                <div className="mx-auto flex max-w-[1400px] items-center justify-between px-6 py-3.5 md:px-12">
                    <Logo />
                    <nav className="flex items-center gap-6 text-sm">
                        <a href="#como-funciona" className="hidden font-medium text-gray-300 transition-colors hover:text-white sm:block">
                            Cómo funciona
                        </a>
                        <Button
                            onClick={() => setAbierto(true)}
                            variant="outline"
                            className="border-white/25 bg-transparent px-5 font-semibold text-white hover:bg-white/10 hover:text-white"
                        >
                            Iniciar sesión
                        </Button>
                    </nav>
                </div>
            </header>

            {/* Hero a pantalla completa */}
            <section className="relative isolate flex min-h-[calc(100vh-65px)] flex-col overflow-hidden">
                {/* Capa 1: video */}
                <video
                    className="absolute inset-0 -z-30 h-full w-full object-cover"
                    autoPlay
                    muted
                    loop
                    playsInline
                    preload="auto"
                    aria-hidden
                >
                    <source src="/videos/video2.mp4" type="video/mp4" />
                </video>

                {/* Capa 2: degradados. Oscuro a la izquierda (texto) y abierto a la derecha (video visible) */}
                <div
                    aria-hidden
                    className="absolute inset-0 -z-20"
                    style={{
                        background:
                            "linear-gradient(90deg, rgba(22,29,37,0.95) 0%, rgba(22,29,37,0.82) 34%, rgba(22,29,37,0.38) 68%, rgba(22,29,37,0.3) 100%), linear-gradient(0deg, rgba(22,29,37,1) 0%, rgba(22,29,37,0) 38%)",
                    }}
                />

                {/* Capa 3: borde rojo que pulsa cuando hay infracción */}
                <div
                    aria-hidden
                    className="ss-vineta pointer-events-none absolute inset-0 -z-10 opacity-0"
                    style={{
                        background: "radial-gradient(ellipse at 78% 45%, transparent 35%, rgba(239,68,68,0.28) 100%)",
                    }}
                />

                {/* Línea de escaneo sobre la mitad derecha */}
                <div
                    aria-hidden
                    className="pointer-events-none absolute inset-y-0 right-0 -z-10 w-[62%] overflow-hidden"
                    style={{
                        maskImage: "linear-gradient(90deg, transparent, black 35%)",
                        WebkitMaskImage: "linear-gradient(90deg, transparent, black 35%)",
                    }}
                >
                    <div
                        className="ss-escaneo absolute inset-x-0 h-px opacity-0"
                        style={{ background: OK, boxShadow: `0 0 16px 3px ${OK}88, 0 -26px 50px 8px ${OK}1f` }}
                    />
                </div>

                <VisorEsquinas />

                <div className="absolute right-10 top-4 hidden items-center gap-3 rounded bg-black/45 px-2.5 py-1 font-mono text-[11px] text-white/90 backdrop-blur sm:flex">
                    <span className="flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full" style={{ background: ALERTA }} />
                        REC
                    </span>
                    <span>CAM-01</span>
                    <span className="min-w-[5ch]">{hora}</span>
                </div>

                {/* Contenido */}
                <div className="relative mx-auto grid w-full max-w-[1400px] flex-1 items-center gap-12 px-6 py-14 md:px-12 lg:grid-cols-[1.1fr_0.9fr] lg:py-10">
                    <div>
                        <h1 className="ss-texto-1 max-w-2xl text-5xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
                            Cada acceso a la obra, verificado en tiempo real
                        </h1>

                        <p className="ss-texto-2 mt-6 max-w-lg text-lg leading-relaxed text-gray-300">
                            Una cámara en la entrada detecta casco y chaleco con visión artificial. Si falta alguno, se
                            avisa al instante y el evento queda registrado con su foto.
                        </p>

                        <div className="ss-texto-3 mt-9 flex flex-wrap gap-3">
                            <Button
                                onClick={() => setAbierto(true)}
                                className="h-12 px-8 text-base font-semibold text-white shadow-lg"
                                style={{ background: NARANJA }}
                                onMouseEnter={(e) => (e.currentTarget.style.background = NARANJA_OSC)}
                                onMouseLeave={(e) => (e.currentTarget.style.background = NARANJA)}
                            >
                                Ingresar al panel
                            </Button>
                            <a
                                href="#como-funciona"
                                className="inline-flex h-12 items-center rounded-md border border-white/30 bg-white/5 px-7 text-base font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/15"
                            >
                                Ver cómo funciona
                            </a>
                        </div>

                        <ul className="ss-texto-4 mt-9 flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-300">
                            {PUNTOS.map((p) => (
                                <li key={p} className="flex items-center gap-2">
                                    <svg className="h-4 w-4" style={{ color: NARANJA }} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                                    </svg>
                                    {p}
                                </li>
                            ))}
                        </ul>
                    </div>

                    <TarjetasDeteccion />
                </div>

                {/* Barra de pasos, integrada al hero */}
                <div id="como-funciona" className="relative scroll-mt-20 border-t border-white/10 bg-[#161d25]/75 backdrop-blur-md">
                    <ol className="mx-auto grid max-w-[1400px] divide-white/10 md:grid-cols-3 md:divide-x">
                        {PASOS.map((p, i) => (
                            <li key={p.titulo} className="flex items-start gap-4 px-6 py-6 md:px-10">
                                <span
                                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border"
                                    style={{ borderColor: `${NARANJA}66`, background: `${NARANJA}1f`, color: NARANJA }}
                                >
                                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
                                        {p.icono}
                                    </svg>
                                </span>
                                <div>
                                    <h3 className="text-base font-semibold">
                                        <span className="mr-2 text-sm font-medium" style={{ color: NARANJA }}>
                                            {i + 1}
                                        </span>
                                        {p.titulo}
                                    </h3>
                                    <p className="mt-1 max-w-sm text-sm leading-relaxed text-gray-400">{p.texto}</p>
                                </div>
                            </li>
                        ))}
                    </ol>
                </div>
            </section>

            <footer className="border-t border-white/10 px-6 py-6 text-sm text-gray-400 md:px-12">
                <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3">
                    <span className="text-white">
                        <Logo small />
                    </span>
                    <span>Acceso exclusivo para personal autorizado.</span>
                </div>
            </footer>

            {/* Login: panel superpuesto, no empuja el contenido */}
            <div
                className={`fixed inset-0 z-50 ${abierto ? "" : "pointer-events-none"}`}
                aria-hidden={!abierto}
                inert={!abierto}
            >
                <div
                    onClick={() => setAbierto(false)}
                    className={`absolute inset-0 bg-[#10171e]/60 backdrop-blur-sm transition-opacity duration-300 ${
                        abierto ? "opacity-100" : "opacity-0"
                    }`}
                />
                <aside
                    role="dialog"
                    aria-modal="true"
                    aria-label="Iniciar sesión"
                    className={`absolute inset-y-0 right-0 flex w-full max-w-[440px] flex-col justify-center overflow-y-auto p-8 shadow-2xl transition-transform duration-300 ease-out sm:p-10 ${
                        abierto ? "translate-x-0" : "translate-x-full"
                    }`}
                    style={{ background: CARBON }}
                >
                    <button
                        type="button"
                        onClick={() => setAbierto(false)}
                        aria-label="Cerrar"
                        className="absolute right-4 top-4 rounded-md px-2.5 py-1 text-2xl leading-none text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
                    >
                        ×
                    </button>

                    <span className="mb-10 text-white">
                        <Logo small />
                    </span>

                    <h2 className="text-3xl font-bold tracking-tight text-white">Iniciar sesión</h2>
                    <p className="mb-8 mt-2 text-sm text-gray-400">Ingresa con tu cuenta para acceder al panel de control.</p>

                    <LoginForm />
                </aside>
            </div>
        </div>
    );
}