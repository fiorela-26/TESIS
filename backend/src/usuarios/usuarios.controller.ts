import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UsuarioAuth, UsuariosService } from './usuarios.service';

@Controller('usuarios')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsuariosController {
  constructor(private usuarios: UsuariosService) {}

  @Get()
  @Roles('SUPERADMIN', 'SUPERVISOR')
  findAll(@Req() req: { user: UsuarioAuth }) {
    return this.usuarios.findAll(req.user);
  }
  

  // 👇 RUTA NUEVA PARA BUSCAR UN USUARIO POR ID
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.usuarios.findOne(id);
  }

  @Post()
  @Roles('SUPERADMIN', 'SUPERVISOR')
  create(@Req() req: { user: UsuarioAuth }, @Body() body: any) {
    return this.usuarios.create(req.user, body);
  }

  // 👇 RUTA PARA ACTUALIZAR MI PROPIO PERFIL
  @Patch('mi-perfil')
  updateMiPerfil(
    @Req() req: { user: UsuarioAuth },
    @Body() body: { nombre?: string; email?: string; fotoUrl?: string },
  ) {
    return this.usuarios.update(req.user.sub, body, req.user);
  }

  // 👇 RUTA PARA CAMBIAR MI CONTRASEÑA
  @Patch('mi-perfil/password')
  cambiarPassword(
    @Req() req: { user: UsuarioAuth },
    @Body() body: { passwordActual: string; passwordNueva: string },
  ) {
    return this.usuarios.cambiarPassword(req.user.sub, body);
  }

  // Ruta para subir la foto de perfil
  @Post('upload-foto')
  @UseInterceptors(
    FileInterceptor('foto', {
      storage: diskStorage({
        destination: './uploads/perfiles',
        filename: (_req, file, cb) => {
          const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
          const ext = extname(file.originalname);
          cb(null, `${uniqueSuffix}${ext}`);
        },
      }),
      limits: { fileSize: 3 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        const esImagen = /image\/(jpeg|jpg|png|webp)/.test(file.mimetype);
        if (!esImagen) {
          return cb(new BadRequestException('Solo se permiten imágenes (JPEG, PNG o WebP)'), false);
        }
        cb(null, true);
      },
    }),
  )
  uploadFoto(@UploadedFile() file?: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('No se subió ninguna imagen válida');
    }
    return { fotoUrl: `/uploads/perfiles/${file.filename}` };
  }

  // Ruta de administrador para actualizar a cualquier usuario
  @Patch(':id')
  @Roles('SUPERADMIN', 'SUPERVISOR')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { nombre?: string; email?: string; fotoUrl?: string; activo?: boolean },
    @Req() req: { user: UsuarioAuth },
  ) {
    return this.usuarios.update(id, body, req.user);
  }
}