"use client";

import { useCallback, useEffect, useState } from "react";
import { api, leerSesion } from "@/lib/api";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";

interface CatalogoEpp {
  nombreEpp: string;
  etiqueta: string;
  esDetectableIA: boolean;
}

interface EventoEpp {
  id: number;
  resultado: "CONFORME" | "INFRACCION";
  eppFaltantes: string[];
  fotoUrl: string | null;
  fechaHora: string;
  comentario?: string | null;
  estado: "PENDIENTE" | "ATENDIDA" | "FALSO_POSITIVO";
  puntoControl: { id: number; nombre: string; obraId: number };
}

export default function EventosPage() {
  const [eventos, setEventos] = useState<EventoEpp[]>([]);
  const [catalogo, setCatalogo] = useState<CatalogoEpp[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  // Filtros
  const [busqueda, setBusqueda] = useState("");
  const [filtroEpp, setFiltroEpp] = useState("TODOS");
  const [filtroEstado, setFiltroEstado] = useState("TODOS");
  const [filtroFecha, setFiltroFecha] = useState("");

  // Detalle y Rol
  const [eventoSeleccionado, setEventoSeleccionado] = useState<EventoEpp | null>(null);
  const sesion = leerSesion();
  const puedeEliminar = sesion?.usuario.rol === "SUPERADMIN" || sesion?.usuario.rol === "SUPERVISOR";

  const cargar = useCallback(async () => {
    try {
      setCargando(true);
      const [evs, cat] = await Promise.all([
        api<EventoEpp[]>("/eventos-epp"),
        api<CatalogoEpp[]>("/actividades/catalogo")
      ]);
      setEventos(evs);
      setCatalogo(cat);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar datos");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const etiquetaDe = (clave: string) => catalogo.find(c => c.nombreEpp === clave)?.etiqueta ?? clave;

  const cambiarEstado = async (id: number, nuevoEstado: "ATENDIDA" | "FALSO_POSITIVO") => {
    try {
      await api(`/eventos-epp/${id}/estado`, {
        method: "PATCH",
        body: JSON.stringify({ estado: nuevoEstado }),
      });
      await cargar();
      setEventoSeleccionado(null);
    } catch (err) {
      alert("Error al actualizar el evento");
    }
  };

  const eliminarEvento = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm("¿Eliminar este evento permanentemente?")) return;
    try {
      await api(`/eventos-epp/${id}`, { method: "DELETE" });
      await cargar();
    } catch (err) {
      alert("Error al eliminar. Revisa el backend.");
    }
  };

  // Estadísticas
  const totalEventos = eventos.length;
  const pendientes = eventos.filter(e => e.estado === "PENDIENTE").length;
  const infracciones = eventos.filter(e => e.resultado === "INFRACCION").length;

  // Filtrado
  const eventosFiltrados = eventos.filter(ev => {
    const coincideBusqueda = 
      ev.puntoControl.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
      `EV-${ev.id.toString().padStart(6, '0')}`.toLowerCase().includes(busqueda.toLowerCase());
    
    let coincideEpp = true;
    if (filtroEpp !== "TODOS") coincideEpp = ev.eppFaltantes.includes(filtroEpp);
    
    let coincideEstado = true;
    if (filtroEstado !== "TODOS") coincideEstado = ev.estado === filtroEstado;

    let coincideFecha = true;
    if (filtroFecha) {
      const fechaEvento = new Date(ev.fechaHora).toISOString().split('T')[0];
      coincideFecha = fechaEvento === filtroFecha;
    }

    return coincideBusqueda && coincideEpp && coincideEstado && coincideFecha;
  });

  return (
    <div className="p-6 lg:p-10 max-w-7xl mx-auto space-y-6 bg-[#f4f5f6] min-h-screen font-sans">
      
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 bg-[#252f3a] rounded-xl flex items-center justify-center text-white shadow-sm">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
          </div>
          <div>
            <p className="text-[10px] font-bold tracking-[0.15em] text-gray-500 uppercase">Seguridad / Registro</p>
            <h1 className="text-3xl font-bold text-gray-900">Eventos de EPP</h1>
            <p className="text-sm text-gray-500">Registro de incidentes y evidencias de detección.</p>
          </div>
        </div>
        <button onClick={cargar} className="inline-flex items-center gap-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 px-5 py-2.5 rounded-lg font-medium shadow-sm transition-colors">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
          Actualizar
        </button>
      </div>

      {error && <div className="p-4 bg-red-50 text-red-700 rounded-lg">{error}</div>}

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Total Registros</p>
          <p className="text-3xl font-bold text-gray-900 font-mono tracking-tight">{totalEventos}</p>
        </div>
        <div className="bg-white border border-amber-200 rounded-xl p-5 shadow-sm">
          <p className="text-[10px] font-bold text-amber-600 uppercase tracking-wider mb-1">Pendientes de Revisión</p>
          <p className="text-3xl font-bold text-amber-600 font-mono tracking-tight">{pendientes}</p>
        </div>
        <div className="bg-white border border-red-200 rounded-xl p-5 shadow-sm">
          <p className="text-[10px] font-bold text-red-600 uppercase tracking-wider mb-1">Infracciones</p>
          <p className="text-3xl font-bold text-red-600 font-mono tracking-tight">{infracciones}</p>
        </div>
      </div>

      {/* FILTROS */}
      <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative md:col-span-1">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
            <input 
              type="text" 
              placeholder="Buscar por código o punto..." 
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32]"
            />
          </div>

          <select 
            value={filtroEpp} 
            onChange={(e) => setFiltroEpp(e.target.value)}
            className="px-3 py-2.5 text-sm rounded-lg border border-gray-200 bg-gray-50 text-gray-700 focus:outline-none focus:border-[#c97b32]"
          >
            <option value="TODOS">Cualquier EPP</option>
            {catalogo.map(c => (
              <option key={c.nombreEpp} value={c.nombreEpp}>{c.etiqueta}</option>
            ))}
          </select>

          <input 
            type="date"
            value={filtroFecha}
            onChange={(e) => setFiltroFecha(e.target.value)}
            className="px-3 py-2.5 text-sm rounded-lg border border-gray-200 bg-gray-50 text-gray-700 focus:outline-none focus:border-[#c97b32]"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-gray-500 uppercase">Estado:</span>
          {['TODOS', 'PENDIENTE', 'ATENDIDA', 'FALSO_POSITIVO'].map(f => (
            <button
              key={f}
              onClick={() => setFiltroEstado(f)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                filtroEstado === f ? 'bg-[#252f3a] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {f === 'TODOS' ? 'Todos' : f.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* TABLA CON SCROLL INTERNO */}
      <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden flex flex-col">
        <div className="overflow-x-auto overflow-y-auto max-h-[500px]">
          <table className="w-full text-left text-sm relative">
            <thead className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wider sticky top-0 z-10 border-b border-gray-200 shadow-sm">
              <tr>
                <th className="px-6 py-4 font-bold bg-gray-50">Código / Fecha</th>
                <th className="px-6 py-4 font-bold bg-gray-50">Punto de Control</th>
                <th className="px-6 py-4 font-bold bg-gray-50">Resultado</th>
                <th className="px-6 py-4 font-bold bg-gray-50">EPP Faltante</th>
                <th className="px-6 py-4 font-bold bg-gray-50">Estado</th>
                <th className="px-6 py-4 font-bold text-center bg-gray-50">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {cargando ? (
                <tr><td colSpan={6} className="px-6 py-10 text-center text-gray-500">Cargando eventos...</td></tr>
              ) : eventosFiltrados.length === 0 ? (
                <tr><td colSpan={6} className="px-6 py-10 text-center text-gray-500">No se encontraron eventos.</td></tr>
              ) : (
                eventosFiltrados.map(ev => (
                  <tr key={ev.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <p className="font-bold text-gray-900">EV-{ev.id.toString().padStart(6, '0')}</p>
                      <p className="text-xs text-gray-500">{new Date(ev.fechaHora).toLocaleString('es-PE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                    </td>
                    <td className="px-6 py-4 font-medium text-gray-800">{ev.puntoControl.nombre}</td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                        ev.resultado === 'INFRACCION' ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-700'
                      }`}>
                        {ev.resultado}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1">
                        {ev.eppFaltantes.map(e => (
                          <span key={e} className="px-2 py-0.5 bg-gray-100 border border-gray-200 rounded text-xs font-medium text-gray-700">{etiquetaDe(e)}</span>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                        ev.estado === 'PENDIENTE' ? 'bg-amber-50 text-amber-700' :
                        ev.estado === 'ATENDIDA' ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'
                      }`}>
                        {ev.estado.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-center gap-2">
                        <button onClick={() => setEventoSeleccionado(ev)} className="text-gray-400 hover:text-[#c97b32] transition-colors p-1 rounded-full hover:bg-orange-50" title="Ver detalle">
                          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                        </button>
                        {puedeEliminar && (
                          <button onClick={(e) => eliminarEvento(ev.id, e)} className="text-gray-400 hover:text-red-600 transition-colors p-1 rounded-full hover:bg-red-50" title="Eliminar evento">
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="p-4 bg-gray-50 border-t border-gray-200 text-xs text-gray-500 flex justify-between">
          <span>Mostrando {eventosFiltrados.length} eventos</span>
          <span>Scroll para ver más ↓</span>
        </div>
      </div>

      {/* MODAL DETALLE */}
      {eventoSeleccionado && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setEventoSeleccionado(null)} />
          <div className="relative bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-[#252f3a] p-5 text-white flex justify-between items-center">
              <div>
                <p className="text-[10px] font-bold text-[#c97b32] uppercase tracking-widest mb-1">Detalle del Evento</p>
                <h2 className="text-lg font-bold">EV-{eventoSeleccionado.id.toString().padStart(6, '0')}</h2>
              </div>
              <button onClick={() => setEventoSeleccionado(null)} className="text-gray-400 hover:text-white">✕</button>
            </div>
            <div className="p-6 overflow-y-auto space-y-6">
              <div className="bg-gray-100 rounded-xl overflow-hidden border border-gray-200 flex items-center justify-center min-h-[300px]">
                {eventoSeleccionado.fotoUrl ? (
                  <img src={`${API_URL}${eventoSeleccionado.fotoUrl}`} alt="Evidencia" className="max-h-[400px] w-auto object-contain" />
                ) : (
                  <span className="text-gray-400 text-sm">Sin fotografía</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Fecha y Hora</p>
                  <p className="text-sm font-medium text-gray-900">{new Date(eventoSeleccionado.fechaHora).toLocaleString('es-PE')}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Punto de Control</p>
                  <p className="text-sm font-medium text-gray-900">{eventoSeleccionado.puntoControl.nombre}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Resultado</p>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold uppercase ${eventoSeleccionado.resultado === 'INFRACCION' ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-700'}`}>{eventoSeleccionado.resultado}</span>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">EPP Faltante</p>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {eventoSeleccionado.eppFaltantes.map(e => (
                      <span key={e} className="px-2 py-0.5 bg-gray-100 border border-gray-200 rounded text-xs font-medium text-gray-700">{etiquetaDe(e)}</span>
                    ))}
                  </div>
                </div>
              </div>
              {eventoSeleccionado.comentario && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                  <p className="text-xs text-amber-800"><strong>Nota:</strong> {eventoSeleccionado.comentario}</p>
                </div>
              )}
            </div>
            <div className="p-5 border-t border-gray-100 bg-gray-50 flex justify-end gap-3">
              {eventoSeleccionado.estado === 'PENDIENTE' ? (
                <>
                  <button onClick={() => cambiarEstado(eventoSeleccionado.id, "FALSO_POSITIVO")} className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-semibold text-gray-700 hover:bg-gray-100">Falso Positivo</button>
                  <button onClick={() => cambiarEstado(eventoSeleccionado.id, "ATENDIDA")} className="px-4 py-2 bg-[#c97b32] text-white rounded-lg text-sm font-semibold hover:bg-[#b06a2a]">Marcar Atendida</button>
                </>
              ) : (
                <button onClick={() => setEventoSeleccionado(null)} className="px-4 py-2 bg-[#252f3a] text-white rounded-lg text-sm font-semibold">Cerrar</button>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}