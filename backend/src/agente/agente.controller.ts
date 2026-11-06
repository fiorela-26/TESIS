import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AgenteService } from './agente.service';

@Controller('agente')
@UseGuards(JwtAuthGuard)
export class AgenteController {
  constructor(private agente: AgenteService) {}

  @Post('preguntar')
  preguntar(@Body() body: { mensaje: string }) {
    return this.agente.preguntar(body.mensaje);
  }
}
