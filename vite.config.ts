import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { powerApps } from "@microsoft/power-apps-vite/plugin"

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), powerApps()],
  build: {
    // src/data/catalog.json is imported lazily and becomes its own chunk (about 1.9 MB, 340 kB gzipped).
    // The application shell stays well below the default 500 kB limit.
    chunkSizeWarningLimit: 2500,
  },
});
