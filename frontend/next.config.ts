import type { NextConfig } from "next";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://127.0.0.1:3000";
const DETECTOR_URL = process.env.DETECTOR_URL ?? "http://127.0.0.1:8001";

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    "localhost",
    "10.*.*.*",
    "192.168.*.*",
    ...Array.from({ length: 16 }, (_, i) => `172.${16 + i}.*.*`),
    // Túneles HTTPS para probar la app instalada en el celular
    "*.trycloudflare.com",
    "*.ngrok-free.app",
    "*.ngrok-free.dev",
  ],

  // El video del detector es un stream continuo (MJPEG): con compresión se queda esperando
  compress: false,

  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${BACKEND_URL}/:path*` },
      { source: "/detector/:path*", destination: `${DETECTOR_URL}/:path*` },
      // Fotos de evidencia: el backend guarda solo la ruta (/uploads/...) y se sirven por el mismo origen
      { source: "/uploads/:path*", destination: `${BACKEND_URL}/uploads/:path*` },
    ];
  },

  outputFileTracingRoot: __dirname,
};

export default nextConfig;