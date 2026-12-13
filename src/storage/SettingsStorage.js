import { openDatabase } from './database.js';
export const DEFAULT_SETTINGS = {
  pixelCrisp: true, showSoftkeys: true, showSecondaryAction: true,
  hapticsEnabled: true, controllerScale: 1, cloudSyncEnabled: false,
};
export const SettingsStorage = {
  async load() {
    const db = await openDatabase();
    return new Promise((resolve) => {
      const req = db.transaction('settings', 'readonly').objectStore('settings').get('user_prefs');
      req.onsuccess = () => resolve({ ...DEFAULT_SETTINGS, ...(req.result?.value || {}) });
      req.onerror = () => resolve({ ...DEFAULT_SETTINGS });
    });
  },
  async save(partial) {
    const current = await this.load();
    const next = { ...current, ...partial };
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('settings', 'readwrite');
      tx.objectStore('settings').put({ key: 'user_prefs', value: next });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return next;
  },
};
