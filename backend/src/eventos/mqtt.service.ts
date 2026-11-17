import 'dotenv/config';
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { connect, MqttClient } from 'mqtt';

@Injectable()
export class MqttService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MqttService.name);
  private client!: MqttClient;

  onModuleInit() {
    const url = process.env.MQTT_URL ?? 'mqtt://localhost:1883';
    this.logger.log(`Conectando al broker MQTT en ${url}...`);

    this.client = connect(url, {
      reconnectPeriod: 3000,
      connectTimeout: 60000,
    });

    this.client.on('connect', () =>
      this.logger.log('Conectado exitosamente al broker MQTT'),
    );
    this.client.on('reconnect', () =>
      this.logger.log('Reintentando conexión con broker MQTT...'),
    );
    this.client.on('offline', () =>
      this.logger.warn('Broker MQTT fuera de línea'),
    );
    this.client.on('error', (err) =>
      this.logger.error(`Error MQTT: ${err.message}`),
    );
  }

  onModuleDestroy() {
    try {
      this.client?.end();
    } catch (err: any) {
      this.logger.error(`Error cerrando cliente MQTT: ${err?.message}`);
    }
  }

  publicar(topic: string, mensaje: object): boolean {
    if (!this.client || !this.client.connected) {
      this.logger.warn(
        `No se pudo emitir alerta en topic [${topic}]: broker MQTT desconectado`,
      );
      return false;
    }

    try {
      this.client.publish(topic, JSON.stringify(mensaje), { qos: 1 }, (err) => {
        if (err) {
          this.logger.error(
            `Fallo al publicar mensaje en topic [${topic}]: ${err.message}`,
          );
        } else {
          this.logger.log(`Alerta MQTT publicada exitosamente en [${topic}]`);
        }
      });
      return true;
    } catch (err: any) {
      this.logger.error(
        `Excepción al publicar en MQTT [${topic}]: ${err?.message}`,
      );
      return false;
    }
  }
}
