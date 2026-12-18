import { requestSchema, type sharedQueue } from './queue'
export async function updateAlerts(req: Request, queue: ReturnType<typeof sharedQueue>) {
  if (
    req.headers.get('content-type') !== 'application/json' ||
    req.headers.get('sec-fetch-site') === 'cross-site'
  )
    return new Response(null, { status: 403 })
  if (Number(req.headers.get('content-length')) > 65536) return new Response(null, { status: 413 })
  const parsed = requestSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return new Response(null, { status: 400 })
  try {
    if (!queue.sync(parsed.data)) return new Response(null, { status: 429 })
    await queue.tick()
    if (parsed.data.device && parsed.data.test)
      return Response.json({ status: queue.testStatus(parsed.data.token) })
    return new Response(null, { status: 204 })
  } catch {
    return new Response(null, { status: 409 })
  }
}
