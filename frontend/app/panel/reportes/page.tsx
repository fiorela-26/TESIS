"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, apiSubir, API_URL, leerSesion, type Rol } from "@/lib/api";

const NARANJA = "#c97b32";
const CARBON = "#252f3a";

type Estado = "ABIERTO" | "EN_REVISION" | "CERRADO";
interface Reporte {
  id: number;
  descripcion: string;
  lugar?: string | null;
  latitud?: number | null;
  longitud?: number | null;
  fotoUrl?: string | null;
  estado: Estado;
  comentarioRespuesta?: string | null;
  createdAt: string;
  obra: { nombre: string };
  reportante: { nombre: string };
  atendidoPor?: { nombre: string } | null;
}

const ESTILO: Record<Estado, { bg: string; fg: string; t: string }> = {
  ABIERTO: { bg: "#f8eeee", fg: "#a04440", t: "ABIERTO" },
  EN_REVISION: { bg: "#fbf3e0", fg: "#8a6a1f", t: "EN REVISIÓN" },
  CERRADO: { bg: "#edf3f0", fg: "#496e5d", t: "CERRADO" },
};
const fmt = (iso: string) => new Date(iso).toLocaleString("es-PE", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const entrada =
  "w-full rounded-md border border-gray-300 bg-white px-3 text-base outline-none transition focus:border-[#c97b32] focus:ring-2 focus:ring-[#c97b32]/20 sm:text-sm";

/* Reduce la foto a JPEG de máx. 1280 px para no gastar datos del celular */
function comprimir(archivo: File): Promise<Blob> {
  return new Promise((ok, fallo) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      const esc = Math.min(1, 1280 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * esc);
      c.height = Math.round(img.height * esc);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? ok(b) : fallo(new Error("No se pudo procesar la foto"))), "image/jpeg", 0.8);
    };
    img.onerror = () => fallo(new Error("No se pudo leer la foto"));
    img.src = url;
  });
}

const urlFoto = (ruta: string) => `${API_URL.replace(/\/$/, "")}${ruta}`;

