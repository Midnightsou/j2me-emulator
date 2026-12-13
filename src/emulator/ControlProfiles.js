export const DEFAULT_KEY_MAP = {
  UP: -1,
  DOWN: -2,
  LEFT: -3,
  RIGHT: -4,
  DIAG_UP_LEFT: 49,
  DIAG_UP_RIGHT: 51,
  DIAG_DOWN_LEFT: 55,
  DIAG_DOWN_RIGHT: 57,
  ACTION_PRIMARY: 53,
  ACTION_SECONDARY: 48,
  ACTION_TERTIARY: 42,
  ACTION_QUATERNARY: 35,
  SOFT_LEFT: -6,
  SOFT_RIGHT: -7,
  GAME_PAUSE: 35,
  KEY_1: 49,
  KEY_2: 50,
  KEY_3: 51,
  KEY_4: 52,
  KEY_5: 53,
  KEY_6: 54,
  KEY_7: 55,
  KEY_8: 56,
  KEY_9: 57,
  KEY_STAR: 42,
  KEY_0: 48,
  KEY_POUND: 35,
};

export function resolveControlProfile(game) {
  const bindings = {};
  Object.entries(DEFAULT_KEY_MAP).forEach(([control, keyCode]) => {
    bindings[control] = { keyCode };
  });

  return {
    id: game?.controlProfile || 'playstation-midp',
    bindings,
  };
}
