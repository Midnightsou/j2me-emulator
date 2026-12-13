import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CATALOGUE_GAMES } from '../../catalogue/games.js';
import {
  getFavoriteIds,
  subscribeFavorites,
  toggleFavoriteGame,
} from '../../storage/FavoritesStorage.js';

export default function MyGames({ localGames = [] }) {
  const [favoriteIds, setFavoriteIds] = useState(() => getFavoriteIds());

  useEffect(() => subscribeFavorites(setFavoriteIds), []);

  const allPlayable = useMemo(() => {
    const map = new Map();
    [...CATALOGUE_GAMES, ...localGames].forEach((g) => {
      if (g && (g.jarUrl || g.isLocal || g.isCloud)) {
        map.set(g.id, g);
      }
    });
    return Array.from(map.values());
  }, [localGames]);

  const favouritedGames = useMemo(
    () => allPlayable.filter((g) => favoriteIds.includes(g.id)),
    [allPlayable, favoriteIds]
  );

  return (
    <div style={{ maxWidth: '960px', margin: '0 auto', display: 'grid', gap: '20px' }}>
      <div
        style={{
          background: '#09090b',
          color: '#f8fafc',
          border: '1px solid #27272a',
          borderRadius: '16px',
          padding: '22px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div>
          <h1 className="page-title" style={{ color: '#f8fafc' }}>
            Favourited Games ({favouritedGames.length})
          </h1>
          <p style={{ color: '#a1a1aa', fontSize: '13px', marginTop: '4px' }}>
            Tap the heart icon on any game in Explore or Home to bookmark it here for quick access.
          </p>
        </div>
        <Link
          to="/explore"
          style={{
            background: '#f8fafc',
            color: '#09090b',
            textDecoration: 'none',
            fontWeight: 700,
            fontSize: '13px',
            padding: '10px 18px',
            borderRadius: '999px',
          }}
        >
          Explore Games
        </Link>
      </div>

      {favouritedGames.length === 0 ? (
        <div
          style={{
            background: '#09090b',
            color: '#a1a1aa',
            border: '1px solid #27272a',
            borderRadius: '16px',
            padding: '28px',
            textAlign: 'center',
            fontSize: '14px',
          }}
        >
          No favourited games yet. Open <strong style={{ color: '#f8fafc' }}>Explore</strong> and tap{' '}
          <strong style={{ color: '#f8fafc' }}>♡</strong> on any title you love.
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
            gap: '16px',
          }}
        >
          {favouritedGames.map((game) => (
            <div
              key={game.id}
              style={{
                background: '#09090b',
                color: '#f8fafc',
                border: '1px solid #27272a',
                borderRadius: '14px',
                padding: '16px',
                display: 'grid',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                  {game.coverImage || game.icon ? (
                    <img
                      src={game.coverImage || game.icon}
                      alt={game.title}
                      style={{
                        width: '44px',
                        height: '44px',
                        borderRadius: '10px',
                        objectFit: 'cover',
                        imageRendering: 'pixelated',
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: '44px',
                        height: '44px',
                        borderRadius: '10px',
                        background: '#18181b',
                        border: '1px solid #3f3f46',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 800,
                        fontSize: '12px',
                        flexShrink: 0,
                      }}
                    >
                      J2ME
                    </div>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <strong
                      style={{
                        display: 'block',
                        fontSize: '14px',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {game.title}
                    </strong>
                    <span style={{ fontSize: '12px', color: '#a1a1aa' }}>
                      {game.publisher || game.vendor || 'Gameloft'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  title="Remove from Favourites"
                  aria-label="Remove from Favourites"
                  onClick={() => toggleFavoriteGame(game.id)}
                  style={{
                    background: '#f8fafc',
                    color: '#09090b',
                    border: 'none',
                    borderRadius: '999px',
                    width: '32px',
                    height: '32px',
                    fontSize: '15px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  ♥
                </button>
              </div>

              <Link
                to={`/player/${game.id}`}
                style={{
                  background: '#f8fafc',
                  color: '#09090b',
                  textDecoration: 'none',
                  textAlign: 'center',
                  fontWeight: 700,
                  fontSize: '13px',
                  padding: '9px 14px',
                  borderRadius: '999px',
                }}
              >
                Play Now
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