export default function ReportesPage() {
  const [rol, setRol] = useState<Rol | null>(null);
  const [lista, setLista] = useState<Reporte[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [filtro, setFiltro] = useState<"ACTIVOS" | "TODOS">("ACTIVOS");

  // formulario del trabajador
  const [abierto, setAbierto] = useState(false);
  const [descripcion, setDescripcion] = useState("");
  const [lugar, setLugar] = useState("");
  const [foto, setFoto] = useState<Blob | null>(null);
  const [vista, setVista] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const inputFoto = useRef<HTMLInputElement>(null);

  // gestión del supervisor
  const [cerrando, setCerrando] = useState<Reporte | null>(null);
  const [comentario, setComentario] = useState("");

  useEffect(() => setRol(leerSesion()?.usuario.rol ?? null), []);
  const gestiona = rol === "SUPERVISOR" || rol === "SUPERADMIN";

  const cargar = useCallback(async () => {
    try {
      setLista(await api<Reporte[]>("/reportes-condicion"));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar");
    } finally {
      setCargando(false);
    }
  }, []);
  useEffect(() => {
    cargar();
    const id = setInterval(cargar, 30000);
    return () => clearInterval(id);
  }, [cargar]);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(""), 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  async function elegirFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const b = await comprimir(f);
      setFoto(b);
      setVista((v) => {
        if (v) URL.revokeObjectURL(v);
        return URL.createObjectURL(b);
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Foto no válida");
    }
  }

  function ubicar() {
    if (!navigator.geolocation) return setError("Tu navegador no permite obtener la ubicación");
    navigator.geolocation.getCurrentPosition(
      (p) => setCoords({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setError("No se pudo obtener tu ubicación. Puedes describir el lugar con texto."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  function limpiar() {
    setDescripcion("");
    setLugar("");
    setFoto(null);
    if (vista) URL.revokeObjectURL(vista);
    setVista("");
    setCoords(null);
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError("");
    try {
      let fotoUrl: string | undefined;
      if (foto) {
        const fd = new FormData();
        fd.append("foto", foto, "reporte.jpg");
        fotoUrl = (await apiSubir<{ fotoUrl: string }>("/reportes-condicion/foto", fd)).fotoUrl;
      }
      await api("/reportes-condicion", {
        method: "POST",
        body: JSON.stringify({ descripcion, lugar: lugar || undefined, latitud: coords?.lat, longitud: coords?.lng, fotoUrl }),
      });
      limpiar();
      setAbierto(false);
      setAviso("Reporte enviado. Gracias por avisar.");
      await cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar el reporte");
    } finally {
      setEnviando(false);
    }
  }

  async function cambiar(r: Reporte, estado: Estado, comentarioRespuesta?: string) {
    try {
      await api(`/reportes-condicion/${r.id}`, { method: "PATCH", body: JSON.stringify({ estado, comentarioRespuesta }) });
      setCerrando(null);
      setComentario("");
      setAviso(estado === "CERRADO" ? "Reporte cerrado." : "Reporte en revisión.");
      await cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar");
    }
  }

  const visibles = lista.filter((r) => filtro === "TODOS" || r.estado !== "CERRADO");

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 pb-28 sm:p-8">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold tracking-widest text-gray-500">SEGURIDAD</p>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">{gestiona ? "Condiciones inseguras" : "Reportar condición"}</h1>
          <p className="mt-1 text-sm text-gray-500">{gestiona ? "Avisos del personal de obra." : "¿Viste algo peligroso? Avísalo con una foto."}</p>
        </div>
        {rol === "TRABAJADOR" && (
          <button onClick={() => setAbierto(true)} className="h-12 shrink-0 rounded-md px-4 text-sm font-semibold text-white" style={{ background: "#c65b56" }}>
            + Reportar
          </button>
        )}
      </div>

      {aviso && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{aviso}</div>}
      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="flex gap-2">
        {(["ACTIVOS", "TODOS"] as const).map((f) => (
          <button key={f} onClick={() => setFiltro(f)} aria-pressed={filtro === f} className={`h-10 rounded-md px-4 text-xs font-semibold ${filtro === f ? "text-white" : "bg-gray-100 text-gray-600"}`} style={filtro === f ? { background: CARBON } : undefined}>
            {f === "ACTIVOS" ? "Sin cerrar" : "Todos"}
          </button>
        ))}
      </div>

      {cargando ? (
        <div className="h-32 animate-pulse rounded-lg bg-gray-200" />
      ) : visibles.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">No hay reportes {filtro === "ACTIVOS" ? "pendientes" : ""}.</div>
      ) : (
        <ul className="space-y-3">
          {visibles.map((r) => {
            const e = ESTILO[r.estado];
            return (
              <li key={r.id} className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
                {r.fotoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={urlFoto(r.fotoUrl)} alt="Foto de la condición" className="max-h-64 w-full object-cover" loading="lazy" />
                )}
                <div className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-gray-900">{r.descripcion}</p>
                    <span className="shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wide" style={{ background: e.bg, color: e.fg }}>
                      {e.t}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500">
                    {gestiona && `${r.reportante.nombre} · ${r.obra.nombre} · `}
                    {fmt(r.createdAt)}
                    {r.lugar && ` · ${r.lugar}`}
                  </p>
                  {r.latitud != null && r.longitud != null && (
                    <a className="inline-block text-xs font-semibold underline" style={{ color: NARANJA }} target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps?q=${r.latitud},${r.longitud}`}>
                      Ver ubicación
                    </a>
                  )}
                  {r.comentarioRespuesta && (
                    <p className="rounded-md bg-[#f4f5f6] p-2.5 text-sm text-gray-700">
                      <strong>{r.atendidoPor?.nombre ?? "Supervisión"}:</strong> {r.comentarioRespuesta}
                    </p>
                  )}
                  {gestiona && r.estado !== "CERRADO" && (
                    <div className="flex gap-2 pt-1">
                      {r.estado === "ABIERTO" && (
                        <button onClick={() => cambiar(r, "EN_REVISION")} className="h-10 flex-1 rounded-md border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50">
                          Tomar
                        </button>
                      )}
                      <button onClick={() => setCerrando(r)} className="h-10 flex-1 rounded-md text-sm font-semibold text-white" style={{ background: "#648675" }}>
                        Cerrar
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Formulario del trabajador */}
      {abierto && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal>
          <div className="absolute inset-0 bg-black/40" onClick={() => !enviando && setAbierto(false)} />
          <div className="relative flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-xl bg-white shadow-2xl sm:rounded-lg">
            <div className="flex items-start justify-between p-5 text-white" style={{ background: CARBON }}>
              <div>
                <p className="mb-1 text-[10px] font-bold tracking-widest" style={{ color: NARANJA }}>NUEVO REPORTE</p>
                <h2 className="text-lg font-bold">Condición insegura</h2>
              </div>
              <button onClick={() => setAbierto(false)} disabled={enviando} aria-label="Cerrar" className="p-1 text-[#99a4ad] hover:text-white">✕</button>
            </div>
            <form id="form-reporte" onSubmit={enviar} className="flex-1 space-y-4 overflow-y-auto p-5">
              <div>
                <label htmlFor="rp-desc" className="mb-1.5 block text-[10px] font-bold tracking-widest text-gray-500">¿QUÉ VISTE?</label>
                <textarea id="rp-desc" required minLength={5} maxLength={500} rows={3} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Ej. Cable eléctrico pelado cerca del andamio" className={`${entrada} py-2`} />
              </div>
              <div>
                <label htmlFor="rp-lugar" className="mb-1.5 block text-[10px] font-bold tracking-widest text-gray-500">¿DÓNDE? (opcional)</label>
                <input id="rp-lugar" value={lugar} onChange={(e) => setLugar(e.target.value)} placeholder="Ej. Piso 3, zona norte" className={`${entrada} h-12 sm:h-11`} />
                <button type="button" onClick={ubicar} className="mt-2 text-xs font-semibold underline" style={{ color: NARANJA }}>
                  {coords ? "✓ Ubicación guardada (tocar para actualizar)" : "Usar mi ubicación actual"}
                </button>
              </div>
              <div>
                <p className="mb-1.5 text-[10px] font-bold tracking-widest text-gray-500">FOTO (opcional)</p>
                <input ref={inputFoto} type="file" accept="image/*" capture="environment" onChange={elegirFoto} className="hidden" />
                {vista ? (
                  <div className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={vista} alt="Vista previa" className="max-h-52 w-full rounded-md object-cover" />
                    <button type="button" onClick={() => { setFoto(null); setVista(""); }} className="absolute right-2 top-2 rounded bg-black/60 px-2 py-1 text-xs text-white">Quitar</button>
                  </div>
                ) : (
                  <button type="button" onClick={() => inputFoto.current?.click()} className="flex h-24 w-full items-center justify-center rounded-md border-2 border-dashed border-gray-300 text-sm font-semibold text-gray-600">
                    Tomar o elegir foto
                  </button>
                )}
              </div>
            </form>
            <div className="flex gap-3 border-t border-gray-100 bg-gray-50 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button type="button" onClick={() => setAbierto(false)} disabled={enviando} className="h-11 flex-1 rounded-md border border-gray-300 bg-white text-sm font-semibold text-gray-600">Cancelar</button>
              <button type="submit" form="form-reporte" disabled={enviando} className="h-11 flex-1 rounded-md text-sm font-semibold text-white disabled:opacity-50" style={{ background: "#c65b56" }}>
                {enviando ? "Enviando…" : "Enviar reporte"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cerrar con comentario */}
      {cerrando && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal>
          <div className="absolute inset-0 bg-black/40" onClick={() => setCerrando(null)} />
          <div className="relative w-full max-w-md space-y-4 rounded-t-xl bg-white p-5 shadow-2xl sm:rounded-lg">
            <h2 className="text-lg font-bold text-gray-900">Cerrar reporte</h2>
            <p className="text-sm text-gray-600">{cerrando.descripcion}</p>
            <textarea rows={3} value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="¿Qué se hizo para corregirlo?" className={`${entrada} py-2`} />
            <div className="flex gap-3 pb-[env(safe-area-inset-bottom)]">
              <button onClick={() => setCerrando(null)} className="h-11 flex-1 rounded-md border border-gray-300 text-sm font-semibold text-gray-600">Cancelar</button>
              <button onClick={() => cambiar(cerrando, "CERRADO", comentario)} disabled={!comentario.trim()} className="h-11 flex-1 rounded-md text-sm font-semibold text-white disabled:opacity-50" style={{ background: "#648675" }}>Cerrar reporte</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
