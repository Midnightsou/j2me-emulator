import React from 'react';
import { Link } from 'react-router-dom';
import { CATALOGUE_GAMES } from '../../catalogue/games.js';
import { CATEGORIES } from '../../catalogue/categories.js';
import GameCard from '../../components/GameCard/GameCard.jsx';
import './Home.css';
export default function Home({localGames,onToggleFavourite}) {
  const featured=CATALOGUE_GAMES.filter(g=>g.featured);
  const recentlyPlayed=[...localGames].filter(g=>g.lastPlayedAt).sort((a,b)=>b.lastPlayedAt-a.lastPlayedAt).slice(0,4);
  return <div>
    <section className="hero-banner"><div className="hero-copy">
      <div className="hero-tagline">Download Once · Play Anywhere · Offline First</div>
      <h1 className="hero-title">Classic Java ME games in a portrait pocket shell.</h1>
      <p className="hero-desc">Import your own .JAR / .JAD archives or browse MIDP classics. Saved locally in IndexedDB with zero mandatory accounts.</p>
      <div className="hero-actions"><Link to="/my-games" className="btn btn-primary">Import .JAR Game</Link><Link to="/explore" className="btn btn-secondary">Browse Catalogue</Link></div>
    </div></section>
    {recentlyPlayed.length>0&&<section className="section-block"><div className="section-header"><h2 className="section-title">Recently Played</h2><Link to="/my-games" className="badge">View All ({localGames.length})</Link></div><div className="games-grid">{recentlyPlayed.map(g=><GameCard key={g.id} game={g} onToggleFavourite={onToggleFavourite}/>)}</div></section>}
    <section className="section-block"><div className="section-header"><h2 className="section-title">Browse by Genre</h2></div><div className="category-pills">{CATEGORIES.filter(c=>c!=='All').map(category=><Link key={category} to={`/explore?genre=${encodeURIComponent(category)}`} className="category-pill">{category}</Link>)}</div></section>
    <section className="section-block"><div className="section-header"><h2 className="section-title">Featured Classics</h2><Link to="/explore" className="badge">Full Catalogue →</Link></div><div className="games-grid">{featured.map(g=><GameCard key={g.id} game={g}/>)}</div></section>
  </div>;
}
