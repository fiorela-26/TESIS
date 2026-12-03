import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UsuarioAuth } from '../usuarios/usuarios.service';
import { CharlasService } from './charla.service';

@Controller('charlas')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CharlasController {
  constructor(private charlas: CharlasService) {}

  @Get()
  @Roles('TRABAJADOR', 'SUPERVISOR', 'SUPERADMIN')
  listar(@Req() req: { user: UsuarioAuth }) {
    return this.charlas.listar(req.user);
  }

  @Post()
  @Roles('SUPERVISOR', 'SUPERADMIN')
  crear(
    @Req() req: { user: UsuarioAuth },
    @Body() body: { tema: string; contenido: string; obraId?: number },
  ) {
    return this.charlas.crear(req.user, body);
  }

  @Post(':id/confirmar')
  @Roles('TRABAJADOR')
  confirmar(
    @Req() req: { user: UsuarioAuth },
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.charlas.confirmar(req.user, id);
  }
}
