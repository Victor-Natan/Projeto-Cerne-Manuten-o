import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/chamados",
    name: "Sistema de chamados",
    short_name: "Chamados",
    description: "Chamados de limpeza e manutenção",
    start_url: "/chamados",
    scope: "/",
    display: "standalone",
    background_color: "#f4f4f5",
    theme_color: "#1d4ed8",
    icons: [
      {
        src: "/app-icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/app-icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/app-icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
