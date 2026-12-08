import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  
  app.enableCors({
    origin: (origin, callback) => {
      // 1. Permitir peticiones sin origen (Postman, apps móviles, etc.)
      if (!origin) return callback(null, true);

      // 2. Permitir tu Frontend en Vercel
      const esVercel = origin.includes('vercel.app');

      // 3. Permitir localhost y redes privadas (Desarrollo)
      const esLocal = /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?$/.test(origin);

      // 4. Permitir túneles (Ngrok/Cloudflare)
      const esTunel = /\.ngrok-free\.(app|dev)$/.test(origin) || /\.trycloudflare\.com$/.test(origin);

      // Si cumple cualquiera de las reglas, permitir
      const permitido = esVercel || esLocal || esTunel;
      
      callback(null, permitido);
    },
    credentials: true, // Necesario para que viajen las cookies/tokens
  });

  // Servir archivos estáticos (fotos de perfil, evidencias, etc.)
  app.useStaticAssets(join(process.cwd(), 'uploads'), { prefix: '/uploads' });

  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
}
bootstrap();