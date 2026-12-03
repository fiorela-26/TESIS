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
import { randomUUID } from 'crypto';
import { diskStorage } from 'multer';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UsuarioAuth } from '../usuarios/usuarios.service';
import { ReportesCondicionService } from './reportes-condicion.service';

@Controller('reportes-condicion')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReportesCondicionController {
  constructor(private reportes: ReportesCondicionService) {}

  @Get()
  @Roles('TRABAJADOR', 'SUPERVISOR', 'SUPERADMIN')
  listar(@Req() req: { user: UsuarioAuth }) {
    return this.reportes.listar(req.user);
  }

  // La foto se sube primero y luego se envía su ruta al crear el reporte
  @Post('foto')
  @Roles('TRABAJADOR', 'SUPERVISOR')
  @UseInterceptors(
    FileInterceptor('foto', {
      storage: diskStorage({
        destination: './uploads/reportes',
        filename: (_req, _file, cb) => cb(null, `${randomUUID()}.jpg`),
      }),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => cb(null, file.mimetype === 'image/jpeg'),
    }),
  )
  subirFoto(@UploadedFile() foto?: Express.Multer.File) {
    if (!foto) throw new BadRequestException('Se esperaba una imagen JPEG');
    return { fotoUrl: `/uploads/reportes/${foto.filename}` };
  }

  @Post()
  @Roles('TRABAJADOR', 'SUPERVISOR')
  crear(
    @Req() req: { user: UsuarioAuth },
    @Body()
    body: {
      descripcion: string;
      lugar?: string;
      latitud?: number | null;
      longitud?: number | null;
      fotoUrl?: string | null;
    },
  ) {
    return this.reportes.crear(req.user, body);
  }

  @Patch(':id')
  @Roles('SUPERVISOR', 'SUPERADMIN')
  actualizar(
    @Req() req: { user: UsuarioAuth },
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { estado?: string; comentarioRespuesta?: string },
  ) {
    return this.reportes.actualizar(req.user, id, body);
  }
}
