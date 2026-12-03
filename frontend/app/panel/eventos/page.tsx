"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, leerSesion } from "@/lib/api";
import { Dialog } from "@/components/ui/dialog";

/* Con el proxy de Next (next.config.ts) las fotos salen por /api igual que el resto */
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";

/* Misma paleta del Inicio */
const NARANJA = "#c97b32";
const CARBON = "#252f3a";
const ROJO = "#c65b56";
const VERDE = "#648675";

interface CatalogoEpp {
  nombreEpp: string;
  etiqueta: string;
  esDetectableIA: boolean;
}

type EstadoEvento = "PENDIENTE" | "ATENDIDA" | "FALSO_POSITIVO";

interface EventoEpp {
  id: number;
  resultado: "CONFORME" | "INFRACCION";
  eppFaltantes: string[];
  fotoUrl: string | null;
  fechaHora: string;
  comentario?: string | null;
  estado: EstadoEvento;
  puntoControl: { id: number; nombre: string; obraId: number };
}

type Aviso = { texto: string; tipo: "ok" | "error" };

const PAGINA = 30;

const codigo = (id: number) => `EV-${id.toString().padStart(6, "0")}`;
const fmtFechaHora = (iso: string) =>
  new Date(iso).toLocaleString("es-PE", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

/* Fecha local YYYY-MM-DD (toISOString usa UTC y en Lima corre el día por la noche) */
const fechaLocal = (iso: string) => new Date(iso).toLocaleDateString("en-CA");

const ESTILO_ESTADO: Record<EstadoEvento, { bg: string; fg: string; texto: string }> = {
  PENDIENTE: { bg: "#fbf3e0", fg: "#8a6a1f", texto: "PENDIENTE" },
  ATENDIDA: { bg: "#edf3f0", fg: "#496e5d", texto: "ATENDIDA" },
  FALSO_POSITIVO: { bg: "#f3f4f6", fg: "#6b7280", texto: "FALSO POSITIVO" },
};

const Icono = ({ d, className = "h-4 w-4" }: { d: string; className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={d} />
  </svg>
);
const D_BUSCAR = "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z";
const D_CERRAR = "M6 18L18 6M6 6l12 12";
const D_REFRESCAR =
  "M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15";
const D_BASURA =
  "M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16";

const entrada =
  "h-11 w-full rounded-md border border-gray-200 bg-gray-50 px-3 text-base text-gray-700 outline-none transition focus:border-[#c97b32] focus:bg-white focus:ring-2 focus:ring-[#c97b32]/20 sm:text-sm";

function ChipResultado({ r }: { r: EventoEpp["resultado"] }) {
  return (
    <span
      className="inline-flex shrink-0 rounded px-2 py-1 text-[10px] font-bold"
      style={r === "INFRACCION" ? { background: "#f8eeee", color: "#a04440" } : { background: "#edf3f0", color: "#496e5d" }}
    >
      {r === "INFRACCION" ? "INFRACCIÓN" : "CONFORME"}
    </span>
  );
}

function ChipEstado({ ev }: { ev: EventoEpp }) {
  // Un conforme no necesita revisión, así que no muestra estado
  if (ev.resultado === "CONFORME") return <span className="text-xs text-gray-400">—</span>;
  const e = ESTILO_ESTADO[ev.estado];
  return (
    <span className="inline-flex shrink-0 rounded px-2 py-1 text-[10px] font-bold" style={{ background: e.bg, color: e.fg }}>
      {e.texto}
    </span>
  );
}

function Chips<T extends string>({
  valor,
  opciones,
  onCambio,
  etiqueta,
}: {
  valor: T;
  opciones: { id: T; texto: string }[];
  onCambio: (v: T) => void;
  etiqueta: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="hidden w-16 shrink-0 text-[10px] font-bold tracking-widest text-gray-500 sm:block">{etiqueta}</span>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="group" aria-label={etiqueta}>
        {opciones.map((o) => {
          const activo = valor === o.id;
          return (
            <button
              key={o.id}
              onClick={() => onCambio(o.id)}
              aria-pressed={activo}
              className={`h-10 shrink-0 rounded-md px-3 text-xs font-semibold transition-colors sm:h-9 ${
                activo ? "text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
              style={activo ? { background: CARBON } : undefined}
            >
              {o.texto}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function EventosPage() {
  const [eventos, setEventos] = useState<EventoEpp[]>([]);
  const [catalogo, setCatalogo] = useState<CatalogoEpp[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState("");
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const [busqueda, setBusqueda] = useState("");
  const [filtroResultado, setFiltroResultado] = useState<"TODOS" | "INFRACCION" | "CONFORME">("TODOS");
  const [filtroEstado, setFiltroEstado] = useState<"TODOS" | EstadoEvento>("TODOS");
  const [filtroEpp, setFiltroEpp] = useState("TODOS");
  const [filtroFecha, setFiltroFecha] = useState("");
  const [limite, setLimite] = useState(PAGINA);

  const [seleccionado, setSeleccionado] = useState<EventoEpp | null>(null);
  const [confirmarEliminar, setConfirmarEliminar] = useState<EventoEpp | null>(null);
  const [procesando, setProcesando] = useState(false);

  const sesion = leerSesion();
  const puedeEliminar = sesion?.usuario.rol === "SUPERADMIN" || sesion?.usuario.rol === "SUPERVISOR";

  const cargar = useCallback(async (silencioso = false) => {
    try {
      if (!silencioso) setCargando(true);
      const [evs, cat] = await Promise.all([
        api<EventoEpp[]>("/eventos-epp"),
        api<CatalogoEpp[]>("/actividades/catalogo"),
      ]);
      setEventos(evs);
      setCatalogo(cat);
      setErrorCarga("");
    } catch (e) {
      setErrorCarga(e instanceof Error ? e.message : "Error al cargar los eventos");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
    // Llegan eventos nuevos sin tocar nada ni perder los filtros
    const id = setInterval(() => cargar(true), 10000);
    return () => clearInterval(id);
  }, [cargar]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSeleccionado(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const etiquetaDe = (clave: string) => catalogo.find((c) => c.nombreEpp === clave)?.etiqueta ?? clave;

  const cambiarEstado = async (ev: EventoEpp, nuevo: "ATENDIDA" | "FALSO_POSITIVO") => {
    setProcesando(true);
    try {
      await api(`/eventos-epp/${ev.id}/estado`, { method: "PATCH", body: JSON.stringify({ estado: nuevo }) });
      setAviso({ texto: nuevo === "ATENDIDA" ? "Evento marcado como atendido." : "Evento descartado como falso positivo.", tipo: "ok" });
      setSeleccionado(null);
      await cargar(true);
    } catch (err) {
      setAviso({ texto: err instanceof Error ? err.message : "No se pudo actualizar el evento.", tipo: "error" });
    } finally {
      setProcesando(false);
    }
  };

  const eliminar = async () => {
    if (!confirmarEliminar) return;
    setProcesando(true);
    try {
      await api(`/eventos-epp/${confirmarEliminar.id}`, { method: "DELETE" });
      setAviso({ texto: `Evento ${codigo(confirmarEliminar.id)} eliminado.`, tipo: "ok" });
      setConfirmarEliminar(null);
      await cargar(true);
    } catch (err) {
      setAviso({ texto: err instanceof Error ? err.message : "No se pudo eliminar el evento.", tipo: "error" });
    } finally {
      setProcesando(false);
    }
  };

  /* Indicadores (sobre los eventos cargados) */
  const infracciones = eventos.filter((e) => e.resultado === "INFRACCION");
  const pendientes = infracciones.filter((e) => e.estado === "PENDIENTE").length;
  const conformes = eventos.length - infracciones.length;

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return eventos.filter((ev) => {
      if (q && !ev.puntoControl.nombre.toLowerCase().includes(q) && !codigo(ev.id).toLowerCase().includes(q)) return false;
      if (filtroResultado !== "TODOS" && ev.resultado !== filtroResultado) return false;
      if (filtroEstado !== "TODOS" && (ev.resultado === "CONFORME" || ev.estado !== filtroEstado)) return false;
      if (filtroEpp !== "TODOS" && !ev.eppFaltantes.includes(filtroEpp)) return false;
      if (filtroFecha && fechaLocal(ev.fechaHora) !== filtroFecha) return false;
      return true;
    });
  }, [eventos, busqueda, filtroResultado, filtroEstado, filtroEpp, filtroFecha]);

  const visibles = filtrados.slice(0, limite);
  const hayFiltros =
    busqueda.trim() !== "" || filtroResultado !== "TODOS" || filtroEstado !== "TODOS" || filtroEpp !== "TODOS" || filtroFecha !== "";
  const limpiar = () => {
    setBusqueda("");
    setFiltroResultado("TODOS");
    setFiltroEstado("TODOS");
    setFiltroEpp("TODOS");
    setFiltroFecha("");
    setLimite(PAGINA);
  };

  const faltantes = (ev: EventoEpp) =>
    ev.eppFaltantes.length === 0 ? (
      <span className="text-xs text-gray-400">—</span>
    ) : (
      <div className="flex flex-wrap gap-1">
        {ev.eppFaltantes.map((e) => (
          <span key={e} className="rounded border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-700">
            {etiquetaDe(e)}
          </span>
        ))}
      </div>
    );

  return (
    <div className="mx-auto min-h-screen max-w-7xl space-y-5 bg-[#f4f5f6] p-4 sm:space-y-6 sm:p-8 lg:p-12">
      {/* Encabezado */}
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">Eventos de EPP</h1>
          <p className="mt-1.5 text-sm text-gray-500">Registro de detecciones y evidencias de la cámara.</p>
        </div>
        <button
          onClick={() => cargar()}
          aria-label="Actualizar"
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-md border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-700 shadow-sm transition-colors hover:bg-gray-50"
        >
          <Icono d={D_REFRESCAR} />
          <span className="hidden sm:inline">Actualizar</span>
        </button>
      </div>

      {aviso && (
        <div
          role="status"
          className={`fixed bottom-6 left-1/2 z-[60] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm font-medium shadow-lg ${
            aviso.tipo === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {aviso.texto}
          <button onClick={() => setAviso(null)} aria-label="Cerrar aviso" className="opacity-60 hover:opacity-100">
            <Icono d={D_CERRAR} className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {errorCarga && (
        <div className="flex items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{errorCarga}</span>
          <button onClick={() => cargar()} className="shrink-0 font-semibold underline">
            Reintentar
          </button>
        </div>
      )}

      {/* Indicadores */}
      <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm md:grid-cols-4">
        {[
          { e: "REGISTROS", v: eventos.length, n: "Últimos cargados" },
          { e: "POR REVISAR", v: pendientes, n: pendientes ? "Infracciones pendientes" : "Todo revisado", alerta: pendientes > 0 },
          { e: "INFRACCIONES", v: infracciones.length, n: "Falta de EPP" },
          { e: "CONFORMES", v: conformes, n: "EPP completo", color: VERDE },
        ].map((k, i) => (
          <div
            key={k.e}
            className={`relative p-4 sm:p-6 ${i % 2 === 1 ? "border-l border-gray-200" : ""} ${i > 0 ? "md:border-l md:border-gray-200" : ""} ${i >= 2 ? "border-t border-gray-200 md:border-t-0" : ""}`}
          >
            {k.alerta && <div className="absolute inset-x-0 bottom-0 h-1" style={{ background: ROJO }} />}
            <p className="text-[10px] font-bold tracking-widest" style={{ color: k.alerta ? ROJO : "#6b7280" }}>
              {k.e}
            </p>
            <p className="mt-3 text-3xl font-bold text-gray-900" style={k.color ? { color: k.color } : undefined}>
              {cargando ? <span className="inline-block h-8 w-10 animate-pulse rounded bg-gray-200" /> : String(k.v).padStart(2, "0")}
            </p>
            <p className="mt-1.5 text-xs text-gray-500">{k.n}</p>
          </div>
        ))}
      </div>

      <section className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
        {/* Filtros */}
        <div className="space-y-3 border-b border-gray-100 p-4">
          <div className="relative">
            <Icono d={D_BUSCAR} className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Buscar por código o punto de control…"
              aria-label="Buscar evento"
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value);
                setLimite(PAGINA);
              }}
              className="h-11 w-full rounded-md border border-transparent bg-gray-50 pl-9 pr-9 text-base outline-none transition placeholder:text-gray-400 focus:border-[#c97b32] focus:bg-white focus:ring-2 focus:ring-[#c97b32]/20 sm:text-sm"
            />
            {busqueda && (
              <button onClick={() => setBusqueda("")} aria-label="Borrar búsqueda" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-gray-400 hover:text-gray-700">
                <Icono d={D_CERRAR} className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <select aria-label="EPP faltante" value={filtroEpp} onChange={(e) => { setFiltroEpp(e.target.value); setLimite(PAGINA); }} className={entrada}>
              <option value="TODOS">Cualquier EPP</option>
              {catalogo.map((c) => (
                <option key={c.nombreEpp} value={c.nombreEpp}>
                  {c.etiqueta}
                </option>
              ))}
            </select>
            <input type="date" aria-label="Fecha" value={filtroFecha} onChange={(e) => { setFiltroFecha(e.target.value); setLimite(PAGINA); }} className={entrada} />
          </div>

          <Chips
            etiqueta="RESULTADO"
            valor={filtroResultado}
            onCambio={(v) => { setFiltroResultado(v); setLimite(PAGINA); }}
            opciones={[
              { id: "TODOS", texto: "Todos" },
              { id: "INFRACCION", texto: "Infracciones" },
              { id: "CONFORME", texto: "Conformes" },
            ]}
          />
          <Chips
            etiqueta="ESTADO"
            valor={filtroEstado}
            onCambio={(v) => { setFiltroEstado(v); setLimite(PAGINA); }}
            opciones={[
              { id: "TODOS", texto: "Todos" },
              { id: "PENDIENTE", texto: "Pendientes" },
              { id: "ATENDIDA", texto: "Atendidos" },
              { id: "FALSO_POSITIVO", texto: "Falsos positivos" },
            ]}
          />
        </div>

        {cargando ? (
          <div className="space-y-3 p-4" aria-busy>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-lg bg-gray-100" />
            ))}
          </div>
        ) : eventos.length === 0 && !errorCarga ? (
          <div className="px-6 py-16 text-center">
            <p className="text-base font-bold text-gray-900">Aún no hay eventos</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-gray-500">
              Aparecerán cuando el detector registre una visita en un punto de control.
            </p>
          </div>
        ) : filtrados.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-base font-bold text-gray-900">Ningún evento coincide</p>
            <button onClick={limpiar} className="mt-3 text-sm font-semibold hover:underline" style={{ color: NARANJA }}>
              Limpiar filtros
            </button>
          </div>
        ) : (
          <>
            {/* TARJETAS (celular y tablet) */}
            <ul className="divide-y divide-gray-100 md:hidden">
              {visibles.map((ev) => (
                <li key={ev.id} className="relative p-4 pl-5">
                  <div className="absolute inset-y-0 left-0 w-1" style={{ background: ev.resultado === "INFRACCION" ? ROJO : VERDE }} />
                  <button onClick={() => setSeleccionado(ev)} className="block w-full space-y-2 text-left">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-gray-900">{ev.puntoControl.nombre}</p>
                        <p className="font-mono text-[11px] text-gray-400">
                          {codigo(ev.id)} · {fmtFechaHora(ev.fechaHora)}
                        </p>
                      </div>
                      <ChipResultado r={ev.resultado} />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      {faltantes(ev)}
                      <ChipEstado ev={ev} />
                    </div>
                  </button>
                </li>
              ))}
            </ul>

            {/* TABLA (escritorio) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-100 bg-gray-50/70 text-[10px] font-bold tracking-widest text-gray-500">
                  <tr>
                    <th className="px-6 py-3">CÓDIGO / FECHA</th>
                    <th className="px-6 py-3">PUNTO DE CONTROL</th>
                    <th className="px-6 py-3">RESULTADO</th>
                    <th className="px-6 py-3">EPP FALTANTE</th>
                    <th className="px-6 py-3">ESTADO</th>
                    <th className="px-6 py-3 text-right">ACCIONES</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {visibles.map((ev) => (
                    <tr key={ev.id} className="transition-colors hover:bg-gray-50/60">
                      <td className="whitespace-nowrap px-6 py-4">
                        <p className="font-mono text-xs font-bold text-gray-900">{codigo(ev.id)}</p>
                        <p className="text-xs text-gray-500">{fmtFechaHora(ev.fechaHora)}</p>
                      </td>
                      <td className="px-6 py-4 font-medium text-gray-800">{ev.puntoControl.nombre}</td>
                      <td className="px-6 py-4">
                        <ChipResultado r={ev.resultado} />
                      </td>
                      <td className="px-6 py-4">{faltantes(ev)}</td>
                      <td className="px-6 py-4">
                        <ChipEstado ev={ev} />
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => setSeleccionado(ev)}
                            className="h-9 rounded-md border border-gray-200 px-3 text-xs font-semibold text-gray-700 transition-colors hover:border-[#c97b32] hover:text-[#c97b32]"
                          >
                            Detalle
                          </button>
                          {puedeEliminar && (
                            <button
                              onClick={() => setConfirmarEliminar(ev)}
                              aria-label={`Eliminar ${codigo(ev.id)}`}
                              title="Eliminar"
                              className="rounded-md p-2 text-gray-400 transition-colors hover:bg-red-50 hover:text-[#a04440]"
                            >
                              <Icono d={D_BASURA} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {filtrados.length > visibles.length && (
              <div className="border-t border-gray-100 p-4 text-center">
                <button
                  onClick={() => setLimite((l) => l + PAGINA)}
                  className="h-11 rounded-md border border-gray-300 bg-white px-6 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Mostrar más ({filtrados.length - visibles.length} restantes)
                </button>
              </div>
            )}
          </>
        )}

        <div className="flex items-center justify-between border-t border-gray-100 bg-gray-50/70 px-6 py-3 text-xs text-gray-500">
          <span>
            {hayFiltros && !cargando ? `${filtrados.length} de ${eventos.length} eventos` : `${eventos.length} eventos`}
          </span>
          {hayFiltros && (
            <button onClick={limpiar} className="font-semibold hover:underline" style={{ color: NARANJA }}>
              Limpiar filtros
            </button>
          )}
        </div>
      </section>

      {/* MODAL: detalle */}
      {seleccionado && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal aria-labelledby="titulo-evento">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setSeleccionado(null)} />
          <div className="relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-xl bg-white shadow-2xl sm:rounded-lg">
            <div className="flex shrink-0 items-start justify-between p-5 text-white" style={{ background: CARBON }}>
              <div>
                <p className="mb-1 text-[10px] font-bold tracking-widest" style={{ color: NARANJA }}>
                  DETALLE DEL EVENTO
                </p>
                <h2 id="titulo-evento" className="font-mono text-lg font-bold">
                  {codigo(seleccionado.id)}
                </h2>
              </div>
              <button onClick={() => setSeleccionado(null)} aria-label="Cerrar" className="rounded p-1 text-[#99a4ad] hover:text-white">
                <Icono d={D_CERRAR} className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto bg-[#f4f5f6] p-6">
              <div className="flex min-h-[200px] items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-100">
                {seleccionado.fotoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`${API_URL}${seleccionado.fotoUrl}`} alt="Evidencia" className="max-h-[360px] w-auto object-contain" />
                ) : (
                  <span className="px-6 text-center text-sm text-gray-400">
                    {seleccionado.resultado === "CONFORME" ? "Los registros conformes no guardan fotografía." : "Sin fotografía."}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[10px] font-bold tracking-widest text-gray-500">FECHA Y HORA</p>
                  <p className="mt-1 text-sm text-gray-900">{new Date(seleccionado.fechaHora).toLocaleString("es-PE")}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold tracking-widest text-gray-500">PUNTO DE CONTROL</p>
                  <p className="mt-1 text-sm text-gray-900">{seleccionado.puntoControl.nombre}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold tracking-widest text-gray-500">RESULTADO</p>
                  <div className="mt-1">
                    <ChipResultado r={seleccionado.resultado} />
                  </div>
                </div>
                <div>
                  <p className="text-[10px] font-bold tracking-widest text-gray-500">EPP FALTANTE</p>
                  <div className="mt-1">{faltantes(seleccionado)}</div>
                </div>
              </div>

              {seleccionado.comentario && (
                <div className="rounded-md border px-3 py-2.5 text-xs" style={{ background: "#fbf3e0", borderColor: "#e8d49a", color: "#8a6a1f" }}>
                  <strong>Nota:</strong> {seleccionado.comentario}
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap gap-2 border-t border-gray-200 bg-white px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {seleccionado.resultado === "INFRACCION" && seleccionado.estado === "PENDIENTE" ? (
                <>
                  <button
                    onClick={() => cambiarEstado(seleccionado, "FALSO_POSITIVO")}
                    disabled={procesando}
                    className="h-11 flex-1 rounded-md border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    Falso positivo
                  </button>
                  <button
                    onClick={() => cambiarEstado(seleccionado, "ATENDIDA")}
                    disabled={procesando}
                    className="h-11 flex-1 rounded-md px-4 text-sm font-semibold text-white transition hover:brightness-95 disabled:opacity-50"
                    style={{ background: NARANJA }}
                  >
                    {procesando ? "Guardando…" : "Marcar atendida"}
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setSeleccionado(null)}
                  className="h-11 flex-1 rounded-md px-4 text-sm font-semibold text-white"
                  style={{ background: CARBON }}
                >
                  Cerrar
                </button>
              )}
              {puedeEliminar && (
                <button
                  onClick={() => {
                    setConfirmarEliminar(seleccionado);
                    setSeleccionado(null);
                  }}
                  className="h-11 rounded-md border border-red-200 bg-white px-4 text-sm font-semibold text-[#a04440] hover:bg-red-50"
                >
                  Eliminar
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DIÁLOGO: confirmar eliminación */}
      <Dialog
        isOpen={!!confirmarEliminar}
        onClose={() => !procesando && setConfirmarEliminar(null)}
        title="Eliminar evento"
        footer={
          <>
            <button
              onClick={() => setConfirmarEliminar(null)}
              disabled={procesando}
              className="h-10 rounded-md border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-600 hover:bg-gray-50"
            >
              Cancelar
            </button>
            <button
              onClick={eliminar}
              disabled={procesando}
              className="h-10 rounded-md px-4 text-sm font-semibold text-white hover:brightness-95 disabled:opacity-50"
              style={{ background: ROJO }}
            >
              {procesando ? "Eliminando…" : "Sí, eliminar"}
            </button>
          </>
        }
      >
        <p>
          ¿Eliminar el evento <strong>{confirmarEliminar && codigo(confirmarEliminar.id)}</strong>? Esta acción no se puede deshacer.
        </p>
      </Dialog>
    </div>
  );
}