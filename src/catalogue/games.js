import { BUNDLED_GAMES } from './bundledGames.js';

// Only include verified games that have an actual bundled or cloud JAR binary
export const CATALOGUE_GAMES = [...BUNDLED_GAMES].filter(
  (g) => Boolean(g && (g.jarUrl || g.isLocal || g.isCloud))
);
