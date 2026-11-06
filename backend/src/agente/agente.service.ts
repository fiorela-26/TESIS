import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class AgenteService implements OnModuleInit {
  private readonly logger = new Logger(AgenteService.name);
  private parrafos: string[] = [];

  onModuleInit() {
    this.cargarConocimiento();
  }

  private cargarConocimiento() {
    try {
      const rutasPosibles = [
        path.join(process.cwd(), '..', 'ia-epp', 'conocimiento_normativo.txt'),
        path.join(process.cwd(), 'ia-epp', 'conocimiento_normativo.txt'),
        path.join(__dirname, '..', '..', '..', 'ia-epp', 'conocimiento_normativo.txt'),
      ];

      let texto = '';
      for (const r of rutasPosibles) {
        if (fs.existsSync(r)) {
          texto = fs.readFileSync(r, 'utf-8');
          this.logger.log(`Conocimiento normativo cargado desde: ${r}`);
          break;
        }
      }

      if (texto) {
        this.parrafos = texto
          .split('\n')
          .filter((p) => p.trim().length > 50);
        this.logger.log(
          `Normas procesadas en memoria: ${this.parrafos.length} párrafos listos`,
        );
      } else {
        this.logger.warn('No se encontró el archivo de conocimiento normativo');
      }
    } catch (err) {
      this.logger.error('Error al precargar conocimiento normativo:', err);
    }
  }

  async preguntar(mensaje: string) {
    if (!mensaje?.trim()) {
      return {
        respuesta: 'Joven, escribe tu consulta sobre las normas de seguridad.',
      };
    }

    if (this.parrafos.length === 0) {
      this.cargarConocimiento();
    }

    if (this.parrafos.length === 0) {
      return {
        respuesta:
          'Joven, no pude cargar las normas oficiales. Asegúrate de que el archivo de conocimiento esté disponible.',
      };
    }

    // 1. Buscamos los párrafos más relevantes directamente en memoria RAM
    const palabrasClave = mensaje
      .toLowerCase()
      .split(' ')
      .filter((p) => p.length > 3);

    const parrafosRelevantes = this.parrafos
      .filter((parrafo) => {
        const parrafoLower = parrafo.toLowerCase();
        return palabrasClave.some((palabra) => parrafoLower.includes(palabra));
      })
      .slice(0, 10);

    const contextoAEnviar =
      parrafosRelevantes.length > 0
        ? parrafosRelevantes.join('\n---\n')
        : this.parrafos.slice(0, 5).join('\n---\n');

    // 2. Llamamos a Ollama con timeout de seguridad (8 segundos)
    try {
      const response = await fetch('http://localhost:11434/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          model: 'llama3.2:1b',
          messages: [
            {
              role: 'system',
              content: `Eres Covi, un búho guardián experto en Seguridad y Salud en el Trabajo (SST) en Perú.
Tu personalidad: Eres sabio, protector, directo y usas un tono amigable pero firme.
Hablas en español y te diriges al trabajador como "joven" o "compañero".

A continuación, tienes extractos de las normas oficiales (G.050, SUNAFIL) que son relevantes para la pregunta del usuario:

--- INICIO DE LAS NORMAS ---
${contextoAEnviar}
--- FIN DE LAS NORMAS ---

REGLAS ESTRICTAS:
1. Basa tus respuestas ÚNICAMENTE en el texto de las normas que se te ha proporcionado.
2. Si la respuesta no está en el texto, di: "No encuentro esa información en la norma, consulta con tu Supervisor SST".
3. Sé breve (máximo 3 oraciones).
4. Usa emojis relacionados a la construcción (👷‍♂️, ⛑️, 🦺, ⚠️).
`,
            },
            { role: 'user', content: mensaje },
          ],
          stream: false,
          options: { temperature: 0.3 },
        }),
      });

      if (!response.ok) {
        throw new Error(`Ollama respondió con estado ${response.status}`);
      }

      const data = (await response.json()) as any;
      return {
        respuesta:
          data?.message?.content ?? 'Joven, no recibí respuesta del modelo.',
      };
    } catch (error: any) {
      if (error?.name === 'TimeoutError') {
        return {
          respuesta:
            'Joven, el asistente tardó demasiado en procesar la consulta. Por favor intenta de nuevo en unos momentos.',
        };
      }
      this.logger.error('Error al conectar con Ollama:', error?.message);
      return {
        respuesta:
          'Joven, tuve un problema al consultar las normas. Verifica que el servidor de IA esté activo.',
      };
    }
  }
}
