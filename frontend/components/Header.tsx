"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link"; // 👈 Importamos Link
import { leerSesion, cerrarSesion } from "@/lib/api";

const CARBON = "#252f3a";

export default function Header() {
  const router = useRouter();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [usuario, setUsuario] = useState<{ nombre: string; rol: string; email: string } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sesion = leerSesion();
    if (sesion) {
      setUsuario({
        nombre: sesion.usuario.nombre,
        rol: sesion.usuario.rol,
        email: sesion.usuario.email || "usuario@sistema.com",
      });
    }
  }, []);

  // Cerrar el menú si se hace clic fuera de él
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuAbierto(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = () => {
    cerrarSesion();
    router.replace("/");
  };

  const etiquetaRol = usuario?.rol === "SUPERADMIN" ? "Superadministrador" : usuario?.rol === "SUPERVISOR" ? "Supervisor" : "Trabajador";

  return (
    <header 
      className="sticky top-0 z-30 flex h-16 w-full items-center justify-end border-b border-[#3a4651] px-6 shadow-sm"
      style={{ background: CARBON }}
    >
      <div className="flex items-center gap-6">
        {/* Ícono de Campana */}
        <button className="text-[#aab3bb] hover:text-white transition-colors">
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
          </svg>
        </button>

        {/* Perfil de Usuario */}
        <div className="relative" ref={menuRef}>
          <button 
            onClick={() => setMenuAbierto(!menuAbierto)}
            className="flex items-center gap-2 rounded-full hover:bg-[#36424d] p-1 transition-colors"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#465460] text-sm font-bold text-white">
              {usuario?.nombre.charAt(0).toUpperCase() || "U"}
            </div>
            <svg className={`h-4 w-4 text-[#aab3bb] transition-transform ${menuAbierto ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {/* Menú Desplegable */}
          {menuAbierto && (
            <div className="absolute right-0 mt-2 w-64 origin-top-right rounded-xl border border-gray-200 bg-white p-2 shadow-xl focus:outline-none">
              
              <div className="border-b border-gray-100 px-3 py-3 flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#252f3a] text-sm font-bold text-white">
                  {usuario?.nombre.charAt(0).toUpperCase() || "U"}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-gray-900">{usuario?.nombre || "Usuario"}</p>
                  <p className="truncate text-[11px] font-semibold text-gray-500 uppercase tracking-wider">{etiquetaRol}</p>
                </div>
              </div>
              
              <div className="py-1">
                {/* 👇 CAMBIO 1: Link a Mi Perfil */}
                <Link 
                  href="/panel/perfil" 
                  onClick={() => setMenuAbierto(false)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  <svg className="h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                  Mi perfil
                </Link>

                {/* 👇 CAMBIO 2: Link a Cambiar Contraseña (con el parámetro de URL) */}
                <Link 
                  href="/panel/perfil?tab=seguridad" 
                  onClick={() => setMenuAbierto(false)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  <svg className="h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" /></svg>
                  Cambiar contraseña
                </Link>
                
                {/* Preferencias lo dejamos como botón normal por ahora */}
                <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors">
                  <svg className="h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                  Preferencias
                </button>
              </div>
              
              <div className="border-t border-gray-100 pt-1">
                <button onClick={handleLogout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors">
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
                  Cerrar sesión
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}