import { existsSync, mkdirSync, rmSync, symlinkSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

// O resolvedor de plugins locais do SDK resolve `name/subpath` pelo pacote.
// Sem a auto-referência, `features.rpc` e `features.gui` ficam falsos.
// Este link mantém `codemode-panel/rpc` e `codemode-panel/gui-experimental`
// resolvíveis a partir do próprio diretório do plugin.
const here = dirname(fileURLToPath(import.meta.url))
const link = join(here, "..", "node_modules", "codemode-panel")

mkdirSync(dirname(link), { recursive: true })
if (existsSync(link)) rmSync(link, { recursive: true, force: true })
symlinkSync("..", link, "dir")
console.log(`linked ${link} -> ..`)
