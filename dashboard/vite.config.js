import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The dashboard talks to the suite runner API through the dev server proxy.
const apiPort = Number(process.env.SUITE_API_PORT) || 4000;
const dashboardPort = Number(process.env.DASHBOARD_PORT) || 5173;

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: dashboardPort,
    strictPort: true,
    proxy: {
      "/api": `http://127.0.0.1:${apiPort}`
    }
  }
});
