import { checkAILimit, logAIUsage, GroqAPIError, GroqRateLimitError } from "./groq-client"
import type { GroqMessage, GroqCompletionRequest } from "./groq-client"
import { llmRateRules, takeRateSlots } from "@/lib/rate-limit"
import { getSupabaseBypassClient } from "./supabase-server"
import { historyRole } from "./analytics-metrics"
import { BRAND } from "./brand"
import { isModelGone } from "./llm-errors"

// Check for required env vars for Cyreax DM managed models
const GROQ_API_KEY = process.env.GROQ_API_KEY
const GEMINI_API_KEY = process.env.GEMINI_API_KEY
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY
const OPENAI_API_KEY = process.env.OPENAI_API_KEY

// Default models per provider (only used when the request doesn't pin one).
// Checked against the live provider APIs on 2026-11-24 with real calls:
//   groq   llama-3.1-8b-instant      -> retired (model_not_found)
//   groq   openai/gpt-oss-120b       -> OK, good Arabic
//   gemini gemini-flash-latest       -> OK but often 503 "high demand"
//   gemini gemini-flash-lite-latest  -> OK, fast, good Arabic
// Providers retire ids with little notice: override with GROQ_MODEL /
// GEMINI_MODEL, and a retired pinned model now falls back to these defaults.
const DEFAULT_GROQ_MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b"
const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-flash-lite-latest"
const DEFAULT_ANTHROPIC_MODEL = process.env.ANTHROPIC_MODEL || "claude-haiku-4-5"
const DEFAULT_OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || "meta-llama/llama-3.3-70b-instruct"
const DEFAULT_OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini"

/**
 * Normalizes an identifier to the accounts-table UUID.
 * Callers pass either the account UUID (dashboard API routes) or the int64
 * users.id (webhook handlers). account_agent_settings is keyed by account UUID,
 * so we must resolve users.id → accounts.id before BYOK/settings lookups.
 */
async function resolveAccountUuid(id: string | number): Promise<string> {
  const str = String(id)
  if (str.includes("-")) return str // already a UUID
  try {
    const supabase = await getSupabaseBypassClient()
    const { data } = await supabase.from("users").select("account_id").eq("id", str).maybeSingle()
    return data?.account_id || str
  } catch {
    return str
  }
}

/**
 * Checks whether an AI agent is enabled for an account. Fail-open: if the
 * tables/rows don't exist yet we allow the call so the feature still works,
 * but when a settings row exists and is_enabled = false the agent is skipped.
 * This makes the Agents dashboard toggles actually mean something.
 */
export async function isAgentEnabled(accountId: string | number, agentKey: string): Promise<boolean> {
  try {
    const accountUuid = await resolveAccountUuid(accountId)
    const supabase = await getSupabaseBypassClient()
    const { data: agent } = await supabase.from("agents").select("id").eq("agent_key", agentKey).maybeSingle()
    if (!agent) return true // Agent not in catalog — legacy feature, allow
    const { data: setting } = await supabase
      .from("account_agent_settings")
      .select("is_enabled")
      .eq("account_id", accountUuid)
      .eq("agent_id", agent.id)
      .maybeSingle()
    // No row = never configured. Default ON so features don't silently die
    // for users who never opened the Agents tab.
    if (!setting) return true
    return !!setting.is_enabled
  } catch {
    return true
  }
}

/** Marks an agent as used (feeds the "last activity" display per agent). */
export async function touchAgentUsage(accountId: string | number, agentKey: string) {
  try {
    const accountUuid = await resolveAccountUuid(accountId)
    const supabase = await getSupabaseBypassClient()
    const { data: agent } = await supabase.from("agents").select("id").eq("agent_key", agentKey).maybeSingle()
    if (!agent) return
    const now = new Date().toISOString()
    // Update last_used_at only. Never write is_enabled: the column default is
    // false, so an upsert that omits it turns a new row off and disables the agent.
    const updated = await supabase
      .from("account_agent_settings")
      .update({ last_used_at: now })
      .eq("account_id", accountUuid)
      .eq("agent_id", agent.id)
      .select("account_id")
    if (updated.data && updated.data.length > 0) return
    const inserted = await supabase.from("account_agent_settings").insert({
      account_id: accountUuid,
      agent_id: agent.id,
      is_enabled: true,
      last_used_at: now,
    })
    if (inserted.error && inserted.error.code !== "23505" && !/duplicate|unique/i.test(inserted.error.message || "")) {
      console.warn("[llm-provider] could not record agent use:", inserted.error.message)
    }
  } catch {
    // non-blocking
  }
}

