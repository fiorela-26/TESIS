-- CreateEnum
CREATE TYPE "ModoEpp" AS ENUM ('AUTOMATICO', 'MANUAL', 'PENDIENTE');

-- CreateEnum
CREATE TYPE "EstadoReporte" AS ENUM ('ABIERTO', 'EN_REVISION', 'CERRADO');

-- AlterTable
ALTER TABLE "obras" ADD COLUMN     "latitud" DOUBLE PRECISION,
ADD COLUMN     "longitud" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "papeletas" ADD COLUMN     "actividadId" INTEGER,
ADD COLUMN     "asignadaPorId" INTEGER,
ADD COLUMN     "latitud" DOUBLE PRECISION,
ADD COLUMN     "longitud" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "reportes_condicion" (
    "id" SERIAL NOT NULL,
    "obraId" INTEGER NOT NULL,
    "reportanteId" INTEGER NOT NULL,
    "descripcion" TEXT NOT NULL,
    "lugar" TEXT,
    "latitud" DOUBLE PRECISION,
    "longitud" DOUBLE PRECISION,
    "fotoUrl" TEXT,
    "estado" "EstadoReporte" NOT NULL DEFAULT 'ABIERTO',
    "comentarioRespuesta" TEXT,
    "atendidoPorId" INTEGER,
    "atendidoEn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reportes_condicion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "charlas" (
    "id" SERIAL NOT NULL,
    "obraId" INTEGER NOT NULL,
    "tema" TEXT NOT NULL,
    "contenido" TEXT NOT NULL,
    "creadaPorId" INTEGER NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "charlas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "confirmaciones_charla" (
    "id" SERIAL NOT NULL,
    "charlaId" INTEGER NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "confirmadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "confirmaciones_charla_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalogo_epp" (
    "id" SERIAL NOT NULL,
    "nombreEpp" TEXT NOT NULL,
    "etiqueta" TEXT NOT NULL,
    "modo" "ModoEpp" NOT NULL DEFAULT 'PENDIENTE',
    "claseYolo" TEXT,
    "orden" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "catalogo_epp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reportes_condicion_obraId_estado_idx" ON "reportes_condicion"("obraId", "estado");

-- CreateIndex
CREATE INDEX "reportes_condicion_reportanteId_idx" ON "reportes_condicion"("reportanteId");

-- CreateIndex
CREATE INDEX "charlas_obraId_fecha_idx" ON "charlas"("obraId", "fecha");

-- CreateIndex
CREATE UNIQUE INDEX "confirmaciones_charla_charlaId_usuarioId_key" ON "confirmaciones_charla"("charlaId", "usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "catalogo_epp_nombreEpp_key" ON "catalogo_epp"("nombreEpp");

-- CreateIndex
CREATE INDEX "papeletas_actividadId_idx" ON "papeletas"("actividadId");

-- AddForeignKey
ALTER TABLE "papeletas" ADD CONSTRAINT "papeletas_actividadId_fkey" FOREIGN KEY ("actividadId") REFERENCES "actividades"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "papeletas" ADD CONSTRAINT "papeletas_asignadaPorId_fkey" FOREIGN KEY ("asignadaPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reportes_condicion" ADD CONSTRAINT "reportes_condicion_obraId_fkey" FOREIGN KEY ("obraId") REFERENCES "obras"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reportes_condicion" ADD CONSTRAINT "reportes_condicion_reportanteId_fkey" FOREIGN KEY ("reportanteId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reportes_condicion" ADD CONSTRAINT "reportes_condicion_atendidoPorId_fkey" FOREIGN KEY ("atendidoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charlas" ADD CONSTRAINT "charlas_obraId_fkey" FOREIGN KEY ("obraId") REFERENCES "obras"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charlas" ADD CONSTRAINT "charlas_creadaPorId_fkey" FOREIGN KEY ("creadaPorId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "confirmaciones_charla" ADD CONSTRAINT "confirmaciones_charla_charlaId_fkey" FOREIGN KEY ("charlaId") REFERENCES "charlas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "confirmaciones_charla" ADD CONSTRAINT "confirmaciones_charla_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
