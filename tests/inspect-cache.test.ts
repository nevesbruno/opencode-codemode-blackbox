import { describe, expect, test } from "bun:test"
import { Database } from "bun:sqlite"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { inspectSession } from "../src/inspect"

describe("inspectSession cache", () => {
  test("invalida cache quando o marcador do banco muda dentro do TTL", () => {
    const dir = mkdtempSync(join(tmpdir(), "bb-inspect-cache-"))
    const dbPath = join(dir, "t.db")
    const db = new Database(dbPath)
    try {
      db.exec(`
        CREATE TABLE session_v2 (id TEXT PRIMARY KEY, title TEXT, agent TEXT, parent_id TEXT, cost REAL, tokens_input INTEGER, tokens_output INTEGER, time_updated INTEGER);
        CREATE TABLE session_part (session_id TEXT, type TEXT, data TEXT, time_created INTEGER, message_id TEXT, ordinal INTEGER);
      `)
      db.query("INSERT INTO session_v2 (id,title,agent,parent_id,cost,tokens_input,tokens_output,time_updated) VALUES (?,?,?,?,?,?,?,?)").run("ses_test","t","build",null,0,0,0,2000)
      const make = (id: string, created: number) => ({
        id,
        time: { created, completed: created + 5 },
        name: "execute",
        state: {
          input: { code: "await tools.read({ path: 'f.md' });" },
          content: [{ type: "text", text: "ok" }],
          status: "completed",
          metadata: { toolCalls: [{ tool: "read", input: { path: "f.md" } }] },
        },
      })
      db.query("INSERT INTO session_part (session_id,type,data,time_created,message_id,ordinal) VALUES (?,?,?,?,?,?)").run(
        "ses_test",
        "tool",
        JSON.stringify(make("p0", 1000)),
        1000,
        "msg0",
        0,
      )

      const first = inspectSession({ sessionID: "ses_test", limit: 20, dbPath })
      expect(first.ok).toBe(true)
      if (!first.ok) return
      expect(first.value.totals.execs).toBe(1)

      db.query("INSERT INTO session_part (session_id,type,data,time_created,message_id,ordinal) VALUES (?,?,?,?,?,?)").run(
        "ses_test",
        "tool",
        JSON.stringify(make("p1", 1010)),
        1010,
        "msg1",
        1,
      )

      const second = inspectSession({ sessionID: "ses_test", limit: 20, dbPath })
      expect(second.ok).toBe(true)
      if (!second.ok) return
      expect(second.value.totals.execs).toBe(2)
    } finally {
      db.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
