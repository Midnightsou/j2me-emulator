import { supabase, isSupabaseConfigured, ensureCloudSession } from '../lib/supabase.js';

const LOCAL_TS_PREFIX = 'j2me_rms_ts_';

export function getLocalSaveTimestamp(gameId) {
  try {
    return Number(localStorage.getItem(`${LOCAL_TS_PREFIX}${gameId}`)) || 0;
  } catch {
    return 0;
  }
}

export function setLocalSaveTimestamp(gameId, ts = Date.now()) {
  try {
    localStorage.setItem(`${LOCAL_TS_PREFIX}${gameId}`, String(ts));
  } catch {}
}

export async function fetchCloudCatalogue() {
  if (!isSupabaseConfigured || !supabase) return [];

  const { data, error } = await supabase
    .from('games')
    .select('*')
    .order('created_at', { ascending: false });

  if (error || !data) return [];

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
      compatibilityStatus: row.compatibility_status || 'Verified · Offline Ready',
      deviceProfile: row.device_profile || 'Nokia S40v5 / S60v3 (240×320 QVGA)',
      controlProfile: row.control_profile || 'playstation-midp',
      jarUrl: urlData?.publicUrl || '',
      sha256: row.sha256 || '',
      sizeBytes: row.size_bytes || 0,
      isCloud: true,
    };
  });
}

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
  if (!snapshot || typeof snapshot !== 'object') return false;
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
  const rmsPayload = await exportLocalRmsSnapshot();
  if (Object.keys(rmsPayload).length === 0) {
    return { ok: false, reason: 'empty-rms' };
  }

  const nowIso = new Date().toISOString();
  setLocalSaveTimestamp(game.id, Date.parse(nowIso));

  const user = await ensureCloudSession();
  if (!user) return { ok: false, reason: 'offline' };

  const { error } = await supabase.from('cloud_saves').upsert(
    {
      user_id: user.id,
      game_id: game.id,
      game_title: game.title || game.id,
      rms_payload: rmsPayload,
      updated_at: nowIso,
    },
    { onConflict: 'user_id,game_id' }
  );

  return error ? { ok: false, reason: error.message } : { ok: true };
}

// Conflict-safe sync: never overwrite a newer local save with an older cloud save
export async function reconcileCloudSaveInBackground(game) {
  if (!isSupabaseConfigured || !supabase || !game?.id) return { status: 'skipped' };
  const user = await ensureCloudSession();
  if (!user) return { status: 'offline' };

  const { data, error } = await supabase
    .from('cloud_saves')
    .select('rms_payload, updated_at')
    .eq('user_id', user.id)
    .eq('game_id', game.id)
    .maybeSingle();

  if (error || !data?.rms_payload) {
    return { status: 'no-cloud-save' };
  }

  const cloudTs = Date.parse(data.updated_at || 0) || 0;
  const localTs = getLocalSaveTimestamp(game.id);

  if (localTs > cloudTs) {
    // Local progress is newer than cloud -> push local up instead of overwriting!
    await pushGameSaveToCloud(game);
    return { status: 'pushed-newer-local' };
  }

  if (cloudTs > localTs) {
    const applied = await importLocalRmsSnapshot(data.rms_payload);
    if (applied) setLocalSaveTimestamp(game.id, cloudTs);
    return { status: applied ? 'restored-newer-cloud' : 'skipped' };
  }

  return { status: 'in-sync' };
}

export async function listUserCloudSaves() {
  if (!isSupabaseConfigured || !supabase) return [];
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return [];

  const { data, error } = await supabase
    .from('cloud_saves')
    .select('id, game_id, game_title, updated_at')
    .eq('user_id', session.user.id)
    .order('updated_at', { ascending: false });

  return error || !data ? [] : data;
}

export async function deleteCloudSave(saveId) {
  if (!isSupabaseConfigured || !supabase || !saveId) return false;
  const { error } = await supabase.from('cloud_saves').delete().eq('id', saveId);
  return !error;
}

export async function pullGameSaveFromCloud(gameId) {
  const res = await reconcileCloudSaveInBackground({ id: gameId });
  return res?.status === 'restored-newer-cloud';
}

export async function fetchUserCloudJars() {
  if (!isSupabaseConfigured || !supabase) return [];
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return [];

  const { data, error } = await supabase
    .from('user_jars')
    .select('*')
    .eq('user_id', session.user.id)
    .order('created_at', { ascending: false });

  if (error || !data) return [];

  const results = [];
  for (const row of data) {
    const { data: signed } = await supabase.storage
      .from('user-jars')
      .createSignedUrl(row.storage_path, 3600);

    results.push({
      id: row.id,
      title: row.title,
      publisher: row.publisher,
      vendor: row.publisher,
      resolution: row.resolution || '240x320',
      nativeWidth: 240,
      nativeHeight: 320,
      jarUrl: signed?.signedUrl || '',
      sizeBytes: row.size_bytes || 0,
      sha256: row.sha256 || '',
      isUserCloudJar: true,
    });
  }
  return results;
}
