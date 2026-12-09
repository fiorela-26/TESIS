"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { api, leerSesion } from "@/lib/api";
import BuscadorDireccion, { type DireccionElegida } from "@/components/BuscadorDireccion";
import MiniMapa from "@/components/MiniMapa";

/* Misma paleta del Inicio */
const NARANJA = "#c97b32";
const CARBON = "#252f3a";
const ROJO = "#c65b56";
const VERDE = "#648675";

interface Obra {
  id: number;
  nombre: string;
  direccion: string | null;
  latitud?: number | null;
  longitud?: number | null;
  activa: boolean;
  _count?: {
    puntosControl: number;
    usuarios: number;
  };
  puntosControl?: { id: number; nombre: string; ubicacion: string | null }[];
  usuarios?: { id: number; nombre: string; email: string; rol: string }[];
}

type Filtro = "TODAS" | "ACTIVAS" | "INACTIVAS" | "SIN_PUNTOS";
type Aviso = { texto: string; tipo: "ok" | "error" };

const ETIQUETA_ROL: Record<string, string> = {
  SUPERADMIN: "Superadmin",
  SUPERVISOR: "Supervisor",
  TRABAJADOR: "Trabajador",
};

const puntosDe = (o: Obra) => o._count?.puntosControl ?? 0;
const personalDe = (o: Obra) => o._count?.usuarios ?? 0;

/* ───────────── Íconos ───────────── */

