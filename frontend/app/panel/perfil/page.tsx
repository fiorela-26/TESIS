"use client";

import { useEffect, useState, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { api, leerSesion, guardarSesion } from "@/lib/api";

const NARANJA = "#c97b32";
const CARBON = "#252f3a";

export default function PerfilPage() {
  const searchParams = useSearchParams();
  const [usuario, setUsuario] = useState<any>(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState({ texto: "", tipo: "" });
  
  const [pestana, setPestana] = useState<"datos" | "seguridad">(
    searchParams.get("tab") === "seguridad" ? "seguridad" : "datos"
  );

  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [passActual, setPassActual] = useState("");
  const [passNueva, setPassNueva] = useState("");
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const sesion = leerSesion();
    if (sesion) {
      api<any>(`/usuarios/${sesion.usuario.id}`)
        .then((data) => {
          setUsuario(data);
          setNombre(data.nombre);
          setEmail(data.email || "");
        })
        .catch(() => setMensaje({ texto: "Error al cargar perfil", tipo: "error" }))
        .finally(() => setCargando(false));
    }
  }, []);

  const mostrarMensaje = (texto: string, tipo: "ok" | "error") => {
    setMensaje({ texto, tipo });
    setTimeout(() => setMensaje({ texto: "", tipo: "" }), 4000);
  };

  const handleSubirFoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setGuardando(true);
    try {
      if (!file.type.startsWith('image/')) throw new Error('El archivo debe ser una imagen.');
      if (file.size > 3 * 1024 * 1024) throw new Error('La imagen no debe superar los 3 MB.');

      const formData = new FormData();
      formData.append('foto', file);

      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000'}/usuarios/upload-foto`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${leerSesion()?.accessToken}` },
        body: formData,
      });

      if (!res.ok) throw new Error('Error al subir la foto');
      const data = await res.json();

      const updated = await api<any>("/usuarios/mi-perfil", {
        method: "PATCH",
        body: JSON.stringify({ fotoUrl: data.fotoUrl }),
      });

      setUsuario(updated);
      const sesion = leerSesion();
      if (sesion) {
        guardarSesion({ ...sesion, usuario: { ...sesion.usuario, fotoUrl: data.fotoUrl } as any });
      }
      mostrarMensaje("Foto actualizada correctamente", "ok");
    } catch (err: any) {
      mostrarMensaje(err.message || "Error al subir la foto", "error");
    } finally {
      setGuardando(false);
    }
  };

  const handleGuardarDatos = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuardando(true);
    try {
      const updated = await api<any>("/usuarios/mi-perfil", {
        method: "PATCH",
        body: JSON.stringify({ nombre, email }),
      });
      setUsuario(updated);
      const sesion = leerSesion();
      if (sesion) {
        guardarSesion({ ...sesion, usuario: { ...sesion.usuario, nombre, email } as any });
      }
      mostrarMensaje("Datos actualizados correctamente", "ok");
    } catch (err: any) {
      mostrarMensaje(err.message || "Error al actualizar", "error");
    } finally {
      setGuardando(false);
    }
  };

  const handleCambiarPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passNueva.length < 6) return mostrarMensaje("La contraseña debe tener al menos 6 caracteres", "error");
    setGuardando(true);
    try {
      await api("/usuarios/mi-perfil/password", {
        method: "PATCH",
        body: JSON.stringify({ passwordActual: passActual, passwordNueva: passNueva }),
      });
      mostrarMensaje("Contraseña actualizada correctamente", "ok");
      setPassActual("");
      setPassNueva("");
    } catch (err: any) {
      mostrarMensaje(err.message || "Error al cambiar contraseña", "error");
    } finally {
      setGuardando(false);
    }
  };

  const getFotoUrl = (fotoUrl?: string | null) => {
    if (!fotoUrl) return null;
    if (fotoUrl.startsWith('http')) return fotoUrl;
    const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';
    return `${baseUrl}${fotoUrl}`;
  };

  if (cargando) return <div className="p-10 text-center text-gray-500 font-sans">Cargando perfil...</div>;

  const etiquetaRol = usuario?.rol === "SUPERADMIN" ? "Superadministrador" : usuario?.rol === "SUPERVISOR" ? "Supervisor" : "Trabajador";

  return (
    <div className="max-w-4xl mx-auto p-6 lg:p-10 font-sans">
      
      {/* Notificación Flotante */}
      {mensaje.texto && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 px-4 py-2.5 rounded-lg shadow-lg text-sm font-semibold z-50 flex items-center gap-2 ${mensaje.tipo === "ok" ? "bg-green-100 text-green-800 border border-green-200" : "bg-red-100 text-red-800 border border-red-200"}`}>
          {mensaje.tipo === "ok" ? "✅" : "⚠️"} {mensaje.texto}
        </div>
      )}

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Mi Perfil</h1>
        <p className="text-sm text-gray-500 mt-1">Gestiona tu información personal y la seguridad de tu cuenta.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Tarjeta de presentación */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 flex flex-col items-center text-center">
            <div className="relative group mb-4">
              <div className="h-28 w-28 rounded-full overflow-hidden bg-gray-100 border-4 border-white shadow-md flex items-center justify-center">
                {usuario?.fotoUrl ? (
                  <img src={getFotoUrl(usuario.fotoUrl) || ''} alt="Perfil" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-4xl font-bold text-gray-400">{usuario?.nombre?.charAt(0).toUpperCase()}</span>
                )}
              </div>
              <button 
                onClick={() => fileInputRef.current?.click()}
                disabled={guardando}
                className="absolute bottom-0 right-0 p-2 rounded-full text-white shadow-lg hover:scale-110 transition-transform disabled:opacity-50"
                style={{ background: NARANJA }}
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
              </button>
              <input type="file" ref={fileInputRef} onChange={handleSubirFoto} accept="image/*" className="hidden" />
            </div>

            <h2 className="text-lg font-bold text-gray-900">{usuario?.nombre}</h2>
            <p className="text-sm text-gray-500 mb-3">{usuario?.email}</p>
            
            <span className="inline-flex items-center rounded-full px-3 py-1 text-xs font-bold" style={{ background: "#edf3f0", color: "#496e5d" }}>
              {etiquetaRol}
            </span>

            {usuario?.obra && (
              <div className="mt-4 w-full pt-4 border-t border-gray-100">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Obra Asignada</p>
                <p className="text-sm font-medium text-gray-800">{usuario.obra.nombre}</p>
              </div>
            )}
          </div>
        </div>

        {/* Panel de Configuración */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Pestañas de navegación */}
          <div className="flex gap-1 bg-gray-200/50 p-1 rounded-xl">
            <button 
              onClick={() => setPestana("datos")}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${pestana === "datos" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}
            >
              Datos Personales
            </button>
            <button 
              onClick={() => setPestana("seguridad")}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${pestana === "seguridad" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}
            >
              Seguridad
            </button>
          </div>

          {/* Formularios */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 sm:p-8">
            
            {pestana === "datos" && (
              <form onSubmit={handleGuardarDatos} className="space-y-5">
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1.5 uppercase tracking-wide">Nombre completo</label>
                  <input 
                    type="text" 
                    value={nombre} 
                    onChange={(e) => setNombre(e.target.value)} 
                    required 
                    className="w-full px-4 py-2.5 bg-gray-50 rounded-lg border border-gray-300 focus:bg-white focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none text-sm transition-all" 
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1.5 uppercase tracking-wide">Correo electrónico</label>
                  <input 
                    type="email" 
                    value={email} 
                    onChange={(e) => setEmail(e.target.value)} 
                    required 
                    className="w-full px-4 py-2.5 bg-gray-50 rounded-lg border border-gray-300 focus:bg-white focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none text-sm transition-all" 
                  />
                </div>
                <div className="pt-3">
                  <button 
                    type="submit" 
                    disabled={guardando} 
                    className="px-5 py-2.5 rounded-lg text-white text-sm font-bold shadow-sm disabled:opacity-50 transition-all hover:brightness-95" 
                    style={{ background: NARANJA }}
                  >
                    {guardando ? "Guardando..." : "Guardar cambios"}
                  </button>
                </div>
              </form>
            )}

            {pestana === "seguridad" && (
              <form onSubmit={handleCambiarPassword} className="space-y-5">
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1.5 uppercase tracking-wide">Contraseña actual</label>
                  <input 
                    type="password" 
                    value={passActual} 
                    onChange={(e) => setPassActual(e.target.value)} 
                    required 
                    placeholder="••••••••"
                    className="w-full px-4 py-2.5 bg-gray-50 rounded-lg border border-gray-300 focus:bg-white focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none text-sm transition-all" 
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1.5 uppercase tracking-wide">Nueva contraseña</label>
                  <input 
                    type="password" 
                    value={passNueva} 
                    onChange={(e) => setPassNueva(e.target.value)} 
                    required 
                    placeholder="••••••••"
                    className="w-full px-4 py-2.5 bg-gray-50 rounded-lg border border-gray-300 focus:bg-white focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none text-sm transition-all" 
                  />
                </div>
                <div className="pt-3">
                  <button 
                    type="submit" 
                    disabled={guardando} 
                    className="px-5 py-2.5 rounded-lg text-white text-sm font-bold shadow-sm disabled:opacity-50 transition-all hover:brightness-95" 
                    style={{ background: CARBON }}
                  >
                    {guardando ? "Actualizando..." : "Actualizar contraseña"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}