import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UsuarioAuth } from '../usuarios/usuarios.service';
import { ResumenService } from './resumen.service';

@Controller('resumen')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ResumenController {
  constructor(private resumen: ResumenService) {}

  @Get()
  @Roles('SUPERADMIN', 'SUPERVISOR')
  obtener(@Req() req: { user: UsuarioAuth }) {
    return this.resumen.obtener(req.user);
  }
}
