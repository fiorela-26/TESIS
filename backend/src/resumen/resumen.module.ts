import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ResumenController } from './resumen.controller';
import { ResumenService } from './resumen.service';

@Module({
  imports: [PrismaModule],
  controllers: [ResumenController],
  providers: [ResumenService],
})
export class ResumenModule {}
