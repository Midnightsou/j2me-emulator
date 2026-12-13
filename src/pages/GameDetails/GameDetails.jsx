import GameActionButton from '../../components/GameActionButton/GameActionButton.jsx';
import FavoriteButton from '../../components/FavoriteButton/FavoriteButton.jsx';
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
 if(!game)return <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '12px' }}>
              <div style={{ flex: 1 }}><GameActionButton game={game} /></div>
              <FavoriteButton gameId={game?.id} showLabel />
            </div>}
 </div></div>;
}
