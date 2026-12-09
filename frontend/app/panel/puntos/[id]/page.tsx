"use client"

import { useEffect, useState } from "react"
import { useRouter, usePathname } from "next/navigation"
import { api, apiPut, type PuntoControl } from "@/lib/api"
import ProtectedRoute from "@/components/ProtectedRoute"

export default function DetallePunto() {
  const router = useRouter()
  const pathname = usePathname() // e.g. /panel/puntos/12
  const id = pathname?.split("/").pop() ?? ""

  const [punto, setPunto] = useState<PuntoControl | null>(null)
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    if (!id) return
    setCargando(true)
    setError("")
    api<PuntoControl>(`/puntos-control/${id}`)
      .then(setPunto)
      .catch((e) => {
        console.error(e)
        setError(e instanceof Error ? e.message : "No se pudo cargar el punto")
      })
      .finally(() => setCargando(false))
  }, [id])

  const handleSave = async () => {
    if (!punto) return
    setGuardando(true)
    try {
      const actualizado = await apiPut<PuntoControl>(
        `/puntos-control/${id}`,
        punto,
      )
      setPunto(actualizado)
      router.replace("/panel/puntos")
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar")
    } finally {
      setGuardando(false)
    }
  }

  const handleDelete = async () => {
    if (!confirm("¿Eliminar este punto?")) return
    try {
      await api<unknown>(`/puntos-control/${id}`, { method: "DELETE" })
      router.replace("/panel/puntos")
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo eliminar")
    }
  }

  if (cargando) {
    return (
      <ProtectedRoute>
        <p>Cargando…</p>
      </ProtectedRoute>
    )
  }

  if (error && !punto) {
    return (
      <ProtectedRoute>
        <div className="max-w-xl mx-auto p-6">
          <p className="text-red-600">{error}</p>
        </div>
      </ProtectedRoute>
    )
  }

  return (
    <ProtectedRoute>
      <div className="max-w-xl mx-auto p-6">
        <h1 className="text-2xl font-bold mb-4">Editar punto #{id}</h1>

        {error && (
          <div className="mb-4 p-3 bg-red-50 text-red-700 rounded-lg text-sm">
            {error}
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label className="block font-medium">Nombre</label>
            <input
              className="input"
              value={punto?.nombre ?? ""}
              onChange={(e) =>
                setPunto((p) => p && { ...p, nombre: e.target.value })
              }
            />
          </div>
          <div>
            <label className="block font-medium">Ubicación</label>
            <input
              className="input"
              value={punto?.ubicacion ?? ""}
              onChange={(e) =>
                setPunto((p) => p && { ...p, ubicacion: e.target.value })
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