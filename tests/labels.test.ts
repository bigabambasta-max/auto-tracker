import { test, expect } from 'vitest'
import { categories } from '../lib/care'
import { lockLabel } from '../lib/labels'
test('Each reminder category and oil have distinct private icons', () => {
  const labels = categories.map((category) => lockLabel({ category, name: 'Секрет' }))
  labels.push(lockLabel({ category: 'ТО', name: 'Секрет · замена масла' }))
  expect(labels.at(-1)).toMatch(/^🛢️ /)
  expect(labels.join('')).not.toContain('Секрет')
  expect(new Set(labels.map((x) => x.split(' ')[0])).size).toBe(8)
  for (const x of labels) expect(x).toMatch(/^\p{Extended_Pictographic}\uFE0F? /u)
})
