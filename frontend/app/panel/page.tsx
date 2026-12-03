"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { api, leerSesion } from "@/lib/api";

const MapaSelector = dynamic(() => import("@/components/MapaSelector"), { ssr: false });
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";

const NARANJA = "#c97b32";
const CARBON = "#252f3a";
const ROJO = "#c65b56";
const VERDE = "#648675";
const SEGUNDOS_SIN_SENAL = 15;

type EstadoAlerta = "PENDIENTE" | "ATENDIDA" | "FALSO_POSITIVO";

interface EventoEpp {
  id: number;
  resultado: "CONFORME" | "INFRACCION";
  eppFaltantes: string[];
  fotoUrl: string | null;
  fechaHora: string;
  estado?: EstadoAlerta;
  puntoControl: { id: number; nombre: string; obraId: number };
}

interface PuntoControl {
  id: number;
  nombre: string;
  ubicacion: string | null;
  latitud?: number | null;
  longitud?: number | null;
  estadoDetector?: string;
  estadoCamara?: string;
  ultimoLatido?: string | null;
}

/* Un detector está en línea si su último latido es reciente. Si el endpoint no envía el latido, usa el estado guardado. */
function estaEnLinea(p: PuntoControl): boolean {
  if (p.ultimoLatido) {
    return (Date.now() - new Date(p.ultimoLatido).getTime()) / 1000 < SEGUNDOS_SIN_SENAL;
  }
  return p.estadoDetector === "DISPONIBLE";
}

const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" });

/* ───────────── Piezas pequeñas ───────────── */

