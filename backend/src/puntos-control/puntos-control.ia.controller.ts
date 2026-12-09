import { Controller, Get, Param, ParseIntPipe, Post, UseGuards } from '@nestjs/common';
import { ApiKeyGuard } from '../auth/api-key.guard';
import { PrismaService } from '../prisma/prisma.service';
import { PuntosControlService } from './puntos-control.service';

@Controller('puntos-control')
@UseGuards(ApiKeyGuard)
export class PuntosControlIaController {
  constructor(
    private puntos: PuntosControlService,
    private prisma: PrismaService,
  ) {}

  /**
   * El detector pregunta qué punto debe vigilar: los que están activos en el panel.
   * Así activar o desactivar un punto desde la web basta; el detector no necesita un id fijo.
   */
  @Get('ia/seleccion')
  async seleccion() {
    const activos = await this.prisma.puntoControl.findMany({
      where: { activo: true },
      select: { id: true, nombre: true },
      orderBy: { id: 'asc' },
    });
    return { puntos: activos };
  }

  @Get(':id/ia-config')
  async obtenerConfiguracion(@Param('id', ParseIntPipe) id: number) {
    const config = await this.puntos.obtenerConfiguracionIA(id);
    const punto = await this.prisma.puntoControl.findUnique({
      where: { id },
      select: { activo: true, nombre: true },
    });
    return { ...config, activo: punto?.activo ?? false, nombrePunto: punto?.nombre ?? null };
  }

  @Post(':id/heartbeat')
  heartbeat(@Param('id', ParseIntPipe) id: number) {
    return this.puntos.actualizarLatido(id);
  }
}