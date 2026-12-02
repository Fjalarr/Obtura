#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const MAX_VERSION_HISTORY = 5;

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) {
      args[key] = 'true';
    } else {
      args[key] = next;
      i += 1;
    }
  }
  return args;
}

const args = parseArgs(process.argv);
const channel = args.channel;
if (channel !== 'release' && channel !== 'debug') {
  console.error(
    'Usage: generate-source.mjs --channel <release|debug> --owner <owner> --repo <repo> ' +
      '--bundle-id <id> --version <semver> --build-version <int> --ipa-path <path> ' +
      '--download-url <url> --out-dir <dir> [--min-os 16.4] [--notes "..."]',
  );
  process.exit(1);
}

const owner = args.owner || 'Fjalarr';
const repo = args.repo || 'Obtura';
const pagesBase = `https://${owner.toLowerCase()}.github.io/${repo}`;
const baseBundleId = args['base-bundle-id'] || 'com.miguelbarreto.obtura';
const bundleId =
  args['bundle-id'] ||
  (channel === 'debug' ? `${baseBundleId}.debug` : baseBundleId);
const version = args.version;
const buildVersion = String(args['build-version'] ?? '1');
const ipaPath = args['ipa-path'];
const downloadURL = args['download-url'];
const outDir = path.resolve(args['out-dir'] || '.');
const minOSVersion = args['min-os'] || '16.4';
const notes =
  args.notes ||
  (channel === 'release'
    ? `Obtura v${version} (build ${buildVersion}) — standalone Release build.`
    : `Obtura Debug v${version} (build ${buildVersion}) — dev client & GPU diagnostics.`);

if (!version || !ipaPath || !downloadURL) {
  console.error('Missing required arguments: --version, --ipa-path, --download-url');
  process.exit(1);
}

const size = fs.statSync(ipaPath).size;
const isoDate = new Date().toISOString();
const isDebug = channel === 'debug';
const sourceFileName = `${channel}.json`;
const sourceURL = `${pagesBase}/${sourceFileName}`;
const iconFileName = isDebug ? 'icon-debug.png' : 'icon.png';
const iconURL = `${pagesBase}/${iconFileName}`;
const repoURL = `https://github.com/${owner}/${repo}`;

const sourceFile = path.join(outDir, sourceFileName);
let previousVersions = [];
if (fs.existsSync(sourceFile)) {
  try {
    const existing = JSON.parse(fs.readFileSync(sourceFile, 'utf8'));
    if (Array.isArray(existing?.apps?.[0]?.versions)) {
      previousVersions = existing.apps[0].versions;
    }
  } catch {
    previousVersions = [];
  }
}

const newVersionEntry = {
  version,
  buildVersion,
  date: isoDate,
  localizedDescription: notes,
  downloadURL,
  size,
  minOSVersion,
};

const dedupedPrevious = previousVersions.filter(
  (entry) =>
    !(
      entry.version === version &&
      String(entry.buildVersion ?? '') === buildVersion
    ),
);
const versions = [newVersionEntry, ...dedupedPrevious].slice(
  0,
  MAX_VERSION_HISTORY,
);

const sourcePayload = {
  $schema:
    'https://github.com/SideStore/sidestore-source-types/raw/main/schema.json',
  name: isDebug ? 'Obtura (Debug)' : 'Obtura (Release)',
  identifier: `${baseBundleId}.source.${channel}`,
  sourceURL,
  subtitle: isDebug
    ? 'Development & GPU diagnostics builds of Obtura'
    : 'Classic 35mm analog camera & Bayer RAW darkroom for iPhone',
  description: isDebug
    ? 'Non-commercial development builds of Obtura (dev client + /diagnostics). Installs side-by-side with Obtura Release.'
    : 'Non-commercial standalone Release builds of Obtura — 21 post-capture film emulsions developed from pure Bayer RAW in memory.',
  iconURL,
  website: repoURL,
  tintColor: isDebug ? '#FF6B2B' : '#FF9A2E',
  apps: [
    {
      name: isDebug ? 'Obtura Debug' : 'Obtura',
      bundleIdentifier: bundleId,
      developerName: owner,
      subtitle: isDebug
        ? 'Dev client + GPU diagnostics (side-by-side)'
        : '35mm analog film camera & pure Bayer RAW',
      localizedDescription: isDebug
        ? 'Development build of Obtura with expo-dev-client (Metro live reload) and the on-device GPU self-test / capture luminance diagnostics screen. Uses a separate bundle ID so it coexists with Obtura Release.'
        : 'Obtura brings the calm, tactile experience of a Canon AE-1 35mm film camera to iPhone. Shoot through a clean viewfinder with 21 post-capture film emulsions developed from pure Bayer RAW in memory, or switch to RAW MANUAL for untouched Bayer DNG negatives.',
      iconURL,
      tintColor: isDebug ? '#FF6B2B' : '#FF9A2E',
      category: isDebug ? 'developer' : 'photo-video',
      // Legacy top-level compatibility fields for older AltStore/SideStore parsers
      version,
      versionDate: isoDate,
      downloadURL,
      size,
      appPermissions: {
        entitlements: [],
        privacy: {
          NSCameraUsageDescription:
            'Obtura uses the camera to display the live viewfinder and capture photos.',
          NSPhotoLibraryUsageDescription:
            'Obtura saves your photos (HEIC/JPEG and RAW DNG) to the "Obtura" album and displays high-resolution previews in its in-app gallery.',
          NSPhotoLibraryAddUsageDescription:
            'Obtura saves the photos you capture to your Camera Roll.',
        },
      },
      versions,
    },
  ],
  news: [],
};

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(sourceFile, `${JSON.stringify(sourcePayload, null, 2)}\n`, 'utf8');

