"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

export interface DireccionElegida {
  nombre: string;
  latitud: number;
  longitud: number;
}

interface Props {
  valor: string;
  onCambiarTexto: (texto: string) => void;
  onElegir: (d: DireccionElegida | null) => void;
  placeholder?: string;
  id?: string;
}

const entrada =
  "h-12 w-full rounded-md border border-gray-300 bg-white px-3 text-base outline-none transition focus:border-[#c97b32] focus:ring-2 focus:ring-[#c97b32]/20 sm:h-11 sm:text-sm";

/* Autocompletado de direcciones (usa GET /puntos-control/buscar-direccion) */
export default function BuscadorDireccion({ valor, onCambiarTexto, onElegir, placeholder, id }: Props) {
  const [opciones, setOpciones] = useState<DireccionElegida[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const eligiendo = useRef(false);

  useEffect(() => {
    if (eligiendo.current) {
      eligiendo.current = false;
      return;
    }
    if (valor.trim().length < 3) {
      setOpciones([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        setBuscando(true);
        const r = await api<DireccionElegida[]>(`/puntos-control/buscar-direccion?q=${encodeURIComponent(valor.trim())}`);
        setOpciones(r);
        setAbierto(true);
      } catch {
        setOpciones([]);
      } finally {
        setBuscando(false);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [valor]);

  return (
    <div className="relative">
      <input
        id={id}
        type="text"
        value={valor}
        autoComplete="off"
        placeholder={placeholder ?? "Escribe una dirección…"}
        onChange={(e) => {
          onCambiarTexto(e.target.value);
          onElegir(null);
        }}
        onFocus={() => opciones.length > 0 && setAbierto(true)}
        onBlur={() => setTimeout(() => setAbierto(false), 150)}
        className={entrada}
      />
      {buscando && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">Buscando…</span>}
      {abierto && opciones.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-md border border-gray-200 bg-white shadow-lg">
          {opciones.map((o, i) => (
            <li key={i}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  eligiendo.current = true;
                  onCambiarTexto(o.nombre);
                  onElegir(o);
                  setAbierto(false);
                }}
                className="block min-h-11 w-full px-3 py-2 text-left text-sm text-gray-800 hover:bg-gray-50"
              >
                {o.nombre}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
