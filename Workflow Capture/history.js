const LIMIT = 20;
const MAX_BYTES = 256 * 1024 * 1024;
let connection;

function database() {
  if (!connection) {
    connection = new Promise((resolve, reject) => {
      const request = indexedDB.open('branchstill-captures', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('entries', {keyPath:'id'});
        request.result.createObjectStore('files');
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); connection = undefined; };
        resolve(db);
      };
      request.onerror = () => { connection = undefined; reject(request.error); };
    });
  }
  return connection;
}

async function transaction(mode, operation, signal) {
  const db = await database();
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['entries','files'], mode);
    const abort = () => tx.abort();
    signal?.addEventListener('abort', abort, {once:true});
    let result;
    tx.oncomplete = () => { signal?.removeEventListener('abort', abort); resolve(result?.()); };
    tx.onabort = () => { signal?.removeEventListener('abort', abort); reject(tx.error || Error('History update interrupted.')); };
    result = operation(tx.objectStore('entries'), tx.objectStore('files'));
  });
}

export function listHistory() {
  return transaction('readonly', entries => {
    const request = entries.getAll();
    return () => request.result.sort((a,b) => b.created-a.created);
  });
}

export function saveHistory(entry, blob, signal) {
  if (blob.size > MAX_BYTES) throw Error('Capture exceeds the history storage limit.');
  return transaction('readwrite', (entries, files) => {
    const request = entries.getAll();
    request.onsuccess = () => {
      const older = request.result.filter(item => item.id !== entry.id).sort((a,b) => a.created-b.created);
      let total = blob.size + older.reduce((sum,item) => sum+item.bytes,0);
      while (older.length >= LIMIT || total > MAX_BYTES) {
        const oldest = older.shift();
        entries.delete(oldest.id);
        files.delete(oldest.id);
        total -= oldest.bytes;
      }
      entries.put({...entry, bytes:blob.size});
      files.put(blob,entry.id);
    };
  }, signal);
}

export function readHistory(id) {
  return transaction('readonly', (entries, files) => {
    const entry = entries.get(id), blob = files.get(id);
    return () => ({entry:entry.result, blob:blob.result});
  });
}

export function deleteHistory(id) {
  return transaction('readwrite', (entries,files) => { entries.delete(id); files.delete(id); });
}

export function clearHistory() {
  return transaction('readwrite', (entries,files) => { entries.clear(); files.clear(); });
}
