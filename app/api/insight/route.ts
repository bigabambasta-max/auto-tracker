import { local } from '../../../lib/loopback'
import { z } from 'zod'
let busy = false
export async function POST(req: Request) {
  const fail = (status: number) => new Response(null, { status })
  if (
    !local(req) ||
    req.headers.get('origin') !== 'http://' + req.headers.get('host') ||
    req.headers.get('sec-fetch-site') !== 'same-origin'
  )
    return fail(403)
  if (busy) return fail(429)
  if (
    Number(req.headers.get('content-length')) > 20000 ||
    !req.headers.get('content-type')?.startsWith('application/json')
  )
    return fail(400)
  const parsed = z
    .object({
      custom: z.boolean().optional(),
      count: z.int().min(3).max(5).optional(),
      prompt: z.string().min(10).max(7000),
    })
    .safeParse(await req.json().catch(() => null))
  if (!parsed.success) return fail(400)
  busy = true
  try {
    const r = await fetch('http://127.0.0.1:17862/v1/chat/completions', {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(110000),
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + process.env.AUTO_QWEN_TOKEN,
      },
      body: JSON.stringify({
        model: 'qwen3-vl',
        temperature: 0,
        max_tokens: 36,
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'checks',
            strict: true,
            schema: {
              type: 'array',
              minItems: parsed.data.custom ? 0 : 3,
              maxItems: 3,
              items: { type: 'integer', minimum: 1, maximum: parsed.data.count ?? 5 },
            },
          },
        },
        messages: [{ role: 'user', content: parsed.data.prompt }],
      }),
    })
    if (!r.ok) return fail(502)
    const text = (await r.json()).choices?.[0]?.message?.content
    if (typeof text !== 'string' || !text.trim()) return fail(502)
    return Response.json({ text }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return fail(503)
  } finally {
    busy = false
  }
}
