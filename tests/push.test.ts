import { test, expect } from 'vitest'
import { outcome, endpoint } from '../lib/push'
test('retry budget', () =>
  expect([
    outcome(201, 1),
    outcome(410, 1),
    outcome(404, 1),
    outcome(503, 2),
    outcome(429, 4),
    outcome(400, 1),
  ]).toEqual(['sent', 'expired', 'expired', 'waiting', 'failed', 'failed']))
test('push destination', () => {
  expect(endpoint.safeParse('https://web.push.apple.com/path').success).toBe(true)
  expect(endpoint.safeParse('https://example.com').success).toBe(false)
})
import { generateVAPIDKeys, generateRequestDetails } from 'web-push'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { subscription } from '../lib/push'
test('real VAPID signature and encrypted payload without network', () => {
  const keys = generateVAPIDKeys()
  const sub = subscription.parse({
    endpoint: 'https://fcm.googleapis.com/fcm/send/test',
    keys: { auth: randomBytes(16).toString('base64url'), p256dh: generateVAPIDKeys().publicKey },
  })
  const body = 'Auto Tracker test message'
  const request = generateRequestDetails(sub, body, {
    vapidDetails: { subject: 'mailto:test@example.org', ...keys },
  })
  expect(request.headers.Authorization).toMatch(/^vapid /)
  expect(request.headers['Content-Encoding']).toBe('aes128gcm')
  expect(Buffer.from(request.body!).includes(body)).toBe(false)
})
test('service worker notification opens only an internal route', async () => {
  const handlers: Record<string, (arg: unknown) => void> = {}
  let task: Promise<unknown> | undefined
  let shown: { data: { page: string } } | undefined
  let opened = ''
  const self = {
    location: { origin: 'https://tracker.example' },
    clients: {
      matchAll: async () => [],
      openWindow: async (url: string) => {
        opened = url
      },
    },
    registration: {
      showNotification: async (_title: string, args: typeof shown) => {
        shown = args
      },
    },
    addEventListener: (key: string, cb: (arg: unknown) => void) => {
      handlers[key] = cb
    },
  }
  runInNewContext(readFileSync('public/sw.js', 'utf8'), { self, URL })
  const waitUntil = (p: Promise<unknown>) => {
    task = p
  }
  for (const page of ['reminders', 'https://example.com']) {
    handlers.push({ data: { json: () => ({ body: 'Проверка', page }) }, waitUntil })
    await task
    handlers.notificationclick({ notification: { ...shown, close: () => {} }, waitUntil })
    await task
    expect(opened).toBe('https://tracker.example/#' + 'home')
  }
})