const Icono = ({ d, className = "h-4 w-4" }: { d: string; className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={d} />
  </svg>
);
const D_MAS = "M12 4v16m8-8H4";
const D_BUSCAR = "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z";
const D_CERRAR = "M6 18L18 6M6 6l12 12";
const D_PIN =
  "M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0zM15 11a3 3 0 11-6 0 3 3 0 016 0z";
const D_FLECHA = "M9 5l7 7-7 7";
const D_ALERTA =
  "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z";

/* ───────────── Página ───────────── */

export default function ObrasPage() {
  const [obras, setObras] = useState<Obra[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("TODAS");

  const [modalCrearAbierto, setModalCrearAbierto] = useState(false);
  const [obraSeleccionada, setObraSeleccionada] = useState<Obra | null>(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [obraAConfirmar, setObraAConfirmar] = useState<Obra | null>(null);
  const [procesandoId, setProcesandoId] = useState<number | null>(null);

  const [nombre, setNombre] = useState("");
  const [direccion, setDireccion] = useState("");
  const [coordsObra, setCoordsObra] = useState<DireccionElegida | null>(null);
  const [esSuperadmin, setEsSuperadmin] = useState(false);
  useEffect(() => setEsSuperadmin(leerSesion()?.usuario.rol === "SUPERADMIN"), []);
  const [guardando, setGuardando] = useState(false);
  const [errorForm, setErrorForm] = useState("");

  const [aviso, setAviso] = useState<Aviso | null>(null);
  const nombreRef = useRef<HTMLInputElement>(null);

  /* La primera carga muestra esqueletos; las siguientes son silenciosas para que la lista no parpadee */
  const cargar = useCallback(async (silencioso = false) => {
    try {
      if (!silencioso) setCargando(true);
      setObras(await api<Obra[]>("/obras"));
      setErrorCarga(false);
    } catch (e) {
      console.error(e);
      setErrorCarga(true);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  /* Los avisos desaparecen solos */
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  /* Escape cierra el modal que esté abierto */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || guardando) return;
      setModalCrearAbierto(false);
      setObraSeleccionada(null);
      setObraAConfirmar(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [guardando]);

  useEffect(() => {
    if (modalCrearAbierto) nombreRef.current?.focus();
  }, [modalCrearAbierto]);

  const abrirCrear = () => {
    setErrorForm("");
    setModalCrearAbierto(true);
  };

  /* El detalle se abre al instante con lo que ya se tiene y se completa al llegar la respuesta */
  const abrirDetalle = async (obra: Obra) => {
    setObraSeleccionada(obra);
    setCargandoDetalle(true);
    try {
      const completa = await api<Obra>(`/obras/${obra.id}`);
      setObraSeleccionada((actual) => (actual?.id === obra.id ? completa : actual));
    } catch {
      setObraSeleccionada(null);
      setAviso({ texto: "No se pudo cargar el detalle de la obra.", tipo: "error" });
    } finally {
      setCargandoDetalle(false);
    }
  };

  const crearObra = async (e: React.FormEvent) => {
    e.preventDefault();
    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) {
      setErrorForm("Escribe el nombre de la obra.");
      return;
    }
    setErrorForm("");
    setGuardando(true);
    try {
      await api("/obras", {
        method: "POST",
        body: JSON.stringify({
          nombre: nombreLimpio,
          direccion: direccion.trim() || undefined,
          latitud: coordsObra?.latitud,
          longitud: coordsObra?.longitud,
        }),
      });
      setNombre("");
      setDireccion("");
      setCoordsObra(null);
      setModalCrearAbierto(false);
      setAviso({ texto: `Obra "${nombreLimpio}" creada.`, tipo: "ok" });
      await cargar(true);
    } catch (err) {
      setErrorForm(err instanceof Error ? err.message : "Error al crear la obra");
    } finally {
      setGuardando(false);
    }
  };

  const cambiarEstado = async (obra: Obra) => {
    setProcesandoId(obra.id);
    try {
      await api(`/obras/${obra.id}`, {
        method: "PATCH",
        body: JSON.stringify({ activa: !obra.activa }),
      });
      setAviso({ texto: `"${obra.nombre}" ${obra.activa ? "desactivada" : "activada"}.`, tipo: "ok" });
      await cargar(true);
    } catch (err) {
      setAviso({ texto: err instanceof Error ? err.message : "No se pudo actualizar la obra.", tipo: "error" });
    } finally {
      setProcesandoId(null);
      setObraAConfirmar(null);
    }
  };

  /* Activar es inmediato; desactivar pide confirmación */
  const pedirCambioEstado = (obra: Obra) => (obra.activa ? setObraAConfirmar(obra) : cambiarEstado(obra));

  const conteo = useMemo(
    () => ({
      TODAS: obras.length,
      ACTIVAS: obras.filter((o) => o.activa).length,
      INACTIVAS: obras.filter((o) => !o.activa).length,
      SIN_PUNTOS: obras.filter((o) => puntosDe(o) === 0).length,
    }),
    [obras],
  );

  const obrasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return obras.filter((o) => {
      const coincideBusqueda = !q || o.nombre.toLowerCase().includes(q) || (o.direccion ?? "").toLowerCase().includes(q);
      const coincideFiltro =
        filtro === "TODAS" ||
        (filtro === "ACTIVAS" && o.activa) ||
        (filtro === "INACTIVAS" && !o.activa) ||
        (filtro === "SIN_PUNTOS" && puntosDe(o) === 0);
      return coincideBusqueda && coincideFiltro;
    });
  }, [obras, busqueda, filtro]);

  const hayFiltros = busqueda.trim() !== "" || filtro !== "TODAS";
  const limpiarFiltros = () => {
    setBusqueda("");
    setFiltro("TODAS");
  };

  const FILTROS: { id: Filtro; etiqueta: string }[] = [
    { id: "TODAS", etiqueta: "Todas" },
    { id: "ACTIVAS", etiqueta: "Activas" },
    { id: "INACTIVAS", etiqueta: "Inactivas" },
    { id: "SIN_PUNTOS", etiqueta: "Sin puntos" },
  ];

  return (
    <div className="mx-auto min-h-screen max-w-7xl space-y-6 bg-[#f4f5f6] p-8 lg:p-12">
      {/* Encabezado */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">Obras</h1>
          <p className="mt-1.5 text-sm text-gray-500">Administra tus obras y revisa de un vistazo cuáles necesitan atención.</p>
        </div>
        {esSuperadmin && (
          <button
            onClick={abrirCrear}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-md px-5 text-sm font-semibold text-white transition hover:brightness-95"
            style={{ background: NARANJA }}
          >
            <Icono d={D_MAS} />
            Nueva obra
          </button>
        )}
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

      {errorCarga && (
        <div className="flex items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>No se pudo cargar la lista de obras.</span>
          <button onClick={() => cargar()} className="font-semibold underline">
            Reintentar
          </button>
        </div>
      )}

      {/* Indicadores */}
      <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm md:grid-cols-4">
        {[
          { etiqueta: "TOTAL DE OBRAS", valor: conteo.TODAS, nota: "Registradas" },
          { etiqueta: "ACTIVAS", valor: conteo.ACTIVAS, nota: "En operación", color: VERDE },
          { etiqueta: "INACTIVAS", valor: conteo.INACTIVAS, nota: "Pausadas o cerradas" },
          { etiqueta: "SIN PUNTOS", valor: conteo.SIN_PUNTOS, nota: conteo.SIN_PUNTOS ? "Necesitan configuración" : "Todas configuradas", alerta: conteo.SIN_PUNTOS > 0 },
        ].map((k, i) => (
          <div
            key={k.etiqueta}
            className={`relative p-6 ${i > 0 ? "md:border-l md:border-gray-200" : ""} ${i === 1 ? "border-l border-gray-200 md:border-l" : ""} ${i >= 2 ? "border-t border-gray-200 md:border-t-0" : ""}`}
          >
            {k.alerta && <div className="absolute inset-x-0 bottom-0 h-1" style={{ background: ROJO }} />}
            <p className="text-[10px] font-bold tracking-widest" style={{ color: k.alerta ? ROJO : "#6b7280" }}>
              {k.etiqueta}
            </p>
            <p className="mt-4 text-3xl font-bold text-gray-900">
              {cargando ? <span className="inline-block h-8 w-10 animate-pulse rounded bg-gray-200" /> : String(k.valor).padStart(2, "0")}
            </p>
            <p className="mt-2 text-xs text-gray-500">{k.nota}</p>
          </div>
        ))}
      </div>

      {/* Búsqueda y filtros */}
      <div className="flex flex-col gap-3 rounded-lg border border-gray-200 bg-white p-3 shadow-sm lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Icono d={D_BUSCAR} className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Buscar por nombre o dirección…"
            aria-label="Buscar obra"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="h-10 w-full rounded-md border border-transparent bg-gray-50 pl-9 pr-9 text-sm placeholder-gray-400 outline-none transition focus:border-[#c97b32] focus:bg-white focus:ring-2 focus:ring-[#c97b32]/20"
          />
          {busqueda && (
            <button
              onClick={() => setBusqueda("")}
              aria-label="Borrar búsqueda"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:text-gray-700"
            >
              <Icono d={D_CERRAR} className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
          {FILTROS.map((f) => {
            const activo = filtro === f.id;
            return (
              <button
                key={f.id}
                onClick={() => setFiltro(f.id)}
                aria-pressed={activo}
                className={`inline-flex h-9 items-center gap-2 rounded-md px-3 text-xs font-semibold transition-colors ${
                  activo ? "text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
                style={activo ? { background: CARBON } : undefined}
              >
                {f.etiqueta}
                <span className={`font-mono text-[11px] ${activo ? "text-white/70" : "text-gray-400"}`}>{conteo[f.id]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {!cargando && hayFiltros && obras.length > 0 && (
        <p className="-mt-2 text-xs text-gray-500">
          {obrasFiltradas.length} {obrasFiltradas.length === 1 ? "resultado" : "resultados"} ·{" "}
          <button onClick={limpiarFiltros} className="font-semibold hover:underline" style={{ color: NARANJA }}>
            Limpiar filtros
          </button>
        </p>
      )}

      {/* Lista */}
      {cargando ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3" aria-busy>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[230px] animate-pulse rounded-lg bg-gray-200" />
          ))}
        </div>
      ) : obras.length === 0 && !errorCarga ? (
        <div className="rounded-lg border border-dashed border-gray-300 bg-white px-6 py-16 text-center">
          <p className="text-base font-bold text-gray-900">Aún no hay obras registradas</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-gray-500">
            Crea la primera obra para poder asignarle puntos de control y personal.
          </p>
          <button
            onClick={abrirCrear}
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-md px-5 text-sm font-semibold text-white hover:brightness-95"
            style={{ background: NARANJA }}
          >
            <Icono d={D_MAS} />
            Crear primera obra
          </button>
        </div>
      ) : obrasFiltradas.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-white px-6 py-14 text-center">
          <p className="text-base font-bold text-gray-900">Ninguna obra coincide</p>
          <p className="mt-1 text-sm text-gray-500">Prueba con otro término o revisa los filtros.</p>
          <button onClick={limpiarFiltros} className="mt-4 text-sm font-semibold hover:underline" style={{ color: NARANJA }}>
            Limpiar filtros
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {obrasFiltradas.map((obra) => {
            const sinPuntos = puntosDe(obra) === 0;
            const ocupada = procesandoId === obra.id;
            return (
              <article
                key={obra.id}
                className={`flex flex-col overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm transition-shadow hover:shadow-md ${
                  obra.activa ? "" : "opacity-75"
                }`}
              >
                <div className="flex-1 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      onClick={() => abrirDetalle(obra)}
                      className="text-left text-base font-bold leading-snug text-gray-900 hover:underline"
                    >
                      {obra.nombre}
                    </button>
                    <span
                      className="inline-flex shrink-0 items-center gap-1.5 rounded px-2 py-1 text-[10px] font-bold"
                      style={obra.activa ? { background: "#edf3f0", color: "#496e5d" } : { background: "#f3f4f6", color: "#6b7280" }}
                    >
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: obra.activa ? VERDE : "#9ca3af" }} />
                      {obra.activa ? "ACTIVA" : "INACTIVA"}
                    </span>
                  </div>

                  <p className="mt-2 flex items-center gap-1.5 text-xs text-gray-500">
                    <Icono d={D_PIN} className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                    <span className="truncate">{obra.direccion || "Sin dirección"}</span>
                  </p>

                  <div className="mt-5 grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-[10px] font-bold tracking-widest text-gray-500">PUNTOS</p>
                      <p className="mt-1.5 text-3xl font-bold leading-none text-gray-900">{puntosDe(obra)}</p>
                    </div>
                    <div className="border-l border-gray-100 pl-4">
                      <p className="text-[10px] font-bold tracking-widest text-gray-500">PERSONAL</p>
                      <p className="mt-1.5 text-3xl font-bold leading-none text-gray-900">{personalDe(obra)}</p>
                    </div>
                  </div>

                  {sinPuntos && (
                    <Link
                      href={`/panel/puntos-control?obraId=${obra.id}`}
                      className="mt-4 flex items-center gap-2 rounded-md px-3 py-2 text-xs font-semibold hover:brightness-95"
                      style={{ background: "#f8eeee", color: "#a04440" }}
                    >
                      <Icono d={D_ALERTA} className="h-3.5 w-3.5 shrink-0" />
                      Sin puntos de control · Configurar
                    </Link>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-gray-100 bg-gray-50/70 px-5 py-3">
                  {esSuperadmin ? (
                  <button
                    onClick={() => pedirCambioEstado(obra)}
                    disabled={ocupada}
                    className={`text-xs font-semibold text-gray-500 transition-colors disabled:opacity-50 ${
                      obra.activa ? "hover:text-[#a04440]" : "hover:text-[#496e5d]"
                    }`}
                  >
                    {ocupada ? "Guardando…" : obra.activa ? "Desactivar" : "Activar"}
                  </button>
                  ) : (
                    <span />
                  )}
                  <button
                    onClick={() => abrirDetalle(obra)}
                    className="flex items-center gap-1 text-xs font-semibold hover:underline"
                    style={{ color: NARANJA }}
                  >
                    Ver detalle
                    <Icono d={D_FLECHA} className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* MODAL: crear obra */}
      {modalCrearAbierto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal aria-labelledby="titulo-crear">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => !guardando && setModalCrearAbierto(false)} />
          <div className="relative w-full max-w-md overflow-hidden rounded-lg bg-white shadow-2xl">
            <div className="flex items-start justify-between p-5 text-white" style={{ background: CARBON }}>
              <div>
                <h2 id="titulo-crear" className="text-lg font-bold tracking-tight">
                  Nueva obra
                </h2>
                <p className="mt-1 text-xs text-[#aab3bb]">Después podrás asignarle puntos de control y personal.</p>
              </div>
              <button
                onClick={() => setModalCrearAbierto(false)}
                disabled={guardando}
                aria-label="Cerrar"
                className="rounded p-1 text-[#99a4ad] hover:text-white"
              >
                <Icono d={D_CERRAR} className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={crearObra}>
              <div className="space-y-4 p-6">
                {errorForm && (
                  <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {errorForm}
                  </div>
                )}
                <div>
                  <label htmlFor="obra-nombre" className="mb-1.5 block text-[10px] font-bold tracking-widest text-gray-500">
                    NOMBRE DE LA OBRA
                  </label>
                  <input
                    id="obra-nombre"
                    ref={nombreRef}
                    type="text"
                    required
                    maxLength={120}
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    placeholder="Ej. Residencial Los Álamos"
                    className="h-11 w-full rounded-md border border-gray-300 px-3 text-sm outline-none transition focus:border-[#c97b32] focus:ring-2 focus:ring-[#c97b32]/20"
                  />
                </div>
                <div>
                  <label htmlFor="obra-direccion" className="mb-1.5 block text-[10px] font-bold tracking-widest text-gray-500">
                    DIRECCIÓN <span className="font-normal tracking-normal text-gray-400">(opcional)</span>
                  </label>
                  <BuscadorDireccion
                    id="obra-direccion"
                    valor={direccion}
                    onCambiarTexto={setDireccion}
                    onElegir={setCoordsObra}
                    placeholder="Ej. Av. Principal 123, Huánuco"
                  />
                  <p className="mt-1.5 text-xs text-gray-500">
                    {coordsObra ? "Ubicación en el mapa confirmada." : "Elige una opción de la lista para ubicarla en el mapa."}
                  </p>
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-gray-100 bg-gray-50 px-6 py-4">
                <button
                  type="button"
                  onClick={() => setModalCrearAbierto(false)}
                  disabled={guardando}
                  className="h-10 rounded-md border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-600 hover:bg-gray-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardando || !nombre.trim()}
                  className="h-10 rounded-md px-5 text-sm font-semibold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
                  style={{ background: NARANJA }}
                >
                  {guardando ? "Creando…" : "Crear obra"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: confirmar desactivación */}
      {obraAConfirmar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="alertdialog" aria-modal aria-labelledby="titulo-confirmar">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setObraAConfirmar(null)} />
          <div className="relative w-full max-w-sm rounded-lg bg-white p-6 shadow-2xl">
            <h2 id="titulo-confirmar" className="text-base font-bold text-gray-900">
              ¿Desactivar esta obra?
            </h2>
            <p className="mt-2 text-sm text-gray-500">
              <strong className="text-gray-800">{obraAConfirmar.nombre}</strong> pasará a estado inactiva. Podrás reactivarla cuando quieras.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setObraAConfirmar(null)}
                className="h-10 rounded-md border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-600 hover:bg-gray-50"
              >
                Cancelar
              </button>
              <button
                onClick={() => cambiarEstado(obraAConfirmar)}
                disabled={procesandoId === obraAConfirmar.id}
                className="h-10 rounded-md px-4 text-sm font-semibold text-white hover:brightness-95 disabled:opacity-50"
                style={{ background: ROJO }}
              >
                {procesandoId === obraAConfirmar.id ? "Desactivando…" : "Desactivar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: detalle */}
      {obraSeleccionada && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal aria-labelledby="titulo-detalle">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setObraSeleccionada(null)} />
          <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg bg-white shadow-2xl">
            <div className="flex shrink-0 items-start justify-between p-6 text-white" style={{ background: CARBON }}>
              <div className="min-w-0">
                <p className="mb-1 text-[10px] font-bold tracking-widest" style={{ color: NARANJA }}>
                  DETALLE DE LA OBRA
                </p>
                <h2 id="titulo-detalle" className="text-2xl font-bold tracking-tight">
                  {obraSeleccionada.nombre}
                </h2>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-[#aab3bb]">
                  <Icono d={D_PIN} className="h-3.5 w-3.5 shrink-0" />
                  {obraSeleccionada.direccion || "Sin dirección"}
                </p>
              </div>
              <button
                onClick={() => setObraSeleccionada(null)}
                aria-label="Cerrar"
                className="rounded p-1 text-[#99a4ad] hover:text-white"
              >
                <Icono d={D_CERRAR} className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto bg-[#f4f5f6] p-6">
              {obraSeleccionada.latitud != null && obraSeleccionada.longitud != null && (
                <MiniMapa latitud={obraSeleccionada.latitud} longitud={obraSeleccionada.longitud} titulo={obraSeleccionada.nombre} alto={180} />
              )}
              <div className="grid grid-cols-3 overflow-hidden rounded-lg border border-gray-200 bg-white">
                {[
                  { e: "ESTADO", v: obraSeleccionada.activa ? "Activa" : "Inactiva", c: obraSeleccionada.activa ? VERDE : "#6b7280" },
                  { e: "PUNTOS DE CONTROL", v: String(puntosDe(obraSeleccionada)) },
                  { e: "PERSONAL", v: String(personalDe(obraSeleccionada)) },
                ].map((d, i) => (
                  <div key={d.e} className={`p-4 ${i > 0 ? "border-l border-gray-200" : ""}`}>
                    <p className="text-[10px] font-bold tracking-widest text-gray-500">{d.e}</p>
                    <p className="mt-2 text-xl font-bold text-gray-900" style={d.c ? { color: d.c } : undefined}>
                      {d.v}
                    </p>
                  </div>
                ))}
              </div>

              <section>
                <h3 className="mb-3 text-[10px] font-bold tracking-widest text-gray-500">PUNTOS DE CONTROL</h3>
                {cargandoDetalle ? (
                  <div className="h-14 animate-pulse rounded-lg bg-gray-200" />
                ) : obraSeleccionada.puntosControl && obraSeleccionada.puntosControl.length > 0 ? (
                  <ul className="overflow-hidden rounded-lg border border-gray-200 bg-white">
                    {obraSeleccionada.puntosControl.map((p) => (
                      <li key={p.id} className="flex items-center gap-3 border-b border-gray-100 px-4 py-3 last:border-b-0">
                        <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: NARANJA }} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-gray-800">{p.nombre}</p>
                          <p className="truncate text-xs text-gray-500">{p.ubicacion || "Sin ubicación"}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="rounded-lg border border-dashed border-gray-300 bg-white px-4 py-5 text-center text-sm text-gray-500">
                    No hay puntos de control asignados.
                  </p>
                )}
              </section>

              <section>
                <h3 className="mb-3 text-[10px] font-bold tracking-widest text-gray-500">PERSONAL VINCULADO</h3>
                {cargandoDetalle ? (
                  <div className="h-14 animate-pulse rounded-lg bg-gray-200" />
                ) : obraSeleccionada.usuarios && obraSeleccionada.usuarios.length > 0 ? (
                  <ul className="overflow-hidden rounded-lg border border-gray-200 bg-white">
                    {obraSeleccionada.usuarios.map((u) => (
                      <li key={u.id} className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 last:border-b-0">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#465460] text-xs font-bold text-white">
                            {u.nombre.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-gray-800">{u.nombre}</p>
                            <p className="truncate text-xs text-gray-500">{u.email}</p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded bg-gray-100 px-2 py-1 text-[10px] font-bold text-gray-600">
                          {(ETIQUETA_ROL[u.rol] ?? u.rol).toUpperCase()}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="rounded-lg border border-dashed border-gray-300 bg-white px-4 py-5 text-center text-sm text-gray-500">
                    No hay personal asignado.
                  </p>
                )}
              </section>
            </div>

            <div className="flex shrink-0 justify-end gap-3 border-t border-gray-200 bg-white px-6 py-4">
              <button
                onClick={() => setObraSeleccionada(null)}
                className="h-10 rounded-md border border-gray-300 bg-white px-5 text-sm font-semibold text-gray-600 hover:bg-gray-50"
              >
                Cerrar
              </button>
              <Link
                href={`/panel/puntos-control?obraId=${obraSeleccionada.id}`}
                className="inline-flex h-10 items-center rounded-md px-5 text-sm font-semibold text-white hover:brightness-95"
                style={{ background: NARANJA }}
              >
                Ver puntos de control
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
