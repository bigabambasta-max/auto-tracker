import { analyze } from '../../../lib/analyze'
let reset = 0,
  remaining = 0
export async function POST(req: Request) {
  const key = process.env.OPENROUTER_API_KEY
  if (!key) return new Response(null, { status: 503 })
  return analyze(
    req,
    async (prompt) => {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(30000),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({
          model: 'google/gemma-4-31b-it:free',
          provider: { max_price: { prompt: 0, completion: 0 } },
          max_tokens: 700,
          messages: [{ role: 'user', content: prompt }],
        }),
      })
      if (!r.ok) throw Error()
      return (await r.json()).choices?.[0]?.message?.content
    },
    () => {
      if (Date.now() >= reset) {
        reset = Date.now() + 60000
        remaining = 6
      }
      return remaining-- > 0
    },
  )
}
