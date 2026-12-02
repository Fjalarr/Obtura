#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i];
    if (!key.startsWith('--')) continue;
    const name = key.slice(2);
    const val = argv[i + 1];
    if (val === undefined || val.startsWith('--')) {
      args[name] = 'true';
    } else {
      args[name] = val;
      i += 1;
    }
  }
  return args;
}

const args = parseArgs(process.argv);
const channel = args.channel;
if (channel !== 'release' && channel !== 'debug') {
  console.error('Usage: --channel <release|debug> --version <semver> --build-version <int> --ipa-path <path> --download-url <url> [--min-os 15.1] [--notes "..."]');
  process.exit(1);
}

const version = args.version;
const buildVersion = String(args['build-version'] ?? '1');
const ipaPath = args['ipa-path'];
const downloadURL = args['download-url'];
const minOSVersion = args['min-os'] || '15.1';
const notes = args.notes || (channel === 'release' ? `Obtura ${version} standalone Release build.` : `Obtura Debug ${version} (build ${buildVersion}) with expo-dev-client & GPU diagnostics.`);

if (!version || !ipaPath || !downloadURL) {
  console.error('Missing required arguments: --version, --ipa-path, --download-url');
  process.exit(1);
}

const size = fs.statSync(ipaPath).size;
const isoDate = new Date().toISOString();
const sourceFile = path.resolve(process.cwd(), 'sidestore', `${channel}.json`);
const source = JSON.parse(fs.readFileSync(sourceFile, 'utf8'));

if (!Array.isArray(source.apps) || source.apps.length === 0) {
  throw new Error(`Invalid SideStore source file: ${sourceFile}`);
}

const app = source.apps[0];
const existingVersions = Array.isArray(app.versions) ? app.versions : [];
const filtered = existingVersions.filter(
  (entry) => !(entry.version === version && String(entry.buildVersion ?? '') === buildVersion),
);

const newEntry = {
  version,
  buildVersion,
  date: isoDate,
  localizedDescription: notes,
  downloadURL,
  size,
  minOSVersion,
};

app.versions = [newEntry, ...filtered].slice(0, 10);

fs.writeFileSync(sourceFile, `${JSON.stringify(source, null, 2)}\n`, 'utf8');
console.log(`Updated ${sourceFile}: ${app.name} v${version} (${buildVersion}), ${size} bytes`);
