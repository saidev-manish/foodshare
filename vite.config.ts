import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    allowedHosts: "all",
    hmr: {
      overlay: false,
    },
  },
  plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;

          if (id.includes("react") || id.includes("scheduler")) {
            return "react-vendor";
          }

          if (id.includes("react-router") || id.includes("@tanstack/react-query")) {
            return "router-query-vendor";
          }

          if (id.includes("@supabase/supabase-js") || id.includes("firebase")) {
            return "backend-vendor";
          }

          if (
            id.includes("@radix-ui") ||
            id.includes("recharts") ||
            id.includes("framer-motion") ||
            id.includes("embla-carousel-react") ||
            id.includes("react-day-picker") ||
            id.includes("vaul")
          ) {
            return "ui-vendor";
          }

          return "vendor";
        },
      },
    },
    chunkSizeWarningLimit: 500,
  },
}));
