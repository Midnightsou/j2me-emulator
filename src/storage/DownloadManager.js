import { GameStorage } from './GameStorage.js';

const DOWNLOAD_EVENT = 'j2me-downloads-changed';
const activeDownloads = new Map(); // gameId -> { progress: 0..100, status: 'downloading' | 'error', error?: string }
const cachedIdsCache = new Set();

function emitChange() {
  window.dispatchEvent(new CustomEvent(DOWNLOAD_EVENT));
}

export async function refreshCachedGameIds() {
  try {
    if (typeof GameStorage.getAllGames === 'function') {
      const games = await GameStorage.getAllGames();
      cachedIdsCache.clear();
      games.forEach((g) => {
        if (g?.id) cachedIdsCache.add(g.id);
      });
      emitChange();
    }
  } catch {}
  return new Set(cachedIdsCache);
}

export function isGameDownloaded(gameId) {
  return Boolean(gameId && cachedIdsCache.has(gameId));
}

export function getDownloadState(gameId) {
  return activeDownloads.get(gameId) || null;
}

export function subscribeDownloads(callback) {
  window.addEventListener(DOWNLOAD_EVENT, callback);
  return () => window.removeEventListener(DOWNLOAD_EVENT, callback);
}

export async function downloadGameToLocal(game) {
  if (!game?.id) throw new Error('Invalid game.');

  // Already in IndexedDB? Return immediately
  const existing = await GameStorage.getBinary(game.id).catch(() => null);
  if (existing?.jarBuffer) {
    cachedIdsCache.add(game.id);
    emitChange();
    return existing.jarBuffer;
  }

  if (!game.jarUrl) {
    throw new Error('No download URL available for this game.');
  }

  activeDownloads.set(game.id, { progress: 5, status: 'downloading' });
  emitChange();

  try {
    const response = await fetch(game.jarUrl);
    if (!response.ok) {
      throw new Error(`Download failed (${response.status})`);
    }

    const totalBytes = Number(response.headers.get('content-length')) || game.sizeBytes || 0;
    let jarBuffer;

    if (response.body && typeof response.body.getReader === 'function') {
      const reader = response.body.getReader();
      const chunks = [];
      let received = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.byteLength;
        const pct = totalBytes > 0
          ? Math.min(98, Math.max(10, Math.round((received / totalBytes) * 100)))
          : 50;
        activeDownloads.set(game.id, { progress: pct, status: 'downloading' });
        emitChange();
      }

      const merged = new Uint8Array(received);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      jarBuffer = merged.buffer;
    } else {
      jarBuffer = await response.arrayBuffer();
    }

    await GameStorage.saveGame(
      {
        ...game,
        isLocal: true,
        downloadedAt: Date.now(),
      },
      jarBuffer
    );

    activeDownloads.delete(game.id);
    cachedIdsCache.add(game.id);
    emitChange();
    return jarBuffer;
  } catch (err) {
    activeDownloads.set(game.id, {
      progress: 0,
      status: 'error',
      error: err?.message || 'Download failed',
    });
    emitChange();
    throw err;
  }
}
