"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, leerSesion } from "@/lib/api";
import { etiquetaEpp } from "@/lib/epp";
import MiniMapa from "@/components/MiniMapa";

// Paleta de colores original de SystemSafety
const NARANJA = "#c97b32";
const CARBON = "#252f3a";
const VERDE = "#648675";
const ROJO = "#c65b56";

type Estado = "PENDIENTE" | "APROBADA" | "RECHAZADA" | "EN_CAMPO" | "FINALIZADA";

interface Papeleta {
  id: number;
  tarea: string;
  destino: string;
  estado: Estado;
  horaEstimadaRetorno: string;
  fechaSalida?: string | null;
  latitud?: number | null;
  longitud?: number | null;
  asignadaPor?: { nombre: string } | null;
  actividad?: { id: number; nombre: string; requisitos: { nombreEpp: string; esRequerido: boolean }[] } | null;
}
interface Charla {
  id: number;
  tema: string;
  contenido: string;
  fecha: string;
  confirmadaPorMi: boolean;
}

const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" });
const esHoy = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

export default function MiDiaPage() {
  const [nombre, setNombre] = useState("");
  const [papeletas, setPapeletas] = useState<Papeleta[]>([]);
  const [charla, setCharla] = useState<Charla | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [leyendo, setLeyendo] = useState(false);

  useEffect(() => setNombre(leerSesion()?.usuario.nombre.split(" ")[0] ?? ""), []);

  const cargar = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([api<Papeleta[]>("/papeletas"), api<Charla[]>("/charlas")]);
      setPapeletas(p);
      setCharla(c.find((x) => esHoy(x.fecha)) ?? null);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar tu día");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
    const id = setInterval(cargar, 30000);
    return () => clearInterval(id);
  }, [cargar]);

  const activa =
    papeletas.find((p) => p.estado === "EN_CAMPO") ??
    [...papeletas.filter((p) => p.estado === "APROBADA")].sort(
      (a, b) => new Date(a.horaEstimadaRetorno).getTime() - new Date(b.horaEstimadaRetorno).getTime(),
    )[0];
  
  const pendientes = papeletas.filter((p) => p.estado === "PENDIENTE").length;
  const deHoy = papeletas.filter((p) => esHoy(p.horaEstimadaRetorno) && p.id !== activa?.id);
  const epp = activa?.actividad?.requisitos.filter((r) => r.esRequerido) ?? [];
  const retrasada = activa?.estado === "EN_CAMPO" && new Date(activa.horaEstimadaRetorno).getTime() < Date.now();

  async function mover(accion: "salida" | "retorno") {
    if (!activa) return;
    setOcupado(true);
    try {
      await api(`/papeletas/${activa.id}/${accion}`, { method: "PATCH" });
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo registrar");
    } finally {
      setOcupado(false);
    }
  }

  async function confirmarCharla() {
    if (!charla) return;
    setOcupado(true);
    try {
      await api(`/charlas/${charla.id}/confirmar`, { method: "POST" });
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo confirmar");
    } finally {
      setOcupado(false);
    }
  }

  const saludo = new Date().getHours() < 12 ? "Buenos días" : new Date().getHours() < 19 ? "Buenas tardes" : "Buenas noches";

  return (
    <div className="mx-auto max-w-5xl p-6 lg:p-8 space-y-5 bg-[#f4f5f6] min-h-screen font-sans">
      
      {/* 1. Encabezado sutil (alineado a la izquierda) */}
      <div className="flex items-center gap-3 mb-2">
        <div className="h-10 w-10 rounded-full flex items-center justify-center text-sm font-bold text-white shadow-sm" style={{ background: CARBON }}>
          {nombre ? nombre.charAt(0).toUpperCase() : "T"}
        </div>
        <div>
          <p className="text-[10px] font-bold tracking-widest text-gray-500 uppercase">Mi Día</p>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">
            {saludo}, {nombre || "Trabajador"}
          </h1>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center gap-2">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          {error}
        </div>
      )}

      {/* 2. Charla del día */}
      {charla && (
        <section className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 border-l-4" style={{ borderColor: NARANJA }}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold tracking-widest uppercase" style={{ color: NARANJA }}>
                  Charla de seguridad de hoy
                </p>
                <h2 className="mt-1 text-lg font-bold text-gray-900">{charla.tema}</h2>
              </div>
              {charla.confirmadaPorMi && (
                <span className="shrink-0 rounded-full px-3 py-1 text-xs font-bold shadow-sm" style={{ background: "#edf3f0", color: "#496e5d" }}>
                  ✓ Confirmada
                </span>
              )}
            </div>
            {leyendo && (
              <div className="mt-4 p-3 bg-gray-50 rounded-lg border border-gray-100">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-700">{charla.contenido}</p>
              </div>
            )}
            <div className="mt-4 flex gap-3">
              <button onClick={() => setLeyendo(!leyendo)} className="h-10 flex-1 rounded-md border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors">
                {leyendo ? "Ocultar charla" : "Leer charla"}
              </button>
              {!charla.confirmadaPorMi && (
                <button onClick={confirmarCharla} disabled={ocupado} className="h-10 flex-1 rounded-md text-sm font-semibold text-white disabled:opacity-50 hover:brightness-95 transition-all shadow-sm" style={{ background: VERDE }}>
                  {ocupado ? "Guardando..." : "Ya la leí"}
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 3. Tarea Activa o Estado Vacío */}
      {cargando ? (
        <div className="h-48 animate-pulse rounded-xl bg-gray-200" />
      ) : activa ? (
        <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-md transition-all">
          <div className="p-5 text-white" style={{ background: CARBON }}>
            <p className="text-[10px] font-bold tracking-widest" style={{ color: NARANJA }}>
              {activa.estado === "EN_CAMPO" ? "EN CAMPO AHORA" : "TU PRÓXIMA TAREA"}
            </p>
            <h2 className="mt-1 text-2xl font-bold leading-tight">{activa.tarea}</h2>
            {activa.actividad && <p className="mt-1 text-sm text-gray-300 font-medium">{activa.actividad.nombre}</p>}
          </div>
          <div className="p-5 space-y-5">
            <dl className="grid grid-cols-2 gap-4 text-sm bg-gray-50 p-3 rounded-lg border border-gray-100">
              <div>
                <dt className="text-[10px] font-bold tracking-widest text-gray-500 uppercase">Lugar</dt>
                <dd className="mt-1 font-medium text-gray-900">{activa.destino}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold tracking-widest text-gray-500 uppercase">Terminar a las</dt>
                <dd className={`mt-1 font-bold ${retrasada ? "text-[#c65b56]" : "text-gray-900"}`}>
                  {hora(activa.horaEstimadaRetorno)} {retrasada && "· retrasada"}
                </dd>
              </div>
            </dl>

            {activa.latitud != null && activa.longitud != null && (
              <div className="overflow-hidden rounded-lg border border-gray-200">
                <MiniMapa latitud={activa.latitud} longitud={activa.longitud} titulo={activa.destino} />
              </div>
            )}

            {epp.length > 0 && (
              <div className="rounded-lg border p-4" style={{ backgroundColor: "#fbf3e0", borderColor: "#e8d6a5" }}>
                <p className="text-[10px] font-bold tracking-widest uppercase" style={{ color: "#8a6a1f" }}>EPP Obligatorio</p>
                <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {epp.map((r) => (
                    <li key={r.nombreEpp} className="flex items-center gap-2 text-sm font-medium text-gray-800 bg-white/60 p-2 rounded-md">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] text-white" style={{ background: VERDE }}>✓</span>
                      {etiquetaEpp(r.nombreEpp)}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <button 
              onClick={() => mover(activa.estado === "APROBADA" ? "salida" : "retorno")} 
              disabled={ocupado} 
              className="h-12 w-full rounded-lg text-base font-bold text-white disabled:opacity-50 transition-all hover:brightness-95 shadow-sm" 
              style={{ background: activa.estado === "APROBADA" ? NARANJA : CARBON }}
            >
              {ocupado ? "Guardando..." : activa.estado === "APROBADA" ? "Registrar Salida" : "Registrar Retorno"}
            </button>
          </div>
        </section>
      ) : (
        /* Estado vacío más sutil, similar a tus otras tarjetas */
        <section className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
          <div className="h-1 w-full" style={{ background: CARBON }} />
          <div className="p-8 text-center flex flex-col items-center justify-center">
            <div className="h-14 w-14 rounded-full flex items-center justify-center bg-gray-50 mb-3 border border-gray-100">
              <svg className="w-6 h-6 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
            </div>
            <h3 className="text-base font-bold text-gray-900">Todo al día por ahora</h3>
            <p className="mt-1 text-sm text-gray-500 max-w-sm mx-auto">
              {pendientes > 0 ? `Tienes ${pendientes} solicitud(es) esperando aprobación.` : "No tienes tareas asignadas en este momento. Puedes solicitar una salida."}
            </p>
          </div>
        </section>
      )}

      {/* 4. Acciones Rápidas (Botones horizontales más compactos) */}
      <div className="flex flex-col sm:flex-row gap-3">
        <Link href="/panel/reportes" className="flex-1 flex items-center justify-center gap-3 rounded-xl border border-gray-200 bg-white p-3 text-center shadow-sm hover:border-red-300 hover:shadow-md transition-all">
          <div className="p-2 rounded-full bg-red-50 text-red-600">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
          </div>
          <span className="text-sm font-bold text-gray-800">Reportar condición</span>
        </Link>

        <Link href="/panel/papeletas" className="flex-1 flex items-center justify-center gap-3 rounded-xl border border-gray-200 bg-white p-3 text-center shadow-sm hover:border-orange-300 hover:shadow-md transition-all">
          <div className="p-2 rounded-full bg-orange-50 text-orange-600">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
          </div>
          <span className="text-sm font-bold text-gray-800">Nueva papeleta</span>
        </Link>

        <button onClick={() => window.dispatchEvent(new Event("covi:abrir"))} className="flex-1 flex items-center justify-center gap-3 rounded-xl border border-gray-200 bg-white p-3 text-center shadow-sm hover:border-blue-300 hover:shadow-md transition-all">
          <div className="p-2 rounded-full bg-blue-50 text-blue-600">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" /></svg>
          </div>
          <span className="text-sm font-bold text-gray-800">Preguntar a Covi</span>
        </button>
      </div>

      {/* 5. Otras salidas */}
      {deHoy.length > 0 && (
        <section className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
          <p className="border-b border-gray-100 bg-gray-50/50 px-5 py-3 text-[10px] font-bold tracking-widest text-gray-500 uppercase">Otras salidas de hoy</p>
          <ul className="divide-y divide-gray-100">
            {deHoy.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-4 text-sm hover:bg-gray-50 transition-colors">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-gray-900 truncate">{p.tarea}</p>
                  <p className="text-xs text-gray-500 mt-0.5">Destino: {p.destino}</p>
                </div>
                <span className={`shrink-0 rounded-md px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                  p.estado === 'FINALIZADA' ? 'bg-green-50 text-green-700' : 
                  p.estado === 'EN_CAMPO' ? 'bg-orange-50 text-orange-700' : 
                  'bg-gray-100 text-gray-600'
                }`}>
                  {p.estado.replace("_", " ")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
} 