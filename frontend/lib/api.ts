export const API_URL = "/api";
const CLAVE = "systemsafety.sesion";

export type Rol = "SUPERADMIN" | "SUPERVISOR" | "TRABAJADOR";

export interface Sesion {
  accessToken: string;
  usuario: {
    id: number;
    nombre: string;
    email: string;
    rol: Rol;
    obraId: number | null;
  };
}

// ----------------------------------------------------------------------
// Sesión
// ----------------------------------------------------------------------
export function guardarSesion(sesion: Sesion) {
  localStorage.setItem(CLAVE, JSON.stringify(sesion));
}

export function leerSesion(): Sesion | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(CLAVE);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Sesion;
  } catch {
    return null;
  }
}

export function cerrarSesion() {
  localStorage.removeItem(CLAVE);
  // Borra también la cookie que lee el middleware
  if (typeof document !== "undefined") {
    document.cookie = "accessToken=; path=/; max-age=0; SameSite=Lax";
  }
}

export function rutaInicial(rol: Rol) {
  return rol === "TRABAJADOR" ? "/panel/mi-dia" : "/panel";
}

function decodificarToken(token: string) {
  const payload = token.split(".")[1];
  const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
  return JSON.parse(json);
}

// ----------------------------------------------------------------------
// Login
// ----------------------------------------------------------------------
export async function iniciarSesion(
  email: string,
  password: string,
): Promise<Sesion> {
  try {
    const res = await fetch(`${API_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    if (!res.ok) {
      const error = await res.json().catch(() => null);
      throw new Error(error?.message ?? "Credenciales inválidas");
    }

    const data = (await res.json()) as {
      accessToken: string;
      usuario?: Sesion["usuario"];
    };

    const datos = decodificarToken(data.accessToken);
    const sesion: Sesion = {
      accessToken: data.accessToken,
      usuario: data.usuario ?? {
        id: datos.sub,
        nombre: "",
        email,
        rol: datos.rol,
        obraId: datos.obraId ?? null,
      },
    };

    guardarSesion(sesion);
    // Guardar el token en una cookie para que el middleware pueda leerlo
    document.cookie = `accessToken=${sesion.accessToken}; path=/; SameSite=Lax`;
    return sesion;
  } catch (error) {
    if (error instanceof TypeError && error.message === "Failed to fetch") {
      throw new Error(
        "No se pudo conectar con el servidor. Verifica que el backend esté corriendo.",
      );
    }
    throw error;
  }
}

// ----------------------------------------------------------------------
// Cliente HTTP genérico
// ----------------------------------------------------------------------
type Opciones = Omit<RequestInit, "headers"> & {
  headers?: Record<string, string>;
};

export async function api<T>(ruta: string, opciones: Opciones = {}): Promise<T> {
  const sesion = leerSesion();

  let res: Response;
  try {
    res = await fetch(`${API_URL}${ruta}`, {
      ...opciones,
      headers: {
        "Content-Type": "application/json",
        ...(sesion ? { Authorization: `Bearer ${sesion.accessToken}` } : {}),
        ...opciones.headers,
      },
    });
  } catch {
    throw new Error(
      "No se pudo conectar con el servidor. Verifica que el backend esté corriendo.",
    );
  }

  if (res.status === 401) {
    cerrarSesion();
    if (typeof window !== "undefined") window.location.href = "/login";
    throw new Error("Sesión expirada");
  }

  if (!res.ok) {
    const error = await res.json().catch(() => null);
    throw new Error(error?.message ?? `Error ${res.status}`);
  }

  return res.json() as Promise<T>;
}

// ----------------------------------------------------------------------
// Métodos auxiliares
// ----------------------------------------------------------------------
export async function apiPost<T>(ruta: string, body: unknown): Promise<T> {
  return api<T>(ruta, { method: "POST", body: JSON.stringify(body) });
}

export async function apiPut<T>(ruta: string, body: unknown): Promise<T> {
  return api<T>(ruta, { method: "PUT", body: JSON.stringify(body) });
}

export async function apiDelete<T>(ruta: string): Promise<T> {
  return api<T>(ruta, { method: "DELETE" });
}

// Sube un archivo (multipart). No se fija Content-Type: el navegador agrega el boundary.
export async function apiSubir<T>(ruta: string, formData: FormData): Promise<T> {
  const sesion = leerSesion();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${ruta}`, {
      method: "POST",
      headers: sesion ? { Authorization: `Bearer ${sesion.accessToken}` } : {},
      body: formData,
    });
  } catch {
    throw new Error("No se pudo conectar con el servidor.");
  }
  if (res.status === 401) {
    cerrarSesion();
    if (typeof window !== "undefined") window.location.href = "/login";
    throw new Error("Sesión expirada");
  }
  if (!res.ok) {
    const error = await res.json().catch(() => null);
    throw new Error(error?.message ?? `Error ${res.status}`);
  }
  return res.json() as Promise<T>;
}
// ----------------------------------------------------------------------
// Tipos de dominio (compartidos entre páginas)
// ----------------------------------------------------------------------
export interface Obra {
  id: number;
  nombre: string;
}

export interface Actividad {
  id: number;
  nombre: string;
}

export interface PuntoControl {
  id: number;
  nombre: string;
  ubicacion: string | null;
  latitud?: number | null;
  longitud?: number | null;
  activo: boolean;
  obraId: number;
  obra?: Obra;
  actividadId?: number | null;
  actividad?: Actividad;
  urlCamara?: string | null;
  topicMqtt?: string | null;
  estadoCamara?: "CONECTADA" | "DESCONECTADA" | "DESCONOCIDA";
  estadoDetector?: "DISPONIBLE" | "NO_DISPONIBLE" | "DESCONOCIDO";
}

// Lo que devuelve el backend real (usa camaraUrl en lugar de urlCamara)
export interface PuntoControlAPI extends Omit<PuntoControl, "urlCamara"> {
  camaraUrl?: string | null;
}