// In a real implementation we would throw during module load or server startup if strictly required.
// But for graceful failure, we can check at runtime when the specific provider is called.

async function fetchByokKey(accountId: string, agentId: string): Promise<string | null> {
  const supabase = await getSupabaseBypassClient()
  const secret = process.env.BYOK_ENCRYPTION_SECRET
  if (!secret) return null

  const { data, error } = await supabase.rpc("get_agent_byok_key", {
    p_account_id: accountId,
    p_agent_id: agentId,
    p_secret: secret
  })

  if (error || !data) return null
  return data
}

export async function generateCompletion(
  userId: string,
  accountId: string,
  feature: string,
  agentKey: string,
  options: GroqCompletionRequest
): Promise<string | null> {

  // 0. Normalize: webhook callers pass the int64 users.id; settings/BYOK tables
  // are keyed by the account UUID.
  const accountUuid = await resolveAccountUuid(accountId)

  // 0b. Respect the Agents dashboard toggle — an agent the user switched OFF
  // must not run. Fail-open only when never configured.
  const agentEnabled = await isAgentEnabled(accountUuid, agentKey)
  if (!agentEnabled) {
    console.log(`[llm-provider] Agent "${agentKey}" is disabled for account ${accountUuid} — skipping ${feature}.`)
    return null
  }

  // 1. Plan quota: monthly AI requests per plan (set by the admin). Auto-replies
  // are metered by the message pipeline instead. A safety ceiling per user per
  // day (AI_CALLS_PER_DAY) still applies against runaway loops.
  const isWithinLimit = await checkAILimit(userId)
  if (!isWithinLimit) {
    throw new GroqRateLimitError("AI limit exceeded for today.")
  }
  {
    const { loadAccount } = await import("@/lib/billing/enforce")
    const { assertAiQuota } = await import("@/lib/ai/quota")
    const quotaDb = await getSupabaseBypassClient()
    const account = await loadAccount(quotaDb, accountUuid)
    if (account) await assertAiQuota(quotaDb, account, feature)
  }

  // 1b. Burst and platform-wide ceilings. The daily count above is cached for
  // 30s per instance, so concurrent calls could overshoot it; these slots are
  // shared across instances. Fail closed: a DB error must not mean unbounded spend.
  const burstOk = await waitForRateSlot(userId, accountUuid)
  if (!burstOk) {
    throw new GroqRateLimitError("Too many AI requests at the same moment. Please try again shortly.")
  }

  // 2. Fetch Agent Config — fall back to default Groq if agent row doesn't exist.
  // Also fetch the BYOK provider the user picked (if any) so we know WHICH
  // provider a stored BYOK key belongs to.
  const supabase = await getSupabaseBypassClient()
  const { data: agent, error: agentError } = await supabase.from("agents").select("id, provider, requires_byok").eq("agent_key", agentKey).single()

  // If agent not found or DB error, default to Groq directly (most common case)
  if (!agent || agentError) {
    console.warn(`[llm-provider] Agent "${agentKey}" not found in DB, defaulting to Groq provider. Error:`, agentError?.message || "not found")
    if (!GROQ_API_KEY) {
      throw new GroqAPIError(500, "GROQ_API_KEY is not configured. Please add it to your Vercel environment variables at https://vercel.com/dashboard.")
    }
    const responseText = await callGroqAPI(options, GROQ_API_KEY)
    if (responseText) {
      const estTokens = Math.floor(responseText.length / 4)
      await logAIUsage(userId, feature, "groq", estTokens)
    }
    return responseText
  }

  let apiKey: string | undefined
  let provider = agent.provider

  // 3. Resolve API Key — a user-provided BYOK key ALWAYS wins over managed keys
  const { data: byokSetting } = await supabase
    .from("account_agent_settings")
    .select("byok_provider, byok_connected_at")
    .eq("account_id", accountUuid)
    .eq("agent_id", agent.id)
    .maybeSingle()

  const byokKey = await fetchByokKey(accountUuid, agent.id)
  if (byokKey) {
    apiKey = byokKey
    if (byokSetting?.byok_provider) provider = byokSetting.byok_provider
  } else if (agent.requires_byok) {
    console.warn(`[llm-provider] BYOK key missing for agent "${agentKey}", falling back to Groq.`)
    if (!GROQ_API_KEY) {
      throw new GroqAPIError(500, "GROQ_API_KEY is not configured. Please add it to your Vercel environment variables at https://vercel.com/dashboard.")
    }
    const responseText = await callGroqAPI(options, GROQ_API_KEY)
    if (responseText) {
      const estTokens = Math.floor(responseText.length / 4)
      await logAIUsage(userId, feature, "groq", estTokens)
    }
    return responseText
  } else {
    // Cyreax DM Managed Keys
    if (provider === "groq") apiKey = GROQ_API_KEY
    if (provider === "gemini") apiKey = GEMINI_API_KEY
    if (provider === "openrouter") apiKey = OPENROUTER_API_KEY
    if (provider === "anthropic") apiKey = ANTHROPIC_API_KEY
    if (provider === "openai") apiKey = OPENAI_API_KEY
  }

  if (!apiKey) {
    // Fallback to Groq if the configured provider's key is missing
    console.warn(`[llm-provider] ${provider.toUpperCase()}_API_KEY missing, falling back to Groq.`)
    if (!GROQ_API_KEY) {
      throw new GroqAPIError(500, `${provider.toUpperCase()}_API_KEY is not configured and GROQ_API_KEY fallback is also missing. Please add GROQ_API_KEY to your Vercel environment variables at https://vercel.com/dashboard.`)
    }
    const responseText = await callGroqAPI(options, GROQ_API_KEY)
    if (responseText) {
      const estTokens = Math.floor(responseText.length / 4)
      await logAIUsage(userId, feature, "groq", estTokens)
    }
    return responseText
  }

  // 4. Execute: requested provider first, then every other configured
  // provider. Each call retries a 429/5xx once with a short backoff, so a busy
  // provider never surfaces to the customer as an error.
  const chain = providerChain(provider, apiKey)
  let responseText: string | null = null
  let lastError: unknown = null
  for (const step of chain) {
    try {
      responseText = await withRetry(() => callProvider(step.provider, options, step.key))
      provider = step.provider
      break
    } catch (err: any) {
      lastError = err
      console.warn(`[llm-provider] ${step.provider} failed for ${feature}: ${String(err?.message || err).slice(0, 160)}`)
    }
  }
  if (responseText === null && lastError) {
    throw new GroqAPIError(503, "The AI service is busy. Please try again shortly.")
  }

  // 5. Log usage + record agent activity (powers "last used" in the Agents UI)
  if (responseText) {
    const estTokens = Math.floor(responseText.length / 4)
    await logAIUsage(userId, feature, provider, estTokens)
    await touchAgentUsage(accountUuid, agentKey)
  }

  return responseText
}

