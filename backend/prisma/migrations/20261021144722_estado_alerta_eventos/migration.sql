-- CreateEnum
CREATE TYPE "EstadoAlerta" AS ENUM ('PENDIENTE', 'ATENDIDA', 'FALSO_POSITIVO');

-- AlterTable
ALTER TABLE "eventos_epp" ADD COLUMN     "atendidoEn" TIMESTAMP(3),
ADD COLUMN     "atendidoPorId" INTEGER,
ADD COLUMN     "comentario" TEXT,
ADD COLUMN     "estado" "EstadoAlerta" NOT NULL DEFAULT 'PENDIENTE';

-- CreateIndex
CREATE INDEX "eventos_epp_estado_idx" ON "eventos_epp"("estado");

-- AddForeignKey
ALTER TABLE "eventos_epp" ADD CONSTRAINT "eventos_epp_atendidoPorId_fkey" FOREIGN KEY ("atendidoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
