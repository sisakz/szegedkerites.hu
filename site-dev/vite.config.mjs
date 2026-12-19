import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { copyFileSync } from "node:fs";
const here = path => fileURLToPath(new URL(path, import.meta.url));
const out = here("../.wrangler/site-dev/");

export default defineConfig({
  root: here("./"),
  publicDir: false,
  plugins: [react(), {
    name: "dev-only-assets",
    writeBundle() {
      for (const name of ["_worker.js","_headers","robots.txt","../public/favicon.png"])
        copyFileSync(here(name),out+name.split("/").pop());
    },
  }],
  resolve: {
    alias: [
      {find:"react-datocms",replacement:here("./RichText.tsx")},
      {find:"@/hooks/dato",replacement:here("./content.ts")},
      {find:"./sections/Offer/Offer",replacement:here("./Offer.tsx")},
      {find:"@/components/Link",replacement:here("./Link.tsx")},
      {find:"@",replacement:here("../src")},
    ],
  },
  build: {
    outDir:out, emptyOutDir:true,
    rollupOptions:{input:[here("./index.html"),here("./katalogus/index.html")]},
  },
});
