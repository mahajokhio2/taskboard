/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    // In development, forward /api to the API so the browser sees one origin (same as Nginx in Docker).
    proxy: { "/api": "http://localhost:4000" },
  },
  test: { environment: "node" },
});