// Write a clean static landing page with direct SideStore one-tap links & URLs
const releaseUrl = `${pagesBase}/release.json`;
const debugUrl = `${pagesBase}/debug.json`;
const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Obtura — SideStore Sources</title>
  <style>
    :root { color-scheme: dark; }
    body {
      margin: 0; padding: 32px 20px; background: #0e0e11; color: #f2f2f5;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif;
      display: flex; justify-content: center;
    }
    main { max-width: 640px; width: 100%; }
    header { display: flex; align-items: center; gap: 16px; margin-bottom: 24px; }
    header img { width: 64px; height: 64px; border-radius: 14px; }
    h1 { margin: 0; font-size: 26px; letter-spacing: 0.4px; }
    p.lead { margin: 4px 0 0; color: #a7abb5; font-size: 14px; }
    .card {
      background: #17171c; border: 1px solid #2b2c34; border-radius: 14px;
      padding: 18px 20px; margin-bottom: 16px;
    }
    .card h2 { margin: 0 0 6px; font-size: 18px; }
    .card p { margin: 0 0 12px; color: #b5b8c2; font-size: 14px; line-height: 1.5; }
    code {
      display: block; background: #0d0d10; border: 1px solid #282932;
      border-radius: 8px; padding: 10px 12px; font-size: 12px;
      word-break: break-all; color: #ffaf52; margin-bottom: 12px;
    }
    a.btn {
      display: inline-block; text-decoration: none; font-weight: 700; font-size: 14px;
      padding: 10px 16px; border-radius: 10px; background: #ff9a2e; color: #121215;
      margin-right: 10px;
    }
    a.btn.debug { background: #ff6b2b; }
    a.link { color: #ffaf52; font-size: 13px; }
    footer { margin-top: 24px; color: #7c808c; font-size: 12px; line-height: 1.6; }
  </style>
</head>
<body>
  <main>
    <header>
      <img src="${pagesBase}/icon.png" alt="Obtura icon" />
      <div>
        <h1>Obtura</h1>
        <p class="lead">Open-source, non-commercial 35mm analog camera for iPhone (GPL-3.0)</p>
      </div>
    </header>

    <section class="card">
      <h2>Obtura — Release Source (Recommended)</h2>
      <p>Standalone Release builds with embedded JS bundle (no Metro server required).</p>
      <code>${releaseUrl}</code>
      <a class="btn" href="sidestore://source?url=${encodeURIComponent(releaseUrl)}">Add Release to SideStore</a>
      <a class="link" href="${releaseUrl}">View release.json</a>
    </section>

    <section class="card">
      <h2>Obtura Debug — Development Source</h2>
      <p>Development builds with <code>expo-dev-client</code> (requires Metro) and GPU diagnostics. Uses a separate bundle ID (<code>${baseBundleId}.debug</code>) to coexist with Release.</p>
      <code>${debugUrl}</code>
      <a class="btn debug" href="sidestore://source?url=${encodeURIComponent(debugUrl)}">Add Debug to SideStore</a>
      <a class="link" href="${debugUrl}">View debug.json</a>
    </section>

    <footer>
      Source code &amp; documentation: <a class="link" href="${repoURL}">${repoURL}</a><br />
      Free Apple ID limits apply: refresh apps every 7 days in SideStore (up to 3 active sideloaded apps including SideStore).
    </footer>
  </main>
</body>
</html>
`;

fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');
console.log(
  `Generated ${sourceFile} (${bundleId} v${version} build ${buildVersion}, ${size} bytes) + index.html`,
);