function Tarjeta({
  titulo,
  subtitulo,
  accion,
  children,
  className = "",
}: {
  titulo: string;
  subtitulo?: string;
  accion?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-lg border border-gray-200 bg-white shadow-sm ${className}`}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 px-4 py-4 sm:gap-4 sm:px-6">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-gray-900">{titulo}</h2>
          {subtitulo && <p className="mt-0.5 text-xs text-gray-500">{subtitulo}</p>}
        </div>
        {accion}
      </header>
      {children}
    </section>
  );
}

function GraficoHoras({ infracciones }: { infracciones: EventoEpp[] }) {
  const porHora = Array.from(
    { length: 24 },
    (_, h) => infracciones.filter((e) => new Date(e.fechaHora).getHours() === h).length,
  );
  const max = Math.max(...porHora, 1);
  const pico = porHora.indexOf(Math.max(...porHora));
  const hayDatos = infracciones.length > 0;

  return (
    <div className="px-6 pb-5 pt-4">
      <div className="mb-3 flex items-baseline justify-between text-xs text-gray-500">
        <span>{hayDatos ? `${infracciones.length} en total` : "Sin infracciones hoy"}</span>
        {hayDatos && (
          <span>
            Hora pico: <strong className="text-gray-800">{String(pico).padStart(2, "0")}:00</strong> ({max})
          </span>
        )}
      </div>

      <div className="flex h-28 items-end gap-1" role="img" aria-label="Infracciones por hora del día">
        {porHora.map((n, h) => (
          <div
            key={h}
            title={`${String(h).padStart(2, "0")}:00 · ${n} infracción${n === 1 ? "" : "es"}`}
            className="flex-1 rounded-sm"
            style={{
              height: n ? `${Math.max((n / max) * 100, 6)}%` : "3px",
              background: n === 0 ? "#e5e7eb" : h === pico ? ROJO : `${ROJO}73`,
            }}
          />
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-gray-400">
        <span>00h</span>
        <span>06h</span>
        <span>12h</span>
        <span>18h</span>
        <span>23h</span>
      </div>
    </div>
  );
}

/* ───────────── Página ───────────── */

export default function PanelPage() {
  const [eventos, setEventos] = useState<EventoEpp[]>([]);
  const [puntos, setPuntos] = useState<PuntoControl[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(false);
  const [ahora, setAhora] = useState<Date | null>(null);
  const [nombre, setNombre] = useState<string | undefined>();

  useEffect(() => {
    setNombre(leerSesion()?.usuario.nombre);
  }, []);

  const cargar = useCallback(async () => {
    try {
      const [eventosData, puntosData] = await Promise.all([
        api<EventoEpp[]>("/eventos-epp"),
        api<PuntoControl[]>("/puntos-control"),
      ]);
      setEventos(eventosData);
      setPuntos(puntosData);
      setError(false);
    } catch (e) {
      console.error(e);
      setError(true);
    } finally {
      setAhora(new Date());
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
    const timer = setInterval(cargar, 10000);
    return () => clearInterval(timer);
  }, [cargar]);

  /* Todo se calcula sobre HOY, para que las etiquetas digan la verdad */
  const hoy = new Date().toDateString();
  const eventosHoy = eventos.filter((e) => new Date(e.fechaHora).toDateString() === hoy);
  const infraccionesHoy = eventosHoy.filter((e) => e.resultado === "INFRACCION");
  const conformesHoy = eventosHoy.length - infraccionesHoy.length;
  const pendientesHoy = infraccionesHoy.filter((e) => !e.estado || e.estado === "PENDIENTE");
  const cumplimiento = eventosHoy.length ? Math.round((conformesHoy / eventosHoy.length) * 100) : null;

  const enLinea = puntos.filter(estaEnLinea).length;
  const recientes = eventos.slice(0, 5);
  const puntoTieneInfraccion = (id: number) => infraccionesHoy.some((e) => e.puntoControl.id === id);

  const primerNombre = nombre?.split(" ")[0];
  const fechaLarga = (ahora ?? new Date()).toLocaleDateString("es-PE", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <div className="mx-auto min-h-screen max-w-7xl space-y-6 bg-[#f4f5f6] p-4 sm:p-8 lg:p-12">
      {/* Encabezado */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">
            {primerNombre ? `Hola, ${primerNombre}` : "Inicio"}
          </h1>
          <p className="mt-1.5 text-sm text-gray-500">
            <span className="first-letter:uppercase">{fechaLarga}</span>. Así va la seguridad en tus obras hoy.
          </p>
        </div>

        <div className="flex flex-col items-start gap-1.5 md:items-end">
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-semibold ${
              puntos.length === 0
                ? "border-gray-200 bg-white text-gray-500"
                : enLinea > 0
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                puntos.length === 0 ? "bg-gray-400" : enLinea > 0 ? "bg-emerald-500" : "bg-red-500"
              }`}
            />
            {puntos.length === 0
              ? "Sin puntos de control"
              : enLinea > 0
                ? `${enLinea} de ${puntos.length} cámaras en línea`
                : "Sin señal de los detectores"}
          </span>
          {ahora && (
            <span className="text-xs text-gray-400">
              Actualizado {ahora.toLocaleTimeString("es-PE", { hour12: false })}
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          No se pudo actualizar la información. Se reintentará automáticamente.
        </div>
      )}

      {cargando ? (
        <div className="space-y-6" aria-busy>
          <div className="h-[184px] animate-pulse rounded-lg bg-gray-200" />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div className="h-80 animate-pulse rounded-lg bg-gray-200" />
            <div className="h-80 animate-pulse rounded-lg bg-gray-200" />
          </div>
        </div>
      ) : (
        <>
          {/* Indicadores del día */}
          <div className="grid grid-cols-1 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm md:grid-cols-5">
            <div className="p-6 text-white" style={{ background: CARBON }}>
              <p className="text-[10px] font-bold tracking-widest text-[#8997a2]">CUMPLIMIENTO HOY</p>
              <p className="mt-4 text-4xl font-bold">{cumplimiento === null ? "—" : `${cumplimiento}%`}</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-[#84cc16]" style={{ width: `${cumplimiento ?? 0}%` }} />
              </div>
              <p className="mt-2 text-xs text-[#8997a2]">
                {eventosHoy.length ? `${conformesHoy} de ${eventosHoy.length} accesos conformes` : "Aún no hay accesos hoy"}
              </p>
            </div>

            <div className="border-b border-gray-200 p-6 md:border-b-0 md:border-r">
              <p className="text-[10px] font-bold tracking-widest text-gray-500">ACCESOS VERIFICADOS</p>
              <p className="mt-4 text-3xl font-bold text-gray-900">{eventosHoy.length}</p>
              <p className="mt-2 text-xs text-gray-500">Registrados hoy</p>
            </div>

            <div className="border-b border-gray-200 p-6 md:border-b-0 md:border-r">
              <p className="text-[10px] font-bold tracking-widest text-gray-500">CONFORMES</p>
              <p className="mt-4 text-3xl font-bold text-gray-900">{conformesHoy}</p>
              <p className="mt-2 text-xs text-gray-500">Con EPP completo</p>
            </div>

            <div className="relative border-b border-gray-200 p-6 md:border-b-0 md:border-r">
              <div className="absolute inset-x-0 bottom-0 h-1" style={{ background: ROJO }} />
              <p className="text-[10px] font-bold tracking-widest" style={{ color: ROJO }}>
                OBSERVACIONES
              </p>
              <p className="mt-4 text-3xl font-bold text-gray-900">{String(infraccionesHoy.length).padStart(2, "0")}</p>
              <p className="mt-2 text-xs text-gray-500">
                {pendientesHoy.length > 0 ? `${pendientesHoy.length} sin atender` : "Todas atendidas"}
              </p>
            </div>

            <div className="p-6">
              <p className="text-[10px] font-bold tracking-widest text-gray-500">CÁMARAS EN LÍNEA</p>
              <p className="mt-4 text-3xl font-bold text-gray-900">
                {String(enLinea).padStart(2, "0")}
                <span className="text-lg text-gray-400">/{String(puntos.length).padStart(2, "0")}</span>
              </p>
              <p className="mt-2 text-xs text-gray-500">Con señal reciente</p>
            </div>
          </div>

          {/* Fila principal */}
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div className="min-w-0 space-y-6">
              <Tarjeta titulo="Infracciones por hora" subtitulo="Distribución de las observaciones de hoy">
                <GraficoHoras infracciones={infraccionesHoy} />
              </Tarjeta>

              <Tarjeta
                titulo="Actividad de EPP"
                subtitulo="Últimos registros"
                accion={
                  <Link href="/panel/eventos" className="text-xs font-semibold hover:underline" style={{ color: NARANJA }}>
                    Ver todos
                  </Link>
                }
              >
                {recientes.length === 0 ? (
                  <p className="p-8 text-center text-sm text-gray-500">No hay actividad reciente.</p>
                ) : (
                  <ul>
                    {recientes.map((e) => {
                      const inf = e.resultado === "INFRACCION";
                      return (
                        <li
                          key={e.id}
                          className="flex flex-wrap items-center gap-3 border-b border-gray-100 px-4 py-3.5 last:border-b-0 hover:bg-gray-50 sm:flex-nowrap sm:gap-4 sm:px-6"
                        >
                          {inf && e.fotoUrl ? (
                            <img
                              src={`${API_URL}${e.fotoUrl}`}
                              alt="Evidencia"
                              className="h-11 w-14 shrink-0 rounded-md border border-gray-200 object-cover sm:w-16"
                            />
                          ) : (
                            <div className="h-11 w-1 shrink-0 rounded-full" style={{ background: inf ? ROJO : VERDE }} />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-gray-800">
                              {inf ? `Falta: ${e.eppFaltantes.join(", ")}` : "EPP requerido detectado"}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-gray-500">{e.puntoControl.nombre}</p>
                          </div>
                          <div className="ml-auto flex shrink-0 items-center gap-2">
                            <span className="font-mono text-xs text-gray-500">{hora(e.fechaHora)}</span>
                            <span
                              className="inline-flex items-center justify-center gap-1.5 rounded px-2 py-1 text-[10px] font-bold sm:w-[104px]"
                              style={
                                inf
                                  ? { background: "#f8eeee", color: "#a04440" }
                                  : { background: "#edf3f0", color: "#496e5d" }
                              }
                            >
                              <span className="h-1.5 w-1.5 rounded-full" style={{ background: inf ? ROJO : VERDE }} />
                              {inf ? "OBSERVACIÓN" : "CONFORME"}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Tarjeta>
            </div>

            <div className="min-w-0 space-y-6">
              {/* Lo accionable */}
              <section
                className="rounded-lg border bg-white p-6 shadow-sm"
                style={{ borderColor: pendientesHoy.length ? `${ROJO}66` : "#e5e7eb" }}
              >
                <p className="text-sm font-semibold text-gray-500">Requieren atención</p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span
                    className="text-5xl font-bold"
                    style={{ color: pendientesHoy.length ? ROJO : VERDE }}
                  >
                    {pendientesHoy.length}
                  </span>
                  <span className="text-sm text-gray-500">
                    {pendientesHoy.length === 1 ? "alerta pendiente hoy" : "alertas pendientes hoy"}
                  </span>
                </div>

                {pendientesHoy.length > 0 ? (
                  <ul className="mt-4 space-y-2">
                    {pendientesHoy.slice(0, 3).map((e) => (
                      <li key={e.id} className="flex items-center justify-between gap-3 rounded-md bg-[#f8eeee] px-3 py-2 text-sm">
                        <span className="min-w-0 truncate font-medium text-[#a04440]">
                          {e.puntoControl.nombre}
                          <span className="font-normal text-[#a04440]/80"> · falta {e.eppFaltantes.join(", ")}</span>
                        </span>
                        <span className="font-mono text-xs text-[#a04440]/80">{hora(e.fechaHora)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-gray-500">Todo en orden. No hay alertas por atender.</p>
                )}

                <Link
                  href="/panel/monitoreo"
                  className="mt-5 flex h-11 items-center justify-center rounded-md text-sm font-semibold text-white transition-colors hover:brightness-95"
                  style={{ background: NARANJA }}
                >
                  {pendientesHoy.length ? "Atender en monitoreo en vivo" : "Abrir monitoreo en vivo"}
                </Link>
              </section>

              {/* Estado de cámaras */}
              <Tarjeta titulo="Puntos de control" subtitulo={`${enLinea} de ${puntos.length} con señal`}>
                {puntos.length === 0 ? (
                  <p className="p-6 text-sm text-gray-500">Aún no hay puntos de control registrados.</p>
                ) : (
                  <ul className="max-h-72 overflow-y-auto">
                    {puntos.map((p) => {
                      const on = estaEnLinea(p);
                      return (
                        <li
                          key={p.id}
                          className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-3 last:border-b-0 sm:flex-nowrap sm:gap-3 sm:px-6"
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span className={`h-2 w-2 shrink-0 rounded-full ${on ? "bg-emerald-500" : "bg-gray-300"}`} />
                            <span className="truncate text-sm font-medium text-gray-800">{p.nombre}</span>
                          </span>
                          <span className="flex flex-wrap items-center justify-end gap-2 text-xs">
                            {puntoTieneInfraccion(p.id) && (
                              <span className="rounded px-1.5 py-0.5 font-semibold" style={{ background: "#f8eeee", color: "#a04440" }}>
                                Infracción
                              </span>
                            )}
                            <span className={on ? "text-emerald-600" : "text-gray-400"}>{on ? "En línea" : "Sin señal"}</span>
                            {p.estadoCamara && (
                              <span className={p.estadoCamara === "CONECTADA" ? "text-emerald-600" : "text-gray-400"}>
                                {p.estadoCamara}
                              </span>
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Tarjeta>
            </div>
          </div>

          {/* Mapa, ahora como apoyo y no como protagonista */}
          <Tarjeta
            titulo="Ubicación de puntos de control"
            accion={
              <span className="rounded border border-gray-200 bg-gray-100 px-2 py-1 text-xs font-semibold text-gray-600">
                {puntos.filter((p) => puntoTieneInfraccion(p.id)).length} con infracciones hoy
              </span>
            }
          >
            <div className="p-4">
              <div className="relative z-0 h-[340px] w-full overflow-hidden rounded-lg border border-slate-300">
                <MapaSelector
                  puntos={puntos.map((p) => ({
                    id: p.id,
                    nombre: p.nombre,
                    latitud: p.latitud || 0,
                    longitud: p.longitud || 0,
                    tieneInfraccion: puntoTieneInfraccion(p.id),
                  }))}
                  onChange={() => {}}
                  readOnly={true}
                />
              </div>
            </div>
          </Tarjeta>
        </>
      )}
    </div>
  );
}