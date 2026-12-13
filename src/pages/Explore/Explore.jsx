import React,{useMemo,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {CATALOGUE_GAMES} from '../../catalogue/games.js';
import {CATEGORIES} from '../../catalogue/categories.js';
import GameCard from '../../components/GameCard/GameCard.jsx';
export default function Explore({localGames=[],onToggleFavourite}){
 const [searchParams,setSearchParams]=useSearchParams();
 const [query,setQuery]=useState('');
 const [selectedGenre,setSelectedGenre]=useState(searchParams.get('genre')||'All');
 const allGames=useMemo(()=>Array.from(new Map([...CATALOGUE_GAMES, ...localGames].filter(Boolean).map((g) => [g.id, g])).values()),[localGames]);
 const handleGenreChange=genre=>{setSelectedGenre(genre);genre==='All'?setSearchParams({}):setSearchParams({genre})};
 const filtered=useMemo(()=>allGames.filter(game=>{
   const matchesGenre=selectedGenre==='All'||game.genre===selectedGenre;
   const q=query.trim().toLowerCase();
   return matchesGenre&&(!q||game.title.toLowerCase().includes(q)||(game.vendor||'').toLowerCase().includes(q));
 }),[allGames,query,selectedGenre]);
 return <div><div className="page-header"><div><h1 className="page-title">Explore Catalogue</h1><p className="page-subtitle">Browse your imported games alongside classic MIDP catalogue references.</p></div><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search by title or publisher..." aria-label="Search games" style={{padding:'10px 14px',borderRadius:'var(--radius-sm)',background:'var(--bg-card)',border:'1px solid var(--border-subtle)',color:'var(--text-primary)',minWidth:'260px'}}/></div>
 <div className="category-pills" style={{marginBottom:'24px'}}>{CATEGORIES.map(genre=><button key={genre} type="button" onClick={()=>handleGenreChange(genre)} className="category-pill" style={selectedGenre===genre?{background:'var(--accent-primary)',borderColor:'var(--accent-primary)',color:'#fff'}:undefined}>{genre}</button>)}</div>
 {filtered.length===0?<p style={{color:'var(--text-secondary)'}}>No games match your current search and filter.</p>:<div className="games-grid">{filtered.map(g=><GameCard key={g.id} game={g} onToggleFavourite={g.isLocal?onToggleFavourite:undefined}/>)}</div>}</div>;
}
