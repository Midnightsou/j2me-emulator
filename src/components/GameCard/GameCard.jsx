import GameActionButton from '../../components/GameActionButton/GameActionButton.jsx';
import FavoriteButton from '../../components/FavoriteButton/FavoriteButton.jsx';
import React from 'react';
import { Link } from 'react-router-dom';
import './GameCard.css';
export default function GameCard({ game, onToggleFavourite }) {
  const accent = game.accentColor || '#3b82f6';
  const initials = game.title.split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase();
  return <article className="game-card">
    <Link to={`/game/${game.id}`} className="game-card-cover" style={{background:`linear-gradient(135deg, ${accent}33 0%, #111521 100%)`}}>
      {game.coverImage&&<><img src={game.coverImage} alt={`${game.title} preview`} className="game-card-cover-img" loading="lazy"/><div className="game-card-cover-scrim"/></>}
      <div className="game-card-cover-top"><span className="badge">{game.genre||'J2ME'}</span>{game.isLocal&&<span className="badge badge-local">Local JAR</span>}</div>
      {!game.coverImage&&<div className="game-card-monogram">{initials}</div>}
    </Link>
    <div className="game-card-body">
      <Link to={`/game/${game.id}`}><h3 className="game-card-title">{game.title}</h3><p className="game-card-vendor">{game.vendor}</p></Link>
      <div className="game-card-meta"><span className="badge">{game.defaultResolution||game.resolution||'240x320'}</span><span className="badge">{game.midp||'MIDP-2.0'}</span></div>
    </div>
    <div className="game-card-actions">
      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "auto" }}>
  <div style={{ flex: 1, display: "grid" }}><GameActionButton game={game} /></div>
  <FavoriteButton gameId={game.id} size="sm" />
</div>
      <Link to={`/game/${game.id}`} className="btn btn-secondary">Details</Link>
      {onToggleFavourite&&<button type="button" className="btn btn-secondary" style={{flex:'0 0 auto',padding:'8px 11px'}} aria-label={game.isFavourite?'Remove from favourites':'Add to favourites'} onClick={()=>onToggleFavourite(game.id)}>{game.isFavourite?'♥':'♡'}</button>}
    </div>
  </article>;
}
