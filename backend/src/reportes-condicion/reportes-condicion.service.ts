import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UsuarioAuth } from '../usuarios/usuarios.service';

const ESTADOS = ['ABIERTO', 'EN_REVISION', 'CERRADO'] as const;
type EstadoReporte = (typeof ESTADOS)[number];

const INCLUDE = {
  obra: { select: { id: true, nombre: true } },
  reportante: { select: { id: true, nombre: true } },
  atendidoPor: { select: { nombre: true } },
};

@Injectable()
export class ReportesCondicionService {
  constructor(private prisma: PrismaService) {}

  async crear(
    actor: UsuarioAuth,
    data: {
      descripcion: string;
      lugar?: string;
      latitud?: number | null;
      longitud?: number | null;
      fotoUrl?: string | null;
    },
  ) {
    if (!actor.obraId) {
      throw new BadRequestException('Tu usuario no tiene una obra asignada');
    }
    const descripcion = data.descripcion?.trim();
    if (!descripcion || descripcion.length < 5) {
      throw new BadRequestException('Describe la condición con un poco más de detalle');
    }
    if (data.fotoUrl && !data.fotoUrl.startsWith('/uploads/reportes/')) {
      throw new BadRequestException('La foto no es válida');
    }
    if (
      (data.latitud != null || data.longitud != null) &&
      (typeof data.latitud !== 'number' ||
        typeof data.longitud !== 'number' ||
        Math.abs(data.latitud) > 90 ||
        Math.abs(data.longitud) > 180)
    ) {
      throw new BadRequestException('La ubicación no es válida');
    }

    return this.prisma.reporteCondicion.create({
      data: {
        obraId: actor.obraId,
        reportanteId: actor.sub,
        descripcion,
        lugar: data.lugar?.trim() || null,
        latitud: data.latitud ?? null,
        longitud: data.longitud ?? null,
        fotoUrl: data.fotoUrl ?? null,
      },
      include: INCLUDE,
    });
  }

  listar(actor: UsuarioAuth) {
    const where =
      actor.rol === 'TRABAJADOR'
        ? { reportanteId: actor.sub }
        : actor.rol === 'SUPERVISOR'
          ? { obraId: actor.obraId ?? -1 }
          : {};

    return this.prisma.reporteCondicion.findMany({
      where,
      include: INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  async actualizar(
    actor: UsuarioAuth,
    id: number,
    data: { estado?: string; comentarioRespuesta?: string },
  ) {
    const reporte = await this.prisma.reporteCondicion.findUnique({ where: { id } });
    if (!reporte) throw new NotFoundException('Reporte no encontrado');
    if (actor.rol === 'SUPERVISOR' && reporte.obraId !== actor.obraId) {
      throw new ForbiddenException('El reporte no es de tu obra');
    }

    if (data.estado && !ESTADOS.includes(data.estado as EstadoReporte)) {
      throw new BadRequestException('Estado no válido');
    }

    return this.prisma.reporteCondicion.update({
      where: { id },
      data: {
        estado: (data.estado as EstadoReporte | undefined) ?? undefined,
        comentarioRespuesta: data.comentarioRespuesta?.trim() || undefined,
        atendidoPorId: actor.sub,
        atendidoEn: new Date(),
      },
      include: INCLUDE,
    });
  }
}
