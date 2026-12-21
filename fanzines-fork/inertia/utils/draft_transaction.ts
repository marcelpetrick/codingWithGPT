const STORE = 'drafts'

function openDatabase(name: string, mode: IDBTransactionMode) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 1)
    request.onupgradeneeded = () => {
      // Probing for a legacy draft must never create a database.
      if (mode === 'readonly') return request.transaction?.abort()
      request.result.createObjectStore(STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => {
      request.onsuccess = () => request.result.close()
      reject(new Error('Draft storage blocked'))
    }
  })
}

export async function draftTransaction<T>(
  name: string,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => () => T
): Promise<T> {
  const db = await openDatabase(name, mode)
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      tx.onabort = () => reject(tx.error)
      const result = run(tx.objectStore(STORE))
      tx.oncomplete = () => {
        try {
          resolve(result())
        } catch (error) {
          reject(error)
        }
      }
    })
  } finally {
    db.close()
  }
}
