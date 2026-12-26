/** IndexedDB 键值存档；不可用时（隐私模式等）退回内存，游戏照常运行。 */
const mem = new Map<string, unknown>()
let dbp: Promise<IDBDatabase | null> | null = null
export let persistent = true
const open = () => dbp ??= new Promise(res => {
  const fail = () => { persistent = false; res(null) }
  try {
    const r = indexedDB.open('engineer-simulator', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('kv')
    r.onsuccess = () => res(r.result); r.onerror = fail; r.onblocked = fail
  } catch { fail() }
})
export async function load<T>(key: string): Promise<T | undefined> {
  const db = await open()
  if (!db) return mem.get(key) as T
  return new Promise(res => { const q = db.transaction('kv').objectStore('kv').get(key); q.onsuccess = () => res(q.result as T); q.onerror = () => res(undefined) })
}
export async function save(key: string, value: unknown) {
  const v = structuredClone(value)
  mem.set(key, v)
  const db = await open()
  if (db) await new Promise<void>(res => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, key); t.oncomplete = () => res(); t.onerror = () => { persistent = false; res() } })
}
