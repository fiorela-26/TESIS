"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import BuscadorDireccion, { type DireccionElegida } from "./BuscadorDireccion";

const NARANJA = "#c97b32";
const CARBON = "#252f3a";

interface Trabajador {
  id: number;
  nombre: string;
  rol: string;
  activo: boolean;
  obra?: { id: number; nombre: string } | null;
}
interface Actividad {
  id: number;
  nombre: string;
}

const entrada =
  "h-12 w-full rounded-md border border-gray-300 bg-white px-3 text-base outline-none transition focus:border-[#c97b32] focus:ring-2 focus:ring-[#c97b32]/20 sm:h-11 sm:text-sm";
const etiqueta = "mb-1.5 block text-[10px] font-bold tracking-widest text-gray-500";

const ahoraLocal = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

interface Props {
  onCerrar: () => void;
  onAsignada: () => void;
}

/* El supervisor o el gerente le asigna una tarea a un trabajador (nace APROBADA) */
export default function AsignarTareaModal({ onCerrar, onAsignada }: Props) {
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);
  const [actividades, setActividades] = useState<Actividad[]>([]);
  const [trabajadorId, setTrabajadorId] = useState("");
  const [actividadId, setActividadId] = useState("");
  const [tarea, setTarea] = useState("");
  const [lugar, setLugar] = useState("");
  const [coords, setCoords] = useState<DireccionElegida | null>(null);
  const [hora, setHora] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Trabajador[]>("/usuarios")
      .then((u) => setTrabajadores(u.filter((x) => x.rol === "TRABAJADOR" && x.activo)))
      .catch(() => setError("No se pudo cargar la lista de trabajadores"));
    api<Actividad[]>("/actividades")
      .then(setActividades)
      .catch(() => setActividades([]));
  }, []);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!trabajadorId) return setError("Elige un trabajador");
    setGuardando(true);
    try {
      await api("/papeletas/asignar", {
        method: "POST",
        body: JSON.stringify({
          trabajadorId: Number(trabajadorId),
          tarea: tarea.trim(),
          destino: lugar.trim(),
          horaEstimadaRetorno: new Date(hora).toISOString(),
          actividadId: actividadId ? Number(actividadId) : undefined,
          latitud: coords?.latitud,
          longitud: coords?.longitud,
        }),
      });
      onAsignada();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo asignar la tarea");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal aria-labelledby="titulo-asignar">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => !guardando && onCerrar()} />
      <div className="relative flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-xl bg-white shadow-2xl sm:rounded-lg">
        <div className="flex shrink-0 items-start justify-between p-5 text-white" style={{ background: CARBON }}>
          <div>
            <p className="mb-1 text-[10px] font-bold tracking-widest" style={{ color: NARANJA }}>
              ASIGNACIÓN
            </p>
            <h2 id="titulo-asignar" className="text-lg font-bold tracking-tight">
              Asignar tarea
            </h2>
          </div>
          <button onClick={onCerrar} disabled={guardando} aria-label="Cerrar" className="rounded p-1 text-[#99a4ad] hover:text-white">
            ✕
          </button>
        </div>

        <form id="form-asignar" onSubmit={enviar} className="flex-1 space-y-4 overflow-y-auto p-6">
          {error && (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}
          <div>
            <label htmlFor="as-trab" className={etiqueta}>
              TRABAJADOR
            </label>
            <select id="as-trab" required value={trabajadorId} onChange={(e) => setTrabajadorId(e.target.value)} className={entrada}>
              <option value="">Selecciona…</option>
              {trabajadores.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre}
                  {t.obra ? ` · ${t.obra.nombre}` : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="as-act" className={etiqueta}>
              ACTIVIDAD (define el EPP que verá)
            </label>
            <select id="as-act" value={actividadId} onChange={(e) => setActividadId(e.target.value)} className={entrada}>
              <option value="">Sin actividad específica</option>
              {actividades.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombre}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="as-tarea" className={etiqueta}>
              TAREA
            </label>
            <input id="as-tarea" required maxLength={120} value={tarea} onChange={(e) => setTarea(e.target.value)} placeholder="Ej. Encofrado de columnas" className={entrada} />
          </div>
          <div>
            <label htmlFor="as-lugar" className={etiqueta}>
              LUGAR
            </label>
            <BuscadorDireccion id="as-lugar" valor={lugar} onCambiarTexto={setLugar} onElegir={setCoords} placeholder="Busca una dirección o escribe el sector" />
            <p className="mt-1.5 text-xs text-gray-500">
              {coords ? "Ubicación en el mapa confirmada." : "Si eliges una dirección de la lista, el trabajador verá el mapa y “Cómo llegar”."}
            </p>
          </div>
          <div>
            <label htmlFor="as-hora" className={etiqueta}>
              HORA ESTIMADA DE TÉRMINO
            </label>
            <input id="as-hora" type="datetime-local" required min={ahoraLocal()} value={hora} onChange={(e) => setHora(e.target.value)} className={entrada} />
          </div>
        </form>

        <div className="flex shrink-0 gap-3 border-t border-gray-100 bg-gray-50 px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={onCerrar} disabled={guardando} className="h-11 flex-1 rounded-md border border-gray-300 bg-white text-sm font-semibold text-gray-600 hover:bg-gray-50 sm:flex-none sm:px-5">
            Cancelar
          </button>
          <button type="submit" form="form-asignar" disabled={guardando} className="h-11 flex-1 rounded-md text-sm font-semibold text-white hover:brightness-95 disabled:opacity-50 sm:flex-none sm:px-5" style={{ background: NARANJA }}>
            {guardando ? "Asignando…" : "Asignar tarea"}
          </button>
        </div>
      </div>
    </div>
  );
}
