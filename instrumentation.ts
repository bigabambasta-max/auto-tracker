export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { serverQueue } = await import('./lib/queue')
    const tick = () =>
      serverQueue()
        .tick()
        .catch(() => console.error('Не удалось обработать очередь уведомлений'))
    setInterval(tick, 30000).unref()
    await tick()
  }
}
