import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  downloadGameToLocal,
  getDownloadState,
  isGameDownloaded,
  refreshCachedGameIds,
  subscribeDownloads,
} from '../../storage/DownloadManager.js';
import SaberProgress from '../SaberProgress/SaberProgress.jsx';

export default function GameActionButton({ game }) {
  const navigate = useNavigate();
  const [downloaded, setDownloaded] = useState(() => isGameDownloaded(game?.id));
  const [dlState, setDlState] = useState(() => getDownloadState(game?.id));

  useEffect(() => {
    void refreshCachedGameIds();
    return subscribeDownloads(() => {
      setDownloaded(isGameDownloaded(game?.id));
      setDlState(getDownloadState(game?.id));
    });
  }, [game?.id]);

  if (!game) return null;

  const isDownloading = dlState?.status === 'downloading';
  const sizeLabel = game.sizeBytes
    ? ` (${Math.max(1, Math.round(game.sizeBytes / 1024))} KB)`
    : '';

  async function handleAction(e) {
    e.preventDefault();
    e.stopPropagation();

    if (downloaded || game.isLocal) {
      navigate(`/player/${game.id}`);
      return;
    }

    if (isDownloading) return;

    try {
      await downloadGameToLocal(game);
    } catch {}
  }

  if (isDownloading) {
    return <SaberProgress percent={dlState.progress || 8} label="Downloading" />;
  }

  return (
    <button
      type="button"
      onClick={handleAction}
      style={{
        width: '100%',
        height: '36px',
        borderRadius: '999px',
        border: downloaded || game.isLocal ? 'none' : '1.5px solid #f8fafc',
        background: downloaded || game.isLocal ? '#f8fafc' : '#141416',
        color: downloaded || game.isLocal ? '#09090b' : '#f8fafc',
        fontSize: '12px',
        fontWeight: 800,
        cursor: 'pointer',
        padding: '0 14px',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px',
      }}
    >
      <span>
        {downloaded || game.isLocal
          ? 'Play'
          : dlState?.status === 'error'
            ? 'Retry Download'
            : `Download${sizeLabel}`}
      </span>
    </button>
  );
}
