// Catálogo central de todos los EPPs que el sistema reconoce
export const CATALOGO_EPP = [
  { clave: "casco", etiqueta: "Casco de seguridad", claseYolo: true },
  { clave: "chaleco", etiqueta: "Chaleco reflectivo", claseYolo: true },
  { clave: "lentes", etiqueta: "Lentes de protección", claseYolo: false },
  { clave: "botas", etiqueta: "Botas de seguridad", claseYolo: false },
  { clave: "guantes", etiqueta: "Guantes de seguridad", claseYolo: false },
  { clave: "arnes", etiqueta: "Arnés anticaídas", claseYolo: false },
  { clave: "careta_soldar", etiqueta: "Careta para soldar", claseYolo: false },
  { clave: "mandil_cuero", etiqueta: "Mandil de cuero", claseYolo: false },
  { clave: "careta", etiqueta: "Careta facial", claseYolo: false },
  { clave: "respirador", etiqueta: "Respirador", claseYolo: false },
  { clave: "protector_auditivo", etiqueta: "Protector auditivo", claseYolo: false },
];

// Función auxiliar para buscar un EPP por su clave
export function buscarEpp(clave: string) {
  return CATALOGO_EPP.find((e) => e.clave === clave.toLowerCase().trim());
}

// EPP que se exige siempre en toda obra
export const EPP_BASE_OBRA: string[] = [
  'casco',
  'lentes',
  'botas',
  'guantes',
  'chaleco',
];

export interface SugerenciaEpp {
  nombreEpp: string;
  justificacion: string;
}

export interface ReglaNormativa {
  id: string;
  nombre: string;
  descripcion: string;
  palabrasClave: string[];
  eppSugeridos: SugerenciaEpp[];
  fuente: string;
}

// TUS REGLAS NORMATIVAS (Se mantienen intactas)
export const CATALOGO_NORMATIVO: ReglaNormativa[] = [
  {
    id: 'altura',
    nombre: 'Trabajo en altura',
    descripcion: 'Andamios, techos, escaleras y bordes con riesgo de caída',
    palabrasClave: ['altura', 'techo', 'andamio', 'escalera', 'caida', 'edificio', 'losa'],
    eppSugeridos: [{ nombreEpp: 'arnes', justificacion: 'Sistema de protección contra caídas' }],
    fuente: 'POR VERIFICAR (G.050 / RSST)',
  },
  {
    id: 'electrico',
    nombre: 'Trabajos eléctricos',
    descripcion: 'Conexiones, tableros y cableado',
    palabrasClave: ['electric', 'cable', 'tablero', 'conexion', 'tension', 'corriente'],
    eppSugeridos: [
      { nombreEpp: 'guantes', justificacion: 'Guantes dieléctricos' },
      { nombreEpp: 'botas', justificacion: 'Calzado dieléctrico' },
    ],
    fuente: 'POR VERIFICAR (reglamento de seguridad con electricidad)',
  },
  {
    id: 'soldadura',
    nombre: 'Soldadura y corte',
    descripcion: 'Soldadura, oxicorte, esmerilado',
    palabrasClave: ['solda', 'oxicorte', 'esmeril', 'chispa', 'metalmecanica'],
    eppSugeridos: [
      { nombreEpp: 'careta_soldar', justificacion: 'Protección facial y ocular contra radiación y chispas' },
      { nombreEpp: 'mandil_cuero', justificacion: 'Protección del cuerpo contra salpicaduras de metal' },
    ],
    fuente: 'POR VERIFICAR',
  },
  {
    id: 'excavacion',
    nombre: 'Excavación y zanjas',
    descripcion: 'Movimiento de tierras, zanjas, cimentaciones',
    palabrasClave: ['excav', 'zanja', 'hoyo', 'cimentacion', 'movimiento de tierra'],
    eppSugeridos: [{ nombreEpp: 'botas', justificacion: 'Calzado con puntera de acero' }],
    fuente: 'POR VERIFICAR',
  },
  {
    id: 'quimicos',
    nombre: 'Químicos y pintura',
    descripcion: 'Pintura, solventes, ácidos y gases',
    palabrasClave: ['quimic', 'pintura', 'pintar', 'solvente', 'acido', 'gases', 'thinner'],
    eppSugeridos: [
      { nombreEpp: 'respirador', justificacion: 'Protección respiratoria con filtro adecuado' },
      { nombreEpp: 'careta', justificacion: 'Protección facial ante salpicaduras' },
    ],
    fuente: 'POR VERIFICAR (G.050 Anexo D, respiradores)',
  },
  {
    id: 'demolicion',
    nombre: 'Demolición y picado',
    descripcion: 'Demolición, rotura de concreto o roca, uso de martillo',
    palabrasClave: ['demol', 'picar', 'picado', 'romper', 'rotura', 'roca', 'piedra', 'martillo', 'concreto'],
    eppSugeridos: [
      { nombreEpp: 'protector_auditivo', justificacion: 'Ruido de equipos de percusión' },
      { nombreEpp: 'respirador', justificacion: 'Polvo en suspensión' },
      { nombreEpp: 'careta', justificacion: 'Proyección de fragmentos' },
    ],
    fuente: 'POR VERIFICAR',
  },
  {
    id: 'maquinaria',
    nombre: 'Maquinaria y tránsito de obra',
    descripcion: 'Zonas con vehículos y maquinaria pesada',
    palabrasClave: ['maquinaria', 'retroexcavadora', 'camion', 'volquete', 'vehiculo', 'transito', 'montacarga'],
    eppSugeridos: [{ nombreEpp: 'protector_auditivo', justificacion: 'Ruido de maquinaria' }],
    fuente: 'POR VERIFICAR',
  },
  {
    id: 'confinados',
    nombre: 'Espacios confinados',
    descripcion: 'Tanques, silos, pozos y cámaras subterráneas',
    palabrasClave: ['confinad', 'tanque', 'silo', 'pozo', 'alcantarilla', 'camara subterranea'],
    eppSugeridos: [
      { nombreEpp: 'respirador', justificacion: 'Atmósfera potencialmente peligrosa' },
      { nombreEpp: 'arnes', justificacion: 'Sistema de rescate / izaje' },
    ],
    fuente: 'POR VERIFICAR',
  },
  {
    id: 'ruido',
    nombre: 'Zonas de alto ruido',
    descripcion: 'Compresores, generadores y equipos ruidosos',
    palabrasClave: ['ruido', 'compresor', 'generador', 'voladura'],
    eppSugeridos: [{ nombreEpp: 'protector_auditivo', justificacion: 'Exposición a ruido continuo' }],
    fuente: 'POR VERIFICAR',
  },
];