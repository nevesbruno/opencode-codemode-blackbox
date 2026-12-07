import { writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { inspectSession } from "../src/inspect"

const sessionID = process.argv[2] ?? "ses_dbc213c2fffeV9xJocsWCCB3Ld"
const outcome = inspectSession({ sessionID, limit: 200 })
if (!outcome.ok) {
  console.error(outcome.error)
  process.exit(1)
}

const childIDs = new Map<string, string>()
outcome.value.children.forEach((child, index) => {
  childIDs.set(
    child.id,
    `ses_demo_child_${String(index + 1).padStart(2, "0")}`,
  )
})

const replacements: [RegExp, string][] = [
  [/\/home\/bruno/g, "/home/dev"],
  [new RegExp(sessionID, "g"), "ses_demo_blackbox"],
  [/teste exec: Retomar pelo handoff/g, "Auditoria do Code Mode"],
  [/assistinho/gi, "orquestrador"],
  [/passeio/gi, "rotina"],
]

function clean(value: string): string {
  let text = value
  for (const [pattern, replacement] of replacements) text = text.replace(pattern, replacement)
  for (const [id, demo] of childIDs) text = text.split(id).join(demo)
  return text
}

const fixture = structuredClone(outcome.value)
fixture.session.id = "ses_demo_blackbox"
fixture.session.title = "Auditoria do Code Mode"
fixture.session.parentID = null
fixture.runs = fixture.runs.map((run) => ({
  ...run,
  id: clean(run.id),
  label: clean(run.label),
  script: clean(run.script),
  output: clean(run.output),
  error: run.error ? clean(run.error) : null,
}))
fixture.children = fixture.children.map((child, index) => ({
  ...child,
  id: childIDs.get(child.id) ?? `ses_demo_child_${index + 1}`,
  title: clean(child.title),
  agent: clean(child.agent),
}))

const here = dirname(fileURLToPath(import.meta.url))
const target = join(here, "..", "preview", "fixture.json")
writeFileSync(target, `${JSON.stringify(fixture, null, 2)}\n`)
console.log(
  JSON.stringify({
    target,
    executable: outcome.dbPath,
    runs: fixture.runs.length,
    totals: fixture.totals,
    children: fixture.children.length,
  }),
)
