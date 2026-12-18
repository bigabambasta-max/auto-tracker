import type { Task } from './care'
import { Temporal as T } from '@js-temporal/polyfill'
function fold(line: string) {
  let result = '',
    length = 0
  const encoder = new TextEncoder()
  for (const c of line) {
    const bytes = encoder.encode(c).length
    if (length + bytes > 75) {
      result += '\r\n '
      length = 1
    }
    result += c
    length += bytes
  }
  return result
}
function stamp(t: number) {
  return new Date(t).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
}
export function eventFile(t: Task, hour: number, zone = T.Now.timeZoneId(), minute = 0) {
  if (!t.day) throw Error('Для календаря нужна дата')
  const start = T.PlainDate.from(t.day).toZonedDateTime({
    timeZone: zone,
    plainTime: new T.PlainTime(hour, minute),
  })
  const summary = t.name
    .replace(/\\/g, '\\\\')
    .replace(/[\r\n]+/g, ' ')
    .replace(/[,;]/g, '\\$&')
  const alarms = (t.ahead ? [t.ahead, 0] : [0]).flatMap((d) => [
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:' + summary,
    'TRIGGER:' + (d ? '-P' + d + 'D' : 'PT0S'),
    'END:VALARM',
  ])
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AutoMate//Care//RU',
    'BEGIN:VEVENT',
    'UID:' + t.id + '@auto-tracker.local',
    'DTSTAMP:' + stamp(Date.now()),
    'DTSTART:' + stamp(start.epochMilliseconds),
    'DTEND:' + stamp(start.add({ minutes: 30 }).epochMilliseconds),
    'SUMMARY:' + summary,
    ...alarms,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n')
}
