let sharedAudioContext = null;
const classicScriptLoads = new Map();

function installWebAudioUnlock() {
  if (typeof window === 'undefined') return;

  const unlock = () => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx && !sharedAudioContext) sharedAudioContext = new AudioCtx();
      if (sharedAudioContext?.state === 'suspended') void sharedAudioContext.resume();
    } catch {
      // Audio is optional; the runtime can operate without it.
    }
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
  };

  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

async function assetExists(url) {
  let response;
  try {
    response = await fetch(url, { method: 'HEAD' });
  } catch (error) {
    const details = error instanceof Error ? ` ${error.message}` : '';
    throw new Error(`Unable to check required runtime asset ${url}.${details}`);
  }

  const contentType = response.headers.get('content-type') || '';
  return response.ok && !contentType.toLowerCase().includes('text/html');
}

function loadClassicScript(url) {
  if (classicScriptLoads.has(url)) return classicScriptLoads.get(url);

  const load = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${url}"]`);
    if (existing?.dataset.loaded === 'true') {
      resolve();
      return;
    }

    const script = existing || document.createElement('script');
    script.src = url;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => {
      script.remove();
      classicScriptLoads.delete(url);
      reject(new Error(`Failed to load runtime script: ${url}`));
    };
    if (!existing) document.head.appendChild(script);
  });

  classicScriptLoads.set(url, load);
  return load;
}

async function loadEmscriptenFactory(loaderUrl) {
  await loadClassicScript(loaderUrl);
  const createModule = window.createPhoneMEModule || window.Module;

  if (typeof createModule !== 'function') {
    throw new Error('phoneme_core.js loaded without a createPhoneMEModule factory export.');
  }

  return createModule;
}

function assertPhoneMeModule(Module) {
  const requiredMethods = [
    ['FS.analyzePath', Module?.FS?.analyzePath],
    ['FS.mkdir', Module?.FS?.mkdir],
    ['FS.writeFile', Module?.FS?.writeFile],
    ['FS.readdir', Module?.FS?.readdir],
    ['FS.stat', Module?.FS?.stat],
    ['FS.readFile', Module?.FS?.readFile],
    ['ccall', Module?.ccall],
    ['_malloc', Module?._malloc],
    ['_free', Module?._free],
    ['_phoneme_launch_midlet', Module?._phoneme_launch_midlet],
    ['_phoneme_get_width', Module?._phoneme_get_width],
    ['_phoneme_get_height', Module?._phoneme_get_height],
    ['_phoneme_copy_frame_rgba', Module?._phoneme_copy_frame_rgba],
    ['_phoneme_pause', Module?._phoneme_pause],
    ['_phoneme_resume', Module?._phoneme_resume],
    ['_phoneme_key_pressed', Module?._phoneme_key_pressed],
    ['_phoneme_key_released', Module?._phoneme_key_released],
    ['_phoneme_shutdown', Module?._phoneme_shutdown],
  ];
  const missingMethods = requiredMethods
    .filter(([, method]) => typeof method !== 'function')
    .map(([name]) => name);

  if (!Module?.HEAPU8) missingMethods.push('HEAPU8');
  if (missingMethods.length) {
    throw new Error(`phoneME runtime is missing required Emscripten exports: ${missingMethods.join(', ')}.`);
  }
}

function ensureDirectory(fs, path) {
  if (!fs.analyzePath(path).exists) fs.mkdir(path);
}

