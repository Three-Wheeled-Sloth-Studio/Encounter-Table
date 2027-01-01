import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: process.env.ENCOUNTER_TABLE_BASE_PATH || "./",
  plugins: [react()],
  server: {
    port: 5178,
    strictPort: true,
  },
});
