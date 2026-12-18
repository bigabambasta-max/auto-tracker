import { z } from 'zod'
export const endpoint = z
  .url()
  .max(1999)
  .refine((raw) => {
    const u = new URL(raw)
    return (
      u.protocol === 'https:' &&
      !u.port &&
      !u.username &&
      !u.password &&
      [
        'fcm.googleapis.com',
        'updates.push.services.mozilla.com',
        'web.push.apple.com',
        'push.services.mozilla.com',
      ].includes(u.hostname)
    )
  })
export const subscription = z.object({
  endpoint,
  keys: z.object({ auth: z.base64url().length(22), p256dh: z.base64url().length(87) }),
})
export function outcome(code: number, attempt: number) {
  if (code === 404 || code === 410) return 'expired'
  if (code >= 200 && code < 300) return 'sent'
  if (attempt < 4 && (code === 0 || code === 408 || code === 429 || code >= 500)) return 'waiting'
  return 'failed'
}