export async function createJ2MEInstance({
  canvas,
  width = 240,
  height = 320,
  jarData,
  mainClass,
  initialRmsFiles = [],
  onResize,
  onRmsWrite,
}) {
  if (!canvas) throw new Error('Target <canvas> element is required.');
  if (!jarData?.byteLength) throw new Error('Empty .JAR buffer.');

  installWebAudioUnlock();

  const baseUrl = `${import.meta.env.BASE_URL}emulator/`;
  const loaderUrl = `${baseUrl}phoneme_core.js`;
  const [hasLoader, hasWasm] = await Promise.all([
    assetExists(loaderUrl),
    assetExists(`${baseUrl}phoneme_core.wasm`),
  ]);
  const missingArtifacts = [
    !hasLoader && 'phoneme_core.js',
    !hasWasm && 'phoneme_core.wasm',
  ].filter(Boolean);
  if (missingArtifacts.length) {
    throw new Error(
      `WASM runtime not installed. Missing ${missingArtifacts.join(' and ')}. ` +
      'Place both compiled artifacts in public/emulator/.'
    );
  }

  const createModule = await loadEmscriptenFactory(loaderUrl);
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');
  ctx.imageSmoothingEnabled = false;

  const Module = await createModule({
    locateFile: (path) => `${baseUrl}${path}`,
    print: (text) => console.debug('[phoneME]', text),
    printErr: (text) => console.warn('[phoneME]', text),
  });
  assertPhoneMeModule(Module);

  ensureDirectory(Module.FS, '/midlets');
  ensureDirectory(Module.FS, '/rms');
  for (const file of initialRmsFiles) {
    if (file?.name && file?.bytes) {
      Module.FS.writeFile(`/rms/${file.name}`, new Uint8Array(file.bytes));
    }
  }

  const jarPath = '/midlets/game.jar';
  Module.FS.writeFile(jarPath, jarData);

  let currentW = width;
  let currentH = height;
  let imageData = ctx.createImageData(currentW, currentH);
  let framePtr = Module._malloc(currentW * currentH * 4);
  if (!framePtr) throw new Error('Unable to allocate the phoneME frame buffer.');

  let rafId = null;
  let isRunning = false;
  let isDestroyed = false;
  const rmsMtimes = new Map();

  function reallocateFramebuffer(newW, newH) {
    if (newW <= 0 || newH <= 0 || (newW === currentW && newH === currentH)) return;
    const nextImageData = ctx.createImageData(newW, newH);
    const nextFramePtr = Module._malloc(newW * newH * 4);
    if (!nextFramePtr) throw new Error('Unable to resize the phoneME frame buffer.');

    Module._free(framePtr);
    framePtr = nextFramePtr;
    currentW = newW;
    currentH = newH;
    canvas.width = currentW;
    canvas.height = currentH;
    ctx.imageSmoothingEnabled = false;
    imageData = nextImageData;
    onResize?.(currentW, currentH);
  }

  function scanRmsChanges() {
    if (!onRmsWrite) return;
    for (const fileName of Module.FS.readdir('/rms').filter((name) => name !== '.' && name !== '..')) {
      const fullPath = `/rms/${fileName}`;
      const mtime = Number(Module.FS.stat(fullPath).mtime);
      if (rmsMtimes.get(fileName) !== mtime) {
        rmsMtimes.set(fileName, mtime);
        const bytes = Module.FS.readFile(fullPath);
        onRmsWrite(fileName, 0, bytes.slice().buffer);
      }
    }
  }

  function renderLoop() {
    if (isDestroyed) return;
    if (isRunning) {
      reallocateFramebuffer(Module._phoneme_get_width(), Module._phoneme_get_height());
      const byteLength = currentW * currentH * 4;
      if (Module._phoneme_copy_frame_rgba(framePtr, byteLength)) {
        imageData.data.set(Module.HEAPU8.subarray(framePtr, framePtr + byteLength));
        ctx.putImageData(imageData, 0, 0);
      }
    }
    rafId = requestAnimationFrame(renderLoop);
  }

  const rmsSyncInterval = onRmsWrite ? setInterval(scanRmsChanges, 1500) : null;
  return {
    mode: 'phoneme-wasm',
    start() {
      if (isDestroyed) return;
      isRunning = true;
      Module.ccall(
        'phoneme_launch_midlet',
        null,
        ['string', 'string', 'number', 'number'],
        [jarPath, mainClass || '', currentW, currentH]
      );
      if (!rafId) rafId = requestAnimationFrame(renderLoop);
    },
    pause() {
      isRunning = false;
      Module._phoneme_pause();
      scanRmsChanges();
    },
    resume() {
      if (isDestroyed) return;
      isRunning = true;
      Module._phoneme_resume();
    },
    keyPressed(code) {
      if (isRunning && !isDestroyed) Module._phoneme_key_pressed(code);
    },
    keyReleased(code) {
      if (isRunning && !isDestroyed) Module._phoneme_key_released(code);
    },
    destroy() {
      if (isDestroyed) return;
      isDestroyed = true;
      isRunning = false;
      if (rmsSyncInterval !== null) clearInterval(rmsSyncInterval);
      if (rafId !== null) cancelAnimationFrame(rafId);
      scanRmsChanges();
      Module._phoneme_shutdown();
      if (framePtr) Module._free(framePtr);
      framePtr = 0;
    },
  };
}
