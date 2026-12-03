"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { leerSesion, cerrarSesion, rutaInicial, type Rol, type Sesion } from "@/lib/api";
import ChatBubble from "@/components/ChatBubble";
import Header from "@/components/Header";

/* Misma paleta del Inicio */
const NARANJA = "#c97b32";
const CARBON = "#252f3a";

const MENU: Record<Rol, { href: string; texto: string; corto?: string }[]> = {
  SUPERADMIN: [
    { href: "/panel", texto: "Inicio" },
    { href: "/panel/seguimiento", texto: "Seguimiento" },
    { href: "/panel/monitoreo", texto: "Monitoreo en vivo" },
    { href: "/panel/obras", texto: "Obras" },
    { href: "/panel/puntos-control", texto: "Puntos de control" },
    { href: "/panel/actividades", texto: "Actividades y EPP" },
    { href: "/panel/usuarios", texto: "Usuarios" },
    { href: "/panel/papeletas", texto: "Papeletas" },
    { href: "/panel/reportes", texto: "Condiciones inseguras" },
    { href: "/panel/charlas", texto: "Charlas de seguridad" },
    { href: "/panel/eventos", texto: "Eventos de EPP" },
  ],
  SUPERVISOR: [
    { href: "/panel", texto: "Inicio" },
    { href: "/panel/seguimiento", texto: "Seguimiento" },
    { href: "/panel/monitoreo", texto: "Monitoreo en vivo" },
    { href: "/panel/obras", texto: "Obras" },
    { href: "/panel/eventos", texto: "Eventos de EPP" },
    { href: "/panel/papeletas", texto: "Papeletas" },
    { href: "/panel/reportes", texto: "Condiciones inseguras" },
    { href: "/panel/charlas", texto: "Charlas de seguridad" },
    { href: "/panel/usuarios", texto: "Trabajadores" },

  ],
  TRABAJADOR: [
    { href: "/panel/mi-dia", texto: "Mi día", corto: "Mi día" },
    { href: "/panel/papeletas", texto: "Mis papeletas", corto: "Papeletas" },
    { href: "/panel/reportes", texto: "Reportar condición", corto: "Reportar" },
  ],
};

const ETIQUETA_ROL: Record<Rol, string> = {
  SUPERADMIN: "Superadministrador",
  SUPERVISOR: "Supervisor",
  TRABAJADOR: "Trabajador",
};

