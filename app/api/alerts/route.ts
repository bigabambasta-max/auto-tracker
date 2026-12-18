import { updateAlerts } from '../../../lib/updateAlerts'
import { serverQueue } from '../../../lib/queue'
export const dynamic = 'force-dynamic'
export function GET() {
  return Response.json(
    { key: serverQueue().publicKey },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
export async function POST(req: Request) {
  return updateAlerts(req, serverQueue())
}
