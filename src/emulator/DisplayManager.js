const KNOWN_RESOLUTION_PROFILES = [
  { pattern: /400\s*[x×]\s*240|wqvga|n97|5800|s5230|star/i, width: 400, height: 240 },
  { pattern: /360\s*[x×]\s*640|nhd|s60v5/i, width: 360, height: 640 },
  { pattern: /320\s*[x×]\s*240|qvga_land|e71|e72|e63/i, width: 320, height: 240 },
  { pattern: /240\s*[x×]\s*400/i, width: 240, height: 400 },
  { pattern: /240\s*[x×]\s*320|qvga|n73|n95|k800|w810/i, width: 240, height: 320 },
  { pattern: /176\s*[x×]\s*220|w800|k750/i, width: 176, height: 220 },
  { pattern: /176\s*[x×]\s*208|s60v2|6600|7610|n70/i, width: 176, height: 208 },
  { pattern: /128\s*[x×]\s*160|k500|6230/i, width: 128, height: 160 },
  { pattern: /128\s*[x×]\s*128|s40/i, width: 128, height: 128 },
];

function parseDimensionPair(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const match = raw.match(/(\d{2,4})\s*[,x×*]\s*(\d{2,4})/i);
  if (!match) return null;
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (width >= 64 && width <= 1280 && height >= 64 && height <= 1280) {
    return { width, height };
  }
  return null;
}

export function detectInitialDisplayConfig({ game, manifest = {}, runtimeDisplay = null } = {}) {
  // 1. Live runtime canvas dimensions take highest priority once reported
  if (runtimeDisplay?.width >= 64 && runtimeDisplay?.height >= 64) {
    const width = Number(runtimeDisplay.width);
    const height = Number(runtimeDisplay.height);
    return {
      width,
      height,
      orientation: width > height ? 'landscape' : 'portrait',
      source: runtimeDisplay.reason || 'runtime-canvas',
      confidence: runtimeDisplay.confidence || 'high',
    };
  }

  // 2. Explicit JAR manifest attributes
  const manifestPairs = [
    manifest['Nokia-MIDlet-Original-Display-Size'],
    manifest['SEMC-Screen-Size'],
    manifest['MIDlet-Screen-Size'],
    manifest['Nokia-MIDlet-Target-Display-Size'],
  ];

  for (const attr of manifestPairs) {
    const parsed = parseDimensionPair(attr);
    if (parsed) {
      return {
        ...parsed,
        orientation: parsed.width > parsed.height ? 'landscape' : 'portrait',
        source: 'jar-manifest',
        confidence: 'high',
      };
    }
  }

  // 3. Stored verified game metadata
  if (game?.nativeWidth >= 64 && game?.nativeHeight >= 64) {
    const width = Number(game.nativeWidth);
    const height = Number(game.nativeHeight);
    return {
      width,
      height,
      orientation: width > height ? 'landscape' : 'portrait',
      source: 'game-metadata',
      confidence: 'high',
    };
  }

  const metaParsed = parseDimensionPair(game?.resolution);
  if (metaParsed) {
    return {
      ...metaParsed,
      orientation: metaParsed.width > metaParsed.height ? 'landscape' : 'portrait',
      source: 'game-resolution',
      confidence: 'mid',
    };
  }

  // 4. Known device profile pattern
  const haystack = [
    game?.fileName,
    game?.title,
    manifest['MIDlet-Name'],
    manifest['MIDlet-Description'],
  ]
    .filter(Boolean)
    .join(' ');

  for (const profile of KNOWN_RESOLUTION_PROFILES) {
    if (profile.pattern.test(haystack)) {
      return {
        width: profile.width,
        height: profile.height,
        orientation: profile.width > profile.height ? 'landscape' : 'portrait',
        source: 'device-profile',
        confidence: 'mid',
      };
    }
  }

  // 5. Safe default until runtime evidence arrives
  return {
    width: 240,
    height: 320,
    orientation: 'portrait',
    source: 'default-qvga',
    confidence: 'low',
  };
}

export function calculateAdaptiveViewport({
  nativeWidth = 240,
  nativeHeight = 320,
  maxWidth = 360,
  maxHeight = 460,
  scalingMode = 'fit', // 'fit' | 'integer' | 'pixel-perfect'
}) {
  const safeW = Math.max(64, Number(nativeWidth) || 240);
  const safeH = Math.max(64, Number(nativeHeight) || 320);
  const isLandscape = safeW > safeH;

  const rawFitScale = Math.min(maxWidth / safeW, maxHeight / safeH);
  let scale = rawFitScale;

  if (scalingMode === 'pixel-perfect') {
    scale = 1;
  } else if (scalingMode === 'integer') {
    scale = rawFitScale >= 1 ? Math.floor(rawFitScale) : rawFitScale;
  } else {
    // 'fit' mode: preserve exact aspect ratio up to available LCD area
    scale = Math.max(0.5, rawFitScale);
  }

  const displayWidth = Math.round(safeW * scale);
  const displayHeight = Math.round(safeH * scale);

  return {
    nativeWidth: safeW,
    nativeHeight: safeH,
    displayWidth,
    displayHeight,
    orientation: isLandscape ? 'landscape' : 'portrait',
    scale: Number(scale.toFixed(2)),
    scalingMode,
  };
}
