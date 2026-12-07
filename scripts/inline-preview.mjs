import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

// O Chrome bloqueia módulos externos em file://. O preview é publicado como
// um HTML único para os screenshots e para inspeção manual sem servidor.
const here = dirname(fileURLToPath(import.meta.url))
const dist = join(here, "..", "preview", "dist")
const index = join(dist, "index.html")
let html = readFileSync(index, "utf8")

html = html.replace(/<link[^>]*rel="stylesheet"[^>]*>/gi, (tag) => {
  const href = /href="([^"]+)"/i.exec(tag)?.[1]
  if (!href) return tag
  const css = readFileSync(join(dist, href), "utf8")
  return `<style>${css.replace(/<\/style/gi, "<\\/style")}</style>`
})

html = html.replace(/<script[^>]*src="([^"]+)"[^>]*><\/script>/gi, (_tag, src) => {
  const js = readFileSync(join(dist, src), "utf8").replace(/<\/script/gi, "<\\/script")
  return `<script type="module">${js}</script>`
})

writeFileSync(index, html)
console.log(`inlined ${index}`)
