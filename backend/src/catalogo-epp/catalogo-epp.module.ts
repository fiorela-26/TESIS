import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CatalogoEppController } from './catalogo-epp.controller';
import { CatalogoEppService } from './catalogo-epp.service';

@Module({
  imports: [PrismaModule],
  controllers: [CatalogoEppController],
  providers: [CatalogoEppService],
  exports: [CatalogoEppService],
})
export class CatalogoEppModule {}
