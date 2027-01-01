import { existsSync, mkdirSync, rmSync, symlinkSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

// The SDK local plugin resolver resolves `name/subpath` through the package.
// Without the self-reference, `features.rpc` and `features.gui` are false.
// This link keeps `codemode-panel/rpc` and `codemode-panel/gui-experimental`
// resolvable from the plugin own directory.
const here = dirname(fileURLToPath(import.meta.url))
const link = join(here, "..", "node_modules", "codemode-panel")

mkdirSync(dirname(link), { recursive: true })
if (existsSync(link)) rmSync(link, { recursive: true, force: true })
symlinkSync("..", link, "dir")
console.log(`linked ${link} -> ..`)
