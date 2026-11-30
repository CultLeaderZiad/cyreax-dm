/**
 * In-memory stand-in for lib/supabase-server.ts, loaded only by
 * tests/register-fake-db.mjs. Supports the PostgREST subset the tenant
 * routes use: select/insert/update/delete/upsert with eq/neq/in/is/gt/gte/
 * lt/lte, order, limit, range, single, maybeSingle, count/head.
 * Embedded selects (`rel(...)`) return an error so callers take their
 * plain-select fallback.
 */
type Row = Record<string, any>
type Filter = (row: Row) => boolean

export interface FakeState {
  tables: Record<string, Row[]>
  authUserId: string | null
  emailConfirmed?: boolean
  /** Optional per-test RPC handlers; unknown RPCs return { data: true }. */
  rpc?: Record<string, (args: any) => { data: any; error: any }>
  /** bucket -> path -> { bytes, contentType } */
  storage?: Record<string, Record<string, { bytes: Uint8Array; contentType?: string }>>
  /** Consumed once. The next matching query returns this error instead of running. */
  forcedError?: { table: string; op: "select" | "insert" | "update" | "delete" | "upsert"; error: { code: string; message: string } } | null
}

const state: FakeState = ((globalThis as any).__cyreaxFakeDb ||= { tables: {}, authUserId: null })

export function fakeDb(): FakeState {
  return state
}

function table(name: string): Row[] {
  return (state.tables[name] ||= [])
}

/** Mirrors PostgREST: bigint columns come back as JSON numbers unless cast to text. */
function projectBigintIds(row: Row, cols: string): Row {
  const copy = { ...row }
  const casts = new Set<string>()
  if (cols && cols !== "*") {
    for (const part of cols.split(",")) {
      const match = part.trim().match(/^(?:(\w+)\s*:\s*)?(\w+)::text\b/i)
      if (match) casts.add((match[1] || match[2]).toLowerCase())
    }
  }
  for (const key of ["id", "user_id", "business_account_id"]) {
    const value = copy[key]
    if (value == null) continue
    if (casts.has(key)) {
      copy[key] = String(value)
      continue
    }
    const selected = !cols || cols === "*" || cols.split(",").some((part) => part.trim().toLowerCase() === key)
    if (!selected) continue
    if (typeof value === "string" && /^\d{16,}$/.test(value)) copy[key] = Number(value)
  }
  return copy
}

class Query implements PromiseLike<any> {
  private filters: Filter[] = []
  private op: "select" | "insert" | "update" | "delete" | "upsert" = "select"
  private payload: any = null
  private returning = false
  private mode: "many" | "single" | "maybe" = "many"
  private orderBy: { col: string; asc: boolean } | null = null
  private orders: { col: string; asc: boolean }[] = []
  private max: number | null = null
  private offset = 0
  private cols = "*"
  private head = false
  private wantCount = false
  private embedded = false

  private name: string
  constructor(name: string) {
    this.name = name
  }

  select(cols = "*", opts: { count?: string; head?: boolean } = {}) {
    if (this.op === "select") {
      this.cols = cols
      this.embedded = /\w\(/.test(cols)
    } else this.returning = true
    this.head = Boolean(opts.head)
    this.wantCount = Boolean(opts.count)
    return this
  }
  insert(values: Row | Row[]) { this.op = "insert"; this.payload = values; return this }
  private conflictCols: string[] = ["id"]
  upsert(values: Row | Row[], opts: { onConflict?: string } = {}) {
    this.op = "upsert"
    this.payload = values
    if (opts.onConflict) this.conflictCols = opts.onConflict.split(",").map((c) => c.trim())
    return this
  }
  update(values: Row) { this.op = "update"; this.payload = values; return this }
  delete() { this.op = "delete"; return this }
  eq(c: string, v: any) { this.filters.push((r) => String(r[c]) === String(v)); return this }
  neq(c: string, v: any) { this.filters.push((r) => String(r[c]) !== String(v)); return this }
  in(c: string, vs: any[]) { this.filters.push((r) => vs.map(String).includes(String(r[c]))); return this }
  is(c: string, v: any) { this.filters.push((r) => (r[c] ?? null) === v); return this }
  gt(c: string, v: any) { this.filters.push((r) => r[c] > v); return this }
  gte(c: string, v: any) { this.filters.push((r) => r[c] >= v); return this }
  lt(c: string, v: any) { this.filters.push((r) => r[c] < v); return this }
  lte(c: string, v: any) { this.filters.push((r) => r[c] <= v); return this }
  ilike() { return this }
  not() { return this }
  or() { this.filters.push(() => false); return this }
  order(col: string, o: { ascending?: boolean } = {}) {
    const next = { col, asc: o.ascending !== false }
    this.orderBy = next
    this.orders.push(next)
    return this
  }
  limit(n: number) { this.max = n; return this }
  range(from: number, to: number) {
    this.offset = from
    this.max = to - from + 1
    return this
  }
  single() { this.mode = "single"; return this }
  maybeSingle() { this.mode = "maybe"; return this }

  private run(): { data: any; error: any; count?: number } {
    const forced = state.forcedError
    if (forced && forced.table === this.name && forced.op === this.op) {
      state.forcedError = null
      return { data: null, error: forced.error }
    }
    const rows = table(this.name)
    const match = (r: Row) => this.filters.every((f) => f(r))
    let out: Row[]
    if (this.op === "select") {
      if (this.embedded) return { data: null, error: { code: "PGRST200", message: "embedding unsupported in fake" } }
      out = rows.filter(match)
    } else if (this.op === "upsert") {
      // Like Postgres ON CONFLICT (cols) DO UPDATE: merge into the matching row.
      out = []
      for (const r of Array.isArray(this.payload) ? this.payload : [this.payload]) {
        const existing = rows.find((row) => this.conflictCols.every((c) => r[c] !== undefined && String(row[c]) === String(r[c])))
        if (existing) {
          Object.assign(existing, r)
          out.push(existing)
        } else {
          const created = { id: r.id ?? crypto.randomUUID(), ...r }
          rows.push(created)
          out.push(created)
        }
      }
    } else if (this.op === "insert") {
      const list = (Array.isArray(this.payload) ? this.payload : [this.payload]).map((r: Row) => ({ id: r.id ?? crypto.randomUUID(), ...r }))
      rows.push(...list)
      out = list
    } else if (this.op === "update") {
      out = rows.filter(match)
      for (const r of out) Object.assign(r, this.payload)
    } else {
      out = rows.filter(match)
      state.tables[this.name] = rows.filter((r) => !match(r))
    }
    if (this.op !== "select" && !this.returning && this.mode === "many") return { data: null, error: null }
    if (this.orders.length > 0) {
      const orders = this.orders
      out = [...out].sort((a, b) => {
        for (const { col, asc } of orders) {
          if (a[col] === b[col]) continue
          const dir = a[col] > b[col] ? 1 : -1
          return dir * (asc ? 1 : -1)
        }
        return 0
      })
    }
    if (this.offset) out = out.slice(this.offset)
    if (this.max != null) out = out.slice(0, this.max)
    const copy = out.map((r) => projectBigintIds(r, this.op === "select" ? this.cols : "*"))
    if (this.mode === "single") {
      if (copy.length !== 1) return { data: null, error: { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" } }
      return { data: copy[0], error: null }
    }
    if (this.mode === "maybe") return { data: copy[0] ?? null, error: null }
    return { data: this.head ? null : copy, error: null, count: this.wantCount ? copy.length : undefined }
  }

  then<A, B>(ok?: (v: any) => A | PromiseLike<A>, fail?: (e: any) => B | PromiseLike<B>) {
    return Promise.resolve().then(() => this.run()).then(ok, fail)
  }
}

const client = {
  from: (name: string) => new Query(name),
  rpc: async (name: string, args: any) => {
    const handler = state.rpc?.[name]
    return handler ? handler(args) : { data: true, error: null }
  },
  storage: {
    from: (bucket: string) => {
      const files = ((state.storage ||= {})[bucket] ||= {})
      return {
        async upload(path: string, bytes: Uint8Array, opts: { contentType?: string; upsert?: boolean } = {}) {
          if (files[path] && !opts.upsert) return { data: null, error: { message: "The resource already exists" } }
          files[path] = { bytes, contentType: opts.contentType }
          return { data: { path }, error: null }
        },
        async remove(paths: string[]) {
          for (const path of paths) delete files[path]
          return { data: paths, error: null }
        },
        async createSignedUrl(path: string, expiresIn: number) {
          if (!files[path]) return { data: null, error: { message: "Object not found" } }
          return { data: { signedUrl: `https://storage.test/${bucket}/${path}?token=signed&expires=${expiresIn}` }, error: null }
        },
      }
    },
  },
  auth: {
    getClaims: async () =>
      state.authUserId
        ? { data: { claims: { sub: state.authUserId } }, error: null }
        : { data: null, error: { message: "no session" } },
    getUser: async () =>
      state.authUserId
        ? {
          data: {
            user: {
              id: state.authUserId,
              email: (state.tables.accounts || []).find((a) => a.id === state.authUserId)?.email || `${state.authUserId}@test.local`,
              email_confirmed_at: state.emailConfirmed === false ? null : "2026-01-01T00:00:00Z",
            },
          },
          error: null,
        }
        : { data: { user: null }, error: { message: "no session" } },
    getSession: async () => ({ data: { session: null }, error: null }),
  },
}

export async function getSupabaseServerClient() {
  return client as any
}

export async function getSupabaseBypassClient() {
  return client as any
}
