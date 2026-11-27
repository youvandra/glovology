import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Relative asset paths, so the same build runs from a host and from inside an .ehpk.
  base: "./",
  server: {
    host: true,
    proxy: { "/api": "http://localhost:8787" },
  },
});
