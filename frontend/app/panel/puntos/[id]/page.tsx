"use client"

import { useEffect, useState } from "react"
import { useRouter, usePathname } from "next/navigation"
import { api, apiPut, type PuntoControl } from "@/lib/api"
import ProtectedRoute from "@/components/ProtectedRoute"

export default function DetallePunto() {
  const router = useRouter()
  const pathname = usePathname() // e.g. /panel/puntos/12
  const id = pathname.split("/").pop()!
  const [punto, setPunto] = useState<PuntoControl | null>(null)
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    api<PuntoControl>(`/puntos-control/${id}`)
      .then(setPunto)
      .catch(console.error)
      .finally(() => setCargando(false))
  }, [id])

  const handleSave = async () => {
    if (!punto) return
    setGuardando(true)
    await apiPut<PuntoControl>(`/puntos-control/${id}`, punto)
    setGuardando(false)
    router.replace("/panel/puntos")
  }

  const handleDelete = async () => {
    if (!confirm("¿Eliminar este punto?")) return
    await api<PuntoControl>(`/puntos-control/${id}`, { method: "DELETE" })
    router.replace("/panel/puntos")
  }

  if (cargando) return <ProtectedRoute><p>Cargando…</p></ProtectedRoute>

  return (
    <ProtectedRoute>
      <div className="max-w-xl mx-auto p-6">
        <h1 className="text-2xl font-bold mb-4">Editar punto #{id}</h1>
        <div className="space-y-4">
          <div>
            <label className="block font-medium">Nombre</label>
            <input
              className="input"
              value={punto?.nombre ?? ""}
              onChange={e =>
                setPunto(p => p && { ...p, nombre: e.target.value })
              }
            />
          </div>
          <div>
            <label className="block font-medium">Ubicación</label>
            <input
              className="input"
              value={punto?.ubicacion ?? ""}
              onChange={e =>
                setPunto(p => p && { ...p, ubicacion: e.target.value })
              }
            />
          </div>
          <div className="flex space-x-4">
            <button
              onClick={handleSave}
              disabled={guardando}
              className="btn-primary"
            >
              {guardando ? "Guardando…" : "Guardar cambios"}
            </button>
            <button onClick={handleDelete} className="btn-danger">
              Eliminar
            </button>
          </div>
        </div>
      </div>
    </ProtectedRoute>
  )
}
