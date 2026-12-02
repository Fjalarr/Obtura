import fs from 'fs';
import path from 'path';

import { FILM_PROFILES } from '@/constants/filmProfiles';

const LUTS_DIR = path.resolve(
  __dirname,
  '../../../modules/camera-native/ios/Resources/luts',
);
const EXPECTED_SIZE = 33;
const EXPECTED_TRIPLES = EXPECTED_SIZE * EXPECTED_SIZE * EXPECTED_SIZE;

interface ParsedCube {
  filename: string;
  slug: string;
  title: string | null;
  size: number | null;
  hasDomainMin: boolean;
  hasDomainMax: boolean;
  comments: string[];
  triples: [number, number, number][];
}

function parseCube(filePath: string): ParsedCube {
  const raw = fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n');
  const lines = raw.split('\n');
  const filename = path.basename(filePath);
  const slug = filename.replace(/\.cube$/i, '');

  let title: string | null = null;
  let size: number | null = null;
  let hasDomainMin = false;
  let hasDomainMax = false;
  const comments: string[] = [];
  const triples: [number, number, number][] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('#')) {
      comments.push(line);
      continue;
    }

    if (line.startsWith('TITLE')) {
      const match = /^TITLE\s+"([^"]*)"/.exec(line);
      title = match ? match[1] : line.slice('TITLE'.length).trim();
      continue;
    }

    if (line.startsWith('LUT_3D_SIZE')) {
      const parts = line.split(/\s+/);
      size = parts.length >= 2 ? Number(parts[1]) : Number.NaN;
      continue;
    }

    if (line.startsWith('DOMAIN_MIN')) {
      hasDomainMin = true;
      continue;
    }

    if (line.startsWith('DOMAIN_MAX')) {
      hasDomainMax = true;
      continue;
    }

    const parts = line.split(/\s+/);
    if (parts.length === 3) {
      triples.push([Number(parts[0]), Number(parts[1]), Number(parts[2])]);
    }
  }

  return {
    filename,
    slug,
    title,
    size,
    hasDomainMin,
    hasDomainMax,
    comments,
    triples,
  };
}

describe('Bundled 3D LUT integrity (.cube)', () => {
  const cubeFiles = fs
    .readdirSync(LUTS_DIR)
    .filter((file) => file.endsWith('.cube'))
    .sort();

  const bwSlugs = new Set(
    FILM_PROFILES.filter((p) => p.category === 'bw').map((p) =>
      typeof p.lut?.source === 'string' ? p.lut.source : p.id,
    ),
  );

  it('bundles exactly 21 .cube files matching the film catalog', () => {
    expect(cubeFiles).toHaveLength(21);
    expect(cubeFiles).not.toContain('street-400.cube');
    expect(cubeFiles).toContain('opal-100.cube');
  });

  for (const filename of cubeFiles) {
    it(`validates structure, privacy headers, and gray ramp of ${filename}`, () => {
      const parsed = parseCube(path.join(LUTS_DIR, filename));

      expect(parsed.size).toBe(EXPECTED_SIZE);
      expect(parsed.hasDomainMin).toBe(true);
      expect(parsed.hasDomainMax).toBe(true);
      expect(parsed.title).not.toBeNull();
      expect(parsed.title?.startsWith('Obtura - ')).toBe(true);
      expect(parsed.triples).toHaveLength(EXPECTED_TRIPLES);

      for (const comment of parsed.comments) {
        expect(comment).not.toContain('@');
        expect(comment).not.toMatch(/license/i);
      }

      let invalidCount = 0;
      for (let i = 0; i < parsed.triples.length; i++) {
        const [r, g, b] = parsed.triples[i];
        if (
          !Number.isFinite(r) ||
          r < 0 ||
          r > 1 ||
          !Number.isFinite(g) ||
          g < 0 ||
          g > 1 ||
          !Number.isFinite(b) ||
          b < 0 ||
          b > 1
        ) {
          invalidCount++;
        }
      }
      expect(invalidCount).toBe(0);

      // Neutral diagonal gray ramp (index = i + 33*i + 33*33*i)
      const grayRamp: number[] = [];
      let maxBwChannelDelta = 0;

      for (let i = 0; i < EXPECTED_SIZE; i++) {
        const idx = i + EXPECTED_SIZE * i + EXPECTED_SIZE * EXPECTED_SIZE * i;
        const [r, g, b] = parsed.triples[idx];
        grayRamp.push((r + g + b) / 3);

        const delta = Math.max(r, g, b) - Math.min(r, g, b);
        if (delta > maxBwChannelDelta) {
          maxBwChannelDelta = delta;
        }
      }

      for (let i = 1; i < grayRamp.length; i++) {
        expect(grayRamp[i]).toBeGreaterThanOrEqual(grayRamp[i - 1] - 0.002);
      }

      expect(grayRamp[0]).toBeLessThanOrEqual(0.08);
      expect(grayRamp[EXPECTED_SIZE - 1]).toBeGreaterThanOrEqual(0.78);
      expect(grayRamp[16]).toBeGreaterThanOrEqual(0.38);
      expect(grayRamp[16]).toBeLessThanOrEqual(0.78);

      if (bwSlugs.has(parsed.slug) && maxBwChannelDelta > 0.05) {
        console.warn(
          `[lutIntegrity] B&W LUT ${filename} gray ramp max channel delta = ${maxBwChannelDelta.toFixed(4)} (> 0.05)`,
        );
      }
    });
  }
});
