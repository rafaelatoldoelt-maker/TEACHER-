import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const disableTagger = process.env.DISABLE_LOVABLE_TAGGER === "true";

  return {
    server: {
      host: "::",
      port: 5173,
    },
    plugins: [
      react(),
      mode === 'development' && !disableTagger && componentTagger(),
    ].filter(Boolean),
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
      dedupe: ["react", "react-dom"],
    },
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-router-dom",
        "@supabase/supabase-js",
        "lucide-react",
        "recharts",
        "@radix-ui/react-slot",
        "@radix-ui/react-dialog",
        "@radix-ui/react-dropdown-menu",
        "clsx",
        "tailwind-merge"
      ],
    },
    build: {
      sourcemap: false, // Disables sourcemaps to speed up production builds
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes("node_modules")) {
              if (id.includes("react")) return "vendor-react";
              if (id.includes("recharts") || id.includes("d3")) return "vendor-charts";
              if (id.includes("lucide-react")) return "vendor-icons";
              if (id.includes("@radix-ui")) return "vendor-radix";
              return "vendor-others";
            }
          },
        },
      },
    },
  };
});
