"use client";

import { useCallback, useEffect, useState } from "react";
import { api, leerSesion } from "@/lib/api";
import { Dialog } from "@/components/ui/dialog"; // 👈 Importamos el Dialog

interface Papeleta {
  id: number;
  tarea: string;
  destino: string;
  estado: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA' | 'EN_CAMPO' | 'FINALIZADA';
  fechaSolicitud: string;
  horaEstimadaRetorno: string;
  motivoRechazo?: string | null;
  minutosEnCampo?: number | null;
  trabajador: { id: number; nombre: string; email: string };
  aprobador?: { nombre: string } | null;
}

export default function PapeletasPage() {
  const [papeletas, setPapeletas] = useState<Papeleta[]>([]);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);

  // Filtros
  const [busqueda, setBusqueda] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("TODOS");
  
  // UI
  const [modalCrearAbierto, setModalCrearAbierto] = useState(false);
  const [papeletaSeleccionada, setPapeletaSeleccionada] = useState<Papeleta | null>(null);

  // 👇 NUEVOS ESTADOS PARA LOS MODALES
  const [rechazando, setRechazando] = useState<Papeleta | null>(null);
  const [motivoRechazo, setMotivoRechazo] = useState("");
  const [dialogError, setDialogError] = useState<string | null>(null);

  // Formulario
  const [tarea, setTarea] = useState("");
  const [destino, setDestino] = useState("");
  const [horaRetorno, setHoraRetorno] = useState("");
  const [guardando, setGuardando] = useState(false);

  const sesion = leerSesion();
  const esTrabajador = sesion?.usuario.rol === "TRABAJADOR";
  const esSupervisor = sesion?.usuario.rol === "SUPERVISOR";

  const cargar = useCallback(async () => {
    try {
      setCargando(true);
      const data = await api<Papeleta[]>("/papeletas");
      setPapeletas(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar las papeletas");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const crearPapeleta = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setGuardando(true);
    try {
      await api("/papeletas", {
        method: "POST",
        body: JSON.stringify({ tarea, destino, horaEstimadaRetorno: horaRetorno }),
      });
      setTarea(""); setDestino(""); setHoraRetorno("");
      setModalCrearAbierto(false);
      await cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear la papeleta");
    } finally {
      setGuardando(false);
    }
  };

  const accion = async (id: number, ruta: string, body?: any) => {
    try {
      await api(`/papeletas/${id}/${ruta}`, {
        method: "PATCH",
        body: body ? JSON.stringify(body) : undefined,
      });
      await cargar();
      setPapeletaSeleccionada(null);
    } catch (err) {
      // 👇 Reemplazamos el alert por el estado de error
      setDialogError(err instanceof Error ? err.message : "Error al realizar la acción");
    }
  };

  const papeletasFiltradas = papeletas.filter(p => {
    const coincideBusqueda = 
      p.tarea.toLowerCase().includes(busqueda.toLowerCase()) || 
      p.destino.toLowerCase().includes(busqueda.toLowerCase()) ||
      p.trabajador.nombre.toLowerCase().includes(busqueda.toLowerCase());
    const coincideEstado = filtroEstado === "TODOS" ? true : p.estado === filtroEstado;
    return coincideBusqueda && coincideEstado;
  });

  // KPIs
  const total = papeletas.length;
  const pendientes = papeletas.filter(p => p.estado === 'PENDIENTE').length;
  const enCampo = papeletas.filter(p => p.estado === 'EN_CAMPO').length;
  const finalizadas = papeletas.filter(p => p.estado === 'FINALIZADA').length;

  return (
    <div className="p-6 lg:p-10 max-w-7xl mx-auto space-y-6 bg-[#f4f5f6] min-h-screen font-sans">
      
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 bg-[#252f3a] rounded-xl flex items-center justify-center text-white shadow-sm">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
          </div>
          <div>
            <p className="text-[10px] font-bold tracking-[0.15em] text-gray-500 uppercase">Operaciones / Campo</p>
            <h1 className="text-3xl font-bold text-gray-900">{esTrabajador ? "Mis Papeletas" : "Papeletas"}</h1>
            <p className="text-sm text-gray-500">{esTrabajador ? "Solicita permiso para salir a campo." : "Aprueba o rechaza las solicitudes de tu personal."}</p>
          </div>
        </div>
        {esTrabajador && (
          <button onClick={() => setModalCrearAbierto(true)} className="inline-flex items-center gap-2 bg-[#c97b32] hover:bg-[#b06a2a] text-white px-5 py-2.5 rounded-lg font-medium shadow-sm transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
            Nueva Papeleta
          </button>
        )}
      </div>

      {error && <div className="p-4 bg-red-50 text-red-700 rounded-lg">{error}</div>}

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Total</p>
          <p className="text-2xl font-bold text-gray-900 font-mono tracking-tight">{total}</p>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
          <p className="text-[10px] font-bold text-[#c97b32] uppercase tracking-wider mb-1">Pendientes</p>
          <p className="text-2xl font-bold text-[#c97b32] font-mono tracking-tight">{pendientes}</p>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">En Campo</p>
          <p className="text-2xl font-bold text-gray-700 font-mono tracking-tight">{enCampo}</p>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
          <p className="text-[10px] font-bold text-[#648675] uppercase tracking-wider mb-1">Finalizadas</p>
          <p className="text-2xl font-bold text-[#648675] font-mono tracking-tight">{finalizadas}</p>
        </div>
      </div>

      {/* FILTROS */}
      <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
          <input type="text" placeholder="Buscar por tarea o trabajador..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32]" />
        </div>
        <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)} className="px-3 py-2.5 text-sm rounded-lg border border-gray-200 bg-gray-50 text-gray-700 focus:outline-none">
          <option value="TODOS">Todos los estados</option>
          <option value="PENDIENTE">Pendientes</option>
          <option value="APROBADA">Aprobadas</option>
          <option value="EN_CAMPO">En Campo</option>
          <option value="FINALIZADA">Finalizadas</option>
          <option value="RECHAZADA">Rechazadas</option>
        </select>
      </div>

      {/* TABLA */}
      <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 border-b border-gray-200 text-xs text-gray-500 uppercase tracking-wider">
              <tr>
                {!esTrabajador && <th className="px-6 py-4 font-bold">Trabajador</th>}
                <th className="px-6 py-4 font-bold">Tarea / Destino</th>
                <th className="px-6 py-4 font-bold">Solicitada</th>
                <th className="px-6 py-4 font-bold">Retorno Est.</th>
                <th className="px-6 py-4 font-bold">Estado</th>
                <th className="px-6 py-4 font-bold text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {cargando ? (
                <tr><td colSpan={6} className="px-6 py-10 text-center text-gray-500">Cargando...</td></tr>
              ) : papeletasFiltradas.length === 0 ? (
                <tr><td colSpan={6} className="px-6 py-10 text-center text-gray-500">No hay papeletas registradas.</td></tr>
              ) : (
                papeletasFiltradas.map(p => (
                  <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                    {!esTrabajador && <td className="px-6 py-4 font-medium text-gray-900">{p.trabajador.nombre}</td>}
                    <td className="px-6 py-4">
                      <p className="font-bold text-gray-900">{p.tarea}</p>
                      <p className="text-xs text-gray-500">{p.destino}</p>
                    </td>
                    <td className="px-6 py-4 text-gray-500">{new Date(p.fechaSolicitud).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })}</td>
                    <td className="px-6 py-4 text-gray-500">{new Date(p.horaEstimadaRetorno).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}</td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                        p.estado === 'PENDIENTE' ? 'bg-amber-50 text-amber-700' :
                        p.estado === 'APROBADA' ? 'bg-blue-50 text-blue-700' :
                        p.estado === 'EN_CAMPO' ? 'bg-orange-50 text-orange-700' :
                        p.estado === 'FINALIZADA' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'
                      }`}>
                        {p.estado.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <button onClick={() => setPapeletaSeleccionada(p)} className="text-gray-400 hover:text-[#c97b32] transition-colors p-1 rounded-full hover:bg-orange-50" title="Ver detalle">
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL CREAR PAPELETA (Solo Trabajador) */}
      {modalCrearAbierto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => !guardando && setModalCrearAbierto(false)} />
          <div className="relative bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden flex flex-col">
            <div className="bg-[#252f3a] p-5 text-white flex justify-between items-center">
              <div>
                <h2 className="text-lg font-bold">Nueva Papeleta</h2>
                <p className="text-xs text-gray-300 mt-1">Solicita permiso para salir a campo.</p>
              </div>
              <button onClick={() => setModalCrearAbierto(false)} className="text-gray-400 hover:text-white">✕</button>
            </div>
            <form onSubmit={crearPapeleta} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Tarea a realizar</label>
                <input type="text" required value={tarea} onChange={(e) => setTarea(e.target.value)} placeholder="Ej. Traer cemento" className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none text-sm" />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Destino</label>
                <input type="text" required value={destino} onChange={(e) => setDestino(e.target.value)} placeholder="Ej. Almacén Central" className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none text-sm" />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Hora estimada de retorno</label>
                <input type="datetime-local" required value={horaRetorno} onChange={(e) => setHoraRetorno(e.target.value)} className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none text-sm" />
              </div>
            </form>
            <div className="p-5 border-t bg-gray-50 flex justify-end gap-3">
              <button onClick={() => setModalCrearAbierto(false)} className="px-4 py-2 border rounded-lg text-sm font-semibold text-gray-600 hover:bg-gray-100">Cancelar</button>
              <button onClick={crearPapeleta} disabled={guardando} className="px-4 py-2 bg-[#c97b32] text-white rounded-lg text-sm font-semibold hover:bg-[#b06a2a]">
                {guardando ? 'Guardando...' : 'Crear Papeleta'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DETALLE / ACCIONES */}
      {papeletaSeleccionada && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setPapeletaSeleccionada(null)} />
          <div className="relative bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden flex flex-col">
            <div className="bg-[#252f3a] p-5 text-white flex justify-between items-center">
              <div>
                <p className="text-[10px] font-bold text-[#c97b32] uppercase tracking-widest mb-1">Detalle de la Papeleta</p>
                <h2 className="text-lg font-bold">PAP-{papeletaSeleccionada.id.toString().padStart(4, '0')}</h2>
              </div>
              <button onClick={() => setPapeletaSeleccionada(null)} className="text-gray-400 hover:text-white">✕</button>
            </div>
            
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Trabajador</p>
                  <p className="text-sm font-medium text-gray-900">{papeletaSeleccionada.trabajador.nombre}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Estado</p>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold uppercase ${
                    papeletaSeleccionada.estado === 'PENDIENTE' ? 'bg-amber-50 text-amber-700' :
                    papeletaSeleccionada.estado === 'APROBADA' ? 'bg-blue-50 text-blue-700' :
                    papeletaSeleccionada.estado === 'EN_CAMPO' ? 'bg-orange-50 text-orange-700' :
                    papeletaSeleccionada.estado === 'FINALIZADA' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'
                  }`}>{papeletaSeleccionada.estado.replace('_', ' ')}</span>
                </div>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Tarea y Destino</p>
                <p className="text-sm font-medium text-gray-900">{papeletaSeleccionada.tarea} → {papeletaSeleccionada.destino}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Hora Estimada de Retorno</p>
                <p className="text-sm font-medium text-gray-900">{new Date(papeletaSeleccionada.horaEstimadaRetorno).toLocaleString('es-PE')}</p>
              </div>
              {papeletaSeleccionada.motivoRechazo && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                  <p className="text-xs text-red-800"><strong>Motivo de rechazo:</strong> {papeletaSeleccionada.motivoRechazo}</p>
                </div>
              )}
              {papeletaSeleccionada.minutosEnCampo && (
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                  <p className="text-xs text-gray-800"><strong>Tiempo en campo:</strong> {papeletaSeleccionada.minutosEnCampo} minutos</p>
                </div>
              )}
            </div>

            {/* BOTONES DE ACCIÓN SEGÚN EL ROL Y ESTADO */}
            <div className="p-5 border-t border-gray-100 bg-gray-50 flex flex-wrap justify-end gap-2">
              {esSupervisor && papeletaSeleccionada.estado === 'PENDIENTE' && (
                <>
                  {/* 👇 Cambiamos el prompt por el estado de rechazo */}
                  <button onClick={() => setRechazando(papeletaSeleccionada)} className="px-4 py-2 border border-red-200 text-red-600 rounded-lg text-sm font-semibold hover:bg-red-50">Rechazar</button>
                  <button onClick={() => accion(papeletaSeleccionada.id, 'aprobar')} className="px-4 py-2 bg-[#648675] text-white rounded-lg text-sm font-semibold hover:bg-[#496e5d]">Aprobar</button>
                </>
              )}

              {esTrabajador && papeletaSeleccionada.estado === 'APROBADA' && (
                <button onClick={() => accion(papeletaSeleccionada.id, 'salida')} className="px-4 py-2 bg-[#c97b32] text-white rounded-lg text-sm font-semibold hover:bg-[#b06a2a]">Registrar Salida</button>
              )}

              {esTrabajador && papeletaSeleccionada.estado === 'EN_CAMPO' && (
                <button onClick={() => accion(papeletaSeleccionada.id, 'retorno')} className="px-4 py-2 bg-[#252f3a] text-white rounded-lg text-sm font-semibold hover:bg-[#34414c]">Registrar Retorno</button>
              )}

              <button onClick={() => setPapeletaSeleccionada(null)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-semibold text-gray-700 hover:bg-gray-100">Cerrar</button>
            </div>
          </div>
        </div>
      )}

      {/* 👇 NUEVOS MODALES */}
      <Dialog
        isOpen={!!rechazando}
        onClose={() => { setRechazando(null); setMotivoRechazo(""); }}
        title="Rechazar papeleta"
        footer={
          <>
            <button onClick={() => { setRechazando(null); setMotivoRechazo(""); }} className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-200 rounded-lg">Cancelar</button>
            <button 
              disabled={!motivoRechazo.trim()}
              onClick={() => {
                if (rechazando) {
                  accion(rechazando.id, 'rechazar', { motivo: motivoRechazo });
                  setRechazando(null);
                  setMotivoRechazo("");
                  setPapeletaSeleccionada(null);
                }
              }} 
              className="px-4 py-2 bg-red-600 disabled:opacity-50 text-white text-sm font-bold rounded-lg shadow-sm"
            >
              Confirmar Rechazo
            </button>
          </>
        }
      >
        <p className="mb-3">Por favor, ingresa el motivo por el cual estás rechazando esta papeleta:</p>
        <textarea 
          value={motivoRechazo} 
          onChange={(e) => setMotivoRechazo(e.target.value)}
          className="w-full h-24 rounded-lg border border-slate-200 p-3 text-sm focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none resize-none"
          placeholder="Ej. El trabajador no cuenta con los EPP necesarios para la tarea..."
        />
      </Dialog>

      <Dialog
        isOpen={!!dialogError}
        onClose={() => setDialogError(null)}
        title="Aviso del sistema"
        footer={
          <button onClick={() => setDialogError(null)} className="px-4 py-2 bg-slate-900 text-white text-sm font-bold rounded-lg">Entendido</button>
        }
      >
        <p className="text-red-600">{dialogError}</p>
      </Dialog>

    </div>
  );
}