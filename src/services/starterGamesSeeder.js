import { GameStorage } from '../storage/GameStorage.js';

const SEED_FLAG_KEY = 'j2me_starter_pack_v1_seeded';
let seedScheduled = false;

export function scheduleStarterGamesSeed(onSeeded) {
  if (seedScheduled) return;
  try {
    if (typeof localStorage === 'undefined' || localStorage.getItem(SEED_FLAG_KEY) === 'true') return;
  } catch {
    // Continue with a single in-memory attempt when storage is unavailable.
  }
  seedScheduled = true;

  const runSeed = async () => {
    try {
      const indexUrl = `${import.meta.env.BASE_URL}starter-games/index.json`;
      const response = await fetch(indexUrl);
      if (!response.ok) {
        seedScheduled = false;
        return;
      }
      const entries = await response.json();
      if (!Array.isArray(entries)) {
        seedScheduled = false;
        return;
      }
      let importedAny = false;

      for (const item of entries) {
        if (!item || typeof item.file !== 'string' || !item.file.endsWith('.jar')) continue;
        try {
          const jarUrl = `${import.meta.env.BASE_URL}starter-games/${encodeURIComponent(item.file)}`;
          const jarResponse = await fetch(jarUrl);
          if (!jarResponse.ok) continue;
          await GameStorage.importGameFiles(await jarResponse.arrayBuffer(), null, {
            ...item,
            fileName: item.file,
            isStarter: true,
          });
          importedAny = true;
        } catch {
          // One unavailable or invalid optional archive must not block other entries.
        }
      }

      try {
        localStorage.setItem(SEED_FLAG_KEY, 'true');
      } catch {
        // The module-level guard still prevents duplicate attempts this session.
      }
      if (importedAny) await onSeeded?.();
    } catch {
      // Keep the flag unset so an offline first visit can retry next session.
      seedScheduled = false;
    }
  };

  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    window.requestIdleCallback(() => void runSeed(), { timeout: 2500 });
  } else {
    setTimeout(() => void runSeed(), 800);
  }
}
