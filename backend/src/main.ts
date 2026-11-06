import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { existsSync } from 'fs';
import { join } from 'path';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.enableCors({
    origin: (origin, callback) => {
      // Desarrollo: acepta localhost y redes privadas en cualquier puerto común (3000, 3001, etc.)
      const permitido =
        !origin ||
        /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?$/.test(
          origin,
        );
      callback(null, permitido);
    },
    credentials: true,
  });

  // Resolución segura de la carpeta de subidas (cwd puede ser raíz o backend)
  const rutaUploadsDirecta = join(process.cwd(), 'uploads');
  const rutaUploadsSubcarpeta = join(process.cwd(), 'backend', 'uploads');
  const uploadsDir = existsSync(rutaUploadsDirecta)
    ? rutaUploadsDirecta
    : rutaUploadsSubcarpeta;

  app.useStaticAssets(uploadsDir, { prefix: '/uploads' });

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
