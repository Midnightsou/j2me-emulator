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

async function resolveCandidateUrls(game) {
  const fallbackGame = CATALOGUE_GAMES.find((c) => c.id === game.id);
  const rawUrl = game.jarUrl || fallbackGame?.jarUrl || '';
  const candidates = [];

  if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
    candidates.push(rawUrl);
  }

  const bareFile = rawUrl.split('/').pop()?.split('?')[0] || '';

  if (isSupabaseConfigured && supabase) {
    // 1. Safe parameterized lookup in Supabase 'games' table (handles apostrophes like "Assassin's Creed")
    const { data: allRows } = await supabase
      .from('games')
      .select('id, title, jar_path');

    if (Array.isArray(allRows)) {
      const normalizedTitle = (game.title || '').toLowerCase().trim();
      const match = allRows.find(
        (r) =>
          r.id === game.id ||
          (r.title || '').toLowerCase().trim() === normalizedTitle
      );

      if (match?.jar_path) {
        const cleanPath = match.jar_path.replace(/^\/+/, '');
        const { data } = supabase.storage.from('j2me-jars').getPublicUrl(cleanPath);
        if (data?.publicUrl) candidates.unshift(data.publicUrl);
      }
    }

    // 2. Fallback to bare filename in root of j2me-jars
    if (bareFile) {
      const { data } = supabase.storage.from('j2me-jars').getPublicUrl(bareFile);
      if (data?.publicUrl && !candidates.includes(data.publicUrl)) {
        candidates.push(data.publicUrl);
      }
    }
  }

  return [...new Set(candidates)];
}

export async function downloadGameToLocal(game) {
  if (!game?.id) throw new Error('Invalid game.');

  const existing = await GameStorage.getBinary(game.id).catch(() => null);
  if (existing?.jarBuffer) {
    cachedIdsCache.add(game.id);
    emitChange();
    return existing.jarBuffer;
  }

  activeDownloads.set(game.id, { progress: 8, status: 'downloading' });
  emitChange();

  try {
    const candidateUrls = await resolveCandidateUrls(game);
    if (candidateUrls.length === 0) {
      throw new Error('No download URL found for this game');
    }

    let response = null;
    let workingUrl = '';
    let lastStatus = 0;

    for (const url of candidateUrls) {
      const res = await fetch(url);
      if (res.ok) {
        response = res;
        workingUrl = url;
        break;
      }
      lastStatus = res.status;
    }

    if (!response) {
      throw new Error(`File not found in storage (HTTP ${lastStatus || 400})`);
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
          ? Math.min(98, Math.max(12, Math.round((received / totalBytes) * 100)))
          : 55;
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
      throw new Error('Invalid JAR file returned from server');
    }

    await persistJarToAppDatabase({ ...game, jarUrl: workingUrl }, jarBuffer);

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
