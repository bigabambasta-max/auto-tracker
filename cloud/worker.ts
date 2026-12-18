import type {
  Ai,
  DurableObjectNamespace,
  DurableObjectState,
  RateLimit,
} from '@cloudflare/workers-types'
import { sharedQueue } from '../lib/queue'
import { updateAlerts } from '../lib/updateAlerts'
import { analyze } from '../lib/analyze'
import { GET as haval } from '../app/api/haval/route'
import { GET as recalls } from '../app/api/recalls/route'

type Env = { CARE: DurableObjectNamespace; AI: Ai; LIMIT: RateLimit }
function care(env: Env) {
  return env.CARE.get(env.CARE.idFromName('reminders'))
}
export class Care {
  queue: ReturnType<typeof sharedQueue>
  constructor(ctx: DurableObjectState) {
    const storage = ctx.storage
    this.queue = sharedQueue({
      exec(sql) {
        storage.sql.exec(sql)
      },
      transaction: (fn) => storage.transactionSync(fn),
      prepare(sql) {
        const execute = (...args: import('node:sqlite').SQLOutputValue[]) =>
          storage.sql.exec<Record<string, string | number | null>>(sql, ...args)
        return {
          run: execute,
          get: (...args) => execute(...args).toArray()[0],
          all: (...args) => execute(...args).toArray(),
        }
      },
      close() {},
    })
  }
  async fetch(req: Request) {
    if (new URL(req.url).pathname === '/tick') {
      await this.queue.tick()
      return new Response(null, { status: 204 })
    }
    if (req.method === 'GET')
      return Response.json(
        { key: this.queue.publicKey },
        { headers: { 'Cache-Control': 'no-store' } },
      )
    return updateAlerts(req, this.queue)
  }
}
async function generate(ai: Ai, prompt: string) {
  const output = await ai.run('@cf/qwen/qwen3.8-27b', {
    messages: [{ role: 'user', content: prompt }],
    temperature: 0,
    chat_template_kwargs: { enable_thinking: false },
    max_tokens: 640,
  })
  const choice = typeof output === 'object' && 'choices' in output ? output.choices?.[0] : undefined
  const raw =
    typeof output === 'string'
      ? output
      : choice && 'message' in choice
        ? choice.message?.content
        : typeof output === 'object' && 'response' in output
          ? output.response
          : undefined
  return typeof raw === 'string' ? raw.replace(/^\s*<think>\s*<\/think>/, '') : undefined
}
const worker = {
  async scheduled(_: unknown, env: Env) {
    const res = await care(env).fetch('https://internal/tick')
    if (!res.ok) throw Error('Queue unavailable')
  },
  async fetch(req: Request, env: Env) {
    const path = new URL(req.url).pathname
    if (path === '/api/alerts' && ['POST', 'GET'].includes(req.method)) {
      if (req.method === 'POST' && !req.headers.get('content-length'))
        return new Response(null, { status: 411 })
      if (Number(req.headers.get('content-length')) > 65536)
        return new Response(null, { status: 413 })
      return care(env).fetch(req.url, {
        method: req.method,
        headers: req.headers,
        body: req.body ? await req.arrayBuffer() : null,
      })
    }
    if (path === '/api/analyze') {
      const { success } = await env.LIMIT.limit({
        key: req.headers.get('cf-connecting-ip') || 'local',
      })
      return analyze(
        req,
        (prompt) => generate(env.AI, prompt),
        () => success,
      )
    }
    if (path === '/api/haval' && req.method === 'GET') return haval()
    if (path === '/api/recalls' && req.method === 'GET') return recalls(req)
    return new Response(null, { status: 404 })
  },
}
export default worker
