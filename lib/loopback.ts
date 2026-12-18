export function local(req: Request) {
  const host = req.headers.get('host')
  return (
    !!process.env.AUTO_QWEN_TOKEN &&
    !!host &&
    /^127\.0\.0\.1:\d+$/.test(host) &&
    !req.headers.has('forwarded') &&
    ['127.0.0.1', null].includes(req.headers.get('x-forwarded-for'))
  )
}
