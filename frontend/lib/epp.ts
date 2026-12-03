const ETIQUETAS: Record<string, string> = {
  casco: "Casco",
  chaleco: "Chaleco reflectivo",
  guantes: "Guantes",
  lentes: "Lentes de seguridad",
  botas: "Botas de seguridad",
  arnes: "Arnés de seguridad",
  mascarilla: "Mascarilla / respirador",
  tapones: "Protección auditiva",
  orejeras: "Protección auditiva",
  careta: "Careta facial",
};

export function etiquetaEpp(nombre: string): string {
  const k = nombre.trim().toLowerCase();
  if (ETIQUETAS[k]) return ETIQUETAS[k];
  const t = k.replace(/[_-]+/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export const urlComoLlegar = (lat: number, lng: number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
