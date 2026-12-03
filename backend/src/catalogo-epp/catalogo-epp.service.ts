import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ModoEpp } from '../generated/prisma/client'; // 👈 Importamos el Enum generado por Prisma

export const CATALOGO_INICIAL = [
  { nombreEpp: 'casco', etiqueta: 'Casco', modo: 'AUTOMATICO', claseYolo: 'NO-Hardhat', orden: 1 },
  { nombreEpp: 'chaleco', etiqueta: 'Chaleco reflectivo', modo: 'AUTOMATICO', claseYolo: 'NO-Safety Vest', orden: 2 },
  { nombreEpp: 'lentes', etiqueta: 'Lentes de seguridad', modo: 'MANUAL', claseYolo: null, orden: 3 },
  { nombreEpp: 'guantes', etiqueta: 'Guantes', modo: 'MANUAL', claseYolo: null, orden: 4 },
  { nombreEpp: 'botas', etiqueta: 'Botas de seguridad', modo: 'MANUAL', claseYolo: null, orden: 5 },
  { nombreEpp: 'arnes', etiqueta: 'Arnés de seguridad', modo: 'MANUAL', claseYolo: null, orden: 6 },
  { nombreEpp: 'respirador', etiqueta: 'Respirador', modo: 'MANUAL', claseYolo: null, orden: 7 },
  { nombreEpp: 'careta', etiqueta: 'Careta facial', modo: 'MANUAL', claseYolo: null, orden: 8 },
  { nombreEpp: 'proteccion_auditiva', etiqueta: 'Protección auditiva', modo: 'MANUAL', claseYolo: null, orden: 9 },
] as const;

@Injectable()
export class CatalogoEppService {
  constructor(private readonly prisma: PrismaService) {}

  async listar() {
    return this.prisma.catalogoEpp.findMany({
      orderBy: { orden: 'asc' },
    });
  }

  async crear(data: { 
    nombreEpp: string; 
    etiqueta: string; 
    modo?: string; 
    claseYolo?: string; 
    orden?: number 
  }) {
    return this.prisma.catalogoEpp.create({
      data: {
        nombreEpp: data.nombreEpp,
        etiqueta: data.etiqueta,
        // 👇 Casteamos el string al Enum de Prisma
        modo: (data.modo as ModoEpp) ?? ModoEpp.MANUAL, 
        claseYolo: data.claseYolo ?? null,
        orden: data.orden ?? 99,
      },
    });
  }

  async actualizar(
    id: number, 
    data: { 
      etiqueta?: string; 
      modo?: string; 
      claseYolo?: string | null; 
      orden?: number 
    }
  ) {
    try {
      // 👇 Separamos el modo del resto de la data para castearlo
      const { modo, ...restoData } = data;
      
      const updateData: any = { ...restoData };
      if (modo) {
        updateData.modo = modo as ModoEpp;
      }

      return await this.prisma.catalogoEpp.update({
        where: { id },
        data: updateData,
      });
    } catch (error) {
      throw new NotFoundException(`El EPP con ID ${id} no existe`);
    }
  }
}

export async function sembrarCatalogoEpp(prisma: any) {
  for (const e of CATALOGO_INICIAL) {
    await prisma.catalogoEpp.upsert({ 
      where: { nombreEpp: e.nombreEpp }, 
      update: {}, 
      create: { ...e } 
    });
  }
}