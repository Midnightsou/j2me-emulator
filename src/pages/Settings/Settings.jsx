import React,{useEffect,useState} from 'react';
import {requestPersistentStorage} from '../../storage/database.js';
export default function Settings({settings,onUpdateSettings}) {
 const [storageInfo,setStorageInfo]=useState({persisted:false,usageKB:0});
 useEffect(()=>{(async()=>{const persisted=navigator.storage?.persisted?await navigator.storage.persisted():false;let usageKB=0;if(navigator.storage?.estimate){const est=await navigator.storage.estimate();usageKB=Math.round((est.usage||0)/1024)}setStorageInfo({persisted,usageKB})})()},[]);
 const handleRequestPersist=async()=>{const granted=await requestPersistentStorage();setStorageInfo(prev=>({...prev,persisted:granted}))};
 return <div style={{maxWidth:'720px'}}><div className="page-header"><div><h1 className="page-title">Settings</h1><p className="page-subtitle">Display preferences, virtual controller options, and local-first storage.</p></div></div>
 <div style={{background:'var(--bg-card)',border:'1px solid var(--border-subtle)',borderRadius:'var(--radius-md)',padding:'20px',display:'grid',gap:'18px'}}>
 <h2 className="section-title">Display & Virtual Controller</h2>
 <label style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><span>Crisp pixel scaling (nearest-neighbor)</span><input type="checkbox" checked={settings.pixelCrisp} onChange={e=>onUpdateSettings({pixelCrisp:e.target.checked})}/></label>
 <label style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><span>Show Left & Right softkeys</span><input type="checkbox" checked={settings.showSoftkeys} onChange={e=>onUpdateSettings({showSoftkeys:e.target.checked})}/></label>
 <label style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><span>Show Secondary Action button</span><input type="checkbox" checked={settings.showSecondaryAction} onChange={e=>onUpdateSettings({showSecondaryAction:e.target.checked})}/></label>
 <label style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><span>Haptic vibration feedback on mobile</span><input type="checkbox" checked={settings.hapticsEnabled} onChange={e=>onUpdateSettings({hapticsEnabled:e.target.checked})}/></label>
 <hr style={{borderColor:'var(--border-subtle)'}}/><h2 className="section-title">Storage & Sync (Local-First)</h2>
 <p style={{color:'var(--text-secondary)',fontSize:'0.9rem'}}>Guest mode active. All imported .JAR binaries and preferences live in IndexedDB on this device ({storageInfo.usageKB} KB used).</p>
 <div style={{display:'flex',gap:'10px',flexWrap:'wrap',alignItems:'center'}}><button type="button" className="btn btn-secondary" onClick={handleRequestPersist}>{storageInfo.persisted?'Persistent Storage Active':'Protect Local Storage'}</button><span className="badge">Cloud Sync: Coming in Phase 6</span></div>
 </div></div>;
}
