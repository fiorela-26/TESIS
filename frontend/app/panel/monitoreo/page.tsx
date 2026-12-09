'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import LiveMonitor from '@/components/LiveMonitor';
import CamaraWeb from '@/components/CamaraWeb'; // 👈 NUEVO
import { api } from '@/lib/api';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';

/* Misma paleta del Inicio */
const NARANJA = '#c97b32';
const CARBON = '#252f3a';
const ROJO = '#c65b56';
const VERDE = '#648675';
const SEGUNDOS_SIN_SENAL = 15;

type EstadoAlerta = 'PENDIENTE' | 'ATENDIDA' | 'FALSO_POSITIVO';

type Evento = {
  id: number;
  resultado: 'INFRACCION' | 'CONFORME';
  eppFaltantes: string[];
  fotoUrl: string | null;
  fechaHora: string;
  estado: EstadoAlerta;
  comentario: string | null;
  puntoControl?: { id: number; nombre: string };
  atendidoPor?: { nombre: string } | null;
};

type PuntoControlEstado = {
  id: number;
  estadoDetector: 'DISPONIBLE' | 'NO_DISPONIBLE' | 'DESCONOCIDO';
  ultimoLatido: string | null;
};

function pitar() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = 880;
    gain.gain.value = 0.15;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
    osc.onended = () => ctx.close();
  } catch {
    /* bloqueado por el navegador */
  }
}

const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });

/* ───────────── Piezas pequeñas (mismo patrón del Inicio) ───────────── */

