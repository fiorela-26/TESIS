import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UsuarioAuth } from '../usuarios/usuarios.service';
import { PuntosControlService } from './puntos-control.service';

@Controller('puntos-control')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PuntosControlController {
  constructor(private puntos: PuntosControlService) {}

  @Get()
  @Roles('SUPERADMIN', 'SUPERVISOR')
  listar(@Req() req: { user: UsuarioAuth }) {
    return this.puntos.listar(req.user);
  }

  @Get('buscar-direccion')
  @Roles('SUPERADMIN', 'SUPERVISOR')
  buscarDireccion(@Query('q') query: string) {
    return this.puntos.buscarDirecciones(query);
  }

  @Get(':id')
  @Roles('SUPERADMIN', 'SUPERVISOR')
  obtenerUno(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: UsuarioAuth },
  ) {
    return this.puntos.obtenerUno(id, req.user);
  }

  @Post()
  @Roles('SUPERADMIN')
  crear(
    @Body()
    body: {
      nombre: string;
      obraId: number;
      ubicacion?: string;
      latitud?: number;
      longitud?: number;
      camaraUrl?: string;
      topicMqtt?: string;
      actividadId?: number;
    },
  ) {
    return this.puntos.crear(body);
  }

  @Patch(':id/actividad')
  @Roles('SUPERADMIN', 'SUPERVISOR')
  asignarActividad(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { actividadId?: number | null },
    @Req() req: { user: UsuarioAuth },
  ) {
    return this.puntos.asignarActividad(id, body.actividadId ?? null, req.user);
  }

  @Patch(':id')
  @Roles('SUPERADMIN', 'SUPERVISOR')
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body()
    body: {
      nombre?: string;
      ubicacion?: string | null;
      latitud?: number | null;
      longitud?: number | null;
      camaraUrl?: string | null;
      topicMqtt?: string | null;
      actividadId?: number | null;
      activo?: boolean;
    },
    @Req() req: { user: UsuarioAuth },
  ) {
    return this.puntos.actualizar(id, body, req.user);
  }

  @Patch(':id/toggle-activo')
  @Roles('SUPERADMIN', 'SUPERVISOR')
  toggleActivo(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: UsuarioAuth },
  ) {
    return this.puntos.toggleActivo(id, req.user);
  }
}