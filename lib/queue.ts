import { deliverySchema, windowAt } from './window'
import { generateVAPIDKeys, generateRequestDetails } from 'web-push'
import { z } from 'zod'
import { mkdirSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { subscription, outcome } from './push'
import type { Alarm } from './alerts'
export const requestSchema = z.object({
  token: z.uuid(),
  device: subscription.optional(),
  delivery: deliverySchema.optional(),
  test: z.boolean().optional(),
  alarms: z
    .array(
      z.object({
        id: z.string().regex(/^[0-9a-f-]{36}-(soon|due)$/),
        when: z.int().nonnegative(),
        kind: z.enum(['soon', 'due']),
      }),
    )
    .max(300),
})
const hash = (token: string) => createHash('sha256').update(token).digest('hex')
const messages = {
  soon: 'Скоро срок. Проверьте план обслуживания автомобиля.',
  due: 'Пора проверить автомобиль и запланированные работы.',
  test: 'Уведомления AutoMate подключены.',
}
type Device = z.infer<typeof subscription>
export function createQueue(path: string) {
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite')
  const db = new DatabaseSync(path)
  db.exec('PRAGMA busy_timeout=5000')
  return sharedQueue({
    exec: (sql) => db.exec(sql),
    prepare: (sql) => db.prepare(sql),
    close: () => db.close(),
    transaction(fn) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const result = fn()
        db.exec('COMMIT')
        return result
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
  })
}
type Value = import('node:sqlite').SQLOutputValue
type Row = Record<string, Value>
type Store = {
  exec(sql: string): void
  prepare(sql: string): {
    run(...args: Value[]): void
    get(...args: Value[]): Row | undefined
    all(...args: Value[]): Row[]
  }
  close(): void
  transaction(fn: () => boolean): boolean
}
export function sharedQueue(db: Store) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS keys(id INTEGER PRIMARY KEY, pair TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS devices(owner TEXT PRIMARY KEY,device TEXT,endpoint TEXT UNIQUE,lastTest INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS windows(owner TEXT PRIMARY KEY REFERENCES devices(owner) ON DELETE CASCADE, rule TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS jobs(owner TEXT REFERENCES devices(owner) ON DELETE CASCADE,id TEXT,kind TEXT,due INTEGER,attempt INTEGER DEFAULT 0,lease TEXT,done INTEGER DEFAULT 0,PRIMARY KEY(owner,id));`)
  if (!db.prepare('SELECT id FROM keys').get())
    db.prepare('INSERT OR IGNORE INTO keys VALUES(1,?)').run(JSON.stringify(generateVAPIDKeys()))
  const vapidDetails = {
    ...JSON.parse(db.prepare('SELECT pair FROM keys').get()!.pair as string),
    subject: process.env.VAPID_SUBJECT || 'https://github.com/bigabambasta-max/auto-tracker',
  }
  function sync(raw: z.infer<typeof requestSchema>) {
    const { device, token, alarms, test, delivery } = requestSchema.parse(raw)
    const owner = hash(token)
    if (!device) {
      db.prepare('DELETE FROM devices WHERE owner=?').run(owner)
      return true
    }
    return db.transaction(() => {
      const prev = db.prepare('SELECT lastTest FROM devices WHERE owner=?').get(owner)
      if (test && Number(prev?.lastTest ?? 0) > Date.now() - 60000) {
        return false
      }
      db.prepare(
        'INSERT INTO devices VALUES(?,?,?,?) ON CONFLICT(owner) DO UPDATE SET device=excluded.device,endpoint=excluded.endpoint,lastTest=excluded.lastTest',
      ).run(
        owner,
        JSON.stringify(device),
        hash(device.endpoint),
        test ? Date.now() : Number(prev?.lastTest ?? 0),
      )
      if (delivery)
        db.prepare('INSERT OR REPLACE INTO windows VALUES(?,?)').run(
          owner,
          JSON.stringify(delivery),
        )
      const keep = new Set(alarms.map((a) => a.id))
      for (const row of db.prepare("SELECT id FROM jobs WHERE owner=? AND kind!='test'").all(owner))
        if (!keep.has(String(row.id)))
          db.prepare('DELETE FROM jobs WHERE owner=? AND id=?').run(owner, row.id)
      for (const a of alarms)
        db.prepare(
          'INSERT INTO jobs(owner,id,kind,due) VALUES(?,?,?,?) ON CONFLICT(owner,id) DO UPDATE SET due=excluded.due WHERE done=0 AND attempt=0',
        ).run(owner, a.id, a.kind, a.when)
      if (test)
        db.prepare("INSERT OR REPLACE INTO jobs(owner,id,kind,due) VALUES(?,'test','test',0)").run(
          owner,
        )
      return true
    })
  }
  async function deliver(device: Device, body: string, id: string, ttl: number) {
    try {
      const message = generateRequestDetails(
        device,
        JSON.stringify({ body, tag: id, page: 'home' }),
        { TTL: ttl, vapidDetails },
      )
      const headers = new Headers()
      for (const [name, value] of Object.entries(message.headers)) {
        if (name.toLowerCase() !== 'content-length') headers.set(name, String(value))
      }
      const res = await fetch(device.endpoint, {
        method: 'POST',
        headers,
        body: new Uint8Array(message.body!),
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      })
      return res.status
    } catch (e) {
      return (e as { statusCode?: number }).statusCode ?? 0
    }
  }
  async function tick(send = deliver, now = Date.now()) {
    const jobs = db
      .prepare('SELECT owner,id FROM jobs WHERE done=0 AND due<=? ORDER BY due LIMIT 20')
      .all(now)
    return Promise.all(
      jobs.map(async (j) => {
        // Window check applies to late jobs, odometer triggers and retries as well.
        let ttl = 86400
        if (j.id !== 'test') {
          const plan = db.prepare('SELECT rule FROM windows WHERE owner=?').get(j.owner)
          if (plan) {
            const { inside, until } = windowAt(now, JSON.parse(String(plan.rule)))
            if (!inside) {
              db.prepare('UPDATE jobs SET due=? WHERE owner=? AND id=? AND due<=? AND done=0').run(
                Math.max(until, now + 1000),
                j.owner,
                j.id,
                now,
              )
              return 'deferred'
            }
            ttl = Math.max(0, Math.floor((until - now) / 1000))
          }
        }
        const lease = randomUUID()
        const job = db
          .prepare(
            'UPDATE jobs SET lease=?,attempt=attempt+1,due=? WHERE owner=? AND id=? AND done=0 AND due<=? RETURNING *',
          )
          .get(lease, now + 60000, j.owner, j.id, now)
        if (!job) return
        const d = db.prepare('SELECT device FROM devices WHERE owner=?').get(j.owner)
        if (!d) return
        const status = outcome(
          await send(
            JSON.parse(String(d.device)),
            messages[job.kind as Alarm['kind'] | 'test'],
            String(j.id),
            ttl,
          ),
          Number(job.attempt),
        )
        if (status === 'expired')
          db.prepare('DELETE FROM devices WHERE owner=? AND device=?').run(j.owner, d.device)
        else
          db.prepare('UPDATE jobs SET done=?,due=? WHERE lease=?').run(
            status === 'waiting' ? 0 : status === 'failed' ? 2 : 1,
            now + 60000 * 2 ** Number(job.attempt),
            lease,
          )
        return status
      }),
    )
  }
  function testStatus(token: string) {
    const row = db
      .prepare("SELECT done,attempt FROM jobs WHERE owner=? AND id='test'")
      .get(hash(token))
    if (!row) return 'expired'
    return row.done === 2 ? 'failed' : row.done === 1 ? 'accepted' : 'pending'
  }
  return {
    sync,
    tick,
    testStatus,
    publicKey: vapidDetails.publicKey as string,
    close: () => db.close(),
  }
}
let queue: ReturnType<typeof createQueue> | undefined
export function serverQueue() {
  mkdirSync('.care', { recursive: true, mode: 0o700 })
  return (queue ??= createQueue('.care/alerts.sqlite'))
}
