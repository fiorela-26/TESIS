// Úsalo dentro de tu seed existente:  await sembrarCatalogoEpp(prisma);
// Es idempotente: no pisa lo que ya cambiaste desde el panel.
export const CATALOGO_INICIAL = [
  { nombreEpp: 'casco', etiqueta: 'Casco', modo: 'AUTOMATICO', claseYolo: 'NO-Hardhat', orden: 1 },
  { nombreEpp: 'chaleco', etiqueta: 'Chaleco reflectivo', modo: 'AUTOMATICO', claseYolo: 'NO-Safety Vest', orden: 2 },
  { nombreEpp: 'lentes', etiqueta: 'Lentes de seguridad', modo: 'MANUAL', claseYolo: null, orden: 3 },
  { nombreEpp: 'guantes', etiqueta: 'Guantes', modo: 'MANUAL', claseYolo: null, orden: 4 },
  { nombreEpp: 'botas', etiqueta: 'Botas de seguridad', modo: 'MANUAL', claseYolo: null, orden: 5 },
  { nombreEpp: 'arnes', etiqueta: 'Arnés de seguridad', modo: 'PENDIENTE', claseYolo: null, orden: 6 },
  { nombreEpp: 'respirador', etiqueta: 'Respirador', modo: 'MANUAL', claseYolo: null, orden: 7 },
  { nombreEpp: 'careta', etiqueta: 'Careta facial', modo: 'PENDIENTE', claseYolo: null, orden: 8 },
  { nombreEpp: 'proteccion_auditiva', etiqueta: 'Protección auditiva', modo: 'MANUAL', claseYolo: null, orden: 9 },
] as const;

export async function sembrarCatalogoEpp(prisma: any) {
  for (const e of CATALOGO_INICIAL) {
    await prisma.catalogoEpp.upsert({ where: { nombreEpp: e.nombreEpp }, update: {}, create: { ...e } });
  }
}
