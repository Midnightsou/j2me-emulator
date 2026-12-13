import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import JSZip from 'jszip';

const GAMES_DIR = path.resolve('public/games');
const BUNDLED_FILE = path.resolve('src/catalogue/bundledGames.js');

function parseManifest(text) {
  const out = {};
  let key = '';
  for (const line of String(text || '').replace(/\r/g, '').split('\n')) {
    if (line.startsWith(' ') && key) out[key] += line.slice(1);
    else {
      const idx = line.indexOf(':');
      if (idx > 0) {
        key = line.slice(0, idx).trim();
        out[key] = line.slice(idx + 1).trim();
      }
    }
  }
  return out;
}

function slugify(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

const currentCode = fs.readFileSync(BUNDLED_FILE, 'utf8');
const jarFiles = fs.readdirSync(GAMES_DIR).filter((f) => f.toLowerCase().endsWith('.jar'));

const newEntries = [];

for (const file of jarFiles) {
  const jarUrl = `/games/${file}`;
  if (currentCode.includes(jarUrl)) continue;

  const fullPath = path.join(GAMES_DIR, file);
  const buf = fs.readFileSync(fullPath);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');

  const zip = await JSZip.loadAsync(buf);
  const mfEntry = zip.file(/^META-INF\/MANIFEST\.MF$/i)[0];
  const mf = mfEntry ? parseManifest(await mfEntry.async('text')) : {};

  // Extract icon PNG from MIDlet-1 or MIDlet-Icon if bundled inside the JAR
  let iconDataUrl = null;
  const midlet1Parts = (mf['MIDlet-1'] || '').split(',').map((s) => s.trim());
  const rawIconPath = (mf['MIDlet-Icon'] || midlet1Parts[1] || '').replace(/^\/+/, '');
  if (rawIconPath) {
    const iconEntry = zip.file(rawIconPath) || zip.file(new RegExp(rawIconPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i'))[0];
    if (iconEntry) {
      const iconBuf = await iconEntry.async('nodebuffer');
      iconDataUrl = `data:image/png;base64,${iconBuf.toString('base64')}`;
    }
  }

  const rawName =
    mf['MIDlet-Name'] ||
    midlet1Parts[0] ||
    file.replace(/\.jar$/i, '').replace(/[_-]+/g, ' ');
  const title = rawName.trim();
  const publisher = (mf['MIDlet-Vendor'] || 'Gameloft SA').trim();
  const version = (mf['MIDlet-Version'] || '1.0.0').trim();
  const resMatch = file.match(/(\d{3})x(\d{3})/i);
  const width = resMatch ? Number(resMatch[1]) : 240;
  const height = resMatch ? Number(resMatch[2]) : 320;
  const sizeLabel = formatBytes(buf.byteLength);
  const id = `bundled-${slugify(file.replace(/\.jar$/i, ''))}`;

  newEntries.push({
    id,
    title,
    ...(iconDataUrl ? { coverImage: iconDataUrl, icon: iconDataUrl } : {}),
    publisher,
    vendor: publisher,
    releaseInfo: {
      version,
      profile: mf['MicroEdition-Profile'] || 'MIDP-2.0',
      configuration: mf['MicroEdition-Configuration'] || 'CLDC-1.1',
    },
    resolution: `${width}x${height}`,
    nativeWidth: width,
    nativeHeight: height,
    genre: 'Classic Arcade',
    compatibilityStatus: 'Verified · Offline Ready',
    downloadInfo: {
      jarUrl,
      fileName: file,
      sizeBytes: buf.byteLength,
      sizeLabel,
      sha256,
      delivery: 'Silent Background Cache',
    },
    deviceProfile: `Nokia S40v5 / S60v3 (${width}×${height} QVGA)`,
    controlProfile: 'standard-midp',
    jarUrl,
    fileName: file,
    sha256,
    isBundled: true,
    isNew: true,
  });
}

if (newEntries.length === 0) {
  console.log('No new .jar files found in public/games/ to register.');
  process.exit(0);
}

const serialized = newEntries
  .map((entry) => '  ' + JSON.stringify(entry, null, 2).replace(/\n/g, '\n  ') + ',')
  .join('\n');

const lastBracket = currentCode.lastIndexOf('];');
if (lastBracket === -1) {
  throw new Error('Could not find closing ]; in src/catalogue/bundledGames.js');
}

const updatedCode = currentCode.slice(0, lastBracket) + serialized + '\n];\n';
fs.writeFileSync(BUNDLED_FILE, updatedCode);

console.log(`Successfully registered ${newEntries.length} new game(s):`);
for (const e of newEntries) {
  console.log(` - ${e.title} (${e.fileName}, ${e.downloadInfo.sizeLabel}, icon: ${e.icon ? 'yes' : 'no'})`);
}
