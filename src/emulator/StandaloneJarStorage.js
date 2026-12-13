import JSZip from 'jszip';
import { detectInitialDisplayConfig } from './DisplayManager.js';

function parseManifest(text) {
  const manifest = {};
  let currentKey = '';
  for (const rawLine of String(text || '').replace(/\r/g, '').split('\n')) {
    if (rawLine.startsWith(' ') && currentKey) {
      manifest[currentKey] += rawLine.slice(1);
    } else {
      const separator = rawLine.indexOf(':');
      if (separator > 0) {
        currentKey = rawLine.slice(0, separator).trim();
        manifest[currentKey] = rawLine.slice(separator + 1).trim();
      }
    }
  }
  return manifest;
}

async function extractManifest(buffer) {
  try {
    const zip = await JSZip.loadAsync(buffer);
    const entry = zip.file(/^META-INF\/MANIFEST\.MF$/i)[0];
    return entry ? parseManifest(await entry.async('text')) : {};
  } catch {
    return {};
  }
}

function openStandaloneDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('j2me-local', 1);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('jars')) {
        db.createObjectStore('jars', { keyPath: 'file' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(new Error('Standalone emulator storage is blocked. Close other J2ME emulator tabs and retry.'));
  });
}

function normalizeBuffer(value) {
  if (value instanceof ArrayBuffer) return value;
  if (ArrayBuffer.isView(value)) {
    return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength);
  }
  throw new Error('Invalid JAR binary. Expected an ArrayBuffer.');
}

export async function installJarForStandalone(game, jarBuffer) {
  if (!game?.id) {
    throw new Error('Cannot install a JAR without a game ID.');
  }

  const safeId = String(game.id).replace(/[^A-Za-z0-9._-]+/g, '_');
  const digest = String(game.sha256 || 'local').slice(0, 12);
  const filename = `${safeId}-${digest}.jar`;

  const db = await openStandaloneDatabase();

  try {
    // Fast path: check if already installed in j2me-local
    const alreadyInstalled = await new Promise((resolve) => {
      const req = db.transaction('jars', 'readonly').objectStore('jars').get(filename);
      req.onsuccess = () => resolve(Boolean(req.result?.data));
      req.onerror = () => resolve(false);
    });

    const initialDisplay = detectInitialDisplayConfig({ game, manifest: {} });

    if (!alreadyInstalled) {
      const buffer = normalizeBuffer(jarBuffer);
      if (buffer.byteLength === 0) {
        throw new Error('The selected JAR file is empty.');
      }

      const manifest = await extractManifest(buffer);
      const resolvedDisplay = detectInitialDisplayConfig({ game, manifest });

      await new Promise((resolve, reject) => {
        const transaction = db.transaction('jars', 'readwrite');
        transaction.objectStore('jars').put({
          file: filename,
          name: game.title || filename,
          vendor: game.vendor || game.publisher || '',
          data: new Blob([buffer], { type: 'application/java-archive' }),
          icon: null,
        });
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () =>
          reject(transaction.error || new Error('JAR installation was aborted.'));
      });

      const emulatorUrl = new URL('/standalone-vm/main.html', window.location.origin);
      emulatorUrl.searchParams.set('jar', `local:${filename}`);
      emulatorUrl.searchParams.set('screen', `${resolvedDisplay.width}x${resolvedDisplay.height}`);
      return { url: emulatorUrl.toString(), initialDisplay: resolvedDisplay, manifest };
    }

    const emulatorUrl = new URL('/standalone-vm/main.html', window.location.origin);
    emulatorUrl.searchParams.set('jar', `local:${filename}`);
    emulatorUrl.searchParams.set('screen', `${initialDisplay.width}x${initialDisplay.height}`);
    return { url: emulatorUrl.toString(), initialDisplay, manifest: {} };
  } finally {
    db.close();
  }
}
