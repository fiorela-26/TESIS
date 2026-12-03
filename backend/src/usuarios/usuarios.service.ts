import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { Rol } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface UsuarioAuth {
  sub: number;
  rol: Rol;
  obraId: number | null;
}

const SELECT = {
  id: true,
  nombre: true,
  email: true,
  rol: true,
  activo: true,
  obraId: true,
  fotoUrl: true,
  createdAt: true,
  obra: {
    select: {
      id: true,
      nombre: true,
    },
  },
};

@Injectable()
export class UsuariosService {
  constructor(private prisma: PrismaService) {}

  findAll(actor: UsuarioAuth) {
    if (actor.rol === 'SUPERVISOR') {
      return this.prisma.usuario.findMany({
        where: { obraId: actor.obraId ?? -1, rol: 'TRABAJADOR' },
        select: SELECT,
        orderBy: { id: 'asc' },
      });
    }
    return this.prisma.usuario.findMany({
      select: SELECT,
      orderBy: { id: 'asc' },
    });
  }

  // 👇 MÉTODO NUEVO PARA BUSCAR UN USUARIO
  async findOne(id: number) {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id },
      select: SELECT,
    });

    if (!usuario) {
      throw new NotFoundException('Usuario no encontrado');
    }

    return usuario;
  }

  async create(
    actor: UsuarioAuth,
    data: {
      nombre: string;
      email: string;
      password: string;
      rol: Rol;
      obraId?: number;
    },
  ) {
    let obraId = data.obraId;

    if (actor.rol === 'SUPERVISOR') {
      if (data.rol !== 'TRABAJADOR') {
        throw new ForbiddenException('Un supervisor solo puede crear trabajadores');
      }
      obraId = actor.obraId ?? undefined;
    } else if (data.rol === 'SUPERADMIN') {
      throw new ForbiddenException('No se puede crear otro superadministrador');
    }

    if (!obraId) throw new BadRequestException('La obra es obligatoria');

    const obra = await this.prisma.obra.findUnique({ where: { id: obraId } });
    if (!obra) throw new NotFoundException('Obra no encontrada');

    const existe = await this.prisma.usuario.findUnique({
      where: { email: data.email },
    });
    if (existe) throw new ConflictException('El email ya está registrado');

    const passwordHash = await bcrypt.hash(data.password, 10);

    return this.prisma.usuario.create({
      data: {
        nombre: data.nombre,
        email: data.email,
        passwordHash,
        rol: data.rol,
        obraId,
      },
      select: SELECT,
    });
  }

  async update(
    id: number,
    data: { nombre?: string; email?: string; fotoUrl?: string; activo?: boolean },
    actor?: UsuarioAuth,
  ) {
    const usuario = await this.prisma.usuario.findUnique({ where: { id } });
    if (!usuario) throw new NotFoundException('Usuario no encontrado');

    if (actor?.rol === 'SUPERVISOR') {
      if (usuario.obraId !== actor.obraId) {
        throw new ForbiddenException('Este usuario no pertenece a tu obra');
      }
      if (usuario.rol !== 'TRABAJADOR') {
        throw new ForbiddenException(
          'Un supervisor solo puede modificar trabajadores de su obra',
        );
      }
    }

    if (data.email && data.email !== usuario.email) {
      const emailOcupado = await this.prisma.usuario.findUnique({
        where: { email: data.email },
      });
      if (emailOcupado) {
        throw new ConflictException('El email ya está registrado por otro usuario');
      }
    }

    return this.prisma.usuario.update({
      where: { id },
      data,
      select: SELECT,
    });
  }

  // 👇 MÉTODO PARA CAMBIAR CONTRASEÑA
  async cambiarPassword(
    id: number,
    data: { passwordActual: string; passwordNueva: string },
  ) {
    const usuario = await this.prisma.usuario.findUnique({ where: { id } });
    if (!usuario) throw new NotFoundException('Usuario no encontrado');

    const esValida = await bcrypt.compare(data.passwordActual, usuario.passwordHash);
    if (!esValida) {
      throw new BadRequestException('La contraseña actual es incorrecta');
    }

    const passwordHash = await bcrypt.hash(data.passwordNueva, 10);

    await this.prisma.usuario.update({
      where: { id },
      data: { passwordHash },
    });

    return { mensaje: 'Contraseña actualizada correctamente' };
  }
}