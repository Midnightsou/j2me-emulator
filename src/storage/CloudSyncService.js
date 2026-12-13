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

export async function backupUserJarToCloud(game, jarBuffer) {
  if (!isSupabaseConfigured || !supabase || !game?.id || !jarBuffer) return { ok: false };
  const user = await ensureCloudSession();
  if (!user) return { ok: false, reason: 'auth-required' };

  const storagePath = `${user.id}/${game.id}.jar`;
  const { error: uploadErr } = await supabase.storage
    .from('user-jars')
    .upload(storagePath, jarBuffer, {
      contentType: 'application/java-archive',
      upsert: true,
    });

  if (uploadErr) return { ok: false, reason: uploadErr.message };

  const { error: dbErr } = await supabase.from('user_jars').upsert({
    id: game.id,
    user_id: user.id,
    title: game.title || game.id,
    publisher: game.publisher || game.vendor || 'Custom J2ME',
    resolution: game.resolution || '240x320',
    storage_path: storagePath,
    size_bytes: jarBuffer.byteLength,
    sha256: game.sha256 || null,
  });

  return dbErr ? { ok: false, reason: dbErr.message } : { ok: true };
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
