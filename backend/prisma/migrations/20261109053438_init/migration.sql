-- CreateEnum
CREATE TYPE "EstadoCamara" AS ENUM ('CONECTADA', 'DESCONECTADA', 'DESCONOCIDA');

-- CreateEnum
CREATE TYPE "EstadoDetector" AS ENUM ('DISPONIBLE', 'NO_DISPONIBLE', 'DESCONOCIDO');

-- AlterTable
ALTER TABLE "puntos_control" ADD COLUMN     "actividadId" INTEGER,
ADD COLUMN     "activo" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "estadoCamara" "EstadoCamara" NOT NULL DEFAULT 'DESCONOCIDA',
ADD COLUMN     "estadoDetector" "EstadoDetector" NOT NULL DEFAULT 'DESCONOCIDO',
ADD COLUMN     "latitud" DOUBLE PRECISION,
ADD COLUMN     "longitud" DOUBLE PRECISION,
ADD COLUMN     "ubicacion" TEXT,
ADD COLUMN     "ultimoLatido" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "fotoUrl" TEXT;

-- CreateTable
CREATE TABLE "actividades" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "puntoControlId" INTEGER,
    "trabajadorId" INTEGER,

    CONSTRAINT "actividades_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requisitos_epp" (
    "id" SERIAL NOT NULL,
    "actividadId" INTEGER NOT NULL,
    "nombreEpp" TEXT NOT NULL,
    "esRequerido" BOOLEAN NOT NULL DEFAULT true,
    "esDetectableIA" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "requisitos_epp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "actividades_nombre_key" ON "actividades"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "requisitos_epp_actividadId_nombreEpp_key" ON "requisitos_epp"("actividadId", "nombreEpp");

-- AddForeignKey
ALTER TABLE "puntos_control" ADD CONSTRAINT "puntos_control_actividadId_fkey" FOREIGN KEY ("actividadId") REFERENCES "actividades"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requisitos_epp" ADD CONSTRAINT "requisitos_epp_actividadId_fkey" FOREIGN KEY ("actividadId") REFERENCES "actividades"("id") ON DELETE CASCADE ON UPDATE CASCADE;
