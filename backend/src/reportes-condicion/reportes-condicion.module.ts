import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ReportesCondicionController } from './reportes-condicion.controller';
import { ReportesCondicionService } from './reportes-condicion.service';

@Module({
  imports: [PrismaModule],
  controllers: [ReportesCondicionController],
  providers: [ReportesCondicionService],
})
export class ReportesCondicionModule {}
