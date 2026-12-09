"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, leerSesion } from "@/lib/api";
import { Dialog } from "@/components/ui/dialog";
import AsignarTareaModal from "@/components/AsignarTareaModal";
import MiniMapa from "@/components/MiniMapa";
import { etiquetaEpp } from "@/lib/epp";

/* Misma paleta del Inicio */
const NARANJA = "#c97b32";
const CARBON = "#252f3a";
const ROJO = "#c65b56";
const VERDE = "#648675";

type Estado = "PENDIENTE" | "APROBADA" | "RECHAZADA" | "EN_CAMPO" | "FINALIZADA";

interface Papeleta {
  id: number;
  tarea: string;
  destino: string;
  estado: Estado;
  fechaSolicitud: string;
  horaEstimadaRetorno: string;
  motivoRechazo?: string | null;
  minutosEnCampo?: number | null;
  trabajador: { id: number; nombre: string; email: string };
  aprobador?: { nombre: string } | null;
  asignadaPor?: { nombre: string } | null;
  latitud?: number | null;
  longitud?: number | null;
  actividad?: { id: number; nombre: string; requisitos: { nombreEpp: string; esRequerido: boolean }[] } | null;
}

type Aviso = { texto: string; tipo: "ok" | "error" };

const ESTILO_ESTADO: Record<Estado, { bg: string; fg: string; texto: string }> = {
  PENDIENTE: { bg: "#fbf3e0", fg: "#8a6a1f", texto: "PENDIENTE" },
  APROBADA: { bg: "#e8eef5", fg: "#35597f", texto: "APROBADA" },
  EN_CAMPO: { bg: "#f7ebdd", fg: "#9a5b1f", texto: "EN CAMPO" },
  FINALIZADA: { bg: "#edf3f0", fg: "#496e5d", texto: "FINALIZADA" },
  RECHAZADA: { bg: "#f8eeee", fg: "#a04440", texto: "RECHAZADA" },
};

const FILTROS: { id: "TODOS" | Estado; etiqueta: string }[] = [
  { id: "TODOS", etiqueta: "Todas" },
  { id: "PENDIENTE", etiqueta: "Pendientes" },
  { id: "APROBADA", etiqueta: "Aprobadas" },
  { id: "EN_CAMPO", etiqueta: "En campo" },
  { id: "FINALIZADA", etiqueta: "Finalizadas" },
  { id: "RECHAZADA", etiqueta: "Rechazadas" },
];

