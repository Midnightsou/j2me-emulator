import { openDatabase } from './database.js';

const EMPTY_SUMMARY = { hasSave: false, storeCount: 0, totalBytes: 0, lastSavedAt: null };

export const SaveManager = {
  async loadRmsFilesForRuntime(gameId) {
    if (!gameId) return [];
    const records = await this.listStoresForGame(gameId);
    return records.map((record) => ({ name: record.storeName, bytes: record.bytes }));
  },

  async listStoresForGame(gameId) {
    if (!gameId) return [];
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const range = IDBKeyRange.bound([gameId, ''], [gameId, '\uffff']);
      const req = db.transaction('rms', 'readonly').objectStore('rms').getAll(range);
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },

  async writeRmsStore(gameId, storeName, bytes) {
    if (!gameId || !storeName || !(bytes instanceof ArrayBuffer)) return null;
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('rms', 'readwrite');
      const store = tx.objectStore('rms');
      let updatedRecord;
      const getReq = store.get([gameId, storeName]);
      getReq.onsuccess = () => {
        const now = Date.now();
        updatedRecord = {
          gameId,
          storeName,
          bytes,
          byteLength: bytes.byteLength,
          revision: (getReq.result?.revision || 0) + 1,
          updatedAt: now,
          syncStatus: 'dirty',
        };
        store.put(updatedRecord);
      };
      getReq.onerror = () => reject(getReq.error);
      tx.oncomplete = () => resolve(updatedRecord);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('RMS save transaction aborted.'));
    });
  },

  async getSaveSummary(gameId) {
    const stores = await this.listStoresForGame(gameId);
    if (!stores.length) return EMPTY_SUMMARY;
    return stores.reduce((summary, record) => ({
      hasSave: true,
      storeCount: summary.storeCount + 1,
      totalBytes: summary.totalBytes + (record.byteLength || record.bytes?.byteLength || 0),
      lastSavedAt: Math.max(summary.lastSavedAt || 0, record.updatedAt || 0),
    }), { ...EMPTY_SUMMARY });
  },

  async getAllSaveSummaries() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const req = db.transaction('rms', 'readonly').objectStore('rms').getAll();
      req.onsuccess = () => {
        const summaries = {};
        for (const record of req.result || []) {
          const summary = summaries[record.gameId] ||= { ...EMPTY_SUMMARY, hasSave: true };
          summary.storeCount += 1;
          summary.totalBytes += record.byteLength || record.bytes?.byteLength || 0;
          summary.lastSavedAt = Math.max(summary.lastSavedAt || 0, record.updatedAt || 0);
        }
        resolve(summaries);
      };
      req.onerror = () => reject(req.error);
    });
  },

  async clearGameSaves(gameId) {
    if (!gameId) return;
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('rms', 'readwrite');
      tx.objectStore('rms').delete(IDBKeyRange.bound([gameId, ''], [gameId, '\uffff']));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },
};
