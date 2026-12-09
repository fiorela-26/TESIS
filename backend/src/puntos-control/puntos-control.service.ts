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
import { EPP_BASE_OBRA } from '../actividades/normas-epp';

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

  /**
   * Cambia la actividad de un punto de control. Solo SUPERADMIN y SUPERVISOR de la obra
   * llegan hasta aquí (lo valida el controlador y la comprobación de obra de abajo).
   * Cada cambio real queda registrado: quién lo hizo, cuándo, y de qué actividad a cuál.
   */
  async asignarActividad(
    id: number,
    actividadId: number | null,
    actor?: UsuarioAuth,
  ) {
    const punto = await this.prisma.puntoControl.findUnique({
      where: { id },
      include: { actividad: { select: { id: true, nombre: true } } },
    });
    if (!punto) throw new NotFoundException('Punto de control no encontrado');

    if (actor?.rol === 'SUPERVISOR' && punto.obraId !== actor.obraId) {
      throw new ForbiddenException('Este punto de control no pertenece a tu obra');
    }

    let nueva: { id: number; nombre: string } | null = null;
    if (actividadId !== null) {
      nueva = await this.prisma.actividad.findUnique({
        where: { id: actividadId },
        select: { id: true, nombre: true },
      });
      if (!nueva) throw new NotFoundException('Actividad no encontrada');
    }

    const hayCambio = (punto.actividad?.id ?? null) !== (nueva?.id ?? null);

    const actualizado = await this.prisma.$transaction(async (tx) => {
      const p = await tx.puntoControl.update({
        where: { id },
        data: { actividadId: nueva?.id ?? null },
        include: {
          obra: { select: { id: true, nombre: true } },
          actividad: { include: { requisitos: true } },
        },
      });

      if (hayCambio) {
        await tx.cambioActividadPunto.create({
          data: {
            puntoControlId: id,
            actividadAnteriorId: punto.actividad?.id ?? null,
            actividadAnteriorNombre: punto.actividad?.nombre ?? null,
            actividadNuevaId: nueva?.id ?? null,
            actividadNuevaNombre: nueva?.nombre ?? null,
            usuarioId: actor?.sub ?? null,
          },
        });
      }
      return p;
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

  async toggleActivo(id: number, actor?: UsuarioAuth) {
    const existe = await this.prisma.puntoControl.findUnique({
      where: { id },
    });
    if (!existe) throw new NotFoundException('Punto de control no encontrado');

    if (actor?.rol === 'SUPERVISOR' && existe.obraId !== actor.obraId) {
      throw new ForbiddenException('Este punto de control no pertenece a tu obra');
    }

    const actualizado = await this.prisma.puntoControl.update({
      where: { id },
      data: { activo: !existe.activo },
    });
    return this.resolverEstadoConexion(actualizado);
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

    // El catálogo decide cómo se trata cada EPP (ya no hay diccionario fijo en el código)
    const catalogo = await this.prisma.catalogoEpp.findMany();
    const porNombre = new Map(catalogo.map((c) => [c.nombreEpp, c]));

    // Sin actividad asignada, la cámara aplica el EPP básico de obra: nunca queda sin vigilancia
    const origen = punto.actividad ? 'actividad' : 'base';
    const requisitos: { nombreEpp: string; esRequerido: boolean }[] = punto.actividad
      ? punto.actividad.requisitos
      : EPP_BASE_OBRA.map((nombreEpp) => ({ nombreEpp, esRequerido: true }));

    const eppYolo: { nombreBD: string; claseYolo: string }[] = [];
    const eppManual: string[] = [];

    for (const req of requisitos) {
      if (!req.esRequerido) continue;
      const item = porNombre.get(req.nombreEpp);

      // PENDIENTE: no habilitado, el detector no lo evalúa ni lo trata como infracción
      if (item?.modo === 'PENDIENTE') continue;

      if (item?.modo === 'AUTOMATICO' && item.claseYolo) {
        eppYolo.push({ nombreBD: req.nombreEpp, claseYolo: item.claseYolo });
      } else {
        // MANUAL, o un EPP que aún no está en el catálogo: revisión humana, nunca falsa infracción
        eppManual.push(req.nombreEpp);
      }
    }

    return {
      id: punto.id,
      origen, // 'actividad' | 'base'
      actividad: punto.actividad
        ? { id: punto.actividad.id, nombre: punto.actividad.nombre }
        : null,
      // Fuente de video definida en el panel; vacía = usa la que tenga el detector en su .env
      camaraUrl: punto.camaraUrl?.trim() || null,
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