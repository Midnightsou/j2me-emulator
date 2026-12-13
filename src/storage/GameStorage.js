import { openDatabase } from './database.js';
import { inspectJarFile } from '../services/gameMetadata.js';
import { getGenreAccent } from '../services/genreClassifier.js';

export const GameStorage = {
  async listGames() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const req = db.transaction('games', 'readonly').objectStore('games').getAll();
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => (b.importedAt || 0) - (a.importedAt || 0)));
      req.onerror = () => reject(req.error);
    });
  },
  async getGame(id) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const req = db.transaction('games', 'readonly').objectStore('games').get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  },
  async getBinary(gameId) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const req = db.transaction('binaries', 'readonly').objectStore('binaries').get(gameId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  },
  async importGameFiles(jarFileOrBuffer, jadFile = null, metaOverride = {}) {
    const fileName = metaOverride.fileName || jarFileOrBuffer?.name || 'game.jar';
    const parsed = await inspectJarFile(jarFileOrBuffer, fileName, jadFile);
    const db = await openDatabase();
    const existing = await this.getGame(parsed.id);
    const now = Date.now();
    const resolvedGenre = metaOverride.genre ||
      (existing?.genre && existing.genre !== 'Imported' ? existing.genre : parsed.genre);
    const record = {
      id: parsed.id, sha256: parsed.sha256,
      title: metaOverride.title || parsed.title,
      vendor: metaOverride.vendor || parsed.vendor,
      description: metaOverride.description || parsed.description || existing?.description || '',
      version: parsed.version, midp: parsed.midp, cldc: parsed.cldc,
      midlets: parsed.midlets, mainClass: parsed.mainClass,
      resolution: parsed.resolution, nativeWidth: parsed.nativeWidth, nativeHeight: parsed.nativeHeight,
      fileSize: parsed.fileSize, fileName: parsed.fileName,
      genre: resolvedGenre, accentColor: getGenreAccent(resolvedGenre),
      coverImage: metaOverride.coverImage || parsed.coverImage || existing?.coverImage || null,
      isStarter: Boolean(metaOverride.isStarter || existing?.isStarter),
      isLocal: true, isFavourite: existing?.isFavourite || false,
      importedAt: existing?.importedAt || now, lastPlayedAt: existing?.lastPlayedAt || null,
      syncStatus: 'local-only',
    };
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['games', 'binaries'], 'readwrite');
      tx.objectStore('games').put(record);
      tx.objectStore('binaries').put({ gameId: parsed.id, jarBuffer: parsed.arrayBuffer, updatedAt: now });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return { record, isDuplicate: Boolean(existing) };
  },
  async updateCoverImage(id, coverImage) {
    if (!id || !coverImage) return null;
    const db = await openDatabase();
    const game = await this.getGame(id);
    if (!game) return null;
    const updated = { ...game, coverImage };
    await new Promise((resolve, reject) => {
      const tx = db.transaction('games', 'readwrite');
      tx.objectStore('games').put(updated);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return updated;
  },
  async toggleFavourite(id) {
    const db = await openDatabase();
    const game = await this.getGame(id);
    if (!game) return null;
    const updated = { ...game, isFavourite: !game.isFavourite };
    await new Promise((resolve, reject) => {
      const tx = db.transaction('games', 'readwrite');
      tx.objectStore('games').put(updated);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return updated;
  },
  async markPlayed(id) {
    const db = await openDatabase();
    const game = await this.getGame(id);
    if (!game) return null;
    const updated = { ...game, lastPlayedAt: Date.now() };
    await new Promise((resolve, reject) => {
      const tx = db.transaction('games', 'readwrite');
      tx.objectStore('games').put(updated);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return updated;
  },
  async deleteGame(id) {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['games', 'binaries', 'controlProfiles', 'rms'], 'readwrite');
      tx.objectStore('games').delete(id);
      tx.objectStore('binaries').delete(id);
      tx.objectStore('controlProfiles').delete(id);
      tx.objectStore('rms').delete(IDBKeyRange.bound([id, ''], [id, '\uffff']));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },
};
