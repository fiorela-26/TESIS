import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UsuarioAuth } from '../usuarios/usuarios.service';

@Injectable()
export class ObrasService {
  constructor(private prisma: PrismaService) {}

  // El superadmin ve todas las obras; el supervisor solo la suya
  findAll(actor: UsuarioAuth) {
    return this.prisma.obra.findMany({
      where: actor.rol === 'SUPERVISOR' ? { id: actor.obraId ?? -1 } : {},
      orderBy: { id: 'asc' },
      include: {
        _count: {
          select: {
            puntosControl: true,
            usuarios: true,
          },
        },
      },
    });
  }

  async findOne(id: number, actor?: UsuarioAuth) {
    if (actor?.rol === 'SUPERVISOR' && id !== actor.obraId) {
      throw new ForbiddenException('Esta obra no es la tuya');
    }
    const obra = await this.prisma.obra.findUnique({
      where: { id },
      include: {
        puntosControl: { select: { id: true, nombre: true, ubicacion: true } },
        usuarios: { select: { id: true, nombre: true, email: true, rol: true } },
        _count: {
          select: { puntosControl: true, usuarios: true },
        },
      },
    });
    if (!obra) throw new NotFoundException('Obra no encontrada');
    return obra;
  }

  private validarCoordenadas(latitud?: number | null, longitud?: number | null) {
    if (latitud == null && longitud == null) return;
    if (
      typeof latitud !== 'number' ||
      typeof longitud !== 'number' ||
      latitud < -90 ||
      latitud > 90 ||
      longitud < -180 ||
      longitud > 180
    ) {
      throw new BadRequestException('Las coordenadas de la obra no son válidas');
    }
  }

  create(data: {
    nombre: string;
    direccion?: string;
    latitud?: number | null;
    longitud?: number | null;
  }) {
    this.validarCoordenadas(data.latitud, data.longitud);
    return this.prisma.obra.create({ data });
  }

  async update(
    id: number,
    data: {
      nombre?: string;
      direccion?: string;
      latitud?: number | null;
      longitud?: number | null;
      activa?: boolean;
    },
  ) {
    await this.findOne(id);
    this.validarCoordenadas(data.latitud, data.longitud);
    return this.prisma.obra.update({ where: { id }, data });
  }
}
