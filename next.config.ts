import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    authInterrupts: true,
  },
  serverExternalPackages: ["@react-pdf/renderer"],
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
  // El logo se lee con fs al generar los PDF: hay que incluirlo en las funciones de Vercel.
  outputFileTracingIncludes: {
    "/facturas/[id]/pdf": ["./public/logo-cleanerfumi.png"],
    "/cotizaciones/[id]/pdf": ["./public/logo-cleanerfumi.png"],
    "/reportes/contratos/pdf": ["./public/logo-cleanerfumi.png"],
    "/reportes/[id]/pdf":["./public/logo-cleanerfumi.png"],
    "/operaciones/pdf": ["./public/logo-cleanerfumi.png"],
    "/servicios/[id]/certificado": [
      "./public/logo-cleanerfumi.png",
      "./public/sello-cleanerfumi.png",
      "./public/firma-prestador.png",
    ],
  },
};

export default nextConfig;
