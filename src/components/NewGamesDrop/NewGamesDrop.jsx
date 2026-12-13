import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BUNDLED_GAMES } from '../../catalogue/bundledGames.js';
import { downloadGameToLocal } from '../../storage/DownloadManager.js';
import './NewGamesDrop.css';

const SEEN_IDS_KEY = 'j2me_seen_game_ids_v1';
const INTRO_SEEN_KEY = 'j2me_nostalgia_intro_seen_v1';
const DEFAULT_DROP_COUNT = 6;

export default function NewGamesDrop({ forceOpen = false, onClose }) {
  const navigate = useNavigate();
  const [visible, setVisible] = useState(false);
  const [launchingId, setLaunchingId] = useState(null);

  // Latest games added (explicitly flagged isNew, or the newest entries appended to BUNDLED_GAMES)
  const latestGames = useMemo(() => {
    const flagged = BUNDLED_GAMES.filter((g) => g.isNew);
    if (flagged.length > 0) return flagged.slice().reverse();
    return BUNDLED_GAMES.slice(-DEFAULT_DROP_COUNT).reverse();
  }, []);

  useEffect(() => {
    if (forceOpen) {
      setVisible(true);
      return undefined;
    }

    try {
      // Wait until the first-visit phone promo intro has been seen so two modals never stack
      if (localStorage.getItem(INTRO_SEEN_KEY) !== '1') return undefined;

      const rawSeen = localStorage.getItem(SEEN_IDS_KEY);
      if (!rawSeen) {
        // First time tracking: record current library so future additions trigger automatically
        localStorage.setItem(SEEN_IDS_KEY, JSON.stringify(BUNDLED_GAMES.map((g) => g.id)));
        return undefined;
      }

      const seenSet = new Set(JSON.parse(rawSeen));
      const unseenNew = BUNDLED_GAMES.filter((g) => !seenSet.has(g.id));
      if (unseenNew.length > 0) {
        const timer = setTimeout(() => setVisible(true), 700);
        return () => clearTimeout(timer);
      }
    } catch {}
    return undefined;
  }, [forceOpen]);

  if (!visible || latestGames.length === 0) return null;

  function markAllSeenAndClose() {
    try {
      localStorage.setItem(SEEN_IDS_KEY, JSON.stringify(BUNDLED_GAMES.map((g) => g.id)));
    } catch {}
    setVisible(false);
    if (onClose) onClose();
  }

  async function handlePlayNow(game) {
    if (!game || launchingId) return;
    setLaunchingId(game.id);
    try {
      await downloadGameToLocal(game);
    } catch {}
    setLaunchingId(null);
    markAllSeenAndClose();
    navigate(`/player/${game.id}`);
  }

  return (
    <div className="newdrop-backdrop" role="dialog" aria-modal="true" aria-label="New Games Added">
      <div className="newdrop-modal">
        <div className="newdrop-header">
          <div>
            <span className="newdrop-badge">NEW VAULT DROP · {latestGames.length} TITLES</span>
            <h3>Fresh Classics Added</h3>
            <p>Download once to IndexedDB and play offline anytime.</p>
          </div>
          <button
            type="button"
            className="newdrop-close"
            aria-label="Close new games popup"
            onClick={markAllSeenAndClose}
          >
            ✕
          </button>
        </div>

        <div className="newdrop-list">
          {latestGames.map((game) => {
            const thumb = game.icon || game.coverImage;
            const size = game.downloadInfo?.sizeLabel || '240×320';
            return (
              <div key={game.id} className="newdrop-item">
                <div className="newdrop-icon">
                  {thumb ? (
                    <img src={thumb} alt={game.title} />
                  ) : (
                    <span>{(game.title || 'J2').slice(0, 2).toUpperCase()}</span>
                  )}
                </div>

                <div className="newdrop-meta">
                  <h4>{game.title}</h4>
                  <span>
                    {game.publisher || 'Classic J2ME'} · {size}
                  </span>
                </div>

                <button
                  type="button"
                  className="newdrop-play-btn"
                  disabled={launchingId === game.id}
                  onClick={() => handlePlayNow(game)}
                >
                  {launchingId === game.id ? 'Loading...' : 'Play →'}
                </button>
              </div>
            );
          })}
        </div>

        <div className="newdrop-footer">
          <button
            type="button"
            className="newdrop-btn-all"
            onClick={() => {
              markAllSeenAndClose();
              navigate('/explore');
            }}
          >
            Browse Full Vault ({BUNDLED_GAMES.length})
          </button>
        </div>
      </div>
    </div>
  );
}
