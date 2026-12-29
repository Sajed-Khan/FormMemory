/* File bytes stay in the extension origin's IndexedDB, never in JSON previews. */
globalThis.FormMemoryFiles = (() => {
  let opening;
  function db() {
    if (!opening) opening = new Promise((resolve, reject) => {
      const request = indexedDB.open('form-memory-files', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('files');
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    return opening;
  }
  async function run(mode, key, value) {
    const database = await db();
    return new Promise((resolve, reject) => {
      const tx = database.transaction('files', mode), store = tx.objectStore('files');
      const r = mode === 'readonly' ? store.get(key) : value === undefined ? store.delete(key) : store.put(value, key);
      tx.oncomplete = () => resolve(r.result); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
    });
  }
  return { get: (scope, key) => run('readonly', JSON.stringify([scope, key])), put: (scope, key, files) => run('readwrite', JSON.stringify([scope, key]), files), remove: (scope, key) => run('readwrite', JSON.stringify([scope, key])) };
})();
