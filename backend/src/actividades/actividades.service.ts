import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CATALOGO_NORMATIVO, CATALOGO_EPP, EPP_BASE_OBRA, buscarEpp } from './normas-epp';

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

  catalogo() {
    return CATALOGO_EPP.map((e) => ({
      nombreEpp: e.clave,
      etiqueta: e.etiqueta,
      esDetectableIA: !!e.claseYolo,
      esBase: EPP_BASE_OBRA.includes(e.clave),
    }));
  }

  listar() {
    return this.prisma.actividad.findMany({
      include: { requisitos: true, _count: { select: { puntosControl: true } } },
      orderBy: { nombre: 'asc' },
    });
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
    return actividad;
  }

  async crear(data: {
    nombre: string;
    descripcion?: string;
    requisitos?: { nombreEpp: string; esRequerido?: boolean }[];
  }) {
    const nombre = data.nombre?.trim();
    if (!nombre) throw new BadRequestException('El nombre es obligatorio');
    const requisitos = this.prepararRequisitos(data.requisitos);
    try {
      return await this.prisma.actividad.create({
        data: {
          nombre,
          descripcion: data.descripcion?.trim() || null,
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
    if (data.trabajadorId !== undefined) cambios.trabajadorId = data.trabajadorId;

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
    const lista = this.prepararRequisitos(requisitos);
    await this.prisma.$transaction([
      this.prisma.requisitoEPP.deleteMany({ where: { actividadId } }),
      this.prisma.requisitoEPP.createMany({
        data: lista.map((r) => ({ actividadId, ...r })),
      }),
    ]);
    return this.obtener(actividadId);
  }
  plantillas() {
    return CATALOGO_NORMATIVO.map((r) => ({
      id: r.id,
      nombre: r.nombre,
      descripcion: r.descripcion,
      requisitos: [...new Set([...EPP_BASE_OBRA, ...r.eppSugeridos.map((s) => s.nombreEpp)])].flatMap(
        (clave) => {
          const epp = buscarEpp(clave);
          return epp
            ? [{ nombreEpp: epp.clave, etiqueta: epp.etiqueta, esRequerido: true, esDetectableIA: !!epp.claseYolo }]
            : [];
        },
      ),
    }));
  }

  sugerirEpp(tarea: string) {
    if (!tarea?.trim()) return [];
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
      return [
        {
          nombreEpp: epp.clave,
          etiqueta: epp.etiqueta,
          esRequerido: true,
          esDetectableIA: !!epp.claseYolo,
          origen: EPP_BASE_OBRA.includes(clave) ? 'base' : 'actividad',
          justificacion: justificaciones.get(clave) ?? null,
        },
      ];
    });
  }
  private prepararRequisitos(requisitos: { nombreEpp: string; esRequerido?: boolean }[] = []) {
    const porClave = new Map<
      string,
      { nombreEpp: string; esRequerido: boolean; esDetectableIA: boolean }
    >();
    for (const r of requisitos) {
      const epp = buscarEpp(String(r.nombreEpp ?? ''));
      if (!epp) throw new BadRequestException(`EPP no reconocido: "${r.nombreEpp}"`);
      porClave.set(epp.clave, {
        nombreEpp: epp.clave,
        esRequerido: r.esRequerido !== false,
        esDetectableIA: !!epp.claseYolo, // lo decide el servidor
      });
    }
    return [...porClave.values()];
  }
}