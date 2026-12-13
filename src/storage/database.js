const DB_NAME = 'j2me_player_db';
const DB_VERSION = 1;

export function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('games')) {
        const gamesStore = db.createObjectStore('games', { keyPath: 'id' });
        gamesStore.createIndex('lastPlayedAt', 'lastPlayedAt', { unique: false });
        gamesStore.createIndex('isFavourite', 'isFavourite', { unique: false });
      }
      if (!db.objectStoreNames.contains('binaries')) db.createObjectStore('binaries', { keyPath: 'gameId' });
      if (!db.objectStoreNames.contains('rms')) db.createObjectStore('rms', { keyPath: ['gameId', 'storeName'] });
      if (!db.objectStoreNames.contains('controlProfiles')) db.createObjectStore('controlProfiles', { keyPath: 'gameId' });
      if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings', { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function requestPersistentStorage() {
  if (navigator.storage?.persist) {
    try { return await navigator.storage.persist(); } catch { return false; }
  }
  return false;
}
