import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UsuarioAuth } from '../usuarios/usuarios.service';

@Injectable()
export class CharlasService {
  constructor(private prisma: PrismaService) {}

  async listar(actor: UsuarioAuth) {
    const where =
      actor.rol === 'SUPERADMIN' ? {} : { obraId: actor.obraId ?? -1 };

    const charlas = await this.prisma.charla.findMany({
      where,
      orderBy: { fecha: 'desc' },
      take: 20,
      include: {
        obra: { select: { id: true, nombre: true } },
        creadaPor: { select: { nombre: true } },
        confirmaciones: {
          select: {
            usuarioId: true,
            confirmadaEn: true,
            usuario: { select: { nombre: true } },
          },
        },
      },
    });

    const obraIds = [...new Set(charlas.map((c) => c.obraId))];
    const trabajadores = await this.prisma.usuario.findMany({
      where: { rol: 'TRABAJADOR', activo: true, obraId: { in: obraIds } },
      select: { id: true, nombre: true, obraId: true },
    });

    return charlas.map((c) => {
      const deLaObra = trabajadores.filter((t) => t.obraId === c.obraId);
      const confirmaron = new Set(c.confirmaciones.map((x) => x.usuarioId));
      const base = {
        id: c.id,
        tema: c.tema,
        contenido: c.contenido,
        fecha: c.fecha,
        obra: c.obra,
        creadaPor: c.creadaPor,
        confirmadaPorMi: confirmaron.has(actor.sub),
        totalConfirmadas: c.confirmaciones.length,
        totalTrabajadores: deLaObra.length,
      };
      if (actor.rol === 'TRABAJADOR') return base;
      return {
        ...base,
        confirmados: c.confirmaciones.map((x) => ({
          id: x.usuarioId,
          nombre: x.usuario.nombre,
          confirmadaEn: x.confirmadaEn,
        })),
        pendientes: deLaObra
          .filter((t) => !confirmaron.has(t.id))
          .map((t) => ({ id: t.id, nombre: t.nombre })),
      };
    });
  }

  async crear(
    actor: UsuarioAuth,
    data: { tema: string; contenido: string; obraId?: number },
  ) {
    const tema = data.tema?.trim();
    const contenido = data.contenido?.trim();
    if (!tema || !contenido) {
      throw new BadRequestException('El tema y el contenido son obligatorios');
    }
    const obraId =
      actor.rol === 'SUPERVISOR' ? actor.obraId : Number(data.obraId);
    if (!obraId) throw new BadRequestException('La obra es obligatoria');

    const obra = await this.prisma.obra.findUnique({ where: { id: obraId } });
    if (!obra) throw new NotFoundException('Obra no encontrada');

    return this.prisma.charla.create({
      data: { obraId, tema, contenido, creadaPorId: actor.sub },
    });
  }

  async confirmar(actor: UsuarioAuth, id: number) {
    const charla = await this.prisma.charla.findUnique({ where: { id } });
    if (!charla) throw new NotFoundException('Charla no encontrada');
    if (charla.obraId !== actor.obraId) {
      throw new ForbiddenException('La charla no es de tu obra');
    }

    const ya = await this.prisma.confirmacionCharla.findFirst({
      where: { charlaId: id, usuarioId: actor.sub },
    });
    if (!ya) {
      await this.prisma.confirmacionCharla.create({
        data: { charlaId: id, usuarioId: actor.sub },
      });
    }
    return { ok: true };
  }
}
