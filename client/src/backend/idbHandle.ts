// 旧库的 recents 数组保留为只读来源。新库逐条存句柄，增删时无需重新序列化其他旧句柄。
const DB_NAME = 'markbook'
const RECENTS_DB = 'markbook-recents'
const STORE = 'handles'
const LEGACY_KEY = 'recents'
const ENTRY_PREFIX = 'recent:'
const CAP = 8

type StoredSource = { name: string; kind: string; handle: unknown; openedAt?: number }
export interface RecentEntry extends StoredSource { key: string }
type RemovedSource = { key: string; removed: true }

function openDb(database: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const idb = (globalThis as { indexedDB?: IDBFactory }).indexedDB
    if (!idb) { reject(new Error('no indexedDB')); return }
    const req = idb.open(database, 1)
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE) }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function transact<T>(
  database: string,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore, setResult: (value: T) => void) => void,
): Promise<T> {
  const db = await openDb(database)
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      let result: T
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
      try {
        run(tx.objectStore(STORE), (value) => { result = value })
      } catch (error) {
        tx.abort()
        reject(error)
      }
    })
  } finally {
    db.close()
  }
}

function withStore<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>, database = DB_NAME): Promise<T> {
  return transact(database, mode, (store, setResult) => {
    const req = fn(store)
    req.onsuccess = () => setResult(req.result)
  })
}

function readLegacyRecents(): Promise<RecentEntry[]> {
  // 单独限制旧数据库的等待时间，旧库无响应时仍可显示已经保存的新来源。
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve([]), 1500)
    void withStore<StoredSource[] | undefined>('readonly', (s) => s.get(LEGACY_KEY)).then((list) => {
      resolve(Array.isArray(list) ? list.flatMap((source, index) =>
        typeof source?.name === 'string' && typeof source.kind === 'string' ? [{
          ...source,
          key: 'legacy:' + JSON.stringify([index, source.name, source.kind, source.openedAt]),
        }] : [],
      ) : [])
    }, () => resolve([])).finally(() => clearTimeout(timer))
  })
}

/** 新记录按键的时间顺序置顶，其余旧记录沿用原顺序。 */
export async function loadRecents(): Promise<RecentEntry[]> {
  const [records, legacy] = await Promise.all([
    withStore<(RecentEntry | RemovedSource)[]>('readonly', (s) => s.getAll(), RECENTS_DB)
      .catch((): (RecentEntry | RemovedSource)[] => []),
    readLegacyRecents(),
  ])
  const hidden = new Set(records.filter((record) => 'removed' in record).map((record) => record.key))
  const recent = records.filter((record): record is RecentEntry => !('removed' in record)).reverse()
  return [...recent, ...legacy.filter((source) => !hidden.has(source.key))].slice(0, CAP)
}

function removeSource(store: IDBObjectStore, key: string): void {
  if (key.startsWith(ENTRY_PREFIX)) {
    store.delete(key)
    return
  }
  // 旧记录留在原数组中，用独立标记隐藏。增删其他来源时无需重写整个旧数组。
  store.put({ key, removed: true } satisfies RemovedSource, key)
}

/** 先提交本次打开。其他句柄的同源比较可以慢，但不能挡住写入。 */
export async function saveRecent(handle: unknown, name: string, kind: string, previousKey?: string): Promise<void> {
  const openedAt = Date.now()
  const source = await transact<RecentEntry>(RECENTS_DB, 'readwrite', (store, setResult) => {
    const keys = store.getAllKeys()
    keys.onsuccess = () => {
      const existing = keys.result.filter((key): key is string => typeof key === 'string' && key.startsWith(ENTRY_PREFIX))
      const latest = Number(existing.at(-1)?.slice(ENTRY_PREFIX.length).split(':')[0] ?? 0)
      const order = String(Math.max(openedAt, latest + 1)).padStart(16, '0')
      const key = ENTRY_PREFIX + order + ':' + crypto.randomUUID()
      const entry = { key, name, kind, handle, openedAt }
      store.put(entry, key)
      if (previousKey) removeSource(store, previousKey)
      const kept = existing.filter((item) => item !== previousKey)
      for (const old of kept.slice(0, Math.max(0, kept.length + 1 - CAP))) store.delete(old)
      setResult(entry)
    }
  })
  window.dispatchEvent(new Event('cv:recents'))
  if (previousKey) return
  // 同名来源可能是不同目录，只有浏览器确认是同一个句柄时才去重。
  void loadRecents().then((list) => Promise.allSettled(list
    .filter((other) => other.key !== source.key && other.name === name && other.kind === kind
      && (!other.key.startsWith(ENTRY_PREFIX) || other.key < source.key))
    .map(async (other) => {
      const candidate = handle as { isSameEntry?: (entry: unknown) => Promise<boolean> }
      if (!await candidate.isSameEntry?.(other.handle)) return
      // 比较期间源项可能已被移除或被更新的一次打开替换。
      await transact<void>(RECENTS_DB, 'readwrite', (store) => {
        const saved = store.getKey(source.key)
        saved.onsuccess = () => { if (saved.result) removeSource(store, other.key) }
      })
      window.dispatchEvent(new Event('cv:recents'))
    }))).catch(() => {})
}

/** 按所点击条目的身份移除，即使其他入口刷新了列表，索引变化也不会误删。 */
export async function removeRecent(key: string): Promise<void> {
  await transact<void>(RECENTS_DB, 'readwrite', (store) => removeSource(store, key))
  window.dispatchEvent(new Event('cv:recents'))
}

// ── 上传(只读)快照:Firefox/Safari 无可持久化句柄,改把上传内容缓存进 IndexedDB,
//    刷新后自动重开(只读)。FS Access 选目录/文件时会清掉它(改用句柄)。 ──
const SNAP_KEY = 'upload-snapshot'
export type UploadSnapshot =
  | { kind: 'folder'; name: string; entries: { path: string; content: string; mtime: number }[] }
  | { kind: 'file'; name: string; content: string; mtime: number }

export async function saveUploadSnapshot(snap: UploadSnapshot): Promise<void> {
  try { await withStore('readwrite', (s) => s.put(snap, SNAP_KEY)) } catch { /* ignore */ }
}
export async function loadUploadSnapshot(): Promise<UploadSnapshot | null> {
  try { return ((await withStore('readonly', (s) => s.get(SNAP_KEY))) as UploadSnapshot | undefined) ?? null } catch { return null }
}
export async function clearUploadSnapshot(): Promise<void> {
  try { await withStore('readwrite', (s) => s.delete(SNAP_KEY)) } catch { /* ignore */ }
}