function Tarjeta({
  titulo,
  subtitulo,
  accion,
  children,
  className = '',
}: {
  titulo: ReactNode;
  subtitulo?: string;
  accion?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-lg border border-gray-200 bg-white shadow-sm ${className}`}>
      <header className="flex items-start justify-between gap-4 border-b border-gray-100 px-6 py-4">
        <div>
          <h2 className="flex items-center gap-3 text-base font-bold text-gray-900">{titulo}</h2>
          {subtitulo && <p className="mt-0.5 text-xs text-gray-500">{subtitulo}</p>}
        </div>
        {accion}
      </header>
      {children}
    </section>
  );
}

function Indicador({ etiqueta, valor, activo }: { etiqueta: string; valor: string; activo: boolean }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <p className="text-[10px] font-bold tracking-widest text-gray-500">{etiqueta}</p>
      <p className="mt-3 flex items-center gap-2 text-xl font-bold text-gray-900">
        <span className="h-2 w-2 rounded-full" style={{ background: activo ? VERDE : ROJO }} />
        <span style={{ color: activo ? VERDE : ROJO }}>{valor}</span>
      </p>
    </div>
  );
}

export default function MonitoreoPage() {
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [verTodas, setVerTodas] = useState(false);
  const [sonido, setSonido] = useState(false);
  const [puntoId, setPuntoId] = useState<number>(1); 
  const sonidoRef = useRef(false);
  const ultimoId = useRef<number | null>(null);
  const [estadoDetector, setEstadoDetector] = useState<PuntoControlEstado | null>(null);

  // 👇 NUEVO: Estado para alternar entre cámara IP y cámara del dispositivo
  const [modoCamara, setModoCamara] = useState<'ip' | 'dispositivo'>('ip');

  const cargar = useCallback(async () => {
    try {
      const data = await api<Evento[]>('/eventos-epp?resultado=INFRACCION');
      setEventos(data);
      setError(null);
      const maxId = data.reduce((m, e) => Math.max(m, e.id), 0);
      if (ultimoId.current !== null && maxId > ultimoId.current && sonidoRef.current) {
        pitar();
      }
      ultimoId.current = Math.max(ultimoId.current ?? 0, maxId);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las alertas');
    }
  }, []);

  const cargarEstadoDetector = useCallback(async () => {
    try {
      const data = await api<PuntoControlEstado>(`/puntos-control/${puntoId}`);
      setEstadoDetector(data);
    } catch {
      /* silencioso */
    }
  }, [puntoId]);

  useEffect(() => {
    cargar();
    cargarEstadoDetector();
    const idAlertas = setInterval(cargar, 3000);
    const idDetector = setInterval(cargarEstadoDetector, 5000);
    return () => {
      clearInterval(idAlertas);
      clearInterval(idDetector);
    };
  }, [cargar, cargarEstadoDetector]);

  async function marcar(id: number, estado: 'ATENDIDA' | 'FALSO_POSITIVO') {
    try {
      const actualizado = await api<Evento>(`/eventos-epp/${id}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({ estado }),
      });
      setEventos((prev) => prev.map((e) => (e.id === id ? { ...e, ...actualizado } : e)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo actualizar la alerta');
    }
  }

  function alternarSonido() {
    const nuevo = !sonido;
    setSonido(nuevo);
    sonidoRef.current = nuevo;
    if (nuevo) pitar();
  }

  const detectorEnLinea = (() => {
    if (!estadoDetector?.ultimoLatido) return false;
    const diferencia = (Date.now() - new Date(estadoDetector.ultimoLatido).getTime()) / 1000;
    return diferencia < SEGUNDOS_SIN_SENAL;
  })();

  const pendientes = eventos.filter((e) => e.estado === 'PENDIENTE');
  const visibles = verTodas ? eventos : pendientes;

  return (
    <div className="mx-auto min-h-screen max-w-7xl space-y-6 bg-[#f4f5f6] p-8 lg:p-12">
      {/* Encabezado */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">Monitoreo en vivo</h1>
          <p className="mt-1.5 text-sm text-gray-500">
            Supervisión visual de elementos de protección personal en tiempo real.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-2 self-start rounded-full border px-3.5 py-1.5 text-sm font-semibold md:self-auto ${
            detectorEnLinea
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <span className="relative flex h-2 w-2">
            {detectorEnLinea && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            )}
            <span
              className={`relative inline-flex h-2 w-2 rounded-full ${detectorEnLinea ? 'bg-emerald-500' : 'bg-red-500'}`}
            />
          </span>
          {detectorEnLinea ? 'Sistema en línea' : 'Detector sin señal'}
        </span>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        {/* Video + estado */}
        <div className="space-y-6">
          
          {/* 👇 MODIFICADO: Tarjeta con botones para cambiar de cámara */}
          <Tarjeta 
            titulo="Cámara en vivo" 
            subtitulo="Detección de EPP en tiempo real"
            accion={
              <div className="flex gap-2">
                <button
                  onClick={() => setModoCamara('ip')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition ${modoCamara === 'ip' ? 'bg-[#252f3a] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                >
                  Cámara IP
                </button>
                <button
                  onClick={() => setModoCamara('dispositivo')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition ${modoCamara === 'dispositivo' ? 'bg-[#252f3a] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                >
                  Este dispositivo
                </button>
              </div>
            }
          >
            <div className="p-4">
              {modoCamara === 'ip' ? (
                <LiveMonitor />
              ) : (
                <CamaraWeb wsUrl={process.env.NEXT_PUBLIC_WS_DETECTOR_URL || 'ws://localhost:8002/ws'} />
              )}
            </div>
          </Tarjeta>

          <div className="grid grid-cols-2 gap-6">
            <Indicador
              etiqueta="ESTADO CÁMARA"
              valor={detectorEnLinea ? 'Conectada' : 'Desconectada'}
              activo={detectorEnLinea}
            />
            <Indicador etiqueta="MODELO IA" valor={detectorEnLinea ? 'Activo' : 'Inactivo'} activo={detectorEnLinea} />
          </div>
        </div>

        {/* Alertas */}
        <Tarjeta
          className="flex h-[720px] flex-col overflow-hidden"
          titulo={
            <>
              Alertas recientes
              {pendientes.length > 0 && (
                <span
                  className="rounded px-2 py-0.5 text-[10px] font-bold"
                  style={{ background: '#f8eeee', color: '#a04440' }}
                >
                  {pendientes.length} PENDIENTES
                </span>
              )}
            </>
          }
          subtitulo="Se actualiza cada 3 segundos"
          accion={
            <button
              onClick={alternarSonido}
              className="rounded-md border p-2 transition-colors"
              style={
                sonido
                  ? { borderColor: `${NARANJA}55`, background: `${NARANJA}14`, color: NARANJA }
                  : { borderColor: '#e5e7eb', background: '#fff', color: '#9ca3af' }
              }
              title={sonido ? 'Desactivar sonido' : 'Activar sonido'}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"
                />
                {sonido ? (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                )}
              </svg>
            </button>
          }
        >
          {/* Filtros */}
          <div className="flex gap-2 border-b border-gray-100 px-6 py-3">
            {[
              { label: 'Pendientes', valor: false },
              { label: 'Historial', valor: true },
            ].map((f) => {
              const activo = verTodas === f.valor;
              return (
                <button
                  key={f.label}
                  onClick={() => setVerTodas(f.valor)}
                  className={`flex-1 rounded-md py-2 text-xs font-semibold transition-colors ${
                    activo ? 'text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                  style={activo ? { background: CARBON } : undefined}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          {error && (
            <div className="mx-6 mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {visibles.map((ev) => {
              const pendiente = ev.estado === 'PENDIENTE';
              const colorBarra = pendiente ? ROJO : ev.estado === 'ATENDIDA' ? VERDE : '#d1d5db';
              return (
                <div
                  key={ev.id}
                  className={`relative overflow-hidden rounded-lg border bg-white p-4 pl-5 ${
                    pendiente ? 'border-gray-200 shadow-sm' : 'border-gray-100 opacity-80'
                  }`}
                >
                  <div className="absolute inset-y-0 left-0 w-1" style={{ background: colorBarra }} />

                  <div className="flex gap-4">
                    {ev.fotoUrl ? (
                      <img
                        src={`${API_URL}${ev.fotoUrl}`}
                        alt="Evidencia"
                        className="h-[68px] w-24 shrink-0 rounded-md border border-gray-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-[68px] w-24 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-gray-100 text-[10px] font-semibold tracking-wider text-gray-400">
                        SIN FOTO
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-gray-800">
                          {ev.puntoControl?.nombre ?? `Punto ${ev.id}`}
                        </span>
                        <span className="whitespace-nowrap font-mono text-xs text-gray-500">{hora(ev.fechaHora)}</span>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1">
                        {ev.eppFaltantes.length > 0 ? (
                          ev.eppFaltantes.map((epp) => (
                            <span
                              key={epp}
                              className="rounded px-2 py-0.5 text-[10px] font-bold"
                              style={{ background: '#f8eeee', color: '#a04440' }}
                            >
                              FALTA: {epp.toUpperCase()}
                            </span>
                          ))
                        ) : (
                          <span
                            className="rounded px-2 py-0.5 text-[10px] font-bold"
                            style={{ background: '#edf3f0', color: '#496e5d' }}
                          >
                            EPP COMPLETO
                          </span>
                        )}
                      </div>

                      {!pendiente && (
                        <p className="mt-2 text-xs text-gray-500">
                          {ev.estado === 'ATENDIDA' ? 'Atendida' : 'Falso positivo'}
                          {ev.atendidoPor && ` · ${ev.atendidoPor.nombre}`}
                        </p>
                      )}
                    </div>
                  </div>

                  {pendiente && (
                    <div className="mt-4 flex gap-2">
                      <button
                        onClick={() => marcar(ev.id, 'ATENDIDA')}
                        className="h-9 flex-1 rounded-md text-xs font-semibold text-white transition hover:brightness-95"
                        style={{ background: NARANJA }}
                      >
                        Atender alerta
                      </button>
                      <button
                        onClick={() => marcar(ev.id, 'FALSO_POSITIVO')}
                        className="h-9 flex-1 rounded-md border border-gray-200 bg-white text-xs font-semibold text-gray-600 transition-colors hover:bg-gray-50"
                      >
                        Descartar
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {visibles.length === 0 && !error && (
              <div className="flex h-full flex-col items-center justify-center space-y-1 text-center">
                <p className="text-4xl font-bold" style={{ color: VERDE }}>
                  0
                </p>
                <p className="text-sm font-semibold text-gray-700">Todo en orden por aquí</p>
                <p className="max-w-[220px] text-xs text-gray-500">No hay alertas de EPP pendientes en este momento.</p>
              </div>
            )}
          </div>
        </Tarjeta>
      </div>
    </div>
  );
}