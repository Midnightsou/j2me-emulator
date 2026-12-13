const STORAGE_KEY = 'j2me_favourited_game_ids_v1';
const EVENT_NAME = 'j2me-favorites-changed';

export function getFavoriteIds() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function isFavoriteGame(gameId) {
  if (!gameId) return false;
  return getFavoriteIds().includes(gameId);
}

export function toggleFavoriteGame(gameId) {
  if (!gameId) return [];
  const current = new Set(getFavoriteIds());
  if (current.has(gameId)) {
    current.delete(gameId);
  } else {
    current.add(gameId);
  }
  const next = Array.from(current);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: next }));
  } catch {}
  return next;
}

export function subscribeFavorites(callback) {
  function onCustom(e) {
    callback(Array.isArray(e.detail) ? e.detail : getFavoriteIds());
  }
  function onStorage(e) {
    if (e.key === STORAGE_KEY) callback(getFavoriteIds());
  }
  window.addEventListener(EVENT_NAME, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT_NAME, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}
