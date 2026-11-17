// Tipos compartidos del proyecto

export type PuntoControl = {
  id: number;
  nombre: string;
  ubicacion: string | null;
  latitud?: number | null;
  longitud?: number | null;
  estadoDetector?: string;
  estadoCamara?: string;
  ultimoLatido?: string | null;
};

export type EventoEpp = {
  id: number;
  resultado: "CONFORME" | "INFRACCION";
  eppFaltantes: string[];
  fotoUrl: string | null;
  fechaHora: string;
  estado?: "PENDIENTE" | "ATENDIDA" | "FALSO_POSITIVO";
  puntoControl: { id: number; nombre: string; obraId: number };
};
