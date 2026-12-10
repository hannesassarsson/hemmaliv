import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [react(), tailwindcss(), tsconfigPaths()],
  // Två sidor i samma projekt: Hemma (/) och Tågluffen (/resa). De delar inloggning och databas.
  build: { rollupOptions: { input: { main: "index.html", resa: "resa.html" } } },
});