// Low-level HTTP Callers

async function callGeminiAPI(options: GroqCompletionRequest, apiKey: string): Promise<string> {
  try {
    return await callGeminiModel(options, apiKey, options.model || DEFAULT_GEMINI_MODEL)
  } catch (err: any) {
    if (options.model && options.model !== DEFAULT_GEMINI_MODEL && err?.modelGone) {
      console.warn(`[llm-provider] Gemini model ${options.model} is gone; using ${DEFAULT_GEMINI_MODEL}`)
      return callGeminiModel(options, apiKey, DEFAULT_GEMINI_MODEL)
    }
    throw err
  }
}

async function callGeminiModel(options: GroqCompletionRequest, apiKey: string, model: string): Promise<string> {

  // Convert OpenAI-style messages to Gemini's contents format
  const contents: Array<{ role: string; parts: Array<{ text: string }> }> = []
  for (const msg of options.messages) {
    const role = msg.role === "assistant" ? "model" : "user"
    // Gemini expects alternating user/model roles.
    // If the last entry is already the same role, merge into it.
    if (contents.length > 0 && contents[contents.length - 1].role === role) {
      contents[contents.length - 1].parts[0].text += "\n" + msg.content
    } else {
      contents.push({ role, parts: [{ text: msg.content }] })
    }
  }

  const generationConfig: Record<string, unknown> = {}
  if (options.temperature != null) generationConfig.temperature = options.temperature
  if (options.max_tokens != null) generationConfig.maxOutputTokens = options.max_tokens
  if (options.response_format?.type === "json_object") {
    generationConfig.responseMimeType = "application/json"
  }

  // The key goes in a header: a key in the URL can end up in logs.
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({ contents, generationConfig })
  })

  if (!res.ok) {
    const txt = await res.text()
    const error: Error & { modelGone?: boolean } = new Error(`Gemini API Error: ${res.status} - ${txt.slice(0, 300)}`)
    error.modelGone = isModelGone(res.status, txt)
    throw error
  }

  const data = await res.json()
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text
  if (!text) {
    throw new Error(`Gemini API returned no text. Response: ${JSON.stringify(data)}`)
  }
  return text
}

