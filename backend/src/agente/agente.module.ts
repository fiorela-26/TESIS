import { Module } from '@nestjs/common';
import { AgenteController } from './agente.controller'; // <-- Cambiado
import { AgenteService } from './agente.service'; // <-- Cambiado

@Module({
  controllers: [AgenteController], // <-- Cambiado
  providers: [AgenteService], // <-- Cambiado
})
export class AgenteModule {} // <-- Cambiado