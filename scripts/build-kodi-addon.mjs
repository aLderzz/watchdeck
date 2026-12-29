/**
 * Builds the Kodi add-on zip (Phase 13): dist/service.watchdeck-<version>.zip
 *
 *   npm run build              # the app, into build/
 *   npm run kodi:zip           # this script
 *
 * The zip holds kodi-addon/ (addon.xml, service.py, settings), the built app
 * in app/, and Node.js for each box we support in node/<arch>/node. Node 22
 * is the newest Node with an official 32-bit ARM build (Node 24 dropped it),
 * and CoreELEC on Amlogic-ng boxes is 32-bit. One version for every box keeps
 * testing simple.
 *
 * Built-in TMDB token: if TMDB_READ_TOKEN is set when this runs (npm run
 * kodi:zip loads .env), it goes into the zip as defaults.json, so people only
 * need to sign in with their MDBList API key. It is never in the source code. Anyone can
 * still enter their own token in the add-on settings, which wins.
 *
 * Built-in Trakt app (Trakt integration): TRAKT_CLIENT_ID goes into
 * defaults.json the same way, for "Sign in with Trakt". A client ID isn't a
 * secret, but it stays out of the source like the token. People can still use
 * their own Trakt app's ID on the Welcome page.
 *
 * Node downloads are checked against nodejs.org's SHA-256 list and kept in
 * .kodi-build/ so later builds don't download them again. No extra npm
 * packages: Node's own zlib does the compressing (scripts/kodi-zip.mjs).
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
	cpSync,
	existsSync,
	mkdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync
} from 'node:fs';
import path from 'node:path';
import { listFiles, writeZip } from './kodi-zip.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const ADDON_ID = 'service.watchdeck';
const NODE_LINE = 'latest-v22.x';
/** Folder name in the add-on → nodejs.org's name for the build. service.py picks the folder. */
const RUNTIMES = { arm: 'linux-armv7l', arm64: 'linux-arm64' };

const work = path.join(ROOT, '.kodi-build');
const stage = path.join(work, ADDON_ID);
const dist = path.join(ROOT, 'dist');

// ADDON_VERSION: test builds only, e.g. 0.12.0~beta7 (kodi-test-build.yml).
const version =
	process.env.ADDON_VERSION ||
	JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
if (!existsSync(path.join(ROOT, 'build', 'index.js'))) {
	console.error('No build/ yet: run `npm run build` first.');
	process.exit(1);
}

// --- Node runtimes -----------------------------------------------------------

async function download(url) {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
	return Buffer.from(await res.arrayBuffer());
}

/** Downloads (once) and unpacks bin/node for one platform; returns its path. */
async function nodeFor(platform, sums) {
	const line = sums.split('\n').find((l) => l.endsWith(`-${platform}.tar.gz`));
	if (!line) throw new Error(`nodejs.org has no ${platform} build in ${NODE_LINE}`);
	const [sha, file] = line.trim().split(/\s+/);
	const tarball = path.join(work, file);
	if (!existsSync(tarball)) {
		console.log(`Downloading ${file}`);
		writeFileSync(tarball, await download(`https://nodejs.org/dist/${NODE_LINE}/${file}`));
	}
	const actual = createHash('sha256').update(readFileSync(tarball)).digest('hex');
	if (actual !== sha) {
		rmSync(tarball);
		throw new Error(`${file} doesn't match nodejs.org's checksum; deleted it, run again.`);
	}
	const folder = file.replace(/\.tar\.gz$/, '');
	const binary = path.join(work, folder, 'bin', 'node');
	if (!existsSync(binary)) {
		// tar ships with Windows 10+, macOS and Linux. Extract just the one file.
		execFileSync('tar', ['-xzf', file, `${folder}/bin/node`], { cwd: work, stdio: 'inherit' });
	}
	return binary;
}

// --- Assemble ----------------------------------------------------------------

mkdirSync(work, { recursive: true });
rmSync(stage, { recursive: true, force: true });

cpSync(path.join(ROOT, 'kodi-addon'), stage, { recursive: true });
const addonXml = path.join(stage, 'addon.xml');
writeFileSync(addonXml, readFileSync(addonXml, 'utf8').replace('@VERSION@', version));
// The MIT licence asks for its notice in every copy, and Kodi add-ons
// conventionally carry it as LICENSE.txt.
cpSync(path.join(ROOT, 'LICENSE'), path.join(stage, 'LICENSE.txt'));

// The built-in TMDB token and Trakt app (see the top of this file).
const tmdbToken = process.env.TMDB_READ_TOKEN?.trim();
const traktClientId = process.env.TRAKT_CLIENT_ID?.trim();
if (tmdbToken || traktClientId) {
	writeFileSync(
		path.join(stage, 'defaults.json'),
		JSON.stringify({ tmdbToken, traktClientId }) + '\n'
	);
}
if (!tmdbToken) {
	console.warn(
		'No TMDB_READ_TOKEN in .env: the zip has no built-in token, so users must enter their own.'
	);
}
if (!traktClientId) {
	console.warn(
		'No TRAKT_CLIENT_ID in .env: "Sign in with Trakt" needs each person\'s own Trakt app.'
	);
}

// The built app. Its .js files are ES modules, which Node only knows from a
// package.json saying so (on the PC that's the project's own package.json).
cpSync(path.join(ROOT, 'build'), path.join(stage, 'app'), { recursive: true });
writeFileSync(path.join(stage, 'app', 'package.json'), '{ "type": "module" }\n');

const sums = (await download(`https://nodejs.org/dist/${NODE_LINE}/SHASUMS256.txt`)).toString();
for (const [folder, platform] of Object.entries(RUNTIMES)) {
	const target = path.join(stage, 'node', folder);
	mkdirSync(target, { recursive: true });
	cpSync(await nodeFor(platform, sums), path.join(target, 'node'));
}
const nodeVersion = sums.match(/node-(v22\.\d+\.\d+)/)?.[1] ?? 'v22';

const files = listFiles(stage).map((rel) => {
	const name = `${ADDON_ID}/${rel.split(path.sep).join('/')}`;
	const executable = /^node\/[^/]+\/node$/.test(rel.split(path.sep).join('/'));
	return { name, data: readFileSync(path.join(stage, rel)), mode: executable ? 0o755 : 0o644 };
});

mkdirSync(dist, { recursive: true });
// No "~" in the file name: GitHub changes it on uploads.
const zip = path.join(dist, `${ADDON_ID}-${version.replace('~', '-')}.zip`);
writeZip(zip, files);
const mb = (statSync(zip).size / 1024 / 1024).toFixed(1);
console.log(
	`Wrote ${path.relative(ROOT, zip)} (${mb} MB, Node ${nodeVersion}, ${files.length} files, ` +
		`${tmdbToken ? 'with' : 'without'} a built-in TMDB token)`
);