async function callGroqAPI(options: GroqCompletionRequest, apiKey: string): Promise<string | null> {
  try {
    return await callGroqModel(options, apiKey, options.model || DEFAULT_GROQ_MODEL)
  } catch (err: any) {
    if (options.model && options.model !== DEFAULT_GROQ_MODEL && err?.modelGone) {
      console.warn(`[llm-provider] Groq model ${options.model} is gone; using ${DEFAULT_GROQ_MODEL}`)
      return callGroqModel(options, apiKey, DEFAULT_GROQ_MODEL)
    }
    throw err
  }
}

async function callGroqModel(options: GroqCompletionRequest, apiKey: string, model: string): Promise<string | null> {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      messages: options.messages,
      temperature: options.temperature,
      max_tokens: options.max_tokens,
      response_format: options.response_format
    })
  })

  if (!res.ok) {
    const txt = await res.text()
    const error: Error & { modelGone?: boolean } = new Error(`Groq API Error: ${res.status} - ${txt.slice(0, 300)}`)
    error.modelGone = isModelGone(res.status, txt)
    throw error
  }

  const data = await res.json()
  return data.choices[0]?.message?.content || null
}

async function callOpenRouterAPI(options: GroqCompletionRequest, apiKey: string) {
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": BRAND.appUrl,
      "X-Title": BRAND.name,
    },
    body: JSON.stringify({
      model: options.model || DEFAULT_OPENROUTER_MODEL, // OpenRouter model
      messages: options.messages,
      temperature: options.temperature,
      max_tokens: options.max_tokens,
      response_format: options.response_format
    })
  })

  if (!res.ok) {
    const txt = await res.text()
    throw new Error(`OpenRouter API Error: ${res.status} - ${txt}`)
  }

  const data = await res.json()
  return data.choices[0]?.message?.content || null
}

async function callAnthropicAPI(options: GroqCompletionRequest, apiKey: string) {
  // Anthropic Messages API: system prompt is a top-level field, not a message.
  const systemParts: string[] = []
  const messages: Array<{ role: "user" | "assistant"; content: string }> = []
  for (const msg of options.messages) {
    if (msg.role === "system") systemParts.push(msg.content)
    else messages.push({ role: msg.role === "assistant" ? "assistant" : "user", content: msg.content })
  }
  // Anthropic requires alternating roles starting with user; merge consecutive same-role messages
  const merged: Array<{ role: string; content: string }> = []
  for (const m of messages) {
    if (merged.length > 0 && merged[merged.length - 1].role === m.role) {
      merged[merged.length - 1].content += "\n" + m.content
    } else {
      merged.push({ ...m })
    }
  }
  if (merged.length === 0) merged.push({ role: "user", content: "Hello" })

  const body: Record<string, unknown> = {
    model: options.model || DEFAULT_ANTHROPIC_MODEL,
    max_tokens: options.max_tokens ?? 1024,
    messages: merged,
  }
  if (systemParts.length > 0) body.system = systemParts.join("\n\n")
  if (options.temperature != null) body.temperature = options.temperature

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    const txt = await res.text()
    throw new Error(`Anthropic API Error: ${res.status} - ${txt}`)
  }

  const data = await res.json()
  const text = data.content?.filter((b: any) => b.type === "text").map((b: any) => b.text).join("")
  if (!text) throw new Error(`Anthropic returned no text: ${JSON.stringify(data).slice(0, 300)}`)
  return text
}

