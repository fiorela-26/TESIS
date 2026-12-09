import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UsuarioAuth } from '../usuarios/usuarios.service';
import { MqttService } from './mqtt.service';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class EventosService {
  constructor(
    private prisma: PrismaService,
    private mqtt: MqttService,
  ) { }

  // Límites de papeletas automáticas de EPP por actividad y día
  private readonly LIMITE_VERDES_POR_DIA = 2;
  private readonly LIMITE_ROJOS_POR_DIA = 3;

  /* Guarda solo la ruta (/uploads/...) y no el host: así la foto se ve igual en PC, celular y nube */
  private rutaFoto(url?: string | null): string | undefined {
    if (!url) return undefined;
    return url.replace(/^https?:\/\/[^/]+/i, '');
  }

  private borrarFotoFisica(fotoUrl?: string | null) {
    if (!fotoUrl) return;
    try {
      const rutaRelativa = fotoUrl.startsWith('/') ? fotoUrl.slice(1) : fotoUrl;
      let rutaCompleta = path.join(process.cwd(), rutaRelativa);

      if (!fs.existsSync(rutaCompleta)) {
        rutaCompleta = path.join(process.cwd(), 'backend', rutaRelativa);
      }

      if (fs.existsSync(rutaCompleta)) {
        fs.unlinkSync(rutaCompleta);
      }
    } catch (err) {
      console.error(`No se pudo eliminar la foto del disco (${fotoUrl}):`, err);
    }
  }

  /**
   * Crea una papeleta de EPP automática vinculada al trabajador de la actividad,
   * respetando límites diarios para no llenar la tabla.
   * No lanza excepción si no se puede crear (no interrumpe el flujo del evento).
   */
  private async crearPapeletaEPP(
    punto: any,
    resultado: 'CONFORME' | 'INFRACCION',
    eppFaltantes: string[],
  ) {
    try {
      if (!punto.actividad || !punto.actividad.trabajadorId) return;

      const hoyInicio = new Date();
      hoyInicio.setHours(0, 0, 0, 0);
      const hoyFin = new Date();
      hoyFin.setHours(23, 59, 59, 999);

      // Contar papeletas de EPP ya creadas hoy para esta actividad
      const yaExistentes = await this.prisma.papeleta.count({
        where: {
          actividadId: punto.actividad.id,
          trabajadorId: punto.actividad.trabajadorId,
          tarea: { startsWith: 'EPP:' },
          fechaSolicitud: { gte: hoyInicio, lte: hoyFin },
        },
      });

      const yaVerdes = await this.prisma.papeleta.count({
        where: {
          actividadId: punto.actividad.id,
          trabajadorId: punto.actividad.trabajadorId,
          tarea: { startsWith: 'EPP:VERDE' },
          fechaSolicitud: { gte: hoyInicio, lte: hoyFin },
        },
      });

      const yaRojos = await this.prisma.papeleta.count({
        where: {
          actividadId: punto.actividad.id,
          trabajadorId: punto.actividad.trabajadorId,
          tarea: { startsWith: 'EPP:ROJO' },
          fechaSolicitud: { gte: hoyInicio, lte: hoyFin },
        },
      });

      if (yaExistentes >= this.LIMITE_VERDES_POR_DIA + this.LIMITE_ROJOS_POR_DIA) return;

      const esRojo = resultado === 'INFRACCION';
      if (esRojo && yaRojos >= this.LIMITE_ROJOS_POR_DIA) return;
      if (!esRojo && yaVerdes >= this.LIMITE_VERDES_POR_DIA) return;

      const prefijo = esRojo ? 'EPP:ROJO' : 'EPP:VERDE';
      const eppTexto = eppFaltantes.length > 0
        ? `Falta: ${eppFaltantes.join(', ')}`
        : 'EPP completo';

      await this.prisma.papeleta.create({
        data: {
          trabajadorId: punto.actividad.trabajadorId,
          tarea: `${prefijo}: ${punto.actividad.nombre}`,
          destino: punto.nombre,
          horaEstimadaRetorno: new Date(Date.now() + 24 * 60 * 60 * 1000),
          estado: 'PENDIENTE',
          motivoRechazo: eppTexto, // se reusa para guardar detalle de EPP
          actividadId: punto.actividad.id,
          asignadaPorId: null,
        },
      });
    } catch (err) {
      console.error('No se pudo crear papeleta automática de EPP:', err);
    }
  }

  async registrar(data: {
    puntoControlId: number;
    eppFaltantes?: string[];
    fotoUrl?: string;
  }) {
    // 1. Buscamos el punto de control INCLUYENDO su actividad y requisitos
    const punto = await this.prisma.puntoControl.findUnique({
      where: { id: Number(data.puntoControlId) },
      include: {
        actividad: {
          select: {
            id: true,
            nombre: true,
            descripcion: true,
            trabajadorId: true,
            requisitos: {
              select: { nombreEpp: true, esRequerido: true, esDetectableIA: true },
            },
          },
        },
      },
    });

    if (!punto) throw new NotFoundException('Punto de control no encontrado');

    // Un punto desactivado en el panel no registra eventos
    if (!punto.activo) {
      throw new ForbiddenException('El punto de control está desactivado');
    }

    const fotoUrl = this.rutaFoto(data.fotoUrl);

    let faltantesReales: string[] = [];
    const faltantesNoEvaluados: string[] = [];

    // Recibimos las faltas desde Python (ej. ['casco', 'chaleco'])
    const detectadosPorIA = Array.isArray(data.eppFaltantes)
      ? data.eppFaltantes.map(String)
      : [];

    // 2. Cruzamos lo que ve la IA con lo que exige la norma para esa actividad
    if (punto.actividad) {
      for (const req of punto.actividad.requisitos) {
        if (!req.esRequerido) continue; // No se pide para esta tarea

        const iaLoDetectoFaltante = detectadosPorIA.includes(req.nombreEpp);

        if (req.esDetectableIA && iaLoDetectoFaltante) {
          // La IA lo vio faltante y SÍ es verificable -> Infracción real
          faltantesReales.push(req.nombreEpp);
        } else if (!req.esDetectableIA) {
          // Es requerido, pero la IA no lo ve -> Queda para revisión manual
          faltantesNoEvaluados.push(req.nombreEpp);
        }
      }
    } else {
      // Si el punto no tiene actividad asignada (retrocompatibilidad)
      faltantesReales = detectadosPorIA;
    }

    // Normalizamos y ordenamos siempre los faltantes para garantizar consistencia en PostgreSQL
    faltantesReales = [...new Set(faltantesReales)].sort();

    const resultado = faltantesReales.length > 0 ? 'INFRACCION' : 'CONFORME';

    // 3. Deduplicación inteligente: evitar llenar la BD de filas repetidas en ventana de 2 min
    if (resultado === 'INFRACCION') {
      const hace2Minutos = new Date(Date.now() - 120000);

      const eventoReciente = await this.prisma.eventoEpp.findFirst({
        where: {
          puntoControlId: punto.id,
          estado: 'PENDIENTE',
          fechaHora: { gte: hace2Minutos },
          eppFaltantes: { equals: faltantesReales },
        },
        orderBy: { fechaHora: 'desc' },
      });

      if (eventoReciente) {
        // Limpiamos la imagen física anterior si se subió una nueva captura
        if (fotoUrl && eventoReciente.fotoUrl && fotoUrl !== eventoReciente.fotoUrl) {
          this.borrarFotoFisica(eventoReciente.fotoUrl);
        }

        const eventoActualizado = await this.prisma.eventoEpp.update({
          where: { id: eventoReciente.id },
          data: {
            fotoUrl: fotoUrl || eventoReciente.fotoUrl,
            fechaHora: new Date(),
          },
        });

        // Re-emitir alerta MQTT para que el hardware (ESP32) no guarde silencio si persiste el riesgo
        this.mqtt.publicar(
          punto.topicMqtt ?? `systemsafety/punto/${punto.id}/alerta`,
          {
            eventoId: eventoActualizado.id,
            tipo: 'INFRACCION',
            eppFaltantes: faltantesReales,
            fechaHora: eventoActualizado.fechaHora,
            reiteracion: true,
          },
        );

        return eventoActualizado;
      }
    }
    // Red de seguridad: no repetir CONFORME en ráfaga en el mismo punto
    if (resultado === 'CONFORME') {
      const hace20s = new Date(Date.now() - 20000);
      const reciente = await this.prisma.eventoEpp.findFirst({
        where: {
          puntoControlId: punto.id,
          resultado: 'CONFORME',
          fechaHora: { gte: hace20s },
        },
        orderBy: { fechaHora: 'desc' },
      });
      if (reciente) return reciente;
    }

    // 4. Creamos el nuevo evento
    const evento = await this.prisma.eventoEpp.create({
      data: {
        puntoControlId: punto.id,
        resultado,
        eppFaltantes: faltantesReales,
        comentario:
          faltantesNoEvaluados.length > 0
            ? `Revisión manual requerida (IA no detecta): ${faltantesNoEvaluados.join(', ')}`
            : null,
        fotoUrl,
      },
    });

    // 5. Publicar en MQTT si es infracción nueva
    if (resultado === 'INFRACCION') {
      this.mqtt.publicar(
        punto.topicMqtt ?? `systemsafety/punto/${punto.id}/alerta`,
        {
          eventoId: evento.id,
          tipo: 'INFRACCION',
          eppFaltantes: faltantesReales,
          fechaHora: evento.fechaHora,
        },
      );
    }

    // 6. Generar papeleta automática de EPP para el trabajador (sin romper si falla)
    await this.crearPapeletaEPP(punto, resultado, faltantesReales);

    return evento;
  }

  async listar(actor: UsuarioAuth, resultado?: string) {
    const eventos = await this.prisma.eventoEpp.findMany({
      where: {
        ...(actor.rol === 'SUPERVISOR'
          ? { puntoControl: { obraId: actor.obraId ?? -1 } }
          : {}),
        ...(resultado === 'INFRACCION' || resultado === 'CONFORME'
          ? { resultado }
          : {}),
      },
      include: {
        puntoControl: { select: { id: true, nombre: true, obraId: true } },
        atendidoPor: { select: { nombre: true } },
      },
      orderBy: { fechaHora: 'desc' },
      take: 50,
    });

    // Eventos antiguos pueden traer el host guardado (ej. http://backend:3000): se entrega solo la ruta
    return eventos.map((e) => ({
      ...e,
      fotoUrl: e.fotoUrl ? this.rutaFoto(e.fotoUrl) : e.fotoUrl,
    }));
  }

  async cambiarEstado(
    id: number,
    body: { estado?: string; comentario?: string },
    actor: UsuarioAuth,
  ) {
    const estado = body.estado;
    if (estado !== 'ATENDIDA' && estado !== 'FALSO_POSITIVO') {
      throw new BadRequestException(
        'estado debe ser ATENDIDA o FALSO_POSITIVO',
      );
    }

    const evento = await this.prisma.eventoEpp.findUnique({
      where: { id },
      include: { puntoControl: { select: { obraId: true } } },
    });
    if (!evento) throw new NotFoundException('Evento no encontrado');

    if (
      actor.rol === 'SUPERVISOR' &&
      evento.puntoControl.obraId !== actor.obraId
    ) {
      throw new ForbiddenException('Este evento no pertenece a tu obra');
    }

    return this.prisma.eventoEpp.update({
      where: { id },
      data: {
        estado,
        comentario: body.comentario?.trim() || null,
        atendidoPorId: actor.sub,
        atendidoEn: new Date(),
      },
      include: {
        puntoControl: { select: { id: true, nombre: true, obraId: true } },
        atendidoPor: { select: { nombre: true } },
      },
    });
  }

  async eliminar(id: number) {
    const evento = await this.prisma.eventoEpp.findUnique({
      where: { id },
    });
    if (!evento) throw new NotFoundException('Evento no encontrado');

    if (evento.fotoUrl) {
      this.borrarFotoFisica(evento.fotoUrl);
    }

    return this.prisma.eventoEpp.delete({
      where: { id },
    });
  }

}