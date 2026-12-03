"use client";

import { useCallback, useEffect, useState } from "react";
import { api, leerSesion } from "@/lib/api";

const NARANJA = "#c97b32";
const CARBON = "#252f3a";

interface Charla {
  id: number;
  tema: string;
  contenido: string;
  fecha: string;
  obra: { id: number; nombre: string };
  creadaPor: { nombre: string };
  totalConfirmadas: number;
  totalTrabajadores: number;
  confirmados?: { id: number; nombre: string; confirmadaEn: string }[];
  pendientes?: { id: number; nombre: string }[];
}
interface Obra {
  id: number;
  nombre: string;
}

const TEMAS = [
  { t: "Trabajo en altura", c: "Antes de subir revisa el arnés y la línea de vida. Nunca trabajes sin punto de anclaje. Avisa si el andamio se mueve." },
  { t: "Orden y limpieza", c: "Mantén pasillos libres, recoge material sobrante y señaliza los desniveles. Un área ordenada previene caídas." },
  { t: "Uso correcto del EPP", c: "Casco, chaleco y botas siempre en obra. Revisa que tu EPP esté en buen estado antes de empezar." },
  { t: "Riesgo eléctrico", c: "No manipules cables pelados ni tableros sin autorización. Reporta cualquier instalación provisional dañada." },
  { t: "Excavaciones", c: "No te acerques al borde de la zanja. Verifica el entibado y mantén el material a 1 m del borde." },
];
const entrada =
  "w-full rounded-md border border-gray-300 bg-white px-3 text-base outline-none transition focus:border-[#c97b32] focus:ring-2 focus:ring-[#c97b32]/20 sm:text-sm";
const esHoy = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();
const fmt = (iso: string) => new Date(iso).toLocaleDateString("es-PE", { weekday: "short", day: "2-digit", month: "short" });

export default function CharlasPage() {
  const [lista, setLista] = useState<Charla[]>([]);
  const [obras, setObras] = useState<Obra[]>([]);
  const [esAdmin, setEsAdmin] = useState(false);
  const [tema, setTema] = useState("");
  const [contenido, setContenido] = useState("");
  const [obraId, setObraId] = useState("");
  const [abierta, setAbierta] = useState<number | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);

  const cargar = useCallback(async () => {
    try {
      setLista(await api<Charla[]>("/charlas"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    const admin = leerSesion()?.usuario.rol === "SUPERADMIN";
    setEsAdmin(admin);
    if (admin) api<Obra[]>("/obras").then(setObras).catch(() => undefined);
    cargar();
  }, [cargar]);

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError("");
    try {
      await api("/charlas", { method: "POST", body: JSON.stringify({ tema, contenido, obraId: obraId ? Number(obraId) : undefined }) });
      setTema("");
      setContenido("");
      await cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-8">
      <div>
        <p className="text-[10px] font-bold tracking-widest text-gray-500">SEGURIDAD</p>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">Charlas de seguridad</h1>
        <p className="mt-1 text-sm text-gray-500">Publica la charla del día y verifica quién la confirmó.</p>
      </div>

      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <form onSubmit={crear} className="space-y-3 rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
        <p className="text-[10px] font-bold tracking-widest" style={{ color: NARANJA }}>NUEVA CHARLA</p>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {TEMAS.map((x) => (
            <button key={x.t} type="button" onClick={() => { setTema(x.t); setContenido(x.c); }} className="h-9 shrink-0 rounded-full bg-gray-100 px-3 text-xs font-semibold text-gray-700 hover:bg-gray-200">
              {x.t}
            </button>
          ))}
        </div>
        {esAdmin && (
          <select required value={obraId} onChange={(e) => setObraId(e.target.value)} className={`${entrada} h-12 sm:h-11`}>
            <option value="">Obra…</option>
            {obras.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
          </select>
        )}
        <input required maxLength={120} value={tema} onChange={(e) => setTema(e.target.value)} placeholder="Tema" className={`${entrada} h-12 sm:h-11`} />
        <textarea required rows={4} value={contenido} onChange={(e) => setContenido(e.target.value)} placeholder="Puntos clave que el personal debe recordar" className={`${entrada} py-2`} />
        <button disabled={enviando} className="h-11 w-full rounded-md text-sm font-semibold text-white disabled:opacity-50" style={{ background: NARANJA }}>
          {enviando ? "Publicando…" : "Publicar charla"}
        </button>
      </form>

      {cargando ? (
        <div className="h-24 animate-pulse rounded-lg bg-gray-200" />
      ) : (
        <ul className="space-y-3">
          {lista.map((c) => {
            const pct = c.totalTrabajadores ? Math.round((c.totalConfirmadas / c.totalTrabajadores) * 100) : 0;
            const abierto = abierta === c.id;
            return (
              <li key={c.id} className="rounded-lg border border-gray-200 bg-white shadow-sm">
                <button onClick={() => setAbierta(abierto ? null : c.id)} className="w-full p-4 text-left">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-gray-900">{c.tema}</p>
                      <p className="text-xs text-gray-500">
                        {esHoy(c.fecha) ? "Hoy" : fmt(c.fecha)} · {c.obra.nombre} · {c.creadaPor.nombre}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-bold" style={{ color: pct === 100 ? "#648675" : CARBON }}>
                      {c.totalConfirmadas}/{c.totalTrabajadores}
                    </span>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-100">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: pct === 100 ? "#648675" : NARANJA }} />
                  </div>
                </button>
                {abierto && (
                  <div className="space-y-3 border-t border-gray-100 p-4 text-sm">
                    <p className="whitespace-pre-wrap text-gray-700">{c.contenido}</p>
                    {c.pendientes && c.pendientes.length > 0 && (
                      <div>
                        <p className="text-[10px] font-bold tracking-widest text-[#a04440]">FALTAN POR CONFIRMAR</p>
                        <p className="mt-1 text-gray-800">{c.pendientes.map((p) => p.nombre).join(", ")}</p>
                      </div>
                    )}
                    {c.confirmados && c.confirmados.length > 0 && (
                      <div>
                        <p className="text-[10px] font-bold tracking-widest text-[#496e5d]">CONFIRMARON</p>
                        <p className="mt-1 text-gray-800">{c.confirmados.map((p) => p.nombre).join(", ")}</p>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
          {lista.length === 0 && <li className="rounded-lg border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">Aún no hay charlas publicadas.</li>}
        </ul>
      )}
    </div>
  );
}
