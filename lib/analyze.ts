import { z } from 'zod'
import { profile } from './forecast'
import { areas, custom, limit, parseChecks, validatedIds, question } from './insight'

const input = z
  .strictObject({
    profile: profile.strict(),
    km: z.int().min(0).max(9999999).optional(),
    day: z.iso.date(),
    symptom: z.string().refine((s) => s === custom || Object.hasOwn(areas, s)),
    description: z.string().trim().min(5).max(limit).optional(),
    components: z.array(z.string().max(90)).max(12),
  })
  .refine((d) => (d.symptom === custom) === (d.description !== undefined))
export async function analyze(
  req: Request,
  generate: (prompt: string) => Promise<unknown>,
  allow: () => boolean,
) {
  const fail = (status: number) => new Response(null, { status })
  if (req.method !== 'POST') return fail(405)
  if (
    req.headers.get('sec-fetch-site') !== 'same-origin' ||
    req.headers.get('origin') !== new URL(req.url).protocol + '//' + req.headers.get('host')
  )
    return fail(403)
  if (req.headers.get('content-type') !== 'application/json' || !req.body) return fail(400)
  const reader = req.body.getReader()
  let text = '',
    size = 0
  const decoder = new TextDecoder()
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    size += value.length
    if (size > 8192) {
      void reader.cancel()
      return fail(413)
    }
    text += decoder.decode(value, { stream: true })
  }
  let raw: unknown
  try {
    raw = JSON.parse(text + decoder.decode())
  } catch {
    return fail(400)
  }
  const data = input.safeParse(raw)
  if (!data.success) return fail(400)
  if (!allow()) return fail(429)
  const { profile: p, km, day, symptom, components, description } = data.data
  try {
    const prompt = question(
      p,
      km,
      day,
      symptom,
      components.map((Component) => ({ Component })),
      description,
    )
    const answer = await generate(prompt)
    if (typeof answer !== 'string' || answer.length > 2500) return fail(502)
    return Response.json(
      {
        text: JSON.stringify(
          symptom === custom ? parseChecks(answer, symptom) : validatedIds(answer, symptom),
        ),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch {
    return fail(502)
  }
}
