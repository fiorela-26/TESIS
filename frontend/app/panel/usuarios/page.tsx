"use client";

import { useEffect, useState, useRef } from "react";
import { api, leerSesion } from "@/lib/api";
import { Dialog } from "@/components/ui/dialog";

interface Obra {
  id: number;
  nombre: string;
}

interface Usuario {
  id: number;
  nombre: string;
  email: string;
  rol: string;
  activo: boolean;
  obraId: number | null;
  fotoUrl?: string | null;
  obra?: Obra;
}

export default function UsuariosPage() {
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [obras, setObras] = useState<Obra[]>([]);
  const [error, setError] = useState("");

  // Filtros y búsqueda
  const [busqueda, setBusqueda] = useState("");
  const [filtroRol, setFiltroRol] = useState("TODOS");

  // Formulario
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rol, setRol] = useState("TRABAJADOR");
  const [obraId, setObraId] = useState("");
  const [guardando, setGuardando] = useState(false);

  // UI
  const [modalAbierto, setModalAbierto] = useState(false);
  const [menuAbiertoId, setMenuAbiertoId] = useState<number | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const [dialogError, setDialogError] = useState<string | null>(null);
  
  // Edición
  const [editando, setEditando] = useState<Usuario | null>(null);
  const [editNombre, setEditNombre] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editFoto, setEditFoto] = useState<string | null>(null);

  const sesion = leerSesion();
  const esSuperAdmin = sesion?.usuario.rol === "SUPERADMIN";

  // 👇 FUNCIÓN PARA ARMAR LA URL DE LA FOTO
  const getFotoUrl = (fotoUrl?: string | null) => {
    if (!fotoUrl) return null;
    if (fotoUrl.startsWith('http')) return fotoUrl;
    const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';
    return `${baseUrl}${fotoUrl}`;
  };

  // Cerrar menú al hacer clic fuera
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuAbiertoId(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  async function cargarDatos() {
    try {
      if (sesion?.usuario.rol === "SUPERADMIN") {
        const [usuariosData, obrasData] = await Promise.all([
          api<Usuario[]>("/usuarios"),
          api<Obra[]>("/obras")
        ]);
        setUsuarios(usuariosData);
        setObras(obrasData);
      } else {
        const usuariosData = await api<Usuario[]>("/usuarios");
        setUsuarios(usuariosData);
        setObras([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los datos");
    }
  }

  useEffect(() => {
    cargarDatos();
  }, []);

  async function crearUsuario(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setGuardando(true);
    try {
      await api("/usuarios", {
        method: "POST",
        body: JSON.stringify({
          nombre,
          email,
          password,
          rol: esSuperAdmin ? rol : "TRABAJADOR",
          obraId: esSuperAdmin && obraId ? Number(obraId) : undefined
        }),
      });
      setNombre(""); setEmail(""); setPassword(""); setRol("TRABAJADOR"); setObraId("");
      setModalAbierto(false);
      await cargarDatos();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear el usuario");
    } finally {
      setGuardando(false);
    }
  }

  async function toggleActivo(user: Usuario) {
    try {
      await api(`/usuarios/${user.id}`, {
        method: "PATCH",
        body: JSON.stringify({ activo: !user.activo }),
      });
      setMenuAbiertoId(null);
      await cargarDatos();
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : "No se pudo actualizar el estado");
    }
  }

  async function guardarEdicion() {
    if (!editando) return;
    try {
      await api(`/usuarios/${editando.id}`, {
        method: "PATCH",
        body: JSON.stringify({ 
          nombre: editNombre, 
          email: editEmail,
          fotoUrl: editFoto
        }),
      });
      setEditando(null);
      await cargarDatos();
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : "No se pudo editar el usuario");
    }
  }

// 👇 NUEVA FUNCIÓN PARA SUBIR LA FOTO AL BACKEND
async function subirFoto(userId: number, file: File) {
  try {
    // Validación del tipo y tamaño
    if (!file.type.startsWith('image/')) {
      throw new Error('El archivo debe ser una imagen.');
    }
    const maxSize = 3 * 1024 * 1024; // 3 MB
    if (file.size > maxSize) {
      throw new Error('La imagen no debe superar los 3 MB.');
    }

    const formData = new FormData();
    formData.append('foto', file);

    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000'}/usuarios/upload-foto`, {
      method: 'POST',
      headers: {
        // Usamos el token del usuario logueado
        'Authorization': `Bearer ${leerSesion()?.accessToken}`
      },
      body: formData,
    });

    if (!res.ok) {
      // Intentamos obtener mensaje del backend
      let errMsg = 'Error al subir la foto';
      try {
        const errData = await res.json();
        if (errData?.message) errMsg = errData.message;
      } catch {}
      throw new Error(errMsg);
    }

    const data = await res.json();

    // Actualizamos el usuario en la base de datos
    await api(`/usuarios/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({ fotoUrl: data.fotoUrl }),
    });

    setEditFoto(data.fotoUrl);
    await cargarDatos();
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Error al subir la foto. Verifica el tamaño o formato.';
    setDialogError(msg);
  }
}

  const usuariosFiltrados = usuarios.filter(u => {
    const coincideBusqueda = u.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
      u.email.toLowerCase().includes(busqueda.toLowerCase());
    const coincideRol = filtroRol === "TODOS" ? true : u.rol === filtroRol;
    return coincideBusqueda && coincideRol;
  });

  const totalActivos = usuarios.filter(u => u.activo).length;

  const etiquetasRol: Record<string, string> = {
    SUPERADMIN: "Administrador",
    SUPERVISOR: "Supervisor",
    TRABAJADOR: "Obrero"
  };

  return (
    <div className="p-6 lg:p-10 max-w-7xl mx-auto space-y-6 bg-[#f4f5f6] min-h-screen font-sans">
      {/* HEADER DINÁMICO */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 bg-[#252f3a] rounded-xl flex items-center justify-center text-white shadow-sm">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
          </div>
          <div>
            <p className="text-[10px] font-bold tracking-[0.15em] text-gray-500 uppercase">Gestión de Personal</p>
            <h1 className="text-3xl font-bold text-gray-900">
              {esSuperAdmin ? "Usuarios" : "Trabajadores"}
            </h1>
            <p className="text-sm text-gray-500">
              {esSuperAdmin ? "Administración de cuentas y permisos." : "Personal asignado a tu obra."}
            </p>
          </div>
        </div>
        <button
          onClick={() => setModalAbierto(true)}
          className="inline-flex items-center justify-center gap-2 bg-[#c97b32] hover:bg-[#b06a2a] text-white px-5 py-2.5 rounded-lg font-medium transition-colors shadow-sm"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
          {esSuperAdmin ? "Nuevo usuario" : "Nuevo trabajador"}
        </button>
      </div>

      {error && <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">{error}</div>}

      {/* TARJETAS KPI */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-4">
            <svg className="w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
            <p className="text-sm font-medium text-gray-600">{esSuperAdmin ? "Total de usuarios" : "Total de trabajadores"}</p>
          </div>
          <p className="text-3xl font-bold text-gray-900 font-mono tracking-tight">{usuarios.length}</p>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-4">
            <svg className="w-5 h-5 text-[#648675]" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            <p className="text-sm font-medium text-gray-600">Cuentas activas</p>
          </div>
          <p className="text-3xl font-bold text-gray-900 font-mono tracking-tight">{totalActivos}</p>
        </div>
      </div>

      {/* BUSCADOR */}
      <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-2">
        <div className="relative">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
          <input type="text" placeholder="Buscar por nombre o correo..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className="w-full pl-10 pr-4 py-3 bg-transparent text-sm focus:outline-none placeholder-gray-400" />
        </div>
      </div>

      {/* FILTROS POR ROL */}
      <div className="flex flex-wrap gap-2">
        {['TODOS', 'SUPERADMIN', 'SUPERVISOR', 'TRABAJADOR'].map((r) => (
          <button key={r} onClick={() => setFiltroRol(r)} className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors ${filtroRol === r ? 'bg-[#252f3a] text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
            {r === 'TODOS' ? 'Todos' : etiquetasRol[r] + (r === 'TRABAJADOR' ? 's' : 'es')}
          </button>
        ))}
      </div>

      {/* LISTA DE USUARIOS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {usuariosFiltrados.map((user) => {
          const urlFoto = getFotoUrl(user.fotoUrl);
          return (
            <div key={user.id} className="bg-white border border-gray-200 rounded-2xl shadow-sm hover:shadow-md hover:border-gray-300 transition-all p-5 flex items-center justify-between gap-4 overflow-visible relative">
              <div className="flex items-center gap-4 min-w-0">
                {/* 👇 AVATAR DEL USUARIO */}
                <div className="h-12 w-12 shrink-0 rounded-full flex items-center justify-center text-lg font-bold overflow-hidden bg-[#e8eeeb] text-[#648675] relative border border-gray-200">
                  {urlFoto ? (
                    <img src={urlFoto} alt={user.nombre} className="w-full h-full object-cover" />
                  ) : (
                    <span className={user.activo ? 'text-[#648675]' : 'text-gray-400'}>{user.nombre.charAt(0).toUpperCase()}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-gray-900 truncate">{user.nombre}</h3>
                  <p className="text-sm text-gray-500 truncate">{user.email}</p>
                </div>
              </div>

              <div className="flex flex-col items-end shrink-0 gap-1.5 text-right">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-gray-400 uppercase">Rol:</span>
                  <span className="bg-gray-100 text-gray-700 text-[11px] font-semibold px-2 py-0.5 rounded-md whitespace-nowrap">{etiquetasRol[user.rol] || user.rol}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-gray-400 uppercase">Obra:</span>
                  <span className="text-[11px] font-semibold text-gray-800 whitespace-nowrap">{user.obra?.nombre || "Sin asignar"}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-gray-400 uppercase">Estado:</span>
                  <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${user.activo ? 'text-green-600' : 'text-red-600'} whitespace-nowrap`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${user.activo ? 'bg-green-500' : 'bg-red-500'}`}></span>
                    {user.activo ? 'Activo' : 'Inactivo'}
                  </span>
                </div>
              </div>

              {/* BOTÓN DE ACCIONES */}
              <div className="relative" ref={menuAbiertoId === user.id ? menuRef : null}>
                <button 
                  onClick={() => setMenuAbiertoId(menuAbiertoId === user.id ? null : user.id)}
                  className="h-8 w-8 shrink-0 flex items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h.01M12 12h.01M19 12h.01M6 12a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0z" /></svg>
                </button>

                {menuAbiertoId === user.id && (
                  <div className="absolute right-0 top-10 w-48 bg-white border border-gray-200 rounded-xl shadow-lg z-10 py-1 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                    <button 
                      onClick={() => {
                        setEditando(user);
                        setEditNombre(user.nombre);
                        setEditEmail(user.email);
                        setEditFoto(user.fotoUrl || null);
                        setMenuAbiertoId(null);
                      }}
                      className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                      Editar datos
                    </button>
                    
                    {esSuperAdmin && (
                      <button 
                        onClick={() => toggleActivo(user)}
                        className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" /></svg>
                        {user.activo ? "Desactivar cuenta" : "Activar cuenta"}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* MODAL CREAR USUARIO/TRABAJADOR */}
      {modalAbierto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => !guardando && setModalAbierto(false)} />
          <div className="relative bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden flex flex-col">
            <div className="bg-[#252f3a] p-5 text-white flex justify-between items-center">
              <div>
                <h2 className="text-lg font-bold">{esSuperAdmin ? "Nuevo Usuario" : "Nuevo Trabajador"}</h2>
                <p className="text-xs text-gray-300 mt-1">{esSuperAdmin ? "Crea una nueva cuenta y asigna permisos." : "Se asignará automáticamente a tu obra."}</p>
              </div>
              <button onClick={() => setModalAbierto(false)} disabled={guardando} className="text-gray-400 hover:text-white">✕</button>
            </div>
            <form onSubmit={crearUsuario} className="p-6 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Nombre completo</label>
                <input type="text" required value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Juan Pérez" className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none transition-all text-sm" />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Correo electrónico</label>
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="correo@ejemplo.com" className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none transition-all text-sm" />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Contraseña inicial</label>
                <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none transition-all text-sm" />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Rol de usuario</label>
                <select value={rol} onChange={(e) => setRol(e.target.value)} disabled={!esSuperAdmin} className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none transition-all text-sm bg-white">
                  <option value="TRABAJADOR">Trabajador / Obrero</option>
                  {esSuperAdmin && <option value="SUPERVISOR">Supervisor SST</option>}
                  {esSuperAdmin && <option value="SUPERADMIN">Administrador</option>}
                </select>
              </div>
              {esSuperAdmin && (
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Obra asignada</label>
                  <select value={obraId} onChange={(e) => setObraId(e.target.value)} className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none transition-all text-sm bg-white">
                    <option value="">Ninguna (solo administradores)</option>
                    {obras.map(o => <option key={o.id} value={o.id}>{o.nombre}</option>)}
                  </select>
                </div>
              )}
            </form>
            <div className="p-5 border-t bg-gray-50 flex justify-end gap-3">
              <button onClick={() => setModalAbierto(false)} disabled={guardando} className="px-4 py-2 border rounded-lg text-sm font-semibold text-gray-600 hover:bg-gray-100">Cancelar</button>
              <button onClick={crearUsuario} disabled={guardando} className="px-4 py-2 bg-[#c97b32] text-white rounded-lg text-sm font-semibold hover:bg-[#b06a2a] disabled:opacity-50">
                {guardando ? 'Creando...' : esSuperAdmin ? 'Crear Usuario' : 'Crear Trabajador'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE EDICIÓN CON FOTO */}
      <Dialog 
        isOpen={!!editando} 
        onClose={() => setEditando(null)} 
        title="Editar Usuario"
        footer={
          <>
            <button onClick={() => setEditando(null)} className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-200 rounded-lg">Cancelar</button>
            <button onClick={guardarEdicion} className="px-4 py-2 bg-[#c97b32] hover:bg-[#b06a2a] text-white text-sm font-bold rounded-lg shadow-sm">Guardar cambios</button>
          </>
        }
      >
        <div className="space-y-6">
          
          {/* BOTÓN DE CÁMARA CON FOTO O INICIAL */}
          <div className="flex flex-col items-center justify-center">
            <div className="relative h-24 w-24">
              {editFoto ? (
                <img 
                  src={getFotoUrl(editFoto) || undefined} 
                  alt="Perfil" 
                  className="h-24 w-24 rounded-full object-cover border-4 border-white shadow-sm" 
                />
              ) : (
                <div className="h-24 w-24 rounded-full bg-gray-100 flex items-center justify-center text-3xl font-bold text-gray-400 border-4 border-white shadow-sm">
                  {editNombre.charAt(0).toUpperCase() || "?"}
                </div>
              )}
              
              {/* Botón flotante de Cámara + */}
              <label className="absolute bottom-0 right-0 h-8 w-8 bg-green-500 hover:bg-green-600 rounded-full flex items-center justify-center cursor-pointer shadow-md border-2 border-white transition-colors">
                <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <input 
                  type="file" 
                  accept="image/*" 
                  className="hidden" 
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file && editando) subirFoto(editando.id, file);
                  }}
                />
              </label>
            </div>
            <p className="text-xs text-gray-500 mt-2">Cambiar foto de perfil</p>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Nombre completo</label>
            <input type="text" value={editNombre} onChange={(e) => setEditNombre(e.target.value)} className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none text-sm" />
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Correo electrónico</label>
            <input type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} className="w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-[#c97b32]/20 focus:border-[#c97b32] outline-none text-sm" />
          </div>
        </div>
      </Dialog>

      {/* MODAL DE ERROR */}
      <Dialog 
        isOpen={!!dialogError} 
        onClose={() => setDialogError(null)} 
        title="Aviso del sistema"
        footer={<button onClick={() => setDialogError(null)} className="px-4 py-2 bg-slate-900 text-white text-sm font-bold rounded-lg">Entendido</button>}
      >
        <p className="text-red-600">{dialogError}</p>
      </Dialog>
    </div>
  );
}