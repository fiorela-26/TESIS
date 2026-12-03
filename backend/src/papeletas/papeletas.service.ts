import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UsuarioAuth } from '../usuarios/usuarios.service';

const INCLUDE = {
  trabajador: { select: { id: true, nombre: true, email: true, obraId: true } },
  aprobador: { select: { nombre: true } },
  asignadaPor: { select: { nombre: true } },
  actividad: {
    select: {
      id: true,
      nombre: true,
      descripcion: true,
      requisitos: {
        select: { nombreEpp: true, esRequerido: true, esDetectableIA: true },
      },
    },
  },
};

@Injectable()
export class PapeletasService {
  constructor(private prisma: PrismaService) {}

  private validarHoraRetorno(valor: string) {
    const hora = new Date(valor);
    if (isNaN(hora.getTime()) || hora <= new Date()) {
      throw new BadRequestException(
        'La hora estimada de retorno debe ser una fecha futura válida',
      );
    }
    return hora;
  }

  private async validarActividad(id?: number | null) {
    if (!id) return null;
    const actividad = await this.prisma.actividad.findUnique({ where: { id } });
    if (!actividad) throw new NotFoundException('Actividad no encontrada');
    return actividad.id;
  }

  private validarCoordenadas(latitud?: number | null, longitud?: number | null) {
    if (latitud == null && longitud == null) return;
    if (
      typeof latitud !== 'number' ||
      typeof longitud !== 'number' ||
      Math.abs(latitud) > 90 ||
      Math.abs(longitud) > 180
    ) {
      throw new BadRequestException('Las coordenadas del lugar no son válidas');
    }
  }

  // El trabajador pide una salida a campo
  async crear(
    actor: UsuarioAuth,
    data: {
      tarea: string;
      destino: string;
      horaEstimadaRetorno: string;
      actividadId?: number | null;
    },
  ) {
    if (!data.tarea?.trim() || !data.destino?.trim()) {
      throw new BadRequestException('La tarea y el destino son obligatorios');
    }
    const hora = this.validarHoraRetorno(data.horaEstimadaRetorno);
    const actividadId = await this.validarActividad(data.actividadId);
    return this.prisma.papeleta.create({
      data: {
        trabajadorId: actor.sub,
        tarea: data.tarea.trim(),
        destino: data.destino.trim(),
        horaEstimadaRetorno: hora,
        actividadId,
      },
      include: INCLUDE,
    });
  }

  // El supervisor (o el gerente) designa una tarea a un trabajador: nace ya aprobada
  async asignar(
    actor: UsuarioAuth,
    data: {
      trabajadorId: number;
      tarea: string;
      destino: string;
      horaEstimadaRetorno: string;
      actividadId?: number | null;
      latitud?: number | null;
      longitud?: number | null;
    },
  ) {
    if (!data.tarea?.trim() || !data.destino?.trim()) {
      throw new BadRequestException('La tarea y el lugar son obligatorios');
    }
    const trabajador = await this.prisma.usuario.findUnique({
      where: { id: Number(data.trabajadorId) },
    });
    if (!trabajador || trabajador.rol !== 'TRABAJADOR' || !trabajador.activo) {
      throw new NotFoundException('Trabajador no encontrado');
    }
    if (actor.rol === 'SUPERVISOR' && trabajador.obraId !== actor.obraId) {
      throw new ForbiddenException('El trabajador no es de tu obra');
    }

    const hora = this.validarHoraRetorno(data.horaEstimadaRetorno);
    const actividadId = await this.validarActividad(data.actividadId);
    this.validarCoordenadas(data.latitud, data.longitud);

    return this.prisma.papeleta.create({
      data: {
        trabajadorId: trabajador.id,
        tarea: data.tarea.trim(),
        destino: data.destino.trim(),
        horaEstimadaRetorno: hora,
        actividadId,
        latitud: data.latitud ?? null,
        longitud: data.longitud ?? null,
        estado: 'APROBADA',
        aprobadorId: actor.sub,
        asignadaPorId: actor.sub,
      },
      include: INCLUDE,
    });
  }

  listar(actor: UsuarioAuth) {
    const where =
      actor.rol === 'TRABAJADOR'
        ? { trabajadorId: actor.sub }
        : actor.rol === 'SUPERVISOR'
          ? { trabajador: { obraId: actor.obraId ?? -1 } }
          : {};

    return this.prisma.papeleta.findMany({
      where,
      include: INCLUDE,
      orderBy: { fechaSolicitud: 'desc' },
    });
  }

  private async buscarParaSupervisor(actor: UsuarioAuth, id: number) {
    const p = await this.prisma.papeleta.findUnique({
      where: { id },
      include: INCLUDE,
    });
    if (!p) throw new NotFoundException('Papeleta no encontrada');
    if (p.trabajador.obraId !== actor.obraId) {
      throw new ForbiddenException('La papeleta no es de tu obra');
    }
    if (p.estado !== 'PENDIENTE') {
      throw new BadRequestException('La papeleta ya fue resuelta');
    }
    return p;
  }

  async aprobar(actor: UsuarioAuth, id: number) {
    await this.buscarParaSupervisor(actor, id);
    return this.prisma.papeleta.update({
      where: { id },
      data: { estado: 'APROBADA', aprobadorId: actor.sub },
      include: INCLUDE,
    });
  }

  async rechazar(actor: UsuarioAuth, id: number, motivo?: string) {
    if (!motivo?.trim()) {
      throw new BadRequestException('El motivo del rechazo es obligatorio');
    }
    await this.buscarParaSupervisor(actor, id);
    return this.prisma.papeleta.update({
      where: { id },
      data: {
        estado: 'RECHAZADA',
        aprobadorId: actor.sub,
        motivoRechazo: motivo,
      },
      include: INCLUDE,
    });
  }

  private async buscarPropia(actor: UsuarioAuth, id: number) {
    const p = await this.prisma.papeleta.findUnique({
      where: { id },
      include: INCLUDE,
    });
    if (!p || p.trabajadorId !== actor.sub) {
      throw new NotFoundException('Papeleta no encontrada');
    }
    return p;
  }

  async registrarSalida(actor: UsuarioAuth, id: number) {
    const p = await this.buscarPropia(actor, id);
    if (p.estado !== 'APROBADA') {
      throw new BadRequestException('Solo se puede salir con una papeleta aprobada');
    }
    return this.prisma.papeleta.update({
      where: { id },
      data: { estado: 'EN_CAMPO', fechaSalida: new Date() },
      include: INCLUDE,
    });
  }

  async registrarRetorno(actor: UsuarioAuth, id: number) {
    const p = await this.buscarPropia(actor, id);
    if (p.estado !== 'EN_CAMPO' || !p.fechaSalida) {
      throw new BadRequestException('La papeleta no está en campo');
    }
    const ahora = new Date();
    const minutos = Math.round(
      (ahora.getTime() - p.fechaSalida.getTime()) / 60000,
    );
    return this.prisma.papeleta.update({
      where: { id },
      data: {
        estado: 'FINALIZADA',
        fechaRetorno: ahora,
        minutosEnCampo: minutos,
      },
      include: INCLUDE,
    });
  }
}
