import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UsuarioAuth } from '../usuarios/usuarios.service';
import { EstadoCamara, EstadoDetector } from '../generated/prisma/client';
import * as maptilerClient from '@maptiler/client';

const UMBRAL_DESCONEXION_MS = 35000; // 35s sin latido = desconectado (Python envía cada 10s)

@Injectable()
export class PuntosControlService {
  constructor(private prisma: PrismaService) {
    maptilerClient.config.apiKey =
      process.env.MAPTILER_API_KEY || 'fWxXmkHNLX33CTjgdWgL';
  }

  private resolverEstadoConexion<
    T extends {
      id: number;
      ultimoLatido?: Date | null;
      estadoDetector: EstadoDetector;
      estadoCamara: EstadoCamara;
    },
  >(punto: T): T {
    if (!punto.ultimoLatido) {
      return {
        ...punto,
        estadoDetector: EstadoDetector.DESCONOCIDO,
        estadoCamara: EstadoCamara.DESCONOCIDA,
      };
    }

    const haceCuantoMs = Date.now() - new Date(punto.ultimoLatido).getTime();
    if (haceCuantoMs > UMBRAL_DESCONEXION_MS) {
      return {
        ...punto,
        estadoDetector: EstadoDetector.NO_DISPONIBLE,
        estadoCamara: EstadoCamara.DESCONECTADA,
      };
    }

    return {
      ...punto,
      estadoDetector: EstadoDetector.DISPONIBLE,
      estadoCamara: EstadoCamara.CONECTADA,
    };
  }

  async listar(actor: UsuarioAuth) {
    const puntos = await this.prisma.puntoControl.findMany({
      where: actor.rol === 'SUPERVISOR' ? { obraId: actor.obraId ?? -1 } : {},
      include: {
        obra: { select: { id: true, nombre: true } },
        actividad: {
          include: { requisitos: true },
        },
      },
      orderBy: { id: 'asc' },
    });
    return puntos.map((p) => this.resolverEstadoConexion(p));
  }

  async crear(data: {
    nombre: string;
    obraId: number;
    ubicacion?: string;
    latitud?: number;
    longitud?: number;
    camaraUrl?: string;
    topicMqtt?: string;
    actividadId?: number;
  }) {
    const obra = await this.prisma.obra.findUnique({
      where: { id: data.obraId },
    });
    if (!obra) throw new NotFoundException('Obra no encontrada');

    if (data.topicMqtt) {
      const existe = await this.prisma.puntoControl.findUnique({
        where: { topicMqtt: data.topicMqtt },
      });
      if (existe) throw new ConflictException('Ese topic MQTT ya está en uso');
    }

    let latitud = data.latitud || null;
    let longitud = data.longitud || null;

    if (data.ubicacion && (!latitud || !longitud)) {
      try {
        const geocoding = await maptilerClient.geocoding.forward(data.ubicacion, { limit: 1 });
        if (geocoding.features && geocoding.features.length > 0) {
          longitud = geocoding.features[0].center[0];
          latitud = geocoding.features[0].center[1];
        } else {
          throw new BadRequestException('La dirección no es válida. Selecciona una de la lista.');
        }
      } catch (error) {
        if (error instanceof BadRequestException) throw error;
        throw new BadRequestException('Error al buscar la dirección.');
      }
    }

    const punto = await this.prisma.puntoControl.create({
      data: {
        nombre: data.nombre,
        obraId: data.obraId,
        ubicacion: data.ubicacion,
        latitud,
        longitud,
        camaraUrl: data.camaraUrl,
        topicMqtt: data.topicMqtt,
        actividadId: data.actividadId || null,
      },
    });

    if (!punto.topicMqtt) {
      const actualizado = await this.prisma.puntoControl.update({
        where: { id: punto.id },
        data: { topicMqtt: `systemsafety/punto/${punto.id}/alerta` },
      });
      return this.resolverEstadoConexion(actualizado);
    }
    return this.resolverEstadoConexion(punto);
  }