const codigo = (id: number) => `PAP-${id.toString().padStart(4, "0")}`;
const fmtFechaHora = (iso: string) =>
  new Date(iso).toLocaleString("es-PE", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const fmtHora = (iso: string) => new Date(iso).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" });

/* Valor "ahora" para el input datetime-local (hora de Lima, no UTC) */
const ahoraLocal = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

const entrada =
  "h-12 w-full rounded-md border border-gray-300 bg-white px-3 text-base outline-none transition focus:border-[#c97b32] focus:ring-2 focus:ring-[#c97b32]/20 sm:h-11 sm:text-sm";

const Icono = ({ d, className = "h-4 w-4" }: { d: string; className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={d} />
  </svg>
);
const D_MAS = "M12 4v16m8-8H4";
const D_BUSCAR = "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z";
const D_CERRAR = "M6 18L18 6M6 6l12 12";
const D_RELOJ = "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z";
const D_PIN =
  "M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0zM15 11a3 3 0 11-6 0 3 3 0 016 0z";

function Insignia({ estado }: { estado: Estado }) {
  const e = ESTILO_ESTADO[estado];
  return (
    <span className="inline-flex shrink-0 rounded px-2 py-1 text-[10px] font-bold" style={{ background: e.bg, color: e.fg }}>
      {e.texto}
    </span>
  );
}

export default function PapeletasPage() {
  const [papeletas, setPapeletas] = useState<Papeleta[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState("");
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<"TODOS" | Estado>("TODOS");

  const [modalCrear, setModalCrear] = useState(false);
  const [modalAsignar, setModalAsignar] = useState(false);
  const [seleccionada, setSeleccionada] = useState<Papeleta | null>(null);
  const [rechazando, setRechazando] = useState<Papeleta | null>(null);
  const [motivo, setMotivo] = useState("");
  const [procesandoId, setProcesandoId] = useState<number | null>(null);

  const [tarea, setTarea] = useState("");
  const [destino, setDestino] = useState("");
  const [horaRetorno, setHoraRetorno] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [errorForm, setErrorForm] = useState("");

  const sesion = leerSesion();
  const esTrabajador = sesion?.usuario.rol === "TRABAJADOR";
  const esSupervisor = sesion?.usuario.rol === "SUPERVISOR";

  /* La primera carga muestra esqueletos; las siguientes son silenciosas */
  const cargar = useCallback(async (silencioso = false) => {
    try {
      if (!silencioso) setCargando(true);
      setPapeletas(await api<Papeleta[]>("/papeletas"));
      setErrorCarga("");
    } catch (err) {
      setErrorCarga(err instanceof Error ? err.message : "No se pudieron cargar las papeletas");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  /* El supervisor ve las solicitudes nuevas sin recargar */
  useEffect(() => {
    if (!esSupervisor) return;
    const id = setInterval(() => cargar(true), 15000);
    return () => clearInterval(id);
  }, [esSupervisor, cargar]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || guardando) return;
      setModalCrear(false);
      setSeleccionada(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [guardando]);

  const abrirCrear = () => {
    setErrorForm("");
    setHoraRetorno("");
    setModalCrear(true);
  };

  const crearPapeleta = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = tarea.trim();
    const d = destino.trim();
    if (!t || !d) {
      setErrorForm("Completa la tarea y el destino.");
      return;
    }
    const retorno = new Date(horaRetorno);
    if (isNaN(retorno.getTime()) || retorno.getTime() <= Date.now()) {
      setErrorForm("La hora de retorno debe ser posterior a la hora actual.");
      return;
    }
    setErrorForm("");
    setGuardando(true);
    try {
      await api("/papeletas", {
        method: "POST",
        // toISOString() evita el desfase de 5 horas: el servidor recibe la hora real de Lima
        body: JSON.stringify({ tarea: t, destino: d, horaEstimadaRetorno: retorno.toISOString() }),
      });
      setTarea("");
      setDestino("");
      setHoraRetorno("");
      setModalCrear(false);
      setAviso({ texto: "Papeleta enviada. Espera la aprobación de tu supervisor.", tipo: "ok" });
      await cargar(true);
    } catch (err) {
      setErrorForm(err instanceof Error ? err.message : "No se pudo crear la papeleta");
    } finally {
      setGuardando(false);
    }
  };

  /* Devuelve true si la acción funcionó, para cerrar los modales solo en ese caso */
  const accion = async (p: Papeleta, ruta: string, ok: string, body?: object): Promise<boolean> => {
    setProcesandoId(p.id);
    try {
      await api(`/papeletas/${p.id}/${ruta}`, {
        method: "PATCH",
        body: body ? JSON.stringify(body) : undefined,
      });
      setAviso({ texto: ok, tipo: "ok" });
      setSeleccionada(null);
      await cargar(true);
      return true;
    } catch (err) {
      setAviso({ texto: err instanceof Error ? err.message : "No se pudo completar la acción.", tipo: "error" });
      return false;
    } finally {
      setProcesandoId(null);
    }
  };

  const confirmarRechazo = async () => {
    if (!rechazando || !motivo.trim()) return;
    const ok = await accion(rechazando, "rechazar", "Papeleta rechazada.", { motivo: motivo.trim() });
    if (ok) {
      setRechazando(null);
      setMotivo("");
    }
  };

  const conteo = useMemo(() => {
    const c: Record<string, number> = { TODOS: papeletas.length };
    for (const p of papeletas) c[p.estado] = (c[p.estado] ?? 0) + 1;
    return c;
  }, [papeletas]);

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return papeletas
      .filter((p) => {
        const coincide =
          !q ||
          p.tarea.toLowerCase().includes(q) ||
          p.destino.toLowerCase().includes(q) ||
          p.trabajador.nombre.toLowerCase().includes(q) ||
          codigo(p.id).toLowerCase().includes(q);
        return coincide && (filtro === "TODOS" || p.estado === filtro);
      })
      .sort((a, b) => {
        // El supervisor ve primero lo que debe resolver
        if (esSupervisor && (a.estado === "PENDIENTE") !== (b.estado === "PENDIENTE")) {
          return a.estado === "PENDIENTE" ? -1 : 1;
        }
        return new Date(b.fechaSolicitud).getTime() - new Date(a.fechaSolicitud).getTime();
      });
  }, [papeletas, busqueda, filtro, esSupervisor]);

  const hayFiltros = busqueda.trim() !== "" || filtro !== "TODOS";
  const limpiar = () => {
    setBusqueda("");
    setFiltro("TODOS");
  };

  const retrasada = (p: Papeleta) => p.estado === "EN_CAMPO" && new Date(p.horaEstimadaRetorno).getTime() < Date.now();

  /* Botones de acción según rol y estado; se reutilizan en tarjeta, tabla y detalle */
  const acciones = (p: Papeleta, grande = false) => {
    const ocupada = procesandoId === p.id;
    const base = `${grande ? "h-11 flex-1" : "h-9"} rounded-md px-4 text-xs font-semibold text-white transition hover:brightness-95 disabled:opacity-50 sm:text-sm`;
    if (esSupervisor && p.estado === "PENDIENTE") {
      return (
        <>
          <button
            onClick={() => setRechazando(p)}
            disabled={ocupada}
            className={`${grande ? "h-11 flex-1" : "h-9"} rounded-md border border-red-200 bg-white px-4 text-xs font-semibold text-[#a04440] hover:bg-red-50 disabled:opacity-50 sm:text-sm`}
          >
            Rechazar
          </button>
          <button
            onClick={() => accion(p, "aprobar", "Papeleta aprobada.")}
            disabled={ocupada}
            className={base}
            style={{ background: VERDE }}
          >
            {ocupada ? "Guardando…" : "Aprobar"}
          </button>
        </>
      );
    }
    if (esTrabajador && p.estado === "APROBADA") {
      return (
        <button
          onClick={() => accion(p, "salida", "Salida registrada. ¡Buen trabajo!")}
          disabled={ocupada}
          className={base}
          style={{ background: NARANJA }}
        >
          {ocupada ? "Guardando…" : "Registrar salida"}
        </button>
      );
    }
    if (esTrabajador && p.estado === "EN_CAMPO") {
      return (
        <button
          onClick={() => accion(p, "retorno", "Retorno registrado.")}
          disabled={ocupada}
          className={base}
          style={{ background: CARBON }}
        >
          {ocupada ? "Guardando…" : "Registrar retorno"}
        </button>
      );
    }
    return null;
  };

  return (
    <div className="mx-auto min-h-screen max-w-7xl space-y-5 bg-[#f4f5f6] p-4 sm:space-y-6 sm:p-8 lg:p-12">
      {/* Encabezado */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
            {esTrabajador ? "Mis papeletas" : "Papeletas"}
          </h1>
          <p className="mt-1.5 text-sm text-gray-500">
            {esTrabajador ? "Solicita permiso para salir a campo." : "Aprueba o rechaza las solicitudes de tu personal."}
          </p>
        </div>
        {!esTrabajador && (
          <button
            onClick={() => setModalAsignar(true)}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-md px-5 text-sm font-semibold text-white transition hover:brightness-95 md:h-11"
            style={{ background: NARANJA }}
          >
            <Icono d={D_MAS} />
            Asignar tarea
          </button>
        )}
        {esTrabajador && (
          <button
            onClick={abrirCrear}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-md px-5 text-sm font-semibold text-white transition hover:brightness-95 md:h-11"
            style={{ background: NARANJA }}
          >
            <Icono d={D_MAS} />
            Nueva papeleta
          </button>
        )}
      </div>

      {/* Aviso flotante */}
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
          { e: "TOTAL", v: conteo.TODOS ?? 0, n: "Registradas" },
          {
            e: esSupervisor ? "POR APROBAR" : "PENDIENTES",
            v: conteo.PENDIENTE ?? 0,
            n: "Esperando respuesta",
            alerta: esSupervisor && (conteo.PENDIENTE ?? 0) > 0,
          },
          { e: "EN CAMPO", v: conteo.EN_CAMPO ?? 0, n: "Fuera de obra ahora" },
          { e: "FINALIZADAS", v: conteo.FINALIZADA ?? 0, n: "Con retorno registrado", color: VERDE },
        ].map((k, i) => (
          <div
            key={k.e}
            className={`relative p-4 sm:p-6 ${i % 2 === 1 ? "border-l border-gray-200" : ""} ${i > 0 ? "md:border-l md:border-gray-200" : ""} ${i >= 2 ? "border-t border-gray-200 md:border-t-0" : ""}`}
          >
            {k.alerta && <div className="absolute inset-x-0 bottom-0 h-1" style={{ background: NARANJA }} />}
            <p className="text-[10px] font-bold tracking-widest" style={{ color: k.alerta ? NARANJA : "#6b7280" }}>
              {k.e}
            </p>
            <p className="mt-3 text-3xl font-bold text-gray-900" style={k.color ? { color: k.color } : undefined}>
              {cargando ? (
                <span className="inline-block h-8 w-10 animate-pulse rounded bg-gray-200" />
              ) : (
                String(k.v).padStart(2, "0")
              )}
            </p>
            <p className="mt-1.5 text-xs text-gray-500">{k.n}</p>
          </div>
        ))}
      </div>

      {/* Lista */}
      <section className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
        <div className="space-y-3 border-b border-gray-100 p-4">
          <div className="relative">
            <Icono d={D_BUSCAR} className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Buscar por tarea, destino o trabajador…"
              aria-label="Buscar papeleta"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="h-11 w-full rounded-md border border-transparent bg-gray-50 pl-9 pr-9 text-base outline-none transition placeholder:text-gray-400 focus:border-[#c97b32] focus:bg-white focus:ring-2 focus:ring-[#c97b32]/20 sm:text-sm"
            />
            {busqueda && (
              <button
                onClick={() => setBusqueda("")}
                aria-label="Borrar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-gray-400 hover:text-gray-700"
              >
                <Icono d={D_CERRAR} className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* En el celular los filtros se deslizan con el dedo */}
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filtrar por estado">
            {FILTROS.map((f) => {
              const activo = filtro === f.id;
              return (
                <button
                  key={f.id}
                  onClick={() => setFiltro(f.id)}
                  aria-pressed={activo}
                  className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-md px-3 text-xs font-semibold transition-colors sm:h-9 ${
                    activo ? "text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                  style={activo ? { background: CARBON } : undefined}
                >
                  {f.etiqueta}
                  <span className={`font-mono text-[11px] ${activo ? "text-white/70" : "text-gray-400"}`}>
                    {conteo[f.id] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {cargando ? (
          <div className="space-y-3 p-4" aria-busy>
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-lg bg-gray-100" />
            ))}
          </div>
        ) : papeletas.length === 0 && !errorCarga ? (
          <div className="px-6 py-16 text-center">
            <p className="text-base font-bold text-gray-900">Aún no hay papeletas</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-gray-500">
              {esTrabajador
                ? "Cuando necesites salir a campo, crea una papeleta y tu supervisor la aprobará."
                : "Aquí aparecerán las solicitudes de tu personal."}
            </p>
            {esTrabajador && (
              <button
                onClick={abrirCrear}
                className="mt-5 inline-flex h-11 items-center gap-2 rounded-md px-5 text-sm font-semibold text-white hover:brightness-95"
                style={{ background: NARANJA }}
              >
                <Icono d={D_MAS} />
                Crear mi primera papeleta
              </button>
            )}
          </div>
        ) : filtradas.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-base font-bold text-gray-900">Ninguna papeleta coincide</p>
            {hayFiltros && (
              <button onClick={limpiar} className="mt-3 text-sm font-semibold hover:underline" style={{ color: NARANJA }}>
                Limpiar filtros
              </button>
            )}
          </div>
        ) : (
          <>
            {/* TARJETAS (celular y tablet) */}
            <ul className="divide-y divide-gray-100 md:hidden">
              {filtradas.map((p) => (
                <li key={p.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <button onClick={() => setSeleccionada(p)} className="min-w-0 text-left">
                      <p className="font-mono text-[11px] text-gray-400">{codigo(p.id)}</p>
                      <p className="mt-0.5 text-base font-bold leading-snug text-gray-900">{p.tarea}</p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-gray-500">
                        <Icono d={D_PIN} className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                        <span className="truncate">{p.destino}</span>
                      </p>
                    </button>
                    <Insignia estado={p.estado} />
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                    {!esTrabajador && <span className="font-semibold text-gray-700">{p.trabajador.nombre}</span>}
                    <span className="flex items-center gap-1.5">
                      <Icono d={D_RELOJ} className="h-3.5 w-3.5" />
                      Retorno {fmtHora(p.horaEstimadaRetorno)}
                    </span>
                    {retrasada(p) && (
                      <span className="rounded px-2 py-0.5 text-[10px] font-bold" style={{ background: "#f8eeee", color: "#a04440" }}>
                        RETRASADA
                      </span>
                    )}
                  </div>

                  {p.estado === "RECHAZADA" && p.motivoRechazo && (
                    <p className="rounded-md px-3 py-2 text-xs" style={{ background: "#f8eeee", color: "#a04440" }}>
                      <strong>Motivo:</strong> {p.motivoRechazo}
                    </p>
                  )}

                  <div className="flex gap-2">
                    {acciones(p, true)}
                    {!acciones(p, true) && (
                      <button
                        onClick={() => setSeleccionada(p)}
                        className="h-11 flex-1 rounded-md border border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:bg-gray-50"
                      >
                        Ver detalle
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            {/* TABLA (escritorio) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-100 bg-gray-50/70 text-[10px] font-bold tracking-widest text-gray-500">
                  <tr>
                    {!esTrabajador && <th className="px-6 py-3">TRABAJADOR</th>}
                    <th className="px-6 py-3">TAREA / DESTINO</th>
                    <th className="px-6 py-3">SOLICITADA</th>
                    <th className="px-6 py-3">RETORNO EST.</th>
                    <th className="px-6 py-3">ESTADO</th>
                    <th className="px-6 py-3 text-right">ACCIONES</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtradas.map((p) => (
                    <tr key={p.id} className="transition-colors hover:bg-gray-50/60">
                      {!esTrabajador && <td className="px-6 py-4 font-medium text-gray-900">{p.trabajador.nombre}</td>}
                      <td className="px-6 py-4">
                        <button onClick={() => setSeleccionada(p)} className="text-left hover:underline">
                          <p className="font-bold text-gray-900">{p.tarea}</p>
                        </button>
                        <p className="text-xs text-gray-500">{p.destino}</p>
                      </td>
                      <td className="px-6 py-4 font-mono text-xs text-gray-500">{fmtFechaHora(p.fechaSolicitud)}</td>
                      <td className="px-6 py-4 font-mono text-xs text-gray-500">
                        {fmtHora(p.horaEstimadaRetorno)}
                        {retrasada(p) && (
                          <span className="ml-2 rounded px-1.5 py-0.5 font-sans text-[10px] font-bold" style={{ background: "#f8eeee", color: "#a04440" }}>
                            RETRASADA
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <Insignia estado={p.estado} />
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-2">
                          {acciones(p)}
                          <button
                            onClick={() => setSeleccionada(p)}
                            className="h-9 rounded-md border border-gray-200 px-3 text-xs font-semibold text-gray-700 transition-colors hover:border-[#c97b32] hover:text-[#c97b32]"
                          >
                            Detalle
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="border-t border-gray-100 bg-gray-50/70 px-6 py-3 text-xs text-gray-500">
          {hayFiltros && !cargando ? `${filtradas.length} de ${papeletas.length} papeletas` : `${papeletas.length} papeletas`}
        </div>
      </section>

      {modalAsignar && (
        <AsignarTareaModal
          onCerrar={() => setModalAsignar(false)}
          onAsignada={() => {
            setModalAsignar(false);
            setAviso({ texto: "Tarea asignada al trabajador.", tipo: "ok" });
            cargar(true);
          }}
        />
      )}

      {/* MODAL: crear papeleta */}
      {modalCrear && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal aria-labelledby="titulo-crear">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => !guardando && setModalCrear(false)} />
          <div className="relative flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-xl bg-white shadow-2xl sm:rounded-lg">
            <div className="flex shrink-0 items-start justify-between p-5 text-white" style={{ background: CARBON }}>
              <div>
                <p className="mb-1 text-[10px] font-bold tracking-widest" style={{ color: NARANJA }}>
                  NUEVA SOLICITUD
                </p>
                <h2 id="titulo-crear" className="text-lg font-bold tracking-tight">
                  Salida a campo
                </h2>
              </div>
              <button onClick={() => setModalCrear(false)} disabled={guardando} aria-label="Cerrar" className="rounded p-1 text-[#99a4ad] hover:text-white">
                <Icono d={D_CERRAR} className="h-5 w-5" />
              </button>
            </div>

            <form id="form-papeleta" onSubmit={crearPapeleta} className="flex-1 space-y-4 overflow-y-auto p-6">
              {errorForm && (
                <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {errorForm}
                </div>
              )}
              <div>
                <label htmlFor="pap-tarea" className="mb-1.5 block text-[10px] font-bold tracking-widest text-gray-500">
                  TAREA A REALIZAR
                </label>
                <input
                  id="pap-tarea"
                  type="text"
                  required
                  maxLength={120}
                  autoFocus
                  value={tarea}
                  onChange={(e) => setTarea(e.target.value)}
                  placeholder="Ej. Traer cemento"
                  className={entrada}
                />
              </div>
              <div>
                <label htmlFor="pap-destino" className="mb-1.5 block text-[10px] font-bold tracking-widest text-gray-500">
                  DESTINO
                </label>
                <input
                  id="pap-destino"
                  type="text"
                  required
                  maxLength={120}
                  value={destino}
                  onChange={(e) => setDestino(e.target.value)}
                  placeholder="Ej. Almacén Central"
                  className={entrada}
                />
              </div>
              <div>
                <label htmlFor="pap-retorno" className="mb-1.5 block text-[10px] font-bold tracking-widest text-gray-500">
                  HORA ESTIMADA DE RETORNO
                </label>
                <input
                  id="pap-retorno"
                  type="datetime-local"
                  required
                  min={ahoraLocal()}
                  value={horaRetorno}
                  onChange={(e) => setHoraRetorno(e.target.value)}
                  className={entrada}
                />
              </div>
            </form>

            <div className="flex shrink-0 gap-3 border-t border-gray-100 bg-gray-50 px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => setModalCrear(false)}
                disabled={guardando}
                className="h-11 flex-1 rounded-md border border-gray-300 bg-white text-sm font-semibold text-gray-600 hover:bg-gray-50 sm:flex-none sm:px-5"
              >
                Cancelar
              </button>
              <button
                type="submit"
                form="form-papeleta"
                disabled={guardando}
                className="h-11 flex-1 rounded-md text-sm font-semibold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none sm:px-5"
                style={{ background: NARANJA }}
              >
                {guardando ? "Enviando…" : "Enviar solicitud"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: detalle */}
      {seleccionada && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal aria-labelledby="titulo-detalle">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setSeleccionada(null)} />
          <div className="relative flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-xl bg-white shadow-2xl sm:rounded-lg">
            <div className="flex shrink-0 items-start justify-between p-5 text-white" style={{ background: CARBON }}>
              <div>
                <p className="mb-1 text-[10px] font-bold tracking-widest" style={{ color: NARANJA }}>
                  DETALLE DE LA PAPELETA
                </p>
                <h2 id="titulo-detalle" className="font-mono text-lg font-bold">
                  {codigo(seleccionada.id)}
                </h2>
              </div>
              <button onClick={() => setSeleccionada(null)} aria-label="Cerrar" className="rounded p-1 text-[#99a4ad] hover:text-white">
                <Icono d={D_CERRAR} className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto bg-[#f4f5f6] p-6">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[10px] font-bold tracking-widest text-gray-500">TRABAJADOR</p>
                  <p className="mt-1 text-sm font-medium text-gray-900">{seleccionada.trabajador.nombre}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold tracking-widest text-gray-500">ESTADO</p>
                  <div className="mt-1">
                    <Insignia estado={seleccionada.estado} />
                  </div>
                </div>
              </div>
              <div>
                <p className="text-[10px] font-bold tracking-widest text-gray-500">TAREA Y DESTINO</p>
                <p className="mt-1 text-sm font-medium text-gray-900">
                  {seleccionada.tarea} → {seleccionada.destino}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[10px] font-bold tracking-widest text-gray-500">SOLICITADA</p>
                  <p className="mt-1 text-sm text-gray-900">{fmtFechaHora(seleccionada.fechaSolicitud)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold tracking-widest text-gray-500">RETORNO ESTIMADO</p>
                  <p className="mt-1 text-sm text-gray-900">{fmtFechaHora(seleccionada.horaEstimadaRetorno)}</p>
                </div>
              </div>
              {seleccionada.actividad && (
                <div>
                  <p className="text-[10px] font-bold tracking-widest text-gray-500">ACTIVIDAD Y EPP</p>
                  <p className="mt-1 text-sm font-medium text-gray-900">{seleccionada.actividad.nombre}</p>
                  <p className="mt-0.5 text-xs text-gray-600">
                    {seleccionada.actividad.requisitos.filter((r) => r.esRequerido).map((r) => etiquetaEpp(r.nombreEpp)).join(" · ") || "Sin EPP definido"}
                  </p>
                </div>
              )}
              {seleccionada.asignadaPor && (
                <div>
                  <p className="text-[10px] font-bold tracking-widest text-gray-500">ASIGNADA POR</p>
                  <p className="mt-1 text-sm text-gray-900">{seleccionada.asignadaPor.nombre}</p>
                </div>
              )}
              {seleccionada.latitud != null && seleccionada.longitud != null && (
                <MiniMapa latitud={seleccionada.latitud} longitud={seleccionada.longitud} titulo={seleccionada.destino} />
              )}
              {seleccionada.aprobador && (
                <div>
                  <p className="text-[10px] font-bold tracking-widest text-gray-500">RESUELTA POR</p>
                  <p className="mt-1 text-sm text-gray-900">{seleccionada.aprobador.nombre}</p>
                </div>
              )}
              {seleccionada.motivoRechazo && (
                <div className="rounded-md border px-3 py-2.5 text-xs" style={{ background: "#f8eeee", borderColor: `${ROJO}55`, color: "#a04440" }}>
                  <strong>Motivo del rechazo:</strong> {seleccionada.motivoRechazo}
                </div>
              )}
              {/* != null evita que se imprima un "0" suelto cuando son 0 minutos */}
              {seleccionada.minutosEnCampo != null && (
                <div className="rounded-md border border-gray-200 bg-white px-3 py-2.5 text-xs text-gray-800">
                  <strong>Tiempo en campo:</strong> {seleccionada.minutosEnCampo} minutos
                </div>
              )}
              {retrasada(seleccionada) && (
                <div className="rounded-md px-3 py-2.5 text-xs font-semibold" style={{ background: "#f8eeee", color: "#a04440" }}>
                  Superó la hora estimada de retorno.
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap gap-2 border-t border-gray-200 bg-white px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {acciones(seleccionada, true)}
              <button
                onClick={() => setSeleccionada(null)}
                className="h-11 flex-1 rounded-md border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-600 hover:bg-gray-50"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DIÁLOGO: motivo de rechazo */}
      <Dialog
        isOpen={!!rechazando}
        onClose={() => {
          if (procesandoId) return;
          setRechazando(null);
          setMotivo("");
        }}
        title="Rechazar papeleta"
        footer={
          <>
            <button
              onClick={() => {
                setRechazando(null);
                setMotivo("");
              }}
              disabled={!!procesandoId}
              className="h-10 rounded-md border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-600 hover:bg-gray-50"
            >
              Cancelar
            </button>
            <button
              disabled={!motivo.trim() || !!procesandoId}
              onClick={confirmarRechazo}
              className="h-10 rounded-md px-4 text-sm font-semibold text-white hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
              style={{ background: ROJO }}
            >
              {procesandoId ? "Rechazando…" : "Confirmar rechazo"}
            </button>
          </>
        }
      >
        <p className="mb-3 text-sm">Indica el motivo para que el trabajador lo vea:</p>
        <textarea
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          className="h-24 w-full resize-none rounded-md border border-gray-300 p-3 text-base outline-none focus:border-[#c97b32] focus:ring-2 focus:ring-[#c97b32]/20 sm:text-sm"
          placeholder="Ej. Falta el EPP necesario para la tarea."
        />
      </Dialog>
    </div>
  );
}
