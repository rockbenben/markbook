/** 浏览器文件 API 可能一直不返回，取消时先结束等待，底层读取由调用方防止迟到的结果生效。 */
export async function abortable<T>(signal: AbortSignal, run: () => Promise<T>): Promise<T> {
  signal.throwIfAborted()
  let onAbort: () => void = () => {}
  const cancelled = new Promise<never>((_, reject) => {
    onAbort = () => reject(signal.reason)
    signal.addEventListener('abort', onAbort, { once: true })
  })
  try {
    return await Promise.race([run(), cancelled])
  } finally {
    signal.removeEventListener('abort', onAbort)
  }
}
