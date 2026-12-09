import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CATALOGO_NORMATIVO, CATALOGO_EPP, EPP_BASE_OBRA, buscarEpp } from './normas-epp';

type Modo = 'AUTOMATICO' | 'MANUAL' | 'PENDIENTE';
type InfoEpp = { modo: Modo; etiqueta: string };

function esDuplicado(e: unknown) {
  return (e as { code?: string })?.code === 'P2002';
}

function normalizarTexto(t: string) {
  return t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function contiene(texto: string, palabra: string) {
  return new RegExp(`\\b${normalizarTexto(palabra)}`).test(texto);
}

@Injectable()
export class ActividadesService {
  constructor(private prisma: PrismaService) { }

  /**
   * Catálogo de EPP de la base de datos: es la fuente de verdad del modo
   * (AUTOMATICO / MANUAL / PENDIENTE). Si un EPP aún no tiene fila, se deduce del código.
   */
  private async cargarModos(): Promise<Map<string, InfoEpp>> {
    const filas = await this.prisma.catalogoEpp.findMany();
    return new Map(filas.map((f) => [f.nombreEpp, { modo: f.modo as Modo, etiqueta: f.etiqueta }]));
  }

  private modoDe(clave: string, claseYolo: unknown, modos: Map<string, InfoEpp>): Modo {
    return modos.get(clave)?.modo ?? (claseYolo ? 'AUTOMATICO' : 'MANUAL');
  }

  /** Añade `modo` y recalcula `esDetectableIA` según el catálogo, no según lo guardado. */
  private conModo<T extends { requisitos: { nombreEpp: string; esDetectableIA: boolean }[] }>(
    actividad: T,
    modos: Map<string, InfoEpp>,
  ): T {
    return {
      ...actividad,
      requisitos: actividad.requisitos.map((r) => {
        const modo = this.modoDe(r.nombreEpp, r.esDetectableIA, modos);
        return { ...r, modo, esDetectableIA: modo === 'AUTOMATICO' };
      }),
    };
  }

  async catalogo() {
    const modos = await this.cargarModos();
    const delCodigo = CATALOGO_EPP.map((e) => {
      const modo = this.modoDe(e.clave, e.claseYolo, modos);
      return {
        nombreEpp: e.clave,
        etiqueta: modos.get(e.clave)?.etiqueta ?? e.etiqueta,
        modo,
        esDetectableIA: modo === 'AUTOMATICO',
        esBase: EPP_BASE_OBRA.includes(e.clave),
      };
    });
    // EPP que existen solo en la base de datos (agregados desde el catálogo, sin tocar código)
    const claves = new Set(delCodigo.map((e) => e.nombreEpp));
    const soloBD = [...modos.entries()]
      .filter(([clave]) => !claves.has(clave))
      .map(([clave, info]) => ({
        nombreEpp: clave,
        etiqueta: info.etiqueta,
        modo: info.modo,
        esDetectableIA: info.modo === 'AUTOMATICO',
        esBase: false,
      }));
    return [...delCodigo, ...soloBD];
  }

  async listar() {
    const [actividades, modos] = await Promise.all([
      this.prisma.actividad.findMany({
        include: { requisitos: true, _count: { select: { puntosControl: true } } },
        orderBy: { nombre: 'asc' },
      }),
      this.cargarModos(),
    ]);
    return actividades.map((a) => this.conModo(a, modos));
  }

  async obtener(id: number) {
    const actividad = await this.prisma.actividad.findUnique({
      where: { id },
      include: {
        requisitos: true,
        puntosControl: { select: { id: true, nombre: true, obraId: true } },
      },
    });
    if (!actividad) throw new NotFoundException('Actividad no encontrada');
    return this.conModo(actividad, await this.cargarModos());
  }

  /* El trabajador responsable recibe las papeletas automáticas de EPP de esta actividad */
  private async validarTrabajador(id?: number | null) {
    if (id === undefined || id === null) return null;
    const trabajadorId = Number(id);
    const usuario = await this.prisma.usuario.findUnique({ where: { id: trabajadorId } });
    if (!usuario || usuario.rol !== 'TRABAJADOR') {
      throw new BadRequestException('El responsable debe ser un trabajador existente');
    }
    return trabajadorId;
  }

  async crear(data: {
    nombre: string;
    descripcion?: string;
    trabajadorId?: number | null;
    requisitos?: { nombreEpp: string; esRequerido?: boolean }[];
  }) {
    const nombre = data.nombre?.trim();
    if (!nombre) throw new BadRequestException('El nombre es obligatorio');
    const requisitos = await this.prepararRequisitos(data.requisitos);
    const trabajadorId = await this.validarTrabajador(data.trabajadorId);
    try {
      return await this.prisma.actividad.create({
        data: {
          nombre,
          descripcion: data.descripcion?.trim() || null,
          trabajadorId,
          requisitos: { create: requisitos },
        },
        include: { requisitos: true },
      });
    } catch (e) {
      if (esDuplicado(e)) throw new ConflictException('Ya existe una actividad con ese nombre');
      throw e;
    }
  }

  async actualizar(id: number, data: { nombre?: string; descripcion?: string | null; puntoControlId?: number | null; trabajadorId?: number | null }) {
    await this.obtener(id);
    const cambios: any = {};
    if (data.nombre !== undefined) {
      const nombre = data.nombre.trim();
      if (!nombre) throw new BadRequestException('El nombre no puede quedar vacío');
      cambios.nombre = nombre;
    }
    if (data.descripcion !== undefined) cambios.descripcion = data.descripcion?.trim() || null;
    if (data.puntoControlId !== undefined) cambios.puntoControlId = data.puntoControlId;
    if (data.trabajadorId !== undefined) cambios.trabajadorId = await this.validarTrabajador(data.trabajadorId);

    try {
      return await this.prisma.actividad.update({ where: { id }, data: cambios });
    } catch (e) {
      if (esDuplicado(e)) throw new ConflictException('Ya existe una actividad con ese nombre');
      throw e;
    }
  }

  async eliminar(id: number) {
    const enUso = await this.prisma.puntoControl.count({ where: { actividadId: id } });
    if (enUso > 0) {
      throw new ConflictException(
        `La actividad está asignada a ${enUso} punto(s) de control. Reásígnalos antes de eliminarla.`,
      );
    }
    await this.obtener(id);
    return this.prisma.actividad.delete({ where: { id } });
  }

  async guardarRequisitos(
    actividadId: number,
    requisitos: { nombreEpp: string; esRequerido?: boolean }[],
  ) {
    await this.obtener(actividadId);
    const lista = await this.prepararRequisitos(requisitos);
    await this.prisma.$transaction([
      this.prisma.requisitoEPP.deleteMany({ where: { actividadId } }),
      this.prisma.requisitoEPP.createMany({
        data: lista.map((r) => ({ actividadId, ...r })),
      }),
    ]);
    return this.obtener(actividadId);
  }
  async plantillas() {
    const modos = await this.cargarModos();
    return CATALOGO_NORMATIVO.map((r) => ({
      id: r.id,
      nombre: r.nombre,
      descripcion: r.descripcion,
      requisitos: [...new Set([...EPP_BASE_OBRA, ...r.eppSugeridos.map((s) => s.nombreEpp)])].flatMap(
        (clave) => {
          const epp = buscarEpp(clave);
          // Lo que aún no está habilitado no se ofrece en plantillas
          if (epp && this.modoDe(epp.clave, epp.claseYolo, modos) === 'PENDIENTE') return [];
          return epp
            ? [{ nombreEpp: epp.clave, etiqueta: epp.etiqueta, esRequerido: true, esDetectableIA: this.modoDe(epp.clave, epp.claseYolo, modos) === 'AUTOMATICO' }]
            : [];
        },
      ),
    }));
  }

  async sugerirEpp(tarea: string) {
    if (!tarea?.trim()) return [];
    const modos = await this.cargarModos();
    const texto = normalizarTexto(tarea);

    const justificaciones = new Map<string, string>();
    const claves = new Set<string>(EPP_BASE_OBRA);
    for (const regla of CATALOGO_NORMATIVO) {
      if (!regla.palabrasClave.some((p) => contiene(texto, p))) continue;
      for (const s of regla.eppSugeridos) {
        claves.add(s.nombreEpp);
        justificaciones.set(s.nombreEpp, s.justificacion);
      }
    }

    return [...claves].flatMap((clave) => {
      const epp = buscarEpp(clave);
      if (!epp) return [];
      if (this.modoDe(epp.clave, epp.claseYolo, modos) === 'PENDIENTE') return [];
      return [
        {
          nombreEpp: epp.clave,
          etiqueta: epp.etiqueta,
          esRequerido: true,
          esDetectableIA: this.modoDe(epp.clave, epp.claseYolo, modos) === 'AUTOMATICO',
          origen: EPP_BASE_OBRA.includes(clave) ? 'base' : 'actividad',
          justificacion: justificaciones.get(clave) ?? null,
        },
      ];
    });
  }
  private async prepararRequisitos(requisitos: { nombreEpp: string; esRequerido?: boolean }[] = []) {
    const modos = await this.cargarModos();
    const porClave = new Map<
      string,
      { nombreEpp: string; esRequerido: boolean; esDetectableIA: boolean }
    >();
    for (const r of requisitos) {
      const nombre = String(r.nombreEpp ?? '');
      const epp = buscarEpp(nombre);
      // Se acepta un EPP del código o uno agregado en el catálogo de la base de datos
      const clave = epp?.clave ?? (modos.has(nombre) ? nombre : null);
      if (!clave) throw new BadRequestException(`EPP no reconocido: "${r.nombreEpp}"`);

      const modo = this.modoDe(clave, epp?.claseYolo, modos);
      if (modo === 'PENDIENTE') {
        throw new BadRequestException(
          `"${modos.get(clave)?.etiqueta ?? clave}" aún no está habilitado para actividades`,
        );
      }
      porClave.set(clave, {
        nombreEpp: clave,
        esRequerido: r.esRequerido !== false,
        esDetectableIA: modo === 'AUTOMATICO', // lo decide el catálogo
      });
    }
    return [...porClave.values()];
  }
}