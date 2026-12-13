import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const gamesDir = path.resolve('public/games');
if (!fs.existsSync(gamesDir)) {
  console.error(`Directory not found: ${gamesDir}`);
  process.exit(1);
}

function inferGenre(title, publisher) {
  const t = `${title} ${publisher}`.toLowerCase();
  if (/asphalt|nitro|race|rally|motocross|speed/.test(t)) return 'Racing';
  if (/assassin|prince|spider|batman|ben 10|splinter|combat|nova|gangstar/.test(t)) return 'Action / Adventure';
  if (/football|fifa|pes|cricket|tennis|golf/.test(t)) return 'Sports';
  if (/block|bounce|bubble|tetris|diamond|puzzle/.test(t)) return 'Arcade / Puzzle';
  if (/age of empires|civilization|kingdom|war|strategy/.test(t)) return 'Strategy';
  return 'Classic Arcade';
}

function inspectJarWithPython(jarPath) {
  const py = `
import zipfile, json, re, base64, sys
p = sys.argv[1]
mf = {}
icon_b64 = None
with zipfile.ZipFile(p) as z:
    names = z.namelist()
    if "META-INF/MANIFEST.MF" in names:
        txt = z.read("META-INF/MANIFEST.MF").decode("utf-8", errors="ignore")
        txt = re.sub(r"\\r?\\n ", "", txt)
        for line in txt.splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                mf[k.strip()] = v.strip()
    icon_name = (mf.get("MIDlet-Icon") or "").lstrip("/")
    if not icon_name and "MIDlet-1" in mf:
        parts = [x.strip() for x in mf["MIDlet-1"].split(",")]
        if len(parts) >= 2:
            icon_name = parts[1].lstrip("/")
    if not icon_name:
        for cand in ["icon.png", "i.png", "Icon.png"]:
            if cand in names:
                icon_name = cand
                break
    if icon_name and icon_name in names:
        icon_b64 = base64.b64encode(z.read(icon_name)).decode()
print(json.dumps({"mf": mf, "icon_b64": icon_b64}))
`;
  const raw = execFileSync('python3', ['-c', py, jarPath], { encoding: 'utf8' });
  return JSON.parse(raw);
}

const jarFiles = fs.readdirSync(gamesDir).filter((f) => f.toLowerCase().endsWith('.jar')).sort();
console.log(`Found ${jarFiles.length} JAR file(s) in ${gamesDir}...`);

for (const fileName of jarFiles) {
  const fullPath = path.join(gamesDir, fileName);
  const buffer = fs.readFileSync(fullPath);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const { mf, icon_b64 } = inspectJarWithPython(fullPath);

  const slug = path.basename(fileName, '.jar').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const id = `cloud-${slug}`;
  const title = mf['MIDlet-Name'] || path.basename(fileName, '.jar').replace(/[_-]+/g, ' ');
  const publisher = mf['MIDlet-Vendor'] || 'Gameloft SA';
  const version = mf['MIDlet-Version'] || '1.0.0';
  const genre = inferGenre(title, publisher);
  const jarStoragePath = `jars/${fileName}`;

  // 1. Upload .JAR binary to Supabase Storage
  const { error: jarUploadErr } = await supabase.storage
    .from('j2me-jars')
    .upload(jarStoragePath, buffer, {
      contentType: 'application/java-archive',
      upsert: true,
    });

  if (jarUploadErr) {
    console.error(`[FAIL] JAR upload for ${fileName}:`, jarUploadErr.message);
    continue;
  }

  // 2. Upload extracted icon.png if present
  let iconUrl = null;
  if (icon_b64) {
    const iconStoragePath = `icons/${slug}.png`;
    const iconBuf = Buffer.from(icon_b64, 'base64');
    const { error: iconErr } = await supabase.storage
      .from('j2me-jars')
      .upload(iconStoragePath, iconBuf, {
        contentType: 'image/png',
        upsert: true,
      });

    if (!iconErr) {
      const { data: pubIcon } = supabase.storage.from('j2me-jars').getPublicUrl(iconStoragePath);
      iconUrl = pubIcon?.publicUrl || null;
    }
  }

  // 3. Upsert metadata row into public.games
  const { error: dbErr } = await supabase.from('games').upsert({
    id,
    title,
    publisher,
    genre,
    resolution: '240x320',
    native_width: 240,
    native_height: 320,
    jar_path: jarStoragePath,
    icon_url: iconUrl,
    size_bytes: buffer.length,
    sha256,
    compatibility_status: 'Verified · Cloud Ready',
    device_profile: 'Nokia S40v5 / S60v3 (240×320 QVGA)',
    control_profile: 'playstation-midp',
    release_info: {
      version,
      profile: mf['MicroEdition-Profile'] || 'MIDP-2.0',
      configuration: mf['MicroEdition-Configuration'] || 'CLDC-1.1',
    },
  });

  if (dbErr) {
    console.error(`[FAIL] DB upsert for ${title}:`, dbErr.message);
  } else {
    console.log(`[OK] Uploaded & registered: ${title} (${Math.round(buffer.length / 1024)} KB)`);
  }
}
