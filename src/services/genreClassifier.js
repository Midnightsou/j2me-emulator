const GENRE_RULES = [
  { genre: 'Racing', pattern: /(asphalt|need for speed|nfs|rally|kart|moto|gp|drift|racer|racing|burnout|gran turismo)/i },
  { genre: 'Action', pattern: /(assassin|prince of persia|splinter cell|gangstar|metal slug|contra|doom|god of war|miami|zombie|shooter|commando)/i },
  { genre: 'Puzzle', pattern: /(block blast|tetris|lumines|bejeweled|sudoku|jewel|bubble|zuma|brain|puzzle|minesweeper|sokoban|chuzzle)/i },
  { genre: 'Sports', pattern: /(football|fifa|pes|soccer|cricket|nba|basketball|tennis|golf|skate|snowboard|olympic|boxing)/i },
  { genre: 'Adventure', pattern: /(diamond rush|indiana|tomb raider|zelda|lost|quest|mystery|island|pirate|stranger)/i },
  { genre: 'Platformer', pattern: /(bounce|sonic|mario|rayman|megaman|mega man|castlevania|kirby|crash|spyro|jump)/i },
  { genre: 'Fighting', pattern: /(street fighter|mortal kombat|tekken|king of fighters|kof|brawl|martial|kung fu|wrestle|wwe)/i },
  { genre: 'Strategy', pattern: /(age of empires|civilization|worms|command & conquer|red alert|tower defense|chess|war|empire|kingdom)/i },
  { genre: 'Simulation', pattern: /(sims|simcity|tycoon|farm|harvest|rollercoaster|flight|hospital|pet|virtual)/i },
  { genre: 'Arcade', pattern: /(tower bloxx|pacman|pac-man|galaga|arkanoid|brick|snake|pinball|space impact|doodle)/i },
];

const GENRE_ACCENTS = {
  Racing: '#e4e4e7',
  Action: '#ef4444',
  Puzzle: '#8b5cf6',
  Sports: '#22c55e',
  Adventure: '#10b981',
  Platformer: '#f97316',
  Fighting: '#dc2626',
  Strategy: '#eab308',
  Simulation: '#06b6d4',
  Arcade: '#a855f7',
};

export function classifyGameGenre({ title = '', fileName = '', description = '', vendor = '' }) {
  const haystack = `${title} ${fileName} ${description} ${vendor}`;
  const match = GENRE_RULES.find((rule) => rule.pattern.test(haystack));
  const genre = match?.genre || 'Arcade';
  return { genre, accentColor: GENRE_ACCENTS[genre] };
}

export function getGenreAccent(genre) {
  return GENRE_ACCENTS[genre] || '#e4e4e7';
}
