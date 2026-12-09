"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

const NARANJA = "#c97b32";
const CARBON = "#252f3a";
type Semaforo = "VERDE" | "AMBAR" | "ROJO";

interface ObraResumen {
  id: number;
  nombre: string;
  direccion?: string | null;
  semaforo: Semaforo;
  camaras: { total: number; enLinea: number };
  hoy: { conformes: number; infracciones: number };
  infraccionesPendientes: number;
  personalEnCampo: number;
  papeletasPendientes: number;
  retrasadas: number;
  reportesAbiertos: number;
  charlaHoy: { existe: boolean; confirmadas: number; total: number };
}
interface Resumen {
  generadoEn: string;
  totales: Record<string, number>;
  obras: ObraResumen[];
  actividad: { tipo: "INFRACCION" | "PAPELETA" | "REPORTE"; texto: string; obra: string; fecha: string }[];
}

const COLOR: Record<Semaforo, { c: string; t: string }> = {
  VERDE: { c: "#648675", t: "Todo en orden" },
  AMBAR: { c: NARANJA, t: "Requiere atención" },
  ROJO: { c: "#c65b56", t: "Atención urgente" },
};
const ICONO = { INFRACCION: "#c65b56", PAPELETA: CARBON, REPORTE: NARANJA };
const hace = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`;
};

export default function SeguimientoPage() {
  const [datos, setDatos] = useState<Resumen | null>(null);
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    try {
      setDatos(await api<Resumen>("/resumen"));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar el seguimiento");
    }
  }, []);

  useEffect(() => {
    cargar();
    const id = setInterval(cargar, 20000);
    return () => clearInterval(id);
  }, [cargar]);

  const t = datos?.totales;
  const kpis = t
    ? [
        { e: "CÁMARAS EN LÍNEA", v: `${t.camarasEnLinea}/${t.camaras}`, alerta: t.camaras > 0 && t.camarasEnLinea < t.camaras },
        { e: "PERSONAL EN CAMPO", v: String(t.personalEnCampo) },
        { e: "INFRACCIONES SIN ATENDER", v: String(t.infraccionesPendientes), alerta: t.infraccionesPendientes > 0 },
        { e: "CONDICIONES REPORTADAS", v: String(t.reportesAbiertos), alerta: t.reportesAbiertos > 0 },
      ]
    : [];

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-8">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold tracking-widest text-gray-500">GESTIÓN</p>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Seguimiento de obras</h1>
        </div>
        {datos && <p className="text-xs text-gray-500">Actualizado {hace(datos.generadoEn)}</p>}
      </div>

      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {!datos && !error && <div className="h-40 animate-pulse rounded-lg bg-gray-200" />}

      {datos && (
        <>
          <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm md:grid-cols-4">
            {kpis.map((k, i) => (
              <div key={k.e} className={`relative p-4 sm:p-5 ${i % 2 === 1 ? "border-l border-gray-200" : ""} ${i > 0 ? "md:border-l md:border-gray-200" : ""} ${i >= 2 ? "border-t border-gray-200 md:border-t-0" : ""}`}>
                {k.alerta && <div className="absolute inset-x-0 bottom-0 h-1" style={{ background: NARANJA }} />}
                <p className="text-[10px] font-bold tracking-widest" style={{ color: k.alerta ? NARANJA : "#6b7280" }}>{k.e}</p>
                <p className="mt-2 text-3xl font-bold text-gray-900">{k.v}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <section className="space-y-3 lg:col-span-2">
              {datos.obras.length === 0 && <p className="rounded-lg border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">No hay obras para mostrar.</p>}
              {datos.obras.map((o) => {
                const s = COLOR[o.semaforo];
                return (
                  <article key={o.id} className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm" style={{ borderLeft: `4px solid ${s.c}` }}>
                    <div className="flex items-start justify-between gap-3 p-4">
                      <div className="min-w-0">
                        <h2 className="truncate font-bold text-gray-900">{o.nombre}</h2>
                        {o.direccion && <p className="truncate text-xs text-gray-500">{o.direccion}</p>}
                      </div>
                      <span className="shrink-0 rounded-full px-3 py-1 text-xs font-semibold text-white" style={{ background: s.c }}>{s.t}</span>
                    </div>
                    <dl className="grid grid-cols-2 gap-px border-t border-gray-100 bg-gray-100 text-sm sm:grid-cols-3">
                      {[
                        { l: "Cámaras", v: `${o.camaras.enLinea}/${o.camaras.total} en línea`, m: o.camaras.total > 0 && o.camaras.enLinea < o.camaras.total },
                        { l: "En campo", v: `${o.personalEnCampo}${o.retrasadas ? ` (${o.retrasadas} retrasados)` : ""}`, m: o.retrasadas > 0 },
                        { l: "Papeletas por aprobar", v: String(o.papeletasPendientes), m: o.papeletasPendientes > 0 },
                        { l: "Infracciones sin atender", v: String(o.infraccionesPendientes), m: o.infraccionesPendientes > 0 },
                        { l: "Condiciones reportadas", v: String(o.reportesAbiertos), m: o.reportesAbiertos > 0 },
                        { l: "Charla de hoy", v: o.charlaHoy.existe ? `${o.charlaHoy.confirmadas}/${o.charlaHoy.total}` : "Sin publicar", m: !o.charlaHoy.existe },
                      ].map((x) => (
                        <div key={x.l} className="bg-white p-3">
                          <dt className="text-[10px] font-bold tracking-widest text-gray-500">{x.l.toUpperCase()}</dt>
                          <dd className="mt-1 font-semibold" style={{ color: x.m ? NARANJA : "#111827" }}>{x.v}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className="flex gap-2 border-t border-gray-100 p-3">
                      <Link href="/panel/monitoreo" className="flex h-10 flex-1 items-center justify-center rounded-md text-sm font-semibold text-white" style={{ background: CARBON }}>Ver cámaras</Link>
                      <Link href="/panel/papeletas" className="flex h-10 flex-1 items-center justify-center rounded-md border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50">Papeletas</Link>
                    </div>
                  </article>
                );
              })}
            </section>

            <aside className="h-fit rounded-lg border border-gray-200 bg-white shadow-sm">
              <p className="border-b border-gray-100 px-4 py-3 text-[10px] font-bold tracking-widest text-gray-500">ACTIVIDAD RECIENTE</p>
              <ul className="divide-y divide-gray-100">
                {datos.actividad.map((a, i) => (
                  <li key={i} className="flex gap-3 px-4 py-3 text-sm">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: ICONO[a.tipo] }} />
                    <div className="min-w-0">
                      <p className="text-gray-900">{a.texto}</p>
                      <p className="text-xs text-gray-500">{a.obra} · {hace(a.fecha)}</p>
                    </div>
                  </li>
                ))}
                {datos.actividad.length === 0 && <li className="px-4 py-6 text-center text-sm text-gray-500">Sin actividad reciente.</li>}
              </ul>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
