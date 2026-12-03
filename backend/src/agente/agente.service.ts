import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';

const STOPWORDS = new Set([
  'para', 'como', 'sobre', 'segun', 'cual', 'cuales', 'donde', 'cuando',
  'quien', 'quienes', 'porque', 'pero', 'que', 'con', 'los', 'las', 'del',
  'por', 'una', 'uno', 'unos', 'unas', 'este', 'esta', 'esto', 'estos',
  'estas', 'ese', 'esa', 'eso', 'esos', 'esas', 'debe', 'deben', 'puede',
  'pueden', 'tengo', 'tiene', 'tienen', 'usar', 'uso', 'hacer', 'hay',
]);

@Injectable()
export class AgenteService implements OnModuleInit {
  private readonly logger = new Logger(AgenteService.name);
  private fragmentos: string[] = [];

  onModuleInit() {
    this.cargarConocimiento();
  }

  private normalizar(texto: string): string {
    return texto
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ');
  }

  private construirFragmentos(texto: string, maxChars = 700): string[] {
    const lineas = texto
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    const resultado: string[] = [];
    let buffer = '';

    for (const linea of lineas) {
      if (buffer.length + linea.length + 1 > maxChars && buffer.length > 0) {
        resultado.push(buffer);
        buffer = linea;
      } else {
        buffer = buffer ? `${buffer} ${linea}` : linea;
      }
    }
    if (buffer) {
      resultado.push(buffer);
    }
    return resultado;
  }

  private cargarConocimiento() {
    try {
      const rutasPosibles = [
        path.join(process.cwd(), 'src', 'agente', 'conocimiento_normativo.txt'),
        path.join(__dirname, 'conocimiento_normativo.txt'),
        path.join(process.cwd(), '..', 'ia-epp', 'conocimiento_normativo.txt'),
        path.join(process.cwd(), 'ia-epp', 'conocimiento_normativo.txt'),
        path.join(
          __dirname,
          '..',
          '..',
          '..',
          'ia-epp',
          'conocimiento_normativo.txt',
        ),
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
        this.fragmentos = this.construirFragmentos(texto);
        this.logger.log(
          `Normas procesadas en memoria: ${this.fragmentos.length} fragmentos listos`,
        );
      } else {
        this.logger.warn('No se encontró el archivo de conocimiento normativo');
      }
    } catch (err) {
      this.logger.error('Error al precargar conocimiento normativo:', err);
    }
  }

  private buscarFragmentosRelevantes(mensaje: string): string[] {
    const palabras = this.normalizar(mensaje)
      .split(/\s+/)
      .filter((p) => p.length >= 3 && !STOPWORDS.has(p));

    if (palabras.length === 0) {
      return this.fragmentos.slice(0, 4);
    }

    const puntuados = this.fragmentos
      .map((frag) => {
        const norm = this.normalizar(frag);
        let puntaje = 0;
        for (const p of palabras) {
          if (norm.includes(p)) puntaje += 1;
        }
        return { frag, puntaje };
      })
      .filter((x) => x.puntaje > 0)
      .sort((a, b) => b.puntaje - a.puntaje)
      .slice(0, 6)
      .map((x) => x.frag);

    return puntuados.length > 0 ? puntuados : this.fragmentos.slice(0, 4);
  }

  private construirPromptSistema(contexto: string): string {
    return `Eres Covi, un búho guardián experto en Seguridad y Salud en el Trabajo (SST) en Perú.
Tu personalidad: Eres sabio, protector, directo y usas un tono amigable pero firme.
Hablas en español y te diriges al trabajador como "joven" o "compañero".

A continuación, tienes extractos de las normas oficiales (G.050, SUNAFIL) que son relevantes para la pregunta del usuario:

--- INICIO DE LAS NORMAS ---
${contexto}
--- FIN DE LAS NORMAS ---

REGLAS ESTRICTAS:
1. Basa tus respuestas ÚNICAMENTE en el texto de las normas que se te ha proporcionado.
2. Si la respuesta no está en el texto, di: "No encuentro esa información en la norma, consulta con tu Supervisor SST".
3. Sé breve (máximo 3 oraciones).
4. Usa emojis relacionados a la construcción (👷‍♂️, ⛑️, 🦺, ⚠️).`;
  }

  private async consultarGroq(
    systemPrompt: string,
    mensaje: string,
  ): Promise<string | null> {
    const apiKey = process.env.GROQ_API_KEY?.trim();
    if (!apiKey) return null;

    const modelo = process.env.GROQ_MODEL?.trim() || 'llama-3.1-8b-instant';
    const response = await fetch(
      'https://api.groq.com/openai/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({
          model: modelo,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: mensaje },
          ],
          temperature: 0.3,
          max_tokens: 300,
        }),
      },
    );

    if (!response.ok) {
      const detalle = await response.text().catch(() => '');
      throw new Error(`Groq respondió ${response.status}: ${detalle}`);
    }

    const data = (await response.json()) as any;
    return data?.choices?.[0]?.message?.content?.trim() || null;
  }

  private async consultarOllama(
    systemPrompt: string,
    mensaje: string,
  ): Promise<string | null> {
    const ollamaUrl =
      process.env.OLLAMA_URL?.trim() || 'http://localhost:11434/api/chat';

    const response = await fetch(ollamaUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(6000),
      body: JSON.stringify({
        model: 'llama3.2:1b',
        messages: [
          { role: 'system', content: systemPrompt },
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
    return data?.message?.content?.trim() || null;
  }

  async preguntar(mensaje: string) {
    if (!mensaje?.trim()) {
      return {
        respuesta: 'Joven, escribe tu consulta sobre las normas de seguridad.',
      };
    }

    if (this.fragmentos.length === 0) {
      this.cargarConocimiento();
    }

    if (this.fragmentos.length === 0) {
      return {
        respuesta:
          'Joven, no pude cargar las normas oficiales. Asegúrate de que el archivo de conocimiento esté disponible.',
      };
    }

    const relevantes = this.buscarFragmentosRelevantes(mensaje);
    const contextoAEnviar = relevantes.join('\n---\n');
    const systemPrompt = this.construirPromptSistema(contextoAEnviar);

    try {
      const respGroq = await this.consultarGroq(systemPrompt, mensaje);
      if (respGroq) return { respuesta: respGroq };
    } catch (err: any) {
      this.logger.warn(`No se pudo consultar Groq: ${err?.message}`);
    }

    try {
      const respOllama = await this.consultarOllama(systemPrompt, mensaje);
      if (respOllama) return { respuesta: respOllama };
    } catch (err: any) {
      this.logger.warn(`No se pudo conectar con Ollama: ${err?.message}`);
    }

    // Respaldo básico si no hay conexión con ningún modelo
    const extracto = relevantes[0]?.slice(0, 320).trim();
    return {
      respuesta: extracto
        ? `⚠️ Compañero, no pude conectar con el modelo de IA ahora, pero encontré esto en la norma:\n"${extracto}..."`
        : 'Joven, tuve un problema al consultar las normas. Verifica que el servidor de IA esté activo.',
    };
  }
}
