import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CatalogoEppService } from './catalogo-epp.service';

@Controller('catalogo-epp')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CatalogoEppController {
  constructor(private catalogo: CatalogoEppService) {}

  @Get()
  @Roles('SUPERADMIN', 'SUPERVISOR', 'TRABAJADOR')
  listar() {
    return this.catalogo.listar();
  }

  @Post()
  @Roles('SUPERADMIN')
  crear(@Body() body: { nombreEpp: string; etiqueta: string; modo?: string; claseYolo?: string; orden?: number }) {
    return this.catalogo.crear(body);
  }

  @Patch(':id')
  @Roles('SUPERADMIN')
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { etiqueta?: string; modo?: string; claseYolo?: string | null; orden?: number },
  ) {
    return this.catalogo.actualizar(id, body);
  }
}