const esActivo = (href: string, pathname: string) =>
  href === "/panel" ? pathname === "/panel" : pathname.startsWith(href);

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [autorizado, setAutorizado] = useState(false);

  useEffect(() => {
    const actual = leerSesion();
    if (!actual) {
      router.replace("/login");
      return;
    }

    const menuPermitido = MENU[actual.usuario.rol] || [];

    // 👇 NUEVO: Permitir siempre el acceso a /panel/perfil
    const tienePermiso =
      pathname.startsWith("/panel/perfil") ||
      menuPermitido.some((item) => esActivo(item.href, pathname));

    if (!tienePermiso) {
  
      router.replace(rutaInicial(actual.usuario.rol));
      return;
    }

    setSesion(actual);
    setAutorizado(true);
  }, [pathname, router]);

  if (!sesion || !autorizado) return null;

  const { usuario } = sesion;

  function salir() {
    cerrarSesion();
    router.replace("/");
  }

  const textoObra =
    usuario.rol === "SUPERADMIN" ? "Todas las obras" : usuario.obraId ? "Obra asignada" : "Sin obra asignada";

  return (
    <div className="flex min-h-screen bg-[#f4f5f6] font-sans text-[#1f2932]">
      {/* HEADER MÓVIL */}
      <header
        className="fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between border-b border-[#3a4651] px-4 pt-[env(safe-area-inset-top)] text-white md:hidden"
        style={{ background: CARBON }}
      >
        <span className="text-sm font-bold tracking-tight">SystemSafety</span>
        <button
          onClick={() => setMenuAbierto(true)}
          className="rounded-md border border-[#465460] px-3 py-1.5 text-xs font-semibold text-[#edf1f4] hover:bg-[#2d3943]"
        >
          Menú
        </button>
      </header>

      {menuAbierto && <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setMenuAbierto(false)} />}

      {/* SIDEBAR */}
      <aside
        className={`${menuAbierto ? "flex" : "hidden"} fixed inset-y-0 left-0 z-40 w-[250px] flex-col text-[#edf1f4] md:sticky md:top-0 md:flex md:h-screen md:shrink-0`}
        style={{ background: CARBON }}
      >
        {/* Marca */}
        <div className="flex h-[86px] shrink-0 items-center gap-3 border-b border-[#3a4651] px-5">
          <div
            className="flex h-[38px] w-[34px] items-center justify-center border-[1.5px] border-[#c97b32]"
            style={{ clipPath: "polygon(50% 0, 94% 18%, 88% 73%, 50% 100%, 12% 73%, 6% 18%)" }}
          >
            <div className="h-3 w-3 rounded-full border border-[#c97b32]" />
          </div>
          <div>
            <strong className="block text-sm font-bold tracking-tight">SystemSafety</strong>
            <span className="block text-[10px] font-bold tracking-widest text-[#aab3bb]">GESTIÓN SST</span>
          </div>
        </div>

        {/* Contexto de la obra */}
        <div className="mx-3 mt-4 shrink-0 border-l-2 bg-[#2b3640] p-3" style={{ borderColor: NARANJA }}>
          <span className="mb-1 block text-[10px] font-bold tracking-widest text-[#99a4ad]">CONTEXTO</span>
          <strong className="text-[13px] font-semibold">{textoObra}</strong>
          <span className="mt-0.5 block text-[11px] text-[#aab3bb]">SystemSafety AI</span>
        </div>

        {/* Navegación */}
        <nav className="mt-5 flex-1 space-y-0.5 overflow-y-auto px-2">
          <span className="block px-3 pb-2 text-[10px] font-bold tracking-widest text-[#8e99a3]">MENÚ PRINCIPAL</span>
          {MENU[usuario.rol].map((item) => {
            const activo = esActivo(item.href, pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuAbierto(false)}
                aria-current={activo ? "page" : undefined}
                className={`relative flex h-11 items-center rounded px-3 text-[13px] transition-colors ${activo
                  ? "bg-[#36424d] font-semibold text-white before:absolute before:left-0 before:h-[22px] before:w-[3px] before:bg-[#c97b32]"
                  : "text-[#bec6cd] hover:bg-[#2d3943] hover:text-white"
                  }`}
              >
                {item.texto}
              </Link>
            );
          })}
        </nav>

        {/* Pie con el usuario */}
        <div className="flex min-h-[76px] shrink-0 items-center justify-between gap-2 border-t border-[#3a4651] px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#465460] text-xs font-bold text-white">
              {usuario.nombre.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <strong className="block truncate text-[12px] font-semibold">{usuario.nombre}</strong>
              <span className="block text-[11px] text-[#99a4ad]">{ETIQUETA_ROL[usuario.rol]}</span>
            </div>
          </div>
          <button
            onClick={salir}
            className="shrink-0 rounded p-2 text-[#99a4ad] transition-colors hover:bg-[#2d3943] hover:text-[#e08a85]"
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
              />
            </svg>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* HEADER NUEVO (Solo visible en escritorio) */}
        <div className="hidden md:block">
          <Header />
        </div>

        {/* CONTENIDO */}
        <main className="flex-1 overflow-y-auto pt-14 md:pt-0">
          {children}
        </main>
      </div>

      {/* BARRA INFERIOR (solo trabajador, solo celular) */}
      {usuario.rol === "TRABAJADOR" && (
        <nav
          className="fixed inset-x-0 bottom-0 z-30 flex border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
          aria-label="Navegación principal"
        >
          {MENU.TRABAJADOR.map((item) => {
            const activo = esActivo(item.href, pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={activo ? "page" : undefined}
                className={`flex h-14 flex-1 items-center justify-center text-xs font-semibold ${activo ? "text-[#c97b32]" : "text-gray-500"}`}
                style={activo ? { boxShadow: "inset 0 3px 0 #c97b32" } : undefined}
              >
                {item.corto ?? item.texto}
              </Link>
            );
          })}
        </nav>
      )}

      {/* BURBUJA FLOTANTE DE COVI */}
      <ChatBubble elevado={usuario.rol === "TRABAJADOR"} />
    </div>
  );
}