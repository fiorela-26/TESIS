"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { Dialog } from "@/components/ui/dialog";

/* Misma paleta del Inicio */
const NARANJA = "#c97b32";
const CARBON = "#252f3a";
const ROJO = "#c65b56";
const VERDE = "#648675";
const AMBAR = "#d9a441";

type ModoEpp = "AUTOMATICO" | "MANUAL" | "PENDIENTE";

interface Requisito {
  id?: number;
  nombreEpp: string;
  esRequerido: boolean;
  esDetectableIA: boolean;
  modo?: ModoEpp;
}
interface Actividad {
  id: number;
  nombre: string;
  descripcion?: string | null;
  trabajadorId?: number | null;
  requisitos: Requisito[];
}
interface Trabajador {
  id: number;
  nombre: string;
  rol: string;
  activo: boolean;
}
interface PuntoControl {
  id: number;
  nombre: string;
  actividadId?: number | null;
}
interface EppCatalogo {
  nombreEpp: string;
  etiqueta: string;
  esDetectableIA: boolean;
  esBase: boolean;
  modo?: ModoEpp;
}
interface Plantilla {
  id: string;
  nombre: string;
  descripcion: string;
  requisitos: { nombreEpp: string }[];
}
interface Sugerencia {
  nombreEpp: string;
  etiqueta: string;
  esDetectableIA: boolean;
  origen: "base" | "actividad";
  justificacion: string | null;
}
type Aviso = { texto: string; tipo: "ok" | "error" };
type Filtro = "TODAS" | "SIN_PUNTOS";

const COLUMNAS = "lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.6fr)_150px_minmax(0,1fr)_96px]";

const entrada =
  "w-full rounded-md border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-[#c97b32] focus:ring-2 focus:ring-[#c97b32]/20";

