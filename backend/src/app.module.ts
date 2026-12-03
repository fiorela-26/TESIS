import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { ObrasModule } from './obras/obras.module';
import { UsuariosModule } from './usuarios/usuarios.module';
import { PapeletasModule } from './papeletas/papeletas.module';
import { PuntosControlModule } from './puntos-control/puntos-control.module';
import { EventosModule } from './eventos/eventos.module';
import { ActividadesModule } from './actividades/actividades.module';
import { AgenteModule } from './agente/agente.module';
import { HealthModule } from './health/health.module';
import { ReportesCondicionModule } from './reportes-condicion/reportes-condicion.module';
import { CharlasModule } from './charlas/charla.module';
import { ResumenModule } from './resumen/resumen.module';
import { CatalogoEppModule } from './catalogo-epp/catalogo-epp.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    ObrasModule,
    UsuariosModule,
    PapeletasModule,
    PuntosControlModule,
    EventosModule,
    ActividadesModule,
    AgenteModule,
    HealthModule,
    ReportesCondicionModule,
    CharlasModule,
    ResumenModule,
    CatalogoEppModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}