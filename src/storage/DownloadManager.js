import { openDatabase } from './database.js';
import { GameStorage } from './GameStorage.js';
import { installJarForStandalone } from '../emulator/StandaloneJarStorage.js';
import { CATALOGUE_GAMES } from '../catalogue/games.js';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

const DOWNLOAD_EVENT = 'j2me-downloads-changed';
const activeDownloads = new Map();
const cachedIdsCache = new Set();

function emitChange() {
  window.dispatchEvent(new CustomEvent(DOWNLOAD_EVENT));
}

async function persistJarToAppDatabase(game, jarBuffer) {
  const db = await openDatabase();
  const now = Date.now();
  const record = {
    ...game,
    id: game.id,
    isLocal: true,
    importedAt: game.importedAt || now,
    downloadedAt: now,
  };

  await new Promise((resolve, reject) => {
    const tx = db.transaction(['games', 'binaries'], 'readwrite');
    tx.objectStore('games').put(record);
    tx.objectStore('binaries').put({
      gameId: game.id,
      jarBuffer,
      updatedAt: now,
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  await installJarForStandalone(record, jarBuffer).catch(() => {});
}

export async function refreshCachedGameIds() {
  try {
    const games = await GameStorage.listGames();
    cachedIdsCache.clear();
    for (const g of games) {
      if (g?.id) cachedIdsCache.add(g.id);
    }
    emitChange();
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

async function resolveJarUrl(game) {
  const fallbackGame = CATALOGUE_GAMES.find((c) => c.id === game.id);
  const directUrl = game.jarUrl || fallbackGame?.jarUrl || '';

  // Local /games/*.jar path or full URL already present
  if (directUrl) {
    return directUrl;
  }

  // Cloud-only game without jarUrl -> look up jar_path in Supabase
  if (isSupabaseConfigured && supabase) {
    const { data: allRows } = await supabase.from('games').select('id, title, jar_path');
    if (Array.isArray(allRows)) {
      const normTitle = (game.title || '').toLowerCase().trim();
      const match = allRows.find(
        (r) => r.id === game.id || (r.title || '').toLowerCase().trim() === normTitle
      );
      if (match?.jar_path) {
        const cleanPath = match.jar_path.replace(/^\/+/, '');
        const { data } = supabase.storage.from('j2me-jars').getPublicUrl(cleanPath);
        if (data?.publicUrl) return data.publicUrl;
      }
    }
  }

  return '';
}

export async function downloadGameToLocal(game) {
  if (!game?.id) throw new Error('Invalid game.');

  const existing = await GameStorage.getBinary(game.id).catch(() => null);
  if (existing?.jarBuffer) {
    cachedIdsCache.add(game.id);
    emitChange();
    return existing.jarBuffer;
  }

  activeDownloads.set(game.id, { progress: 10, status: 'downloading' });
  emitChange();

  try {
    const resolvedUrl = await resolveJarUrl(game);
    if (!resolvedUrl) {
      throw new Error('No JAR file path found for this game');
    }

    const response = await fetch(resolvedUrl);
    if (!response.ok) {
      throw new Error(`Unable to download game (${response.status})`);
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
          ? Math.min(98, Math.max(15, Math.round((received / totalBytes) * 100)))
          : 60;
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

    if (!jarBuffer || jarBuffer.byteLength < 100) {
      throw new Error('Downloaded file was empty');
    }

    const header = new Uint8Array(jarBuffer.slice(0, 4));
    if (header[0] !== 0x50 || header[1] !== 0x4b) {
      throw new Error('Invalid JAR archive returned');
    }

    await persistJarToAppDatabase({ ...game, jarUrl: resolvedUrl }, jarBuffer);

    activeDownloads.delete(game.id);
    cachedIdsCache.add(game.id);
    emitChange();
    return jarBuffer;
  } catch (err) {
    const msg = err?.message || 'Download failed';
    console.error('[DownloadManager] Error downloading', game.title, err);
    activeDownloads.set(game.id, {
      progress: 0,
      status: 'error',
      error: msg,
    });
    emitChange();
    throw err;
  }
}
