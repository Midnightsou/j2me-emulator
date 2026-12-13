import { supabase, isSupabaseConfigured, ensureCloudSession } from '../lib/supabase.js';

export async function fetchCloudCatalogue() {
  if (!isSupabaseConfigured || !supabase) return [];

  const { data, error } = await supabase
    .from('games')
    .select('*')
    .order('created_at', { ascending: false });

  if (error || !data) {
    console.warn('Cloud catalogue fetch failed:', error?.message);
    return [];
  }

  return data.map((row) => {
    const { data: urlData } = supabase.storage
      .from('j2me-jars')
      .getPublicUrl(row.jar_path);

    return {
      id: row.id,
      title: row.title,
      coverImage: row.icon_url,
      icon: row.icon_url,
      publisher: row.publisher,
      vendor: row.publisher,
      releaseInfo: row.release_info || {},
      resolution: row.resolution || '240x320',
      nativeWidth: row.native_width || 240,
      nativeHeight: row.native_height || 320,
      genre: row.genre || 'Classic Arcade',
      compatibilityStatus: row.compatibility_status || 'Verified · Cloud Ready',
      deviceProfile: row.device_profile || 'Nokia S40v5 / S60v3 (240×320 QVGA)',
      controlProfile: row.control_profile || 'playstation-midp',
      jarUrl: urlData?.publicUrl || '',
      sha256: row.sha256 || '',
      sizeBytes: row.size_bytes || 0,
      isCloud: true,
    };
  });
}

// Export all IndexedDB RMS key-value pairs created by j2me-web for a game
async function exportLocalRmsSnapshot() {
  return new Promise((resolve) => {
    const req = indexedDB.open('asyncStorage');
    req.onerror = () => resolve({});
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('keyvaluepairs')) {
        db.close();
        resolve({});
        return;
      }
      const tx = db.transaction('keyvaluepairs', 'readonly');
      const store = tx.objectStore('keyvaluepairs');
      const snapshot = {};
      const cursorReq = store.openCursor();

      cursorReq.onsuccess = (e) => {
        const cursor = e.target.result;
        if (cursor) {
          const val = cursor.value;
          snapshot[String(cursor.key)] =
            val instanceof Uint8Array || ArrayBuffer.isView(val)
              ? Array.from(new Uint8Array(val.buffer, val.byteOffset, val.byteLength))
              : val;
          cursor.continue();
        } else {
          db.close();
          resolve(snapshot);
        }
      };
      cursorReq.onerror = () => {
        db.close();
        resolve({});
      };
    };
  });
}

async function importLocalRmsSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return;
  return new Promise((resolve) => {
    const req = indexedDB.open('asyncStorage');
    req.onerror = () => resolve(false);
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('keyvaluepairs')) {
        db.close();
        resolve(false);
        return;
      }
      const tx = db.transaction('keyvaluepairs', 'readwrite');
      const store = tx.objectStore('keyvaluepairs');
      Object.entries(snapshot).forEach(([k, v]) => {
        store.put(Array.isArray(v) ? new Uint8Array(v) : v, k);
      });
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    };
  });
}

export async function pushGameSaveToCloud(game) {
  if (!isSupabaseConfigured || !supabase || !game?.id) return { ok: false, reason: 'not-configured' };
  const user = await ensureCloudSession();
  if (!user) return { ok: false, reason: 'no-session' };

  const rmsPayload = await exportLocalRmsSnapshot();
  if (Object.keys(rmsPayload).length === 0) {
    return { ok: false, reason: 'empty-rms' };
  }

  const { error } = await supabase.from('cloud_saves').upsert(
    {
      user_id: user.id,
      game_id: game.id,
      game_title: game.title || game.id,
      rms_payload: rmsPayload,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,game_id' }
  );

  return error ? { ok: false, reason: error.message } : { ok: true };
}

export async function pullGameSaveFromCloud(gameId) {
  if (!isSupabaseConfigured || !supabase || !gameId) return false;
  const user = await ensureCloudSession();
  if (!user) return false;

  const { data, error } = await supabase
    .from('cloud_saves')
    .select('rms_payload')
    .eq('user_id', user.id)
    .eq('game_id', gameId)
    .maybeSingle();

  if (error || !data?.rms_payload) return false;
  return importLocalRmsSnapshot(data.rms_payload);
}
