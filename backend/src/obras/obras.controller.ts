import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UsuarioAuth } from '../usuarios/usuarios.service';
import { ObrasService } from './obras.service';

@Controller('obras')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ObrasController {
  constructor(private obras: ObrasService) {}

  // Ver: superadmin (todas) y supervisor (solo la suya)
  @Get()
  @Roles('SUPERADMIN', 'SUPERVISOR')
  findAll(@Req() req: { user: UsuarioAuth }) {
    return this.obras.findAll(req.user);
  }

  @Get(':id')
  @Roles('SUPERADMIN', 'SUPERVISOR')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: UsuarioAuth },
  ) {
    return this.obras.findOne(id, req.user);
  }

  // Crear y modificar: solo superadmin
  @Post()
  @Roles('SUPERADMIN')
  create(
    @Body()
    body: {
      nombre: string;
      direccion?: string;
      latitud?: number | null;
      longitud?: number | null;
    },
  ) {
    return this.obras.create(body);
  }

  @Patch(':id')
  @Roles('SUPERADMIN')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body()
    body: {
      nombre?: string;
      direccion?: string;
      latitud?: number | null;
      longitud?: number | null;
      activa?: boolean;
    },
  ) {
    return this.obras.update(id, body);
  }
}
