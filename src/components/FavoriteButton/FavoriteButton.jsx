import React, { useEffect, useState } from 'react';
import {
  getFavoriteIds,
  subscribeFavorites,
  toggleFavoriteGame,
} from '../../storage/FavoritesStorage.js';

export default function FavoriteButton({ gameId, size = 'md', showLabel = false }) {
  const [isFav, setIsFav] = useState(() =>
    Boolean(gameId && getFavoriteIds().includes(gameId))
  );

  useEffect(() => {
    if (!gameId) return undefined;
    setIsFav(getFavoriteIds().includes(gameId));
    return subscribeFavorites((ids) => {
      setIsFav(ids.includes(gameId));
    });
  }, [gameId]);

  if (!gameId) return null;

  const isSmall = size === 'sm';

  return (
    <button
      type="button"
      aria-pressed={isFav}
      aria-label={isFav ? 'Remove from Favourites' : 'Add to Favourites'}
      title={isFav ? 'Favourited (Click to remove)' : 'Favourite this game'}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleFavoriteGame(gameId);
      }}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px',
        height: isSmall ? '32px' : '36px',
        minWidth: showLabel ? 'auto' : isSmall ? '32px' : '36px',
        padding: showLabel ? '0 12px' : '0',
        borderRadius: '999px',
        background: isFav ? '#f8fafc' : '#141416',
        color: isFav ? '#09090b' : '#f8fafc',
        border: isFav ? '1.5px solid #f8fafc' : '1.5px solid #3f3f46',
        fontSize: isSmall ? '14px' : '15px',
        fontWeight: 800,
        cursor: 'pointer',
        flexShrink: 0,
        transition: 'background 0.12s ease, color 0.12s ease, transform 0.08s ease',
      }}
    >
      <span>{isFav ? '♥' : '♡'}</span>
      {showLabel && (
        <span style={{ fontSize: '12px', fontWeight: 700 }}>
          {isFav ? 'Favourited' : 'Favourite'}
        </span>
      )}
    </button>
  );
}
