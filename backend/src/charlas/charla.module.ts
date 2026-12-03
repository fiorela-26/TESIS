import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CharlasController } from './charla.controller';
import { CharlasService } from './charla.service';

export { CharlasService };

@Module({
  imports: [PrismaModule],
  controllers: [CharlasController],
  providers: [CharlasService],
  exports: [CharlasService],
})
export class CharlasModule {}
