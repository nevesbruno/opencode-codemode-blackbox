import { defineConfig } from "vite"
import solid from "vite-plugin-solid"

export default defineConfig({
  root: "preview",
  base: "./",
  plugins: [solid()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
})
