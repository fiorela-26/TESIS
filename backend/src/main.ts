import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { existsSync } from 'fs';
import { join } from 'path';
import { AppModule } from './app.module';

// --- CAPTURA DE ERRORES GLOBALES ---
process.on('uncaughtException', (err) => {
  console.error('Excepción no capturada:', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('Promesa rechazada sin manejar:', reason);
});
// -----------------------------------

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.enableCors({
    origin: (origin, callback) => {
      // 1. Si no hay origen (Postman, curl, apps móviles nativas), lo permitimos
      if (!origin) return callback(null, true);

      // 2. Permitir localhost y redes locales (Desarrollo)
      const esRedLocal = /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?$/.test(origin);
      
      // 3. Permitir túneles de Ngrok y Cloudflare (Para probar en el celular)
      const esTunel = /\.ngrok-free\.(app|dev)$/.test(origin) || /\.trycloudflare\.com$/.test(origin);

      // 4. (Opcional) Si luego despliegas en producción, pon tu dominio real aquí:
      // const esProduccion = origin === 'https://tu-dominio.com';

      const permitido = esRedLocal || esTunel;

      callback(null, permitido);
    },
    credentials: true,
  });

  // Resolución segura de la carpeta de subidas
  const rutaUploadsDirecta = join(process.cwd(), 'uploads');
  const rutaUploadsSubcarpeta = join(process.cwd(), 'backend', 'uploads');
  const uploadsDir = existsSync(rutaUploadsDirecta)
    ? rutaUploadsDirecta
    : rutaUploadsSubcarpeta;

  app.useStaticAssets(uploadsDir, { prefix: '/uploads' });

  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
}
bootstrap();