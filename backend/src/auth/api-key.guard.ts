import 'dotenv/config';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { timingSafeEqual } from 'crypto';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const apiKey = req.headers['x-api-key'];

    const validKey = process.env.IA_API_KEY || process.env.API_KEY;

    if (!validKey) {
      throw new InternalServerErrorException(
        'La clave API (IA_API_KEY) no está configurada en el servidor',
      );
    }

    if (!apiKey || typeof apiKey !== 'string') {
      throw new UnauthorizedException('API Key requerida');
    }

    const bufRecibida = Buffer.from(apiKey, 'utf8');
    const bufEsperada = Buffer.from(validKey, 'utf8');

    if (
      bufRecibida.length !== bufEsperada.length ||
      !timingSafeEqual(bufRecibida, bufEsperada)
    ) {
      throw new UnauthorizedException('API Key inválida');
    }

    return true;
  }
}
