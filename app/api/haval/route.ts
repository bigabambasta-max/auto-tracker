export const dynamic = 'force-dynamic'
// Only official model/year PDFs and links to recall news from HAVAL Russia.
async function source(path: string) {
  const response = await fetch('https://haval.ru/' + path, {
    signal: AbortSignal.timeout(16000),
    redirect: 'manual',
    headers: { 'Cache-Control': 'no-cache', 'User-Agent': 'AutoTracker/1.4' },
  })
  if (!response.ok) throw Error()
  return response.text()
}
export async function GET() {
  try {
    const [page, map] = await Promise.all([source('owners/regulations-to/'), source('sitemap.xml')])
    const manuals = Array.from(
      page.matchAll(
        /<a href="(https:\/\/cdn\.perxis\.ru\/originals\/[a-z0-9]+\/original)"[^>]*><span>([a-z0-9]+) (20\d\d) Модельного года/gi,
      ),
      (m) => ({ url: m[1], model: m[2], year: Number(m[3]) }),
    )
    const articles = Array.from(
      map.matchAll(/<loc>(https:\/\/haval\.ru\/about\/media\/[a-z0-9-]+\/)<\/loc>/gi),
      (m) => m[1],
    ).filter((h) => /otzyv|recall/i.test(h))
    if (!manuals.length || !map.includes('<urlset')) throw Error()
    return Response.json({ manuals, articles }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return new Response(null, { status: 502 })
  }
}
