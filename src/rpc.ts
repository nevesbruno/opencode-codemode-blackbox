import { Schema } from "effect"
import { Rpc } from "@opencode/plugin/rpc"

const Run = Schema.Struct({
  id: Schema.String,
  created: Schema.Number,
  completed: Schema.NullOr(Schema.Number),
  ms: Schema.NullOr(Schema.Number),
  calls: Schema.Number,
  loops: Schema.Number,
  parallel: Schema.Boolean,
  gate: Schema.Boolean,
  status: Schema.String,
  bytesOut: Schema.Number,
  warn: Schema.Boolean,
  trunc: Schema.Boolean,
  kind: Schema.String,
  label: Schema.String,
  script: Schema.String,
  output: Schema.String,
  error: Schema.NullOr(Schema.String),
})

const Totals = Schema.Struct({
  execs: Schema.Number,
  calls: Schema.Number,
  single: Schema.Number,
  buckets: Schema.Struct({
    one: Schema.Number,
    twoThree: Schema.Number,
    fourTen: Schema.Number,
    elevenPlus: Schema.Number,
  }),
  parallel: Schema.Number,
  loops: Schema.Number,
  gates: Schema.Number,
  warns: Schema.Number,
  truncs: Schema.Number,
  errors: Schema.Number,
  bytesOut: Schema.Number,
  ms: Schema.Number,
})

const Session = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  agent: Schema.String,
  parentID: Schema.NullOr(Schema.String),
  cost: Schema.Number,
  tokensInput: Schema.Number,
  tokensOutput: Schema.Number,
  updated: Schema.Number,
  busy: Schema.Boolean,
})

const Child = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  agent: Schema.String,
  execs: Schema.Number,
  single: Schema.Number,
  errors: Schema.Number,
  bytesOut: Schema.Number,
  updated: Schema.Number,
})

export const Inspect = Schema.Struct({
  session: Session,
  totals: Totals,
  runs: Schema.Array(Run),
  children: Schema.Array(Child),
})

export type InspectResult = typeof Inspect.Type
export type InspectRun = typeof Run.Type
export type InspectTotals = typeof Totals.Type
export type InspectChild = typeof Child.Type

const ChatRole = Schema.Union([Schema.Literal("user"), Schema.Literal("assistant")])
const ChatKind = Schema.Union([Schema.Literal("duvida"), Schema.Literal("pedido")])
const IssueLabel = Schema.Union([Schema.Literal("feature"), Schema.Literal("correcao"), Schema.Literal("bug")])

const ChatMessage = Schema.Struct({
  role: ChatRole,
  content: Schema.String,
})

const ChatIssue = Schema.Struct({
  title: Schema.String,
  body: Schema.String,
  label: IssueLabel,
})

const ChatUsage = Schema.Struct({
  input: Schema.Number,
  output: Schema.Number,
})

const ChatOutput = Schema.Struct({
  reply: Schema.optionalKey(Schema.String),
  kind: Schema.optionalKey(ChatKind),
  issue: Schema.optionalKey(Schema.NullOr(ChatIssue)),
  summary: Schema.optionalKey(Schema.String),
  usage: Schema.optionalKey(ChatUsage),
  error: Schema.optionalKey(Schema.String),
})

export const CodemodePanel = Rpc.define({
  id: "codemode-panel",
  methods: {
    inspect: {
      input: Schema.toStandardSchemaV1(
        Schema.Struct({
          sessionID: Schema.String,
          limit: Schema.optionalKey(Schema.Number),
        }),
      ),
      output: Schema.toStandardSchemaV1(Inspect),
      errors: {
        db_missing: Schema.toStandardSchemaV1(Schema.Struct({ path: Schema.String })),
        session_not_found: Schema.toStandardSchemaV1(Schema.Struct({ sessionID: Schema.String })),
      },
    },
    chat: {
      input: Schema.toStandardSchemaV1(
        Schema.Struct({
          sessionID: Schema.String,
          runID: Schema.String,
          history: Schema.Array(ChatMessage),
          summary: Schema.optionalKey(Schema.String),
        }),
      ),
      output: Schema.toStandardSchemaV1(ChatOutput),
    },
  },
  events: {},
})
