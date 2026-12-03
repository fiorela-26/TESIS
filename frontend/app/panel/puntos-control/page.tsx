"use client";

import { useCallback, useEffect, useState } from "react";
import {
  api,
  type Actividad,
  type Obra,
  type PuntoControl,
  type PuntoControlAPI,
} from "@/lib/api";
import { getDepartments, getProvinces, getDistricts } from "geo-peru";

// Tipos locales para el ubigeo (compatibles con code/name)
type UbigeoItem = { code: string; name: string };

// Normaliza lo que devuelva geo-peru a {code, name}
// (por si la librería usa "id" en lugar de "code")
function normalizar(
  items: Array<{ code?: string; id?: string; name: string }>,
): UbigeoItem[] {
  return items.map((it) => ({
    code: it.code ?? it.id ?? "",
    name: it.name,
  }));
}

export default function PuntosControlPage() {
  const [puntos, setPuntos] = useState<PuntoControl[]>([]);
  const [obras, setObras] = useState<Obra[]>([]);
  const [actividades, setActividades] = useState<Actividad[]>([]);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);

  // Formulario
  const [nombre, setNombre] = useState("");
  const [obraId, setObraId] = useState("");
  const [ubicacion, setUbicacion] = useState("");
  const [latitud, setLatitud] = useState<number | null>(null);
  const [longitud, setLongitud] = useState<number | null>(null);
  const [urlCamara, setUrlCamara] = useState("");
  const [topicMqtt, setTopicMqtt] = useState("");
  const [actividadId, setActividadId] = useState("");
  const [guardando, setGuardando] = useState(false);

  // Estados para el ubigeo
  const [departamento, setDepartamento] = useState("");
  const [provincia, setProvincia] = useState("");
  const [distrito, setDistrito] = useState("");
  const [calle, setCalle] = useState("");

  const [listaProvincias, setListaProvincias] = useState<UbigeoItem[]>([]);
  const [listaDistritos, setListaDistritos] = useState<UbigeoItem[]>([]);
  const [sugerencias, setSugerencias] = useState<
    { nombre: string; latitud: number; longitud: number }[]
  >([]);

  // UI
  const [busqueda, setBusqueda] = useState("");
  const [modalAbierto, setModalAbierto] = useState(false);
  const [puntoSeleccionado, setPuntoSeleccionado] =
    useState<PuntoControl | null>(null);

  const cargarDatos = useCallback(async () => {
    try {
      setCargando(true);
      const [puntosData, obrasData, actividadesData] = await Promise.all([
        api<PuntoControlAPI[]>("/puntos-control"),
        api<Obra[]>("/obras"),
        api<Actividad[]>("/actividades"),
      ]);

      setPuntos(
        puntosData.map(({ camaraUrl, ...resto }) => ({
          ...resto,
          urlCamara: camaraUrl ?? null,
        })),
      );
      setObras(obrasData);
      setActividades(actividadesData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudieron cargar los datos",
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  // Efecto para buscar direcciones (autocompletado)
  useEffect(() => {
    if (calle.length < 3 || !distrito) {
      setSugerencias([]);
      return;
    }

    const nombreDept =
      getDepartments().find((d) => (d.code ?? (d as any).id) === departamento)
        ?.name || "";
    const nombreProv =
      listaProvincias.find((p) => p.code === provincia)?.name || "";
    const nombreDist =
      listaDistritos.find((d) => d.code === distrito)?.name || "";

    const timer = setTimeout(async () => {
      try {
        const direccionCompleta = `${calle}, ${nombreDist}, ${nombreProv}, ${nombreDept}, Peru`;
        const res = await api<
          { nombre: string; latitud: number; longitud: number }[]
        >(
          `/puntos-control/buscar-direccion?q=${encodeURIComponent(direccionCompleta)}`,
        );
        setSugerencias(res);
      } catch (e) {
        console.error("Error buscando direcciones", e);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [calle, distrito, provincia, departamento, listaProvincias, listaDistritos]);

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setGuardando(true);
    try {
      await api("/puntos-control", {
        method: "POST",
        body: JSON.stringify({
          nombre,
          obraId: Number(obraId),
          ubicacion: ubicacion || undefined,
          latitud: latitud || undefined,
          longitud: longitud || undefined,
          camaraUrl: urlCamara || undefined,
          topicMqtt: topicMqtt || undefined,
          actividadId: actividadId ? Number(actividadId) : undefined,
        }),
      });
      setNombre("");
      setObraId("");
      setUbicacion("");
      setLatitud(null);
      setLongitud(null);
      setUrlCamara("");
      setTopicMqtt("");
      setActividadId("");
      setDepartamento("");
      setProvincia("");
      setDistrito("");
      setCalle("");
      setModalAbierto(false);
      await cargarDatos();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear el punto");
    } finally {
      setGuardando(false);
    }
  }

  const puntosFiltrados = puntos.filter(
    (p) =>
      p.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
      (p.ubicacion &&
        p.ubicacion.toLowerCase().includes(busqueda.toLowerCase())),
  );

  return (
    <div className="p-6 lg:p-10 max-w-7xl mx-auto space-y-6 bg-[#f4f5f6] min-h-screen font-sans">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 bg-[#252f3a] rounded-xl flex items-center justify-center text-[#648675] shadow-sm">
            <svg
              className="w-6 h-6"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"
              />
            </svg>
          </div>
          <div>
            <p className="text-[10px] font-bold tracking-[0.15em] text-gray-500 uppercase">
              Gestión de Monitoreo
            </p>
            <h1 className="text-3xl font-bold text-gray-900">
              Puntos de Control
            </h1>
            <p className="text-sm text-gray-500">
              Administra las cámaras y ubicaciones de la obra.
            </p>
          </div>
        </div>
        <button
          onClick={() => setModalAbierto(true)}
          className="inline-flex items-center justify-center gap-2 bg-[#c97b32] hover:bg-[#b06a2a] text-white px-5 py-2.5 rounded-lg font-medium shadow-sm transition-colors"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 4v16m8-8H4"
            />
          </svg>
          Nuevo Punto
        </button>
      </div>

      {error && (
        <div className="p-4 bg-red-50 text-red-700 rounded-lg">{error}</div>
      )}

      {/* KPI CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-4">
            <svg
              className="w-5 h-5 text-[#648675]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"
              />
            </svg>
            <p className="text-sm font-medium text-gray-600">Total de puntos</p>
          </div>
          <p className="text-3xl font-bold text-gray-900 font-mono tracking-tight">
            {puntos.length}
          </p>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-4">
            <svg
              className="w-5 h-5 text-[#c97b32]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
              />
            </svg>
            <p className="text-sm font-medium text-gray-600">
              Cámaras operativas
            </p>
          </div>
          <p className="text-3xl font-bold text-gray-900 font-mono tracking-tight">
            {puntos.filter((p) => p.estadoCamara === "CONECTADA").length || "—"}
          </p>
        </div>
      </div>

      {/* BUSCADOR */}
      <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-2">
        <div className="relative">
          <svg
            className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          <input
            type="text"
            placeholder="Buscar por nombre o ubicación..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full pl-10 pr-4 py-3 bg-transparent text-sm focus:outline-none placeholder-gray-400"
          />
        </div>
      </div>

      {/* LISTA DE PUNTOS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {cargando ? (
          <div className="col-span-full text-center py-10 text-gray-500">
            Cargando puntos de control...
          </div>
        ) : puntosFiltrados.length === 0 ? (
          <div className="col-span-full text-center py-10 text-gray-500 bg-white rounded-xl border border-gray-200">
            No se encontraron puntos.
          </div>
        ) : (
          puntosFiltrados.map((punto) => (
            <div
              key={punto.id}
              className="bg-white border border-gray-200 rounded-2xl shadow-sm hover:shadow-md transition-all p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex justify-between items-start mb-3">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 shrink-0 rounded-lg bg-[#252f3a] flex items-center justify-center text-[#648675]">
                      <svg
                        className="w-5 h-5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                        />
                      </svg>
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-gray-900">
                        {punto.nombre}
                      </h3>
                      <p className="text-xs text-gray-500">Código: {punto.id}</p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                      punto.activo
                        ? "bg-green-50 text-green-700"
                        : "bg-gray-100 text-gray-500"
                    }`}
                  >
                    {punto.activo ? "Activo" : "Inactivo"}
                  </span>
                </div>

                <div className="space-y-2 mt-4 text-sm text-gray-600">
                  <div className="flex items-center gap-2">
                    <svg
                      className="w-4 h-4 text-gray-400"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                      />
                    </svg>
                    <span className="font-medium text-gray-800">
                      {punto.obra?.nombre || "Sin obra asignada"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <svg
                      className="w-4 h-4 text-gray-400"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                      />
                    </svg>
                    <span>{punto.ubicacion || "Ubicación no registrada"}</span>
                  </div>
                  {punto.actividad && (
                    <div className="flex items-center gap-2">
                      <svg
                        className="w-4 h-4 text-[#c97b32]"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
                        />
                      </svg>
                      <span className="text-[#c97b32] font-medium">
                        {punto.actividad.nombre}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-gray-100 flex justify-between items-center">
                <div className="text-[10px] text-gray-400">
                  Cámara: {punto.urlCamara ? "Configurada" : "Por verificar"}
                </div>
                <button
                  onClick={() => setPuntoSeleccionado(punto)}
                  className="flex items-center gap-1 text-xs font-semibold text-[#c97b32] hover:underline"
                >
                  Ver detalle{" "}
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 5l7 7-7 7"
                    />
                  </svg>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* MODAL CREAR PUNTO */}
      {modalAbierto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => !guardando && setModalAbierto(false)}
          />
          <div className="relative bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden flex flex-col">
            <div className="bg-[#252f3a] p-5 text-white flex justify-between items-center">
              <div>
                <h2 className="text-lg font-bold">Nuevo Punto de Control</h2>
                <p className="text-xs text-gray-300 mt-1">
                  Configura una nueva cámara de monitoreo.
                </p>
              </div>
              <button
                onClick={() => setModalAbierto(false)}
                className="text-gray-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <form onSubmit={crear} className="flex flex-col">
              <div className="p-6 space-y-4 overflow-y-auto max-h-[70vh]">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">
                    Nombre del punto
                  </label>
                  <input
                    type="text"
                    required
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    placeholder="Ej. Acceso Principal"
                    className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">
                    Obra asociada
                  </label>
                  <select
                    required
                    value={obraId}
                    onChange={(e) => setObraId(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none text-sm bg-white"
                  >
                    <option value="">Selecciona una obra</option>
                    {obras.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">
                    Actividad asignada (opcional)
                  </label>
                  <select
                    value={actividadId}
                    onChange={(e) => setActividadId(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none text-sm bg-white"
                  >
                    <option value="">Evaluar todo por defecto</option>
                    {actividades.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                {/* SELECTORES DE UBICACIÓN GEOGRÁFICA */}
                <div className="space-y-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
                  <p className="text-xs font-bold text-gray-600 uppercase tracking-wider mb-2">
                    Ubicación Geográfica
                  </p>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-gray-500 mb-1">
                        Región
                      </label>
                      <select
                        value={departamento}
                        onChange={(e) => {
                          const codigoDept = e.target.value;
                          setDepartamento(codigoDept);
                          setProvincia("");
                          setDistrito("");
                          if (codigoDept) {
                            const provincias = getProvinces(codigoDept);
                            setListaProvincias(normalizar(provincias as any));
                          } else {
                            setListaProvincias([]);
                          }
                        }}
                        className="w-full px-2 py-2 rounded-lg border border-gray-300 text-xs outline-none bg-white"
                      >
                        <option value="">Elegir</option>
                        {normalizar(getDepartments() as any).map((d) => (
                          <option key={d.code} value={d.code}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-gray-500 mb-1">
                        Provincia
                      </label>
                      <select
                        value={provincia}
                        onChange={(e) => {
                          const codigoProv = e.target.value;
                          setProvincia(codigoProv);
                          setDistrito("");
                          if (codigoProv) {
                            const distritos = getDistricts(codigoProv);
                            setListaDistritos(normalizar(distritos as any));
                          } else {
                            setListaDistritos([]);
                          }
                        }}
                        disabled={!departamento}
                        className="w-full px-2 py-2 rounded-lg border border-gray-300 text-xs outline-none bg-white disabled:opacity-50"
                      >
                        <option value="">Elegir</option>
                        {listaProvincias.map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-gray-500 mb-1">
                        Distrito
                      </label>
                      <select
                        value={distrito}
                        onChange={(e) => setDistrito(e.target.value)}
                        disabled={!provincia}
                        className="w-full px-2 py-2 rounded-lg border border-gray-300 text-xs outline-none bg-white disabled:opacity-50"
                      >
                        <option value="">Elegir</option>
                        {listaDistritos.map((d) => (
                          <option key={d.code} value={d.code}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="relative">
                    <label className="block text-[10px] font-semibold text-gray-500 mb-1">
                      Calle / Avenida
                    </label>
                    <input
                      type="text"
                      value={calle}
                      onChange={(e) => setCalle(e.target.value)}
                      placeholder="Ej. Av. Larco 123"
                      disabled={!distrito}
                      className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm outline-none disabled:opacity-50"
                    />

                    {sugerencias.length > 0 && (
                      <ul className="absolute z-10 w-full bg-white border border-gray-200 mt-1 rounded-lg shadow-lg max-h-40 overflow-y-auto">
                        {sugerencias.map((sug, i) => (
                          <li
                            key={i}
                            onClick={() => {
                              setUbicacion(sug.nombre);
                              setLatitud(sug.latitud);
                              setLongitud(sug.longitud);
                              setSugerencias([]);
                            }}
                            className="px-3 py-2 text-xs text-gray-700 hover:bg-gray-100 cursor-pointer border-b border-gray-50 last:border-0"
                          >
                            {sug.nombre}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">
                    URL de la cámara (opcional)
                  </label>
                  <input
                    type="text"
                    value={urlCamara}
                    onChange={(e) => setUrlCamara(e.target.value)}
                    placeholder="rtsp://..."
                    className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">
                    Tópico MQTT (opcional)
                  </label>
                  <input
                    type="text"
                    value={topicMqtt}
                    onChange={(e) => setTopicMqtt(e.target.value)}
                    placeholder="Se genera automático si lo dejas vacío"
                    className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none text-sm"
                  />
                </div>
              </div>
              <div className="p-5 border-t bg-gray-50 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalAbierto(false)}
                  className="px-4 py-2 border rounded-lg text-sm font-semibold text-gray-600 hover:bg-gray-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardando}
                  className="px-4 py-2 bg-[#c97b32] text-white rounded-lg text-sm font-semibold hover:bg-[#b06a2a] disabled:opacity-50"
                >
                  {guardando ? "Guardando..." : "Crear Punto"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DETALLE */}
      {puntoSeleccionado && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setPuntoSeleccionado(null)}
          />
          <div className="relative bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden flex flex-col">
            <div className="bg-[#252f3a] p-5 text-white flex justify-between items-center">
              <div>
                <p className="text-[10px] font-bold text-[#c97b32] uppercase tracking-widest mb-1">
                  Detalle del Punto
                </p>
                <h2 className="text-lg font-bold">{puntoSeleccionado.nombre}</h2>
              </div>
              <button
                onClick={() => setPuntoSeleccionado(null)}
                className="text-gray-400 hover:text-white"
              >
                ✕
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                    Obra
                  </p>
                  <p className="text-sm font-medium text-gray-900">
                    {puntoSeleccionado.obra?.nombre}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                    Estado
                  </p>
                  <p
                    className={`text-sm font-medium ${
                      puntoSeleccionado.activo
                        ? "text-green-600"
                        : "text-gray-500"
                    }`}
                  >
                    {puntoSeleccionado.activo ? "Activo" : "Inactivo"}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                  Ubicación
                </p>
                <p className="text-sm font-medium text-gray-900">
                  {puntoSeleccionado.ubicacion || "No registrada"}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                  Actividad
                </p>
                <p className="text-sm font-medium text-[#c97b32]">
                  {puntoSeleccionado.actividad?.nombre || "Evaluar todo"}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                  URL de Cámara
                </p>
                <p className="text-sm font-mono text-gray-700 break-all">
                  {puntoSeleccionado.urlCamara || "No configurada"}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                  Tópico MQTT
                </p>
                <p className="text-sm font-mono text-gray-700 break-all">
                  {puntoSeleccionado.topicMqtt || "No configurado"}
                </p>
              </div>
            </div>
            <div className="p-5 border-t bg-gray-50 flex gap-2">
              <button
                onClick={async () => {
                  try {
                    await api(`/puntos-control/${puntoSeleccionado.id}`, {
                      method: "PATCH",
                      body: JSON.stringify({
                        activo: !puntoSeleccionado.activo,
                      }),
                    });
                    setPuntoSeleccionado(null);
                    await cargarDatos();
                  } catch (e) {
                    setError(
                      e instanceof Error ? e.message : "No se pudo actualizar",
                    );
                  }
                }}
                className="flex-1 py-2.5 border border-gray-300 text-gray-700 rounded-lg text-sm font-semibold hover:bg-gray-100"
              >
                {puntoSeleccionado.activo ? "Desactivar" : "Activar"}
              </button>
              <button
                onClick={() => setPuntoSeleccionado(null)}
                className="flex-1 py-2.5 bg-[#252f3a] text-white rounded-lg text-sm font-semibold hover:bg-[#34414c]"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}