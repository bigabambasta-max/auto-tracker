import type { Category, Task } from './care'

// Local lock-screen copy only. Never include a user-entered name or a document.
const labels: Record<Category, string> = {
  ТО: '🛠️ Проверьте срок технического обслуживания.',
  Ремонт: '🔧 Проверьте, нужен ли ремонт автомобиля.',
  Страховка: '🛡️ Проверьте срок действия полиса.',
  Мойка: '🫧 Проверьте, пора ли на мойку.',
  Налог: '🧾 Проверьте срок уплаты налога.',
  Шины: '🛞 Проверьте напоминание о шинах.',
  Прочее: '🚗 Проверьте запланированное дело.',
}
export function lockLabel(t: Pick<Task, 'category' | 'name'>) {
  return t.category === 'ТО' && /масл/i.test(t.name)
    ? '🛢️ Проверьте срок замены масла.'
    : labels[t.category]
}
