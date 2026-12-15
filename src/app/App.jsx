import EnjoymentPrompt from '../components/EnjoymentPrompt/EnjoymentPrompt.jsx';
import NewGamesDrop from '../components/NewGamesDrop/NewGamesDrop.jsx';
import NostalgiaIntro from '../components/NostalgiaIntro/NostalgiaIntro.jsx';
import Support from '../pages/Support/Support.jsx';
import Navbar from '../components/Navbar/Navbar.jsx';
import Account from '../pages/Account/Account.jsx';
import { fetchCloudCatalogue } from '../storage/CloudSyncService.js';
import React,{useCallback,useEffect,useState} from 'react';
import {Route,Routes} from 'react-router-dom';
import Home from '../pages/Home/Home.jsx';
import Explore from '../pages/Explore/Explore.jsx';
import GameDetails from '../pages/GameDetails/GameDetails.jsx';
import MyGames from '../pages/MyGames/MyGames.jsx';
import Player from '../pages/Player/Player.jsx';
import Settings from '../pages/Settings/Settings.jsx';
import {GameStorage} from '../storage/GameStorage.js';
import {DEFAULT_SETTINGS,SettingsStorage} from '../storage/SettingsStorage.js';
import {scheduleStarterGamesSeed} from '../services/starterGamesSeeder.js';
import { Analytics } from '@vercel/analytics/react';
export default function App(){
  const [promoOpen, setPromoOpen] = useState(false);
  const [newDropOpen, setNewDropOpen] = useState(false);

  const [cloudGames, setCloudGames] = React.useState([]);

  React.useEffect(() => {
    let active = true;
    fetchCloudCatalogue().then((rows) => {
      if (active && Array.isArray(rows)) setCloudGames(rows);
    });
    return () => { active = false; };
  }, []);

 const [localGames,setLocalGames]=useState([]),[settings,setSettings]=useState(DEFAULT_SETTINGS);
 const refreshGames=useCallback(async()=>setLocalGames(await GameStorage.listGames()),[]);
 useEffect(()=>{refreshGames();SettingsStorage.load().then(setSettings);scheduleStarterGamesSeed(refreshGames)},[refreshGames]);
 const handleToggleFavourite=async id=>{await GameStorage.toggleFavourite(id);await refreshGames()};
 const handleUpdateSettings=async partial=>setSettings(await SettingsStorage.save(partial));
 return <div className="app-shell"><Analytics />
      <EnjoymentPrompt />
      <NewGamesDrop forceOpen={newDropOpen} onClose={() => setNewDropOpen(false)} />
      <NostalgiaIntro forceOpen={promoOpen} onClose={() => setPromoOpen(false)} />
      <Navbar onWatchPromo={() => setPromoOpen(true)} onOpenNewGames={() => setNewDropOpen(true)}/><main className="main-content"><Routes>
  <Route path="/" element={<Home localGames={[...localGames, ...cloudGames.filter((cg) => !localGames.some((lg) => lg.id === cg.id || (cg.sha256 && lg.sha256 === cg.sha256)))]} onToggleFavourite={handleToggleFavourite}/>}/>
  <Route path="/explore" element={<Explore localGames={[...localGames, ...cloudGames.filter((cg) => !localGames.some((lg) => lg.id === cg.id || (cg.sha256 && lg.sha256 === cg.sha256)))]} onToggleFavourite={handleToggleFavourite}/>}/>
  <Route path="/game/:id" element={<GameDetails localGames={[...localGames, ...cloudGames.filter((cg) => !localGames.some((lg) => lg.id === cg.id || (cg.sha256 && lg.sha256 === cg.sha256)))]} onRefreshGames={refreshGames} onToggleFavourite={handleToggleFavourite}/>}/>
  <Route path="/favorites" element={<MyGames localGames={localGames} />} />
          <Route path="/my-games" element={<MyGames localGames={[...localGames, ...cloudGames.filter((cg) => !localGames.some((lg) => lg.id === cg.id || (cg.sha256 && lg.sha256 === cg.sha256)))]} onRefreshGames={refreshGames} onToggleFavourite={handleToggleFavourite}/>}/>
  <Route path="/player/:id" element={<Player localGames={[...localGames, ...cloudGames.filter((cg) => !localGames.some((lg) => lg.id === cg.id || (cg.sha256 && lg.sha256 === cg.sha256)))]} settings={settings} onRefreshGames={refreshGames}/>}/>
  <Route path="/account" element={<Account />} />
          <Route path="/support" element={<Support />} />
          <Route path="/settings" element={<Settings settings={settings} onUpdateSettings={handleUpdateSettings}/>}/>
 </Routes></main></div>;
}
