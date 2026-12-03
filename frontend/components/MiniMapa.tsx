"use client";

import { urlComoLlegar } from "@/lib/epp";

interface Props {
  latitud: number;
  longitud: number;
  titulo?: string;
  alto?: number;
  conBoton?: boolean;
}

/* Mapa pequeño de OpenStreetMap (sin llave) + enlace "Cómo llegar" */
export default function MiniMapa({ latitud, longitud, titulo, alto = 160, conBoton = true }: Props) {
  const d = 0.004;
  const bbox = `${longitud - d},${latitud - d},${longitud + d},${latitud + d}`;
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${latitud},${longitud}`;

  return (
    <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
      <iframe
        title={titulo ? `Mapa: ${titulo}` : "Mapa"}
        src={src}
        loading="lazy"
        style={{ height: alto }}
        className="block w-full border-0"
      />
      {conBoton && (
        <a
          href={urlComoLlegar(latitud, longitud)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-11 items-center justify-center gap-2 border-t border-gray-200 text-sm font-semibold text-[#252f3a] hover:bg-gray-50"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
          </svg>
          Cómo llegar
        </a>
      )}
    </div>
  );
}
