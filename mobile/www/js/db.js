const DB_NAME = 'vynl-mobile';
const DB_VERSION = 3;
const LIBRARY_STORES = ['audio', 'covers'];
const STORES = [...LIBRARY_STORES, 'backgrounds', 'handles'];
const BACKGROUND_KEY = 'app';

let dbPromise = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const name of STORES) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('IndexedDB indisponível'));
    });
  }
  return dbPromise;
}

async function run(storeName, mode, operation) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const store = transaction.objectStore(storeName);
    let request;
    try {
      request = operation(store);
    } catch (error) {
      reject(error);
      return;
    }
    transaction.oncomplete = () => resolve(request ? request.result : undefined);
    transaction.onerror = () => reject(transaction.error || request?.error || new Error('Falha no banco'));
    transaction.onabort = () => reject(transaction.error || new Error('Operação cancelada'));
  });
}

export function putAudio(id, blob) {
  return run('audio', 'readwrite', (store) => store.put(blob, id));
}

export function getAudio(id) {
  return run('audio', 'readonly', (store) => store.get(id));
}

export function deleteAudio(id) {
  return run('audio', 'readwrite', (store) => store.delete(id));
}

export function putCover(id, blob) {
  return run('covers', 'readwrite', (store) => store.put(blob, id));
}

export function getCover(id) {
  return run('covers', 'readonly', (store) => store.get(id));
}

export function deleteCover(id) {
  return run('covers', 'readwrite', (store) => store.delete(id));
}

export function putBackground(blob) {
  return run('backgrounds', 'readwrite', (store) => store.put(blob, BACKGROUND_KEY));
}

export function getBackground() {
  return run('backgrounds', 'readonly', (store) => store.get(BACKGROUND_KEY));
}

export function deleteBackground() {
  return run('backgrounds', 'readwrite', (store) => store.delete(BACKGROUND_KEY));
}

export function clearLibraryData() {
  return Promise.all(LIBRARY_STORES.map((name) => run(name, 'readwrite', (store) => store.clear())));
}

// Handles de pastas (File System Access API) para varredura em navegadores desktop.
export function putFolderHandle(key, handle) {
  return run('handles', 'readwrite', (store) => store.put(handle, key));
}

export function getFolderHandle(key) {
  return run('handles', 'readonly', (store) => store.get(key));
}

export function getAllFolderHandles() {
  return run('handles', 'readonly', (store) => store.getAllKeys()).then((keys) =>
    Promise.all((keys || []).map((key) => getFolderHandle(key).then((handle) => ({ key, handle }))))
  );
}

export function deleteFolderHandle(key) {
  return run('handles', 'readwrite', (store) => store.delete(key));
}

export function clearFolderHandles() {
  return run('handles', 'readwrite', (store) => store.clear());
}

export async function storageEstimate() {
  try {
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      return await navigator.storage.estimate();
    }
  } catch {
    /* ignora */
  }
  return null;
}