  async asignarActividad(
    id: number,
    actividadId: number | null,
    actor?: UsuarioAuth,
  ) {
    const punto = await this.prisma.puntoControl.findUnique({ where: { id } });
    if (!punto) throw new NotFoundException('Punto de control no encontrado');

    if (actor?.rol === 'SUPERVISOR' && punto.obraId !== actor.obraId) {
      throw new ForbiddenException('Este punto de control no pertenece a tu obra');
    }

    if (actividadId !== null) {
      const actividad = await this.prisma.actividad.findUnique({
        where: { id: actividadId },
      });
      if (!actividad) throw new NotFoundException('Actividad no encontrada');
    }

    const actualizado = await this.prisma.puntoControl.update({
      where: { id },
      data: { actividadId },
      include: {
        obra: { select: { id: true, nombre: true } },
        actividad: { include: { requisitos: true } },
      },
    });
    return this.resolverEstadoConexion(actualizado);
  }

  async actualizar(
    id: number,
    data: {
      nombre?: string;
      ubicacion?: string | null;
      latitud?: number | null;
      longitud?: number | null;
      camaraUrl?: string | null;
      topicMqtt?: string | null;
      actividadId?: number | null;
      activo?: boolean;
    },
    actor?: UsuarioAuth,
  ) {
    const existe = await this.prisma.puntoControl.findUnique({
      where: { id },
    });
    if (!existe) throw new NotFoundException('Punto de control no encontrado');

    if (actor?.rol === 'SUPERVISOR' && existe.obraId !== actor.obraId) {
      throw new ForbiddenException('Este punto de control no pertenece a tu obra');
    }

    if (data.topicMqtt && data.topicMqtt !== existe.topicMqtt) {
      const ocupado = await this.prisma.puntoControl.findUnique({
        where: { topicMqtt: data.topicMqtt },
      });
      if (ocupado && ocupado.id !== id) {
        throw new ConflictException('Ese topic MQTT ya está en uso');
      }
    }

    const actualizado = await this.prisma.puntoControl.update({
      where: { id },
      data,
    });
    return this.resolverEstadoConexion(actualizado);
  }

  async obtenerUno(id: number, actor?: UsuarioAuth) {
    const punto = await this.prisma.puntoControl.findUnique({
      where: { id },
      include: {
        obra: { select: { id: true, nombre: true } },
        actividad: { include: { requisitos: true } },
      },
    });
    if (!punto) throw new NotFoundException('Punto no encontrado');

    if (actor?.rol === 'SUPERVISOR' && punto.obraId !== actor.obraId) {
      throw new ForbiddenException('Este punto de control no pertenece a tu obra');
    }

    return this.resolverEstadoConexion(punto);
  }

  async actualizarLatido(id: number) {
    const punto = await this.prisma.puntoControl.findUnique({ where: { id } });
    if (!punto) throw new NotFoundException('Punto no encontrado');

    const actualizado = await this.prisma.puntoControl.update({
      where: { id },
      data: {
        ultimoLatido: new Date(),
        estadoDetector: EstadoDetector.DISPONIBLE,
        estadoCamara: EstadoCamara.CONECTADA,
      },
    });
    return this.resolverEstadoConexion(actualizado);
  }

  async obtenerConfiguracionIA(id: number) {
    const punto = await this.prisma.puntoControl.findUnique({
      where: { id },
      include: { actividad: { include: { requisitos: true } } },
    });
    if (!punto) throw new NotFoundException('Punto no encontrado');

    // Diccionario: Nombre en la BD -> Clase en YOLO
    const MAPA_YOLO: Record<string, string> = {
      casco: 'NO-Hardhat',
      chaleco: 'NO-Safety Vest',
    };

    const eppYolo: { nombreBD: string; claseYolo: string }[] = [];
    const eppManual: string[] = [];

    if (punto.actividad && punto.actividad.requisitos) {
      for (const req of punto.actividad.requisitos) {
        if (req.esRequerido) {
          if (req.esDetectableIA && MAPA_YOLO[req.nombreEpp]) {
            eppYolo.push({
              nombreBD: req.nombreEpp,
              claseYolo: MAPA_YOLO[req.nombreEpp],
            });
          } else {
            eppManual.push(req.nombreEpp);
          }
        }
      }
    }

    return {
      id: punto.id,
      eppYolo,
      eppManual,
    };
  }

  async buscarDirecciones(query: string) {
    if (!query || query.trim().length < 3) return [];

    try {
      const res = await maptilerClient.geocoding.forward(query, { limit: 5 });

      return res.features.map((f: any) => ({
        nombre: f.place_name,
        latitud: f.center[1],
        longitud: f.center[0],
      }));
    } catch (error) {
      console.error('Error buscando direcciones:', error);
      return [];
    }
  }
}
