/** Tiny promise wrapper around IndexedDB used for temporary image storage. */
const DB_NAME = "lynx-edit-mlbb";
const DB_VERSION = 1;
export type StoreName = "shots" | "skins";

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("shots")) db.createObjectStore("shots", { keyPath: "id" });
      if (!db.objectStoreNames.contains("skins")) db.createObjectStore("skins", { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const db = {
  put: <T extends { id: string }>(store: StoreName, value: T) => tx(store, "readwrite", (s) => s.put(value)).catch(() => undefined),
  getAll: <T>(store: StoreName) => tx<T[]>(store, "readonly", (s) => s.getAll() as IDBRequest<T[]>).catch(() => [] as T[]),
  remove: (store: StoreName, id: string) => tx(store, "readwrite", (s) => s.delete(id)).catch(() => undefined),
  clear: (store: StoreName) => tx(store, "readwrite", (s) => s.clear()).catch(() => undefined),
};
