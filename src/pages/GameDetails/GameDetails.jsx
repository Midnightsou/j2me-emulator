import { fetchCloudCatalogue } from '../../storage/CloudSyncService.js';
import React from 'react';
import {Link,useNavigate,useParams} from 'react-router-dom';
import {CATALOGUE_GAMES} from '../../catalogue/games.js';
import {GameStorage} from '../../storage/GameStorage.js';
export default function GameDetails({localGames,onRefreshGames,onToggleFavourite}) {

  const [cloudGames, setCloudGames] = React.useState([]);

  React.useEffect(() => {
    let active = true;
    fetchCloudCatalogue().then((rows) => {
      if (active && Array.isArray(rows)) setCloudGames(rows);
    });
    return () => { active = false; };
  }, []);

 const {id}=useParams(),navigate=useNavigate();
 const localGame=localGames.find(g=>g.id===id),game=localGame||CATALOGUE_GAMES.find(g=>g.id===id);
 if(!game)return <div><h1 className="page-title">Game Not Found</h1><p className="page-subtitle">This title is not in the catalogue or your local library.</p><Link to="/explore" className="btn btn-secondary" style={{marginTop:'16px'}}>Back to Explore</Link></div>;
 const handleDelete=async()=>{await GameStorage.deleteGame(game.id);await onRefreshGames();navigate('/my-games')};
 return <div style={{maxWidth:'820px'}}><div className="page-header"><div><div style={{display:'flex',gap:'8px',marginBottom:'10px'}}><span className="badge">{game.genre||'J2ME'}</span><span className="badge">{game.midp||'MIDP-2.0'}</span>{game.isLocal&&<span className="badge badge-local">Stored Locally</span>}</div><h1 className="page-title">{game.title}</h1><p className="page-subtitle">Published by {game.vendor}</p></div>
 <div style={{display:'flex',gap:'10px',flexWrap:'wrap'}}><Link to={`/player/${game.id}`} className="btn btn-primary">Launch in Player</Link>{game.isLocal&&<><button type="button" className="btn btn-secondary" onClick={()=>onToggleFavourite(game.id)}>{game.isFavourite?'★ Favourited':'☆ Favourite'}</button><button type="button" className="btn btn-danger" onClick={handleDelete}>Remove</button></>}</div></div>
 <div style={{background:'var(--bg-card)',border:'1px solid var(--border-subtle)',borderRadius:'var(--radius-md)',padding:'20px',display:'grid',gap:'18px'}}>
 <div><h2 className="section-title" style={{marginBottom:'6px'}}>About</h2><p style={{color:'var(--text-secondary)'}}>{game.description||`Locally imported MIDlet (${game.fileName}). Ready for runtime execution.`}</p></div>
 {game.instructions&&<div><h2 className="section-title" style={{marginBottom:'6px'}}>Controls & Instructions</h2><p style={{color:'var(--text-secondary)'}}>{game.instructions}</p></div>}
 <div><h2 className="section-title" style={{marginBottom:'8px'}}>Technical Specifications</h2><div style={{display:'flex',flexWrap:'wrap',gap:'8px'}}><span className="badge">Resolution: {game.defaultResolution||game.resolution||'240x320'}</span>{game.version&&<span className="badge">Version: {game.version}</span>}{game.mainClass&&<span className="badge">Main Class: {game.mainClass}</span>}{game.fileSize&&<span className="badge">Size: {(game.fileSize/1024).toFixed(1)} KB</span>}</div></div>
 {!game.isLocal&&<div style={{padding:'14px',borderRadius:'var(--radius-sm)',background:'var(--bg-secondary)',border:'1px solid var(--border-subtle)'}}><strong style={{display:'block',marginBottom:'4px'}}>Need the .JAR binary?</strong><p style={{color:'var(--text-secondary)',fontSize:'0.88rem',marginBottom:'10px'}}>J2ME Player does not bundle copyrighted third-party binaries. If you legally own this game, import its .JAR file in My Games.</p><Link to="/my-games" className="btn btn-secondary">Go to Import in My Games</Link></div>}
 </div></div>;
}
