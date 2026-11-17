"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { type PuntoControl } from "@/lib/types";
import ProtectedRoute from "@/components/ProtectedRoute";
import CrudTable, { Column } from "@/components/CrudTable";

export default function ListaPuntos() {
  const [puntos, setPuntos] = useState<PuntoControl[]>([]);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    api<PuntoControl[]>("/puntos-control")
      .then(setPuntos)
      .catch(console.error)
      .finally(() => setCargando(false));
  }, []);

  const columnas: Column<PuntoControl>[] = [
    { header: "ID", accessor: "id", width: "5%" },
    { header: "Nombre", accessor: "nombre" },
    { header: "Ubicación", accessor: "ubicacion" },
    {
      header: "Estado",
      accessor: (p) => (p.ultimoLatido ? "En línea" : "Desconectado"),
    },
  ];

  const handleDelete = async (p: PuntoControl) => {
    if (!confirm(`¿Eliminar el punto "${p.nombre}"?`)) return;
    await api<PuntoControl>(`/puntos-control/${p.id}`, { method: "DELETE" });
    setPuntos((prev) => prev.filter((x) => x.id !== p.id));
  };

  return (
    <ProtectedRoute>
      <div className="p-6">
        <h1 className="text-2xl font-bold mb-4">Puntos de control</h1>
        <Link href="/panel/puntos/create" className="btn-primary mb-4 inline-block">
          + Crear nuevo punto
        </Link>
        {cargando ? (
          <p>Cargando…</p>
        ) : (
          <CrudTable
            data={puntos}
            columns={columnas}
            onEdit={(p) => (window.location.href = `/panel/puntos/${p.id}`)}
            onDelete={handleDelete}
          />
        )}
      </div>
    </ProtectedRoute>
  );
}
