import JSZip from 'jszip';
import { classifyGameGenre } from './genreClassifier.js';

export async function computeSha256(arrayBuffer) {
  const hashBuffer = await crypto.subtle.digest('SHA-256', arrayBuffer);
  return Array.from(new Uint8Array(hashBuffer)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function parseManifestText(text) {
  const unfolded = text.replace(/\r?\n[ \t]/g, '');
  const headers = {};
  for (const line of unfolded.split(/\r?\n/)) {
    const colonIdx = line.indexOf(':');
    if (colonIdx > 0) {
      headers[line.slice(0, colonIdx).trim()] = line.slice(colonIdx + 1).trim();
    }
  }
  return headers;
}

export function parseMidletEntries(headers) {
  const entries = [];
  for (const [key, rawValue] of Object.entries(headers)) {
    const match = /^MIDlet-(\d+)$/i.exec(key);
    if (!match || !rawValue) continue;
    const index = parseInt(match[1], 10);
    const parts = rawValue.split(',').map((value) => value.trim());
    const name = parts[0] || `MIDlet ${index}`;
    const icon = parts[1] || '';
    const mainClass = parts[2] || '';
    if (mainClass) entries.push({ index, name, icon, mainClass });
  }
  return entries.sort((a, b) => a.index - b.index);
}

export function detectResolutionFromManifest(headers) {
  const nokiaSize = headers['Nokia-MIDlet-Original-Display-Size'];
  if (nokiaSize?.includes(',')) {
    const [w, h] = nokiaSize.split(',').map((n) => parseInt(n.trim(), 10));
    if (w && h) return { width: w, height: h, label: `${w}x${h}`, detected: true };
  }
  const lgW = parseInt(headers['LGE-MIDlet-TargetLCD-Width'], 10);
  const lgH = parseInt(headers['LGE-MIDlet-TargetLCD-Height'], 10);
  if (lgW && lgH) return { width: lgW, height: lgH, label: `${lgW}x${lgH}`, detected: true };
  return { width: 240, height: 320, label: '240x320 (Default)', detected: false };
}

function pngDimensions(bytes) {
  if (
    bytes.length < 24 ||
    bytes[0] !== 0x89 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x4e ||
    bytes[3] !== 0x47
  ) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  return width && height ? { width, height } : null;
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

async function extractCoverFromJar(zip, manifestHeaders, primaryMidlet) {
  const preferredPaths = [
    manifestHeaders['MIDlet-Icon'],
    primaryMidlet?.icon,
  ].filter(Boolean).map((path) => path.replace(/^\/+/, '').toLowerCase());
  const pngFiles = zip.file(/\.png$/i);
  const candidates = [];

  for (const entry of pngFiles) {
    try {
      const cleanName = entry.name.replace(/^\/+/, '').toLowerCase();
      const bytes = await entry.async('uint8array');
      const dimensions = pngDimensions(bytes);
      if (!dimensions || bytes.length > 1024 * 1024) continue;

      let score = 0;
      if (/(splash|title|logo|cover|banner|menu|intro)/i.test(cleanName)) score += 50;
      if (preferredPaths.includes(cleanName)) score += 30;
      if (/(icon|ic_|midlet)/i.test(cleanName)) score += 15;
      if (/(font|fnt|tiles|charset|ui_)/i.test(cleanName)) score -= 25;
      candidates.push({ bytes, dimensions, score });
    } catch {
      // Ignore corrupt image entries and continue checking the archive.
    }
  }

  candidates.sort((a, b) =>
    b.score - a.score ||
    (b.dimensions.width * b.dimensions.height) - (a.dimensions.width * a.dimensions.height)
  );
  for (const candidate of candidates) {
    if (!candidate.bytes.length) continue;
    const base64 = bytesToBase64(candidate.bytes);
    if (base64.length < 350000) return `data:image/png;base64,${base64}`;
  }
  return null;
}

export async function inspectJarFile(jarFileOrBuffer, fileNameOverride = 'game.jar', jadFile = null) {
  const isBlob = typeof jarFileOrBuffer?.arrayBuffer === 'function';
  const arrayBuffer = isBlob ? await jarFileOrBuffer.arrayBuffer() : jarFileOrBuffer;
  if (!(arrayBuffer instanceof ArrayBuffer)) {
    throw new Error('Invalid JAR input: expected a File or ArrayBuffer.');
  }
  const fileName = isBlob ? jarFileOrBuffer.name : fileNameOverride;
  const sha256 = await computeSha256(arrayBuffer);
  let manifestHeaders = {};
  let zip;
  try {
    zip = await JSZip.loadAsync(arrayBuffer);
    const manifestEntry = zip.file(/META-INF\/MANIFEST\.MF/i)[0];
    if (manifestEntry) manifestHeaders = parseManifestText(await manifestEntry.async('string'));
  } catch {
    throw new Error('Invalid JAR file: unable to read ZIP/MIDlet archive.');
  }
  if (jadFile) manifestHeaders = { ...manifestHeaders, ...parseManifestText(await jadFile.text()) };
  const midlets = parseMidletEntries(manifestHeaders);
  const primaryMidlet = midlets[0] || null;
  const coverImage = await extractCoverFromJar(zip, manifestHeaders, primaryMidlet);
  const title = manifestHeaders['MIDlet-Name'] || primaryMidlet?.name || fileName.replace(/\.(jar|jad)$/i, '');
  const vendor = manifestHeaders['MIDlet-Vendor'] || 'Unknown Vendor';
  const description = manifestHeaders['MIDlet-Description'] || '';
  const { genre, accentColor } = classifyGameGenre({ title, fileName, description, vendor });
  const resolution = detectResolutionFromManifest(manifestHeaders);
  return {
    id: `local-${sha256.slice(0, 16)}`, sha256, isValidZip: true,
    title, vendor, description, genre, accentColor, coverImage,
    version: manifestHeaders['MIDlet-Version'] || '1.0.0',
    midp: manifestHeaders['MicroEdition-Profile'] || 'MIDP-2.0',
    cldc: manifestHeaders['MicroEdition-Configuration'] || 'CLDC-1.1',
    midlets,
    mainClass: primaryMidlet?.mainClass || '',
    resolution: resolution.label, nativeWidth: resolution.width, nativeHeight: resolution.height,
    fileSize: arrayBuffer.byteLength, fileName, rawManifest: manifestHeaders, arrayBuffer,
  };
}
