import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UsuarioAuth } from '../usuarios/usuarios.service';

const UMBRAL_LATIDO_MS = 35000; // igual que puntos-control: 35 s sin latido = desconectada
const OFFSET_LIMA_MS = 5 * 60 * 60 * 1000; // Lima = UTC-5, sin horario de verano

// Medianoche de hoy en Lima, expresada como instante UTC
function inicioDiaLima(): Date {
  const lima = new Date(Date.now() - OFFSET_LIMA_MS);
  return new Date(
    Date.UTC(lima.getUTCFullYear(), lima.getUTCMonth(), lima.getUTCDate()) +
      OFFSET_LIMA_MS,
  );
}

type Semaforo = 'VERDE' | 'AMBAR' | 'ROJO';

@Injectable()
export class ResumenService {
  constructor(private prisma: PrismaService) {}

  async obtener(actor: UsuarioAuth) {
    const ahora = new Date();
    const inicio = inicioDiaLima();

    const obras = await this.prisma.obra.findMany({
      where: actor.rol === 'SUPERVISOR' ? { id: actor.obraId ?? -1 } : {},
      select: {
        id: true,
        nombre: true,
        direccion: true,
        latitud: true,
        longitud: true,
        activa: true,
      },
      orderBy: { id: 'asc' },
    });
    const ids = obras.map((o) => o.id);

    const [
      puntos,
      eventosHoy,
      pendientes,
      papeletas,
      reportes,
      charlasHoy,
      trabajadores,
      ultInfracciones,
      ultPapeletas,
      ultReportes,
    ] = await Promise.all([
      this.prisma.puntoControl.findMany({
        where: { obraId: { in: ids } },
        select: { id: true, obraId: true, activo: true, ultimoLatido: true },
      }),
      this.prisma.eventoEpp.findMany({
        where: {
          puntoControl: { obraId: { in: ids } },
          fechaHora: { gte: inicio },
        },
        select: { puntoControlId: true, resultado: true },
      }),
      this.prisma.eventoEpp.findMany({
        where: {
          resultado: 'INFRACCION',
          estado: 'PENDIENTE',
          puntoControl: { obraId: { in: ids } },
        },
        select: { puntoControlId: true },
      }),
      this.prisma.papeleta.findMany({
        where: {
          trabajador: { obraId: { in: ids } },
          OR: [{ estado: 'PENDIENTE' }, { estado: 'EN_CAMPO' }],
        },
        select: {
          estado: true,
          horaEstimadaRetorno: true,
          trabajador: { select: { obraId: true } },
        },
      }),
      this.prisma.reporteCondicion.findMany({
        where: { obraId: { in: ids }, estado: { not: 'CERRADO' } },
        select: { obraId: true },
      }),
      this.prisma.charla.findMany({
        where: { obraId: { in: ids }, fecha: { gte: inicio } },
        orderBy: { fecha: 'desc' },
        select: { obraId: true, confirmaciones: { select: { id: true } } },
      }),
      this.prisma.usuario.findMany({
        where: { rol: 'TRABAJADOR', activo: true, obraId: { in: ids } },
        select: { obraId: true },
      }),
      this.prisma.eventoEpp.findMany({
        where: { resultado: 'INFRACCION', puntoControl: { obraId: { in: ids } } },
        orderBy: { fechaHora: 'desc' },
        take: 8,
        select: {
          id: true,
          fechaHora: true,
          eppFaltantes: true,
          puntoControl: {
            select: { nombre: true, obra: { select: { nombre: true } } },
          },
        },
      }),
      this.prisma.papeleta.findMany({
        where: { trabajador: { obraId: { in: ids } } },
        orderBy: { fechaSolicitud: 'desc' },
        take: 6,
        select: {
          id: true,
          tarea: true,
          estado: true,
          fechaSolicitud: true,
          trabajador: {
            select: { nombre: true, obra: { select: { nombre: true } } },
          },
        },
      }),
      this.prisma.reporteCondicion.findMany({
        where: { obraId: { in: ids } },
        orderBy: { createdAt: 'desc' },
        take: 6,
        select: {
          id: true,
          descripcion: true,
          createdAt: true,
          obra: { select: { nombre: true } },
        },
      }),
    ]);

    const puntoObra = new Map<number, number>(puntos.map((p) => [p.id, p.obraId]));

    const resumenObras = obras.map((obra) => {
      const susPuntos = puntos.filter((p) => p.obraId === obra.id && p.activo);
      const enLinea = susPuntos.filter(
        (p) =>
          p.ultimoLatido &&
          ahora.getTime() - new Date(p.ultimoLatido).getTime() < UMBRAL_LATIDO_MS,
      ).length;

      const deEstaObra = (puntoId: number) => puntoObra.get(puntoId) === obra.id;
      const hoy = eventosHoy.filter((e) => deEstaObra(e.puntoControlId));
      const infraccionesPendientes = pendientes.filter((e) =>
        deEstaObra(e.puntoControlId),
      ).length;

      const susPapeletas = papeletas.filter((p) => p.trabajador.obraId === obra.id);
      const enCampo = susPapeletas.filter((p) => p.estado === 'EN_CAMPO');
      const retrasadas = enCampo.filter(
        (p) => new Date(p.horaEstimadaRetorno).getTime() < ahora.getTime(),
      ).length;

      const reportesAbiertos = reportes.filter((r) => r.obraId === obra.id).length;
      const charla = charlasHoy.find((c) => c.obraId === obra.id);
      const totalTrabajadores = trabajadores.filter((t) => t.obraId === obra.id).length;

      const camaras = { total: susPuntos.length, enLinea };
      let semaforo: Semaforo = 'VERDE';
      if (
        infraccionesPendientes > 0 ||
        reportesAbiertos > 0 ||
        retrasadas > 0 ||
        enLinea < camaras.total
      ) {
        semaforo = 'AMBAR';
      }
      if (infraccionesPendientes >= 3 || (camaras.total > 0 && enLinea === 0)) {
        semaforo = 'ROJO';
      }

      return {
        id: obra.id,
        nombre: obra.nombre,
        direccion: obra.direccion,
        latitud: obra.latitud,
        longitud: obra.longitud,
        activa: obra.activa,
        semaforo,
        camaras,
        hoy: {
          conformes: hoy.filter((e) => e.resultado === 'CONFORME').length,
          infracciones: hoy.filter((e) => e.resultado === 'INFRACCION').length,
        },
        infraccionesPendientes,
        personalEnCampo: enCampo.length,
        papeletasPendientes: susPapeletas.filter((p) => p.estado === 'PENDIENTE').length,
        retrasadas,
        reportesAbiertos,
        charlaHoy: charla
          ? { existe: true, confirmadas: charla.confirmaciones.length, total: totalTrabajadores }
          : { existe: false, confirmadas: 0, total: totalTrabajadores },
      };
    });

    const suma = (f: (o: (typeof resumenObras)[number]) => number) =>
      resumenObras.reduce((acc, o) => acc + f(o), 0);

    const actividad = [
      ...ultInfracciones.map((e) => ({
        tipo: 'INFRACCION' as const,
        texto: `Falta ${e.eppFaltantes.join(', ') || 'EPP'} en ${e.puntoControl.nombre}`,
        obra: e.puntoControl.obra.nombre,
        fecha: e.fechaHora,
      })),
      ...ultPapeletas.map((p) => ({
        tipo: 'PAPELETA' as const,
        texto: `${p.trabajador.nombre}: ${p.tarea} (${p.estado.replace('_', ' ').toLowerCase()})`,
        obra: p.trabajador.obra?.nombre ?? '',
        fecha: p.fechaSolicitud,
      })),
      ...ultReportes.map((r) => ({
        tipo: 'REPORTE' as const,
        texto: `Condición reportada: ${r.descripcion.slice(0, 80)}`,
        obra: r.obra.nombre,
        fecha: r.createdAt,
      })),
    ]
      .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())
      .slice(0, 12);

    return {
      generadoEn: ahora,
      totales: {
        obras: resumenObras.length,
        camaras: suma((o) => o.camaras.total),
        camarasEnLinea: suma((o) => o.camaras.enLinea),
        conformesHoy: suma((o) => o.hoy.conformes),
        infraccionesHoy: suma((o) => o.hoy.infracciones),
        infraccionesPendientes: suma((o) => o.infraccionesPendientes),
        personalEnCampo: suma((o) => o.personalEnCampo),
        papeletasPendientes: suma((o) => o.papeletasPendientes),
        reportesAbiertos: suma((o) => o.reportesAbiertos),
      },
      obras: resumenObras,
      actividad,
    };
  }
}
