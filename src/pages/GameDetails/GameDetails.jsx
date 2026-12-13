import React, { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CATALOGUE_GAMES } from '../../catalogue/games.js';
import GameActionButton from '../../components/GameActionButton/GameActionButton.jsx';
import FavoriteButton from '../../components/FavoriteButton/FavoriteButton.jsx';

export default function GameDetails({ localGames = [] }) {
  const { id } = useParams();

  const game = useMemo(
    () =>
      localGames.find((g) => g.id === id) ||
      CATALOGUE_GAMES.find((g) => g.id === id) ||
      null,
    [id, localGames]
  );

  if (!game) {
    return (
      <div
        style={{
          maxWidth: '640px',
          margin: '0 auto',
          background: '#09090b',
          color: '#f8fafc',
          border: '1px solid #27272a',
          borderRadius: '16px',
          padding: '24px',
        }}
      >
        <h1 className="page-title">Game Not Found</h1>
        <p style={{ color: '#a1a1aa', margin: '10px 0 18px' }}>
          This title is not in the active catalogue.
        </p>
        <Link to="/explore" className="btn btn-primary">
          Back to Explore
        </Link>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '720px', margin: '0 auto', display: 'grid', gap: '20px' }}>
      <div
        style={{
          background: '#09090b',
          color: '#f8fafc',
          border: '1px solid #27272a',
          borderRadius: '18px',
          padding: '24px',
          display: 'grid',
          gap: '18px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {game.coverImage || game.icon ? (
            <img
              src={game.coverImage || game.icon}
              alt={game.title}
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '14px',
                objectFit: 'cover',
                imageRendering: 'pixelated',
              }}
            />
          ) : (
            <div
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '14px',
                background: '#141416',
                border: '1px solid #3f3f46',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '14px',
              }}
            >
              J2ME
            </div>
          )}

          <div>
            <h1 className="page-title" style={{ color: '#f8fafc', margin: 0 }}>
              {game.title}
            </h1>
            <p style={{ color: '#a1a1aa', fontSize: '13px', marginTop: '4px' }}>
              {game.publisher || game.vendor || 'Gameloft SA'} · {game.genre || 'Classic Arcade'}
            </p>
          </div>
        </div>

        <div
          style={{
            background: '#141416',
            border: '1px solid #27272a',
            borderRadius: '12px',
            padding: '14px 16px',
            display: 'grid',
            gap: '6px',
            fontSize: '13px',
            color: '#d4d4d8',
          }}
        >
          <strong style={{ color: '#f8fafc' }}>Technical Specifications</strong>
          <span>Resolution: {game.resolution || '240x320'}</span>
          <span>
            Platform: {game.releaseInfo?.profile || 'MIDP-2.0'} /{' '}
            {game.releaseInfo?.configuration || 'CLDC-1.1'}
          </span>
          <span>Status: {game.compatibilityStatus || 'Verified · Offline Ready'}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ flex: 1 }}>
            <GameActionButton game={game} />
          </div>
          <FavoriteButton gameId={game.id} showLabel />
        </div>
      </div>
    </div>
  );
}
