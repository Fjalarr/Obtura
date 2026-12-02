#!/usr/bin/env node
/**
 * Post-publish SideStore source validator (Phase 3.4).
 *
 * Verifies:
 * 1. The live source URL responds HTTP 200 and parses as valid JSON.
 * 2. Expected version and strictly increasing buildVersion (> previousBuildVersion).
 * 3. `downloadURL` responds HTTP 200 (following redirects) and its Content-Length
 *    matches the JSON `size` byte-for-byte.
 */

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

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchJsonWithRetry(url, expectedBuildVersion, maxWaitSeconds) {
  const deadline = Date.now() + maxWaitSeconds * 1000;
  let lastError = null;
  let attempt = 0;

  while (Date.now() < deadline) {
    attempt += 1;
    try {
      const bustUrl = `${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`;
      const res = await fetch(bustUrl, {
        redirect: 'follow',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) {
        lastError = new Error(`HTTP ${res.status} fetching ${url}`);
      } else {
        const text = await res.text();
        const json = JSON.parse(text);
        const latestBuild = String(json?.apps?.[0]?.versions?.[0]?.buildVersion ?? '');
        if (!expectedBuildVersion || latestBuild === String(expectedBuildVersion)) {
          return json;
        }
        lastError = new Error(
          `Waiting for GitHub Pages deploy: live buildVersion=${latestBuild || 'none'}, expected=${expectedBuildVersion}`,
        );
      }
    } catch (err) {
      lastError = err;
    }
    console.log(`[validate-source] attempt ${attempt}: ${lastError?.message}`);
    await sleep(6000);
  }

  throw lastError ?? new Error(`Timed out waiting for ${url}`);
}

async function measureRemoteFileSize(downloadURL) {
  // Try HEAD first (follows GitHub Release -> Azure/S3 CDN redirects)
  const headRes = await fetch(downloadURL, { method: 'HEAD', redirect: 'follow' });
  if (headRes.ok) {
    const len = Number(headRes.headers.get('content-length'));
    if (Number.isFinite(len) && len > 0) {
      return { status: headRes.status, size: len, finalUrl: headRes.url };
    }
  }

  // Fallback: 1-byte ranged GET to inspect Content-Range total size
  const rangeRes = await fetch(downloadURL, {
    method: 'GET',
    redirect: 'follow',
    headers: { Range: 'bytes=0-0' },
  });
  if (!rangeRes.ok) {
    throw new Error(`downloadURL returned HTTP ${rangeRes.status}: ${downloadURL}`);
  }
  const contentRange = rangeRes.headers.get('content-range') || '';
  const match = /\/(\d+)$/.exec(contentRange);
  const size = match
    ? Number(match[1])
    : Number(rangeRes.headers.get('content-length'));
  if (!Number.isFinite(size) || size <= 0) {
    throw new Error(`Unable to determine remote file size for ${downloadURL}`);
  }
  return { status: rangeRes.status, size, finalUrl: rangeRes.url };
}

async function main() {
  const args = parseArgs(process.argv);
  const sourceUrl = args['source-url'];
  const expectedVersion = args['expected-version'];
  const expectedBuild = args['expected-build'];
  const prevBuild = Number(args['prev-build'] ?? 0);
  const maxWaitSeconds = Number(args['wait-seconds'] ?? 150);

  if (!sourceUrl) {
    console.error(
      'Usage: validate-source.mjs --source-url <url> [--expected-version 1.0.0] [--expected-build 15] [--prev-build 14] [--wait-seconds 150]',
    );
    process.exit(1);
  }

  const json = await fetchJsonWithRetry(sourceUrl, expectedBuild, maxWaitSeconds);

  if (!json.name || !json.identifier || !json.sourceURL) {
    throw new Error('Source JSON missing required root fields (name, identifier, sourceURL).');
  }
  if (!Array.isArray(json.apps) || json.apps.length === 0) {
    throw new Error('Source JSON has empty apps[].');
  }

  const app = json.apps[0];
  if (!Array.isArray(app.versions) || app.versions.length === 0) {
    throw new Error('Source JSON app has empty versions[].');
  }

  const latest = app.versions[0];
  if (expectedVersion && latest.version !== expectedVersion) {
    throw new Error(`Version mismatch: got ${latest.version}, expected ${expectedVersion}`);
  }
  const liveBuildNum = Number(latest.buildVersion);
  if (!Number.isFinite(liveBuildNum) || liveBuildNum <= 0) {
    throw new Error(`Invalid buildVersion: ${latest.buildVersion}`);
  }
  if (Number.isFinite(prevBuild) && prevBuild > 0 && liveBuildNum <= prevBuild) {
    throw new Error(
      `buildVersion must increase strictly: live=${liveBuildNum} <= previous=${prevBuild}`,
    );
  }

  // Legacy compatibility fields check
  if (app.downloadURL !== latest.downloadURL || app.size !== latest.size) {
    throw new Error('Legacy app-level downloadURL/size do not match versions[0].');
  }

  const remote = await measureRemoteFileSize(latest.downloadURL);
  if (remote.size !== latest.size) {
    throw new Error(
      `IPA size mismatch: JSON=${latest.size} bytes vs remote=${remote.size} bytes (${remote.finalUrl})`,
    );
  }

  console.log(
    `[validate-source] PASS: ${json.name} | ${app.bundleIdentifier} v${latest.version} (build ${liveBuildNum} > ${prevBuild}) | HTTP ${remote.status} | ${remote.size} bytes`,
  );
}

main().catch((err) => {
  console.error(`[validate-source] FAIL: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
