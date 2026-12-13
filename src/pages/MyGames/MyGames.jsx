import React,{useRef,useState} from 'react';
import {GameStorage} from '../../storage/GameStorage.js';
import GameCard from '../../components/GameCard/GameCard.jsx';
export default function MyGames({localGames,onRefreshGames,onToggleFavourite}) {
 const fileInputRef=useRef(null),[filter,setFilter]=useState('all'),[isDragging,setIsDragging]=useState(false),[statusMessage,setStatusMessage]=useState(null);
 const handleFiles=async fileList=>{
  const files=Array.from(fileList||[]),jarFile=files.find(f=>f.name.toLowerCase().endsWith('.jar')),jadFile=files.find(f=>f.name.toLowerCase().endsWith('.jad'))||null;
  if(!jarFile){setStatusMessage({type:'error',text:'Please select a valid .jar MIDlet file.'});return}
  try{const{record,isDuplicate}=await GameStorage.importGameFiles(jarFile,jadFile);await onRefreshGames();setStatusMessage({type:'success',text:isDuplicate?`Updated existing game "${record.title}" (${record.resolution}) in IndexedDB.`:`Imported "${record.title}" (${record.resolution}) into My Games.`})}
  catch(err){setStatusMessage({type:'error',text:err.message})}
 };
 const displayedGames=filter==='favourites'?localGames.filter(g=>g.isFavourite):localGames;
 return <div><div className="page-header"><div><h1 className="page-title">My Games</h1><p className="page-subtitle">Stored locally in IndexedDB for offline play. Drag & drop .JAR (and optional .JAD) files.</p></div><button type="button" className="btn btn-primary" onClick={()=>fileInputRef.current?.click()}>+ Import .JAR File</button><input ref={fileInputRef} type="file" accept=".jar,.jad" multiple hidden onChange={e=>handleFiles(e.target.files)}/></div>
 <div onDragOver={e=>{e.preventDefault();setIsDragging(true)}} onDragLeave={()=>setIsDragging(false)} onDrop={e=>{e.preventDefault();setIsDragging(false);handleFiles(e.dataTransfer.files)}} onClick={()=>fileInputRef.current?.click()} style={{border:`2px dashed ${isDragging?'var(--accent-primary)':'var(--border-strong)'}`,background:isDragging?'rgba(59,130,246,.08)':'var(--bg-secondary)',borderRadius:'var(--radius-md)',padding:'26px',textAlign:'center',cursor:'pointer',marginBottom:'24px'}}><strong>Drop a .JAR file here</strong><p style={{color:'var(--text-secondary)',fontSize:'0.88rem',marginTop:'4px'}}>Extracts MIDlet manifest metadata, resolution, and SHA-256 fingerprint automatically.</p></div>
 {statusMessage&&<div style={{padding:'12px 16px',borderRadius:'var(--radius-sm)',marginBottom:'20px',background:statusMessage.type==='error'?'rgba(239,68,68,.14)':'rgba(16,185,129,.14)',border:`1px solid ${statusMessage.type==='error'?'rgba(239,68,68,.4)':'rgba(16,185,129,.4)'}`}}>{statusMessage.text}</div>}
 <div className="category-pills" style={{marginBottom:'20px'}}><button type="button" className="category-pill" onClick={()=>setFilter('all')} style={filter==='all'?{background:'var(--accent-primary)',borderColor:'var(--accent-primary)',color:'#fff'}:undefined}>All Imported ({localGames.length})</button><button type="button" className="category-pill" onClick={()=>setFilter('favourites')} style={filter==='favourites'?{background:'var(--accent-primary)',borderColor:'var(--accent-primary)',color:'#fff'}:undefined}>Favourites ({localGames.filter(g=>g.isFavourite).length})</button></div>
 {displayedGames.length===0?<p style={{color:'var(--text-secondary)'}}>No games in this view yet. Import a .JAR file above to get started.</p>:<div className="games-grid">{displayedGames.map(g=><GameCard key={g.id} game={g} onToggleFavourite={onToggleFavourite}/>)}</div>}
 </div>;
}