async function callOpenAIAPI(options: GroqCompletionRequest, apiKey: string) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: options.model || DEFAULT_OPENAI_MODEL,
      messages: options.messages,
      temperature: options.temperature,
      max_tokens: options.max_tokens,
      response_format: options.response_format,
    }),
  })

  if (!res.ok) {
    const txt = await res.text()
    throw new Error(`OpenAI API Error: ${res.status} - ${txt}`)
  }

  const data = await res.json()
  return data.choices[0]?.message?.content || null
}

/**
 * Builds a message array with recent conversation history so AI auto-replies
 * have context instead of answering every DM in a vacuum (which is what made
 * the AI feel fake/hardcoded). Returns [system, ...history, currentUserMsg].
 */
export function buildConversationMessages(params: {
  systemPrompt: string
  history: Array<{ content: string; is_from_instagram?: boolean | null; direction?: string | null }>
  currentMessage: string
  maxHistory?: number
}): GroqMessage[] {
  const { systemPrompt, history, currentMessage, maxHistory = 8 } = params
  const msgs: GroqMessage[] = [{ role: "system", content: systemPrompt }]
  for (const h of history.slice(-maxHistory)) {
    if (!h.content || !h.content.trim()) continue
    msgs.push({
      role: historyRole(h),
      content: h.content.slice(0, 500),
    })
  }
  msgs.push({ role: "user", content: currentMessage })
  return msgs
}

/** Fetches the last N messages of a conversation for AI context. */
export async function fetchConversationHistory(
  conversationId: string | null | undefined,
  limit = 8
): Promise<Array<{ content: string; is_from_instagram?: boolean | null; direction?: string | null }>> {
  if (!conversationId) return []
  try {
    const supabase = await getSupabaseBypassClient()
    const withDirection = await supabase
      .from("messages")
      .select("content, is_from_instagram, direction")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(limit)
    if (!withDirection.error) return (withDirection.data || []).reverse()
    const legacy = await supabase
      .from("messages")
      .select("content, is_from_instagram")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(limit)
    return (legacy.data || []).reverse()
  } catch {
    return []
  }
}


// ---------------------------------------------------------------------------
// Resilience helpers

type ProviderName = "groq" | "gemini" | "openrouter" | "anthropic" | "openai"

function providerChain(primary: string, primaryKey: string): Array<{ provider: ProviderName; key: string }> {
  const managed: Array<{ provider: ProviderName; key: string | undefined }> = [
    // Gemini first (free tier, strong Arabic), then Groq, then OpenRouter.
    { provider: "gemini", key: GEMINI_API_KEY },
    { provider: "groq", key: GROQ_API_KEY },
    { provider: "openrouter", key: OPENROUTER_API_KEY },
  ]
  const chain: Array<{ provider: ProviderName; key: string }> = []
  if (primaryKey) chain.push({ provider: primary as ProviderName, key: primaryKey })
  for (const entry of managed) {
    if (entry.key && !chain.some((c) => c.provider === entry.provider && c.key === entry.key)) {
      chain.push({ provider: entry.provider, key: entry.key })
    }
  }
  return chain
}

function callProvider(provider: ProviderName, options: GroqCompletionRequest, key: string) {
  if (provider === "gemini") return callGeminiAPI(options, key)
  if (provider === "anthropic") return callAnthropicAPI(options, key)
  if (provider === "openai") return callOpenAIAPI(options, key)
  if (provider === "openrouter") return callOpenRouterAPI(options, key)
  return callGroqAPI(options, key)
}

function retryable(err: any): boolean {
  return /\b(429|500|502|503|504)\b|rate.?limit|overloaded|timeout|ECONNRESET|fetch failed/i.test(String(err?.message || err))
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export async function withRetry<T>(fn: () => Promise<T>, attempts = 2, baseMs = 800): Promise<T> {
  let last: unknown
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn()
    } catch (err) {
      last = err
      if (!retryable(err) || i === attempts - 1) break
      await sleep(baseMs * (i + 1) + Math.floor(Math.random() * 250))
    }
  }
  throw last
}

/** Up to ~8 s for a per-minute slot; only then give up. */
async function waitForRateSlot(userId: string, accountUuid: string): Promise<boolean> {
  const supabase = await getSupabaseBypassClient()
  const deadline = Date.now() + 8_000
  for (;;) {
    if (await takeRateSlots(supabase, llmRateRules(userId, accountUuid))) return true
    if (Date.now() + 2_000 > deadline) return false
    await sleep(2_000)
  }
}