const Icono = ({ d, className = "h-4 w-4" }: { d: string; className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={d} />
  </svg>
);
const D_MAS = "M12 4v16m8-8H4";
const D_BUSCAR = "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z";
const D_CERRAR = "M6 18L18 6M6 6l12 12";
const D_BASURA =
  "M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16";

/* ───────────── Piezas pequeñas ───────────── */

function InsigniaIA({ ia, modo }: { ia: boolean; modo?: ModoEpp }) {
  if (modo === "PENDIENTE") {
    return (
      <span className="shrink-0 rounded px-2 py-0.5 text-[10px] font-bold" style={{ background: "#eef0f2", color: "#6b7280" }}>
        PRÓXIMAMENTE
      </span>
    );
  }
  return (
    <span
      className="shrink-0 rounded px-2 py-0.5 text-[10px] font-bold"
      style={ia ? { background: "#edf3f0", color: "#496e5d" } : { background: "#fbf3e0", color: "#8a6a1f" }}
    >
      {ia ? "IA VERIFICA" : "MANUAL"}
    </span>
  );
}

/* Barra segmentada: un tramo por EPP, verde si lo verifica la cámara y ámbar si es manual */
function CoberturaIA({ requisitos }: { requisitos: Requisito[] }) {
  if (requisitos.length === 0) return <span className="text-xs text-gray-400">—</span>;
  const ia = requisitos.filter((r) => r.esDetectableIA).length;
  return (
    <div title={`${ia} de ${requisitos.length} los verifica la cámara`}>
      <div className="flex gap-0.5">
        {requisitos.map((r) => (
          <span
            key={r.nombreEpp}
            className="h-1.5 flex-1 rounded-full"
            style={{ background: r.esDetectableIA ? VERDE : AMBAR }}
          />
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-gray-500">
        <strong className="font-semibold text-gray-700">{ia}</strong> de {requisitos.length} por IA
      </p>
    </div>
  );
}

function SelectorEpp({
  catalogo,
  seleccion,
  onCambio,
}: {
  catalogo: EppCatalogo[];
  seleccion: Set<string>;
  onCambio: (clave: string) => void;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {catalogo.map((e) => {
        const activo = seleccion.has(e.nombreEpp);
        return (
          <label
            key={e.nombreEpp}
            className={`flex items-center justify-between gap-2 rounded-md border p-2.5 text-sm transition-colors ${
              e.modo === "PENDIENTE" ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-gray-50"
            }`}
            style={activo ? { borderColor: NARANJA, background: `${NARANJA}0d` } : { borderColor: "#e5e7eb" }}
          >
            <span className="flex items-center gap-2.5 text-gray-800">
              <input
                type="checkbox"
                checked={activo}
                disabled={e.modo === "PENDIENTE"}
                onChange={() => onCambio(e.nombreEpp)}
                className="h-4 w-4 accent-[#c97b32]"
              />
              {e.etiqueta}
            </span>
            <InsigniaIA ia={e.esDetectableIA} modo={e.modo} />
          </label>
        );
      })}
    </div>
  );
}

function Seccion({ n, titulo, children }: { n: number; titulo: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-3 flex items-center gap-2 text-[10px] font-bold tracking-widest text-gray-500">
        <span
          className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] text-white"
          style={{ background: CARBON }}
        >
          {n}
        </span>
        {titulo}
      </h3>
      {children}
    </section>
  );
}

/* ───────────── Modal de crear / editar ───────────── */

function ModalActividad({
  actividad,
  catalogo,
  plantillas,
  puntos,
  trabajadores,
  onCerrar,
  onGuardado,
  onRecargar,
}: {
  actividad?: Actividad;
  catalogo: EppCatalogo[];
  plantillas: Plantilla[];
  puntos: PuntoControl[];
  trabajadores: Trabajador[];
  onCerrar: () => void;
  onGuardado: (nombre: string) => void;
  onRecargar: () => Promise<void>;
}) {
  const base = useMemo(() => new Set(catalogo.filter((e) => e.esBase).map((e) => e.nombreEpp)), [catalogo]);

  const [pestana, setPestana] = useState<"plantillas" | "personalizada" | "sugerir">("plantillas");
  const [nombre, setNombre] = useState(actividad?.nombre ?? "");
  const [descripcion, setDescripcion] = useState(actividad?.descripcion ?? "");
  const [trabajadorId, setTrabajadorId] = useState(actividad?.trabajadorId ? String(actividad.trabajadorId) : "");
  const [seleccion, setSeleccion] = useState<Set<string>>(
    new Set(actividad ? actividad.requisitos.map((r) => r.nombreEpp) : base),
  );
  const [plantillaId, setPlantillaId] = useState<string | null>(null);
  const [tarea, setTarea] = useState("");
  const [sugerencias, setSugerencias] = useState<Sugerencia[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [puntoElegido, setPuntoElegido] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !guardando && onCerrar();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [guardando, onCerrar]);

  const alternar = (clave: string) =>
    setSeleccion((prev) => {
      const nuevo = new Set(prev);
      if (nuevo.has(clave)) nuevo.delete(clave);
      else nuevo.add(clave);
      return nuevo;
    });

  function elegirPlantilla(p: Plantilla) {
    setPlantillaId(p.id);
    setNombre(p.nombre);
    setDescripcion(p.descripcion);
    setSeleccion(new Set(p.requisitos.map((r) => r.nombreEpp)));
  }

  function cambiarPestana(p: typeof pestana) {
    setPestana(p);
    if (p === "personalizada") {
      setPlantillaId(null);
      setSeleccion(new Set(base));
    }
  }

  async function analizar() {
    if (tarea.trim().length < 4) {
      setError("Describe la tarea con más detalle");
      return;
    }
    setBuscando(true);
    setError(null);
    try {
      const res = await api<Sugerencia[]>(`/actividades/sugerir?tarea=${encodeURIComponent(tarea)}`);
      setSugerencias(res);
      setSeleccion(new Set(res.map((s) => s.nombreEpp)));
      if (!nombre.trim()) setNombre(tarea.trim());
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo analizar la tarea");
    } finally {
      setBuscando(false);
    }
  }

  async function guardar() {
    if (!nombre.trim()) {
      setError("El nombre es obligatorio");
      return;
    }
    setGuardando(true);
    setError(null);
    const requisitos = [...seleccion].map((nombreEpp) => ({ nombreEpp, esRequerido: true }));
    try {
      if (actividad) {
        await api(`/actividades/${actividad.id}`, {
          method: "PATCH",
          body: JSON.stringify({ nombre, descripcion, trabajadorId: trabajadorId ? Number(trabajadorId) : null }),
        });
        await api(`/actividades/${actividad.id}/requisitos`, {
          method: "POST",
          body: JSON.stringify({ requisitos }),
        });
      } else {
        await api("/actividades", {
          method: "POST",
          body: JSON.stringify({ nombre, descripcion, requisitos, trabajadorId: trabajadorId ? Number(trabajadorId) : null }),
        });
      }
      onGuardado(nombre.trim());
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar");
      setGuardando(false);
    }
  }

  async function asignarPunto(puntoId: number, actividadId: number | null) {
    setError(null);
    try {
      await api(`/puntos-control/${puntoId}/actividad`, {
        method: "PATCH",
        body: JSON.stringify({ actividadId }),
      });
      await onRecargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo asignar el punto de control");
    }
  }

  const asignados = actividad ? puntos.filter((p) => p.actividadId === actividad.id) : [];
  const disponibles = actividad ? puntos.filter((p) => p.actividadId !== actividad.id) : [];
  const sinPlantilla = sugerencias.length > 0 && sugerencias.every((s) => s.origen === "base");
  const porIA = catalogo.filter((e) => seleccion.has(e.nombreEpp) && e.esDetectableIA).length;
  const creando = !actividad;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal aria-labelledby="titulo-actividad">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => !guardando && onCerrar()} />
      <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg bg-white shadow-2xl">
        {/* Cabecera */}
        <div className="flex shrink-0 items-start justify-between p-5 text-white" style={{ background: CARBON }}>
          <div className="min-w-0">
            <p className="mb-1 text-[10px] font-bold tracking-widest" style={{ color: NARANJA }}>
              {creando ? "NUEVA ACTIVIDAD" : "EDITAR ACTIVIDAD"}
            </p>
            <h2 id="titulo-actividad" className="truncate text-xl font-bold tracking-tight">
              {creando ? "Define el EPP que se exige" : actividad.nombre}
            </h2>
          </div>
          <button onClick={onCerrar} disabled={guardando} aria-label="Cerrar" className="rounded p-1 text-[#99a4ad] hover:text-white">
            <Icono d={D_CERRAR} className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-7 overflow-y-auto bg-[#f4f5f6] p-6">
          {/* 1. Punto de partida (solo al crear) */}
          {creando && (
            <Seccion n={1} titulo="PUNTO DE PARTIDA">
              <div className="mb-4 flex gap-1 rounded-md border border-gray-200 bg-white p-1 text-sm">
                {(
                  [
                    ["plantillas", "Desde plantilla"],
                    ["personalizada", "Personalizada"],
                    ["sugerir", "Sugerir según tarea"],
                  ] as const
                ).map(([clave, texto]) => (
                  <button
                    key={clave}
                    onClick={() => cambiarPestana(clave)}
                    className={`flex-1 rounded px-3 py-2 text-xs font-semibold transition-colors ${
                      pestana === clave ? "text-white" : "text-gray-500 hover:bg-gray-100"
                    }`}
                    style={pestana === clave ? { background: CARBON } : undefined}
                  >
                    {texto}
                  </button>
                ))}
              </div>

              {pestana === "plantillas" && (
                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {plantillas.map((p) => {
                    const sel = plantillaId === p.id;
                    return (
                      <button
                        key={p.id}
                        onClick={() => elegirPlantilla(p)}
                        aria-pressed={sel}
                        className="rounded-md border bg-white p-4 text-left transition-colors hover:border-gray-300"
                        style={sel ? { borderColor: NARANJA, background: `${NARANJA}0d` } : { borderColor: "#e5e7eb" }}
                      >
                        <p className="text-sm font-bold text-gray-900">{p.nombre}</p>
                        <p className="mt-1 line-clamp-2 text-xs text-gray-500">{p.descripcion}</p>
                        <p className="mt-2 text-[10px] font-bold tracking-widest text-gray-400">
                          {p.requisitos.length} EPP
                        </p>
                      </button>
                    );
                  })}
                  {plantillas.length === 0 && <p className="text-sm text-gray-500">No hay plantillas disponibles.</p>}
                </div>
              )}

              {pestana === "personalizada" && (
                <p className="rounded-md border border-gray-200 bg-white p-4 text-sm text-gray-600">
                  Parte del EPP base de obra. Ponle nombre y ajusta el EPP abajo.
                </p>
              )}

              {pestana === "sugerir" && (
                <div className="space-y-3">
                  <div className="flex gap-2">
                    <input
                      className={entrada}
                      placeholder="Ej. Voy a romper piedras con martillo neumático"
                      value={tarea}
                      onChange={(e) => setTarea(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && analizar()}
                    />
                    <button
                      onClick={analizar}
                      disabled={buscando}
                      className="shrink-0 rounded-md px-5 text-sm font-semibold text-white transition hover:brightness-95 disabled:opacity-50"
                      style={{ background: NARANJA }}
                    >
                      {buscando ? "Analizando…" : "Analizar"}
                    </button>
                  </div>
                  {sinPlantilla && (
                    <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                      No hay una plantilla para esa tarea. Se cargó solo el EPP base; ajústalo abajo.
                    </p>
                  )}
                  {sugerencias.some((s) => s.justificacion) && (
                    <ul className="space-y-1.5 rounded-md border border-gray-200 bg-white p-4 text-sm text-gray-600">
                      {sugerencias
                        .filter((s) => s.justificacion)
                        .map((s) => (
                          <li key={s.nombreEpp}>
                            <span className="font-semibold text-gray-800">{s.etiqueta}:</span> {s.justificacion}
                          </li>
                        ))}
                    </ul>
                  )}
                  <p className="text-xs text-gray-500">Sugerencia basada en normativa; no reemplaza el IPERC de la obra.</p>
                </div>
              )}
            </Seccion>
          )}

          {/* Detalles */}
          <Seccion n={creando ? 2 : 1} titulo="DETALLES">
            <div className="space-y-4">
              <div>
                <label htmlFor="act-nombre" className="mb-1.5 block text-xs font-semibold text-gray-700">
                  Nombre
                </label>
                <input
                  id="act-nombre"
                  className={entrada}
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Trabajo en altura"
                />
              </div>
              <div>
                <label htmlFor="act-desc" className="mb-1.5 block text-xs font-semibold text-gray-700">
                  Descripción <span className="font-normal text-gray-400">(opcional)</span>
                </label>
                <textarea
                  id="act-desc"
                  className={`${entrada} h-20 resize-none`}
                  value={descripcion ?? ""}
                  onChange={(e) => setDescripcion(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="act-trabajador" className="mb-1.5 block text-xs font-semibold text-gray-700">
                  Trabajador responsable <span className="font-normal text-gray-400">(opcional)</span>
                </label>
                <select
                  id="act-trabajador"
                  className={entrada}
                  value={trabajadorId}
                  onChange={(e) => setTrabajadorId(e.target.value)}
                >
                  <option value="">Sin responsable</option>
                  {trabajadores.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-xs text-gray-500">
                  Recibe en su panel las papeletas automáticas de EPP de los puntos de control con esta actividad.
                </p>
              </div>
            </div>
          </Seccion>

          {/* EPP */}
          <Seccion n={creando ? 3 : 2} titulo="EPP REQUERIDO">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
              <span>
                <strong className="text-gray-800">{seleccion.size}</strong> seleccionados ·{" "}
                <strong className="text-gray-800">{porIA}</strong> los verifica la cámara
              </span>
              <span className="flex gap-3 font-semibold">
                <button type="button" onClick={() => setSeleccion(new Set(base))} className="hover:underline" style={{ color: NARANJA }}>
                  Usar EPP base
                </button>
                <button type="button" onClick={() => setSeleccion(new Set())} className="text-gray-500 hover:underline">
                  Quitar todos
                </button>
              </span>
            </div>
            <SelectorEpp catalogo={catalogo} seleccion={seleccion} onCambio={alternar} />
            {seleccion.size === 0 && (
              <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                No hay EPP seleccionado: esta actividad no exigirá ningún elemento.
              </p>
            )}
          </Seccion>

          {/* Puntos de control (solo al editar) */}
          {actividad && (
            <Seccion n={3} titulo="PUNTOS DE CONTROL DONDE APLICA">
              {asignados.length === 0 ? (
                <p className="mb-3 rounded-md border border-dashed border-gray-300 bg-white px-4 py-3 text-sm text-gray-500">
                  Aún no está asignada a ningún punto de control.
                </p>
              ) : (
                <ul className="mb-3 overflow-hidden rounded-md border border-gray-200 bg-white">
                  {asignados.map((p) => (
                    <li key={p.id} className="flex items-center justify-between border-b border-gray-100 px-4 py-2.5 text-sm last:border-b-0">
                      <span className="font-medium text-gray-800">{p.nombre}</span>
                      <button
                        onClick={() => asignarPunto(p.id, null)}
                        className="text-xs font-semibold hover:underline"
                        style={{ color: "#a04440" }}
                      >
                        Quitar
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex gap-2">
                <select className={entrada} value={puntoElegido} onChange={(e) => setPuntoElegido(e.target.value)} aria-label="Punto de control">
                  <option value="">Asignar a un punto de control…</option>
                  {disponibles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre}
                      {p.actividadId ? " · reemplaza su actividad actual" : ""}
                    </option>
                  ))}
                </select>
                <button
                  disabled={!puntoElegido}
                  onClick={() => {
                    asignarPunto(Number(puntoElegido), actividad.id);
                    setPuntoElegido("");
                  }}
                  className="shrink-0 rounded-md border border-gray-300 bg-white px-5 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50"
                >
                  Asignar
                </button>
              </div>
            </Seccion>
          )}

          {error && (
            <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
              {error}
            </p>
          )}
        </div>

        <div className="flex shrink-0 justify-end gap-3 border-t border-gray-200 bg-white px-6 py-4">
          <button
            onClick={onCerrar}
            disabled={guardando}
            className="h-10 rounded-md border border-gray-300 bg-white px-5 text-sm font-semibold text-gray-600 hover:bg-gray-50"
          >
            Cancelar
          </button>
          <button
            onClick={guardar}
            disabled={guardando || !nombre.trim()}
            className="h-10 rounded-md px-5 text-sm font-semibold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
            style={{ background: NARANJA }}
          >
            {guardando ? "Guardando…" : creando ? "Crear actividad" : "Guardar cambios"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ───────────── Página ───────────── */

export default function ActividadesPage() {
  const [actividades, setActividades] = useState<Actividad[]>([]);
  const [puntos, setPuntos] = useState<PuntoControl[]>([]);
  const [catalogo, setCatalogo] = useState<EppCatalogo[]>([]);
  const [plantillas, setPlantillas] = useState<Plantilla[]>([]);
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("TODAS");
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [modal, setModal] = useState<{ actividad?: Actividad } | null>(null);
  const [confirmEliminar, setConfirmEliminar] = useState<Actividad | null>(null);
  const [eliminando, setEliminando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [acts, pts] = await Promise.all([api<Actividad[]>("/actividades"), api<PuntoControl[]>("/puntos-control")]);
      setActividades(acts);
      setPuntos(pts);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar datos");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
    api<Trabajador[]>("/usuarios")
      .then((u) => setTrabajadores(u.filter((x) => x.rol === "TRABAJADOR" && x.activo)))
      .catch(() => setTrabajadores([]));
    Promise.all([api<EppCatalogo[]>("/actividades/catalogo"), api<Plantilla[]>("/actividades/plantillas")])
      .then(([c, p]) => {
        setCatalogo(c);
        setPlantillas(p);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Error al cargar el catálogo"));
  }, [cargar]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  async function eliminarConfirmado() {
    if (!confirmEliminar) return;
    setEliminando(true);
    try {
      await api(`/actividades/${confirmEliminar.id}`, { method: "DELETE" });
      setAviso({ texto: `Actividad "${confirmEliminar.nombre}" eliminada.`, tipo: "ok" });
      await cargar();
    } catch (e) {
      setAviso({ texto: e instanceof Error ? e.message : "No se pudo eliminar la actividad.", tipo: "error" });
    } finally {
      setEliminando(false);
      setConfirmEliminar(null);
    }
  }

  const etiquetaDe = (clave: string) => catalogo.find((e) => e.nombreEpp === clave)?.etiqueta ?? clave;
  const puntosDe = (id: number) => puntos.filter((p) => p.actividadId === id);
  const responsableDe = (id?: number | null) => (id ? trabajadores.find((t) => t.id === id)?.nombre ?? null : null);

  /* Indicadores */
  const puntosSinActividad = puntos.filter((p) => !p.actividadId);
  const requisitos = actividades.flatMap((a) => a.requisitos);
  const pctIA = requisitos.length ? Math.round((requisitos.filter((r) => r.esDetectableIA).length / requisitos.length) * 100) : null;
  const sinPuntos = actividades.filter((a) => puntosDe(a.id).length === 0).length;

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return actividades.filter((a) => {
      const coincide = !q || a.nombre.toLowerCase().includes(q) || (a.descripcion ?? "").toLowerCase().includes(q);
      const pasa = filtro === "TODAS" || puntos.every((p) => p.actividadId !== a.id);
      return coincide && pasa;
    });
  }, [actividades, puntos, busqueda, filtro]);

  const hayFiltros = busqueda.trim() !== "" || filtro !== "TODAS";
  const limpiar = () => {
    setBusqueda("");
    setFiltro("TODAS");
  };

  return (
    <div className="mx-auto min-h-screen max-w-7xl space-y-6 bg-[#f4f5f6] p-8 lg:p-12">
      {/* Encabezado */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">Actividades y EPP</h1>
          <p className="mt-1.5 text-sm text-gray-500">Cada actividad define el EPP que se exige en sus puntos de control.</p>
        </div>
        <button
          onClick={() => setModal({})}
          disabled={catalogo.length === 0}
          title={catalogo.length === 0 ? "Cargando catálogo de EPP…" : undefined}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-md px-5 text-sm font-semibold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
          style={{ background: NARANJA }}
        >
          <Icono d={D_MAS} />
          Nueva actividad
        </button>
      </div>

      {/* Aviso flotante */}
      {aviso && (
        <div
          role="status"
          className={`fixed bottom-6 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-3 rounded-lg border px-4 py-3 text-sm font-medium shadow-lg ${
            aviso.tipo === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {aviso.texto}
          <button onClick={() => setAviso(null)} aria-label="Cerrar aviso" className="opacity-60 hover:opacity-100">
            <Icono d={D_CERRAR} className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button onClick={cargar} className="font-semibold underline">
            Reintentar
          </button>
        </div>
      )}

      {/* Indicadores */}
      <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm md:grid-cols-4">
        {[
          { e: "ACTIVIDADES", v: String(actividades.length).padStart(2, "0"), n: "Definidas" },
          {
            e: "PUNTOS CON ACTIVIDAD",
            v: `${String(puntos.length - puntosSinActividad.length).padStart(2, "0")}`,
            suf: `/${String(puntos.length).padStart(2, "0")}`,
            n: "Con EPP definido",
          },
          {
            e: "PUNTOS SIN ACTIVIDAD",
            v: String(puntosSinActividad.length).padStart(2, "0"),
            n: puntosSinActividad.length ? "Sin EPP definido" : "Todos configurados",
            alerta: puntosSinActividad.length > 0,
          },
          { e: "VERIFICADO POR IA", v: pctIA === null ? "—" : `${pctIA}%`, n: "Del EPP que se exige" },
        ].map((k, i) => (
          <div
            key={k.e}
            className={`relative p-6 ${i > 0 ? "md:border-l md:border-gray-200" : ""} ${i === 1 ? "border-l border-gray-200" : ""} ${i >= 2 ? "border-t border-gray-200 md:border-t-0" : ""}`}
          >
            {k.alerta && <div className="absolute inset-x-0 bottom-0 h-1" style={{ background: ROJO }} />}
            <p className="text-[10px] font-bold tracking-widest" style={{ color: k.alerta ? ROJO : "#6b7280" }}>
              {k.e}
            </p>
            <p className="mt-4 text-3xl font-bold text-gray-900">
              {cargando ? (
                <span className="inline-block h-8 w-12 animate-pulse rounded bg-gray-200" />
              ) : (
                <>
                  {k.v}
                  {k.suf && <span className="text-lg text-gray-400">{k.suf}</span>}
                </>
              )}
            </p>
            <p className="mt-2 text-xs text-gray-500">{k.n}</p>
          </div>
        ))}
      </div>

      {/* Aviso accionable: puntos sin actividad */}
      {!cargando && puntosSinActividad.length > 0 && (
        <div className="rounded-lg border px-4 py-3 text-sm" style={{ background: "#f8eeee", borderColor: `${ROJO}55`, color: "#a04440" }}>
          <strong className="font-semibold">
            {puntosSinActividad.length} {puntosSinActividad.length === 1 ? "punto de control no tiene" : "puntos de control no tienen"} actividad asignada:
          </strong>{" "}
          {puntosSinActividad.slice(0, 4).map((p) => p.nombre).join(", ")}
          {puntosSinActividad.length > 4 && ` y ${puntosSinActividad.length - 4} más`}. Abre una actividad y asígnala en “Puntos de control”.
        </div>
      )}

      {/* Lista */}
      <section className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
        {/* Barra de herramientas */}
        <div className="flex flex-col gap-3 border-b border-gray-100 p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Icono d={D_BUSCAR} className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Buscar actividad…"
              aria-label="Buscar actividad"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="h-10 w-full rounded-md border border-transparent bg-gray-50 pl-9 pr-9 text-sm placeholder-gray-400 outline-none transition focus:border-[#c97b32] focus:bg-white focus:ring-2 focus:ring-[#c97b32]/20"
            />
            {busqueda && (
              <button onClick={() => setBusqueda("")} aria-label="Borrar búsqueda" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:text-gray-700">
                <Icono d={D_CERRAR} className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="flex gap-2" role="group" aria-label="Filtrar">
            {(
              [
                ["TODAS", "Todas", actividades.length],
                ["SIN_PUNTOS", "Sin puntos asignados", sinPuntos],
              ] as const
            ).map(([id, etiqueta, n]) => {
              const activo = filtro === id;
              return (
                <button
                  key={id}
                  onClick={() => setFiltro(id)}
                  aria-pressed={activo}
                  className={`inline-flex h-9 items-center gap-2 rounded-md px-3 text-xs font-semibold transition-colors ${
                    activo ? "text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                  style={activo ? { background: CARBON } : undefined}
                >
                  {etiqueta}
                  <span className={`font-mono text-[11px] ${activo ? "text-white/70" : "text-gray-400"}`}>{n}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cabecera de columnas (solo escritorio) */}
        <div className={`hidden gap-4 border-b border-gray-100 bg-gray-50/70 px-6 py-2.5 text-[10px] font-bold tracking-widest text-gray-500 lg:grid ${COLUMNAS}`}>
          <span>ACTIVIDAD</span>
          <span>EPP REQUERIDO</span>
          <span>VERIFICACIÓN</span>
          <span>PUNTOS DE CONTROL</span>
          <span className="text-right">ACCIONES</span>
        </div>

        {cargando ? (
          <div className="space-y-px p-4" aria-busy>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded bg-gray-100" />
            ))}
          </div>
        ) : actividades.length === 0 && !error ? (
          <div className="px-6 py-16 text-center">
            <p className="text-base font-bold text-gray-900">Aún no hay actividades</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-gray-500">
              Crea una desde una plantilla para definir qué EPP se exige en cada punto de control.
            </p>
            <button
              onClick={() => setModal({})}
              disabled={catalogo.length === 0}
              className="mt-5 inline-flex h-10 items-center gap-2 rounded-md px-5 text-sm font-semibold text-white hover:brightness-95 disabled:opacity-50"
              style={{ background: NARANJA }}
            >
              <Icono d={D_MAS} />
              Crear primera actividad
            </button>
          </div>
        ) : filtradas.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-base font-bold text-gray-900">Ninguna actividad coincide</p>
            <button onClick={limpiar} className="mt-3 text-sm font-semibold hover:underline" style={{ color: NARANJA }}>
              Limpiar filtros
            </button>
          </div>
        ) : (
          <ul>
            {filtradas.map((act) => {
              const susPuntos = puntosDe(act.id);
              const visibles = act.requisitos.slice(0, 4);
              const resto = act.requisitos.length - visibles.length;
              return (
                <li
                  key={act.id}
                  className={`grid gap-x-4 gap-y-3 border-b border-gray-100 px-6 py-4 transition-colors last:border-b-0 hover:bg-gray-50/60 ${COLUMNAS}`}
                >
                  {/* Actividad */}
                  <div className="min-w-0">
                    <button
                      onClick={() => setModal({ actividad: act })}
                      className="block max-w-full truncate text-left text-sm font-bold text-gray-900 hover:underline"
                    >
                      {act.nombre}
                    </button>
                    {act.descripcion && <p className="mt-0.5 truncate text-xs text-gray-500">{act.descripcion}</p>}
                    <p className="mt-0.5 truncate text-[11px] text-gray-400">
                      {responsableDe(act.trabajadorId)
                        ? `Responsable: ${responsableDe(act.trabajadorId)}`
                        : "Sin trabajador responsable"}
                    </p>
                  </div>

                  {/* EPP */}
                  <div className="flex flex-wrap content-start items-center gap-1.5">
                    {act.requisitos.length === 0 && <span className="text-xs italic text-gray-400">Sin EPP definidos</span>}
                    {visibles.map((r) => (
                      <span
                        key={r.nombreEpp}
                        className="inline-flex items-center gap-1.5 rounded border border-gray-200 bg-gray-50 px-2 py-1 text-[11px] font-medium text-gray-700"
                      >
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: r.modo === "PENDIENTE" ? "#9ca3af" : r.esDetectableIA ? VERDE : AMBAR }} />
                        {etiquetaDe(r.nombreEpp)}
                      </span>
                    ))}
                    {resto > 0 && (
                      <span
                        className="rounded bg-gray-100 px-2 py-1 text-[11px] font-semibold text-gray-500"
                        title={act.requisitos.slice(4).map((r) => etiquetaDe(r.nombreEpp)).join(", ")}
                      >
                        +{resto}
                      </span>
                    )}
                  </div>

                  {/* Verificación */}
                  <div className="self-center">
                    <CoberturaIA requisitos={act.requisitos} />
                  </div>

                  {/* Puntos */}
                  <div className="self-center text-xs">
                    {susPuntos.length === 0 ? (
                      <span className="inline-flex rounded px-2 py-1 font-semibold" style={{ background: "#f8eeee", color: "#a04440" }}>
                        Sin asignar
                      </span>
                    ) : (
                      <span className="text-gray-700" title={susPuntos.map((p) => p.nombre).join(", ")}>
                        <span className="font-semibold">{susPuntos[0].nombre}</span>
                        {susPuntos.length > 1 && <span className="text-gray-500"> +{susPuntos.length - 1} más</span>}
                      </span>
                    )}
                  </div>

                  {/* Acciones */}
                  <div className="flex items-center justify-end gap-1 self-center">
                    <button
                      onClick={() => setModal({ actividad: act })}
                      className="rounded-md border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 transition-colors hover:border-[#c97b32] hover:text-[#c97b32]"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => setConfirmEliminar(act)}
                      aria-label={`Eliminar ${act.nombre}`}
                      title="Eliminar"
                      className="rounded-md p-2 text-gray-400 transition-colors hover:bg-red-50 hover:text-[#a04440]"
                    >
                      <Icono d={D_BASURA} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Pie con leyenda (única en toda la página) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 bg-gray-50/70 px-6 py-3 text-xs text-gray-500">
          <span>
            {hayFiltros && !cargando
              ? `${filtradas.length} de ${actividades.length} actividades`
              : `${actividades.length} ${actividades.length === 1 ? "actividad" : "actividades"}`}
          </span>
          <span className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: VERDE }} /> Lo verifica la cámara
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: AMBAR }} /> Revisión manual
            </span>
          </span>
        </div>
      </section>

      {modal && (
        <ModalActividad
          key={modal.actividad?.id ?? "nueva"}
          actividad={modal.actividad}
          catalogo={catalogo}
          plantillas={plantillas}
          puntos={puntos}
          trabajadores={trabajadores}
          onCerrar={() => setModal(null)}
          onGuardado={async (nombre) => {
            setModal(null);
            setAviso({ texto: `Actividad "${nombre}" guardada.`, tipo: "ok" });
            await cargar();
          }}
          onRecargar={cargar}
        />
      )}

      <Dialog
        isOpen={!!confirmEliminar}
        onClose={() => !eliminando && setConfirmEliminar(null)}
        title="Eliminar actividad"
        footer={
          <>
            <button
              onClick={() => setConfirmEliminar(null)}
              disabled={eliminando}
              className="h-10 rounded-md border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-600 hover:bg-gray-50"
            >
              Cancelar
            </button>
            <button
              onClick={eliminarConfirmado}
              disabled={eliminando}
              className="h-10 rounded-md px-4 text-sm font-semibold text-white hover:brightness-95 disabled:opacity-50"
              style={{ background: ROJO }}
            >
              {eliminando ? "Eliminando…" : "Sí, eliminar"}
            </button>
          </>
        }
      >
        <p>
          ¿Eliminar la actividad <strong>{confirmEliminar?.nombre}</strong>?
          {confirmEliminar && puntosDe(confirmEliminar.id).length > 0 && (
            <> Está asignada a {puntosDe(confirmEliminar.id).length} {puntosDe(confirmEliminar.id).length === 1 ? "punto de control" : "puntos de control"}.</>
          )}{" "}
          Esta acción no se puede deshacer.
        </p>
      </Dialog>
    </div>
  );
}