import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// O front fala com o Django pela mesma origem: /api e /media passam por proxy
// (no compose, o alvo é o serviço "web"). O Host original é mantido para o
// Django aceitar o cookie de sessão e a checagem de origem do CSRF.
const target = process.env.API_PROXY_TARGET || "http://localhost:8100";
const proxy = {
  "/api": { target, changeOrigin: false },
  "/media": { target, changeOrigin: false },
};
const allowedHosts = (process.env.FRONTEND_ALLOWED_HOSTS || "localhost,127.0.0.1")
  .split(",")
  .map((h) => h.trim())
  .filter(Boolean);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  server: {
    port: 5173,
    proxy,
    allowedHosts,
    // Docker Desktop no Windows não propaga eventos de arquivo: usa polling (como no HUB).
    watch: process.env.CHOKIDAR_USEPOLLING ? { usePolling: true, interval: 1000 } : undefined,
  },
  preview: { port: 5173, proxy, allowedHosts },
  test: { environment: "jsdom", testTimeout: 20_000 }, // os testes de i18n leem muitos arquivos e passam de 5 s em máquina carregada
});
