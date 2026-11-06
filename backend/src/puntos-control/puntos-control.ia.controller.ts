import { Controller, Get, Param, ParseIntPipe, Post, UseGuards } from '@nestjs/common';
import { ApiKeyGuard } from '../auth/api-key.guard';
import { PuntosControlService } from './puntos-control.service';

@Controller('puntos-control')
@UseGuards(ApiKeyGuard)
export class PuntosControlIaController {
  constructor(private puntos: PuntosControlService) {}

  @Get(':id/ia-config')
  obtenerConfiguracion(@Param('id', ParseIntPipe) id: number) {
    return this.puntos.obtenerConfiguracionIA(id);
  }

  @Post(':id/heartbeat')
  heartbeat(@Param('id', ParseIntPipe) id: number) {
    return this.puntos.actualizarLatido(id);
  }
}