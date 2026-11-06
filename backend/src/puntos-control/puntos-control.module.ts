import { Module } from '@nestjs/common';
import { PuntosControlController } from './puntos-control.controller';
import { PuntosControlIaController } from './puntos-control.ia.controller'; // 👈 Nuevo
import { PuntosControlService } from './puntos-control.service';

@Module({
  controllers: [PuntosControlController, PuntosControlIaController], // 👈 Agregado
  providers: [PuntosControlService],
})
export class PuntosControlModule {}