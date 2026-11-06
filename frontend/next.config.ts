import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    "localhost",
    // Permitir cualquier IP que empiece con 10.
    "10.*.*.*",
    // Permitir cualquier IP que empiece con 192.168.
    "192.168.*.*",
    // Next.js no soporta comodines en el segundo octeto, así que enumeramos las redes 172.16 a 172.31
    ...Array.from({ length: 16 }, (_, i) => `172.${16 + i}.*.*`),
  ],
};

export default nextConfig;