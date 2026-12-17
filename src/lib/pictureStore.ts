import { useEffect, useState } from 'react'

/**
 * Хранилище картинок из презентаций — IndexedDB. В localStorage (там курсы) картинки
 * не помещаются: у него лимит в несколько мегабайт. Курс хранит только id картинок.
 */

const DB = 'knowex'
const STORE = 'pictures'

let dbPromise: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(STORE)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    dbPromise.catch(() => (dbPromise = null))
  }
  return dbPromise
}

function run<T>(mode: IDBTransactionMode, body: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return open().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE, mode)
        const req = body(tx.objectStore(STORE))
        tx.oncomplete = () => resolve(req ? req.result : undefined)
        tx.onerror = () => reject(tx.error)
        tx.onabort = () => reject(tx.error)
      }),
  )
}

/** Сохранить картинки; ошибки (приватный режим, нет места) не ломают создание курса. */
export async function savePictures(items: { id: string; blob: Blob }[]): Promise<string[]> {
  const saved: string[] = []
  for (const it of items) {
    try {
      await run('readwrite', (s) => s.put(it.blob, it.id))
      saved.push(it.id)
    } catch {
      break
    }
  }
  return saved
}

export async function deletePictures(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  try {
    await run('readwrite', (s) => {
      ids.forEach((id) => s.delete(id))
    })
  } catch {
    // Не страшно: картинка останется в базе браузера, но курс уже удалён.
  }
}

const urls = new Map<string, string>()

/** Адрес картинки для <img>; null — пока грузится или её нет на этом устройстве. */
export function usePictureUrl(id: string | undefined): string | null {
  const [url, setUrl] = useState<string | null>(id ? (urls.get(id) ?? null) : null)
  useEffect(() => {
    if (!id) {
      setUrl(null)
      return
    }
    const cached = urls.get(id)
    if (cached) {
      setUrl(cached)
      return
    }
    let alive = true
    run<Blob>('readonly', (s) => s.get(id) as IDBRequest<Blob>)
      .then((blob) => {
        if (!alive || !(blob instanceof Blob)) return
        const u = URL.createObjectURL(blob)
        urls.set(id, u)
        setUrl(u)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [id])
  return url
}
