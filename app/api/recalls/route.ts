import { carText } from '../../../lib/forecast'
import { z } from 'zod'
export const dynamic = 'force-dynamic'
const input = z.object({
  make: carText,
  model: carText,
  modelYear: z.string().regex(/^(19|20)\d{2}$/),
})
export async function GET(req: Request) {
  const query = input.safeParse(Object.fromEntries(new URL(req.url).searchParams))
  if (!query.success) return new Response(null, { status: 400 })
  try {
    const r = await fetch(
      'https://api.nhtsa.gov/recalls/recallsByVehicle?' + new URLSearchParams(query.data),
      {
        signal: AbortSignal.timeout(15000),
        redirect: 'manual',
        headers: { 'Cache-Control': 'no-cache', 'User-Agent': 'AutoTracker/1.4' },
      },
    )
    if (!r.ok) throw Error()
    const rows = z
      .array(
        z.object({
          NHTSACampaignNumber: z.string(),
          Component: z.string(),
          Summary: z.string(),
          Remedy: z.string(),
          parkIt: z.boolean().optional(),
          parkOutSide: z.boolean().optional(),
        }),
      )
      .parse((await r.json()).results)
    return Response.json(rows, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return new Response(null, { status: 502 })
  }
}
