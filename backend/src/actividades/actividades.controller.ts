import {
  Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ActividadesService } from './actividades.service';

@Controller('actividades')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ActividadesController {
  constructor(private actividades: ActividadesService) {}

  @Get()
  @Roles('SUPERADMIN', 'SUPERVISOR')
  listar() {
    return this.actividades.listar();
  }

  @Get('catalogo')
  @Roles('SUPERADMIN', 'SUPERVISOR')
  catalogo() {
    return this.actividades.catalogo();
  }

  // --- Ruta de plantillas (Debe ir ANTES de @Get(':id')) ---
  @Get('plantillas')
  @Roles('SUPERADMIN', 'SUPERVISOR')
  plantillas() {
    return this.actividades.plantillas();
  }

  @Get('sugerir')
  @Roles('SUPERADMIN', 'SUPERVISOR')
  sugerir(@Query('tarea') tarea: string) {
    return this.actividades.sugerirEpp(tarea);
  }

  // --- Esta ruta debe ir al final de todos los @Get ---
  @Get(':id')
  @Roles('SUPERADMIN', 'SUPERVISOR')
  obtener(@Param('id', ParseIntPipe) id: number) {
    return this.actividades.obtener(id);
  }

  @Post()
  @Roles('SUPERADMIN')
  crear(
    @Body()
    body: { nombre: string; descripcion?: string; requisitos?: { nombreEpp: string; esRequerido?: boolean }[] },
  ) {
    return this.actividades.crear(body);
  }

  @Post(':id/requisitos')
  @Roles('SUPERADMIN')
  guardarRequisitos(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { requisitos: { nombreEpp: string; esRequerido?: boolean }[] },
  ) {
    return this.actividades.guardarRequisitos(id, body.requisitos);
  }

  // --- ACTUALIZADO SEGÚN INDICACIÓN: Solo nombre y descripción ---
  @Patch(':id')
  @Roles('SUPERADMIN')
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { nombre?: string; descripcion?: string | null },
  ) {
    return this.actividades.actualizar(id, body);
  }

  @Delete(':id')
  @Roles('SUPERADMIN')
  eliminar(@Param('id', ParseIntPipe) id: number) {
    return this.actividades.eliminar(id);
  }
}