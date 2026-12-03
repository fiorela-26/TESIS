-- CreateTable
CREATE TABLE "cambios_actividad_punto" (
    "id" SERIAL NOT NULL,
    "puntoControlId" INTEGER NOT NULL,
    "actividadAnteriorId" INTEGER,
    "actividadAnteriorNombre" TEXT,
    "actividadNuevaId" INTEGER,
    "actividadNuevaNombre" TEXT,
    "usuarioId" INTEGER,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cambios_actividad_punto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cambios_actividad_punto_puntoControlId_fecha_idx" ON "cambios_actividad_punto"("puntoControlId", "fecha");
