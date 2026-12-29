/**
 * Prints the version a Kodi test build leads up to (see kodi-test-build.yml):
 * package.json's version, or the next patch after the latest release if that
 * is as new or newer.
 *
 *   node scripts/test-version.mjs v0.11.0
 */
import { readFileSync } from 'node:fs';

const parse = (version) => {
	const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version ?? '');
	if (!match) throw new Error(`Not a version like 0.11.0: ${version}`);
	return match.slice(1).map(Number);
};

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const branch = parse(version);
const latest = parse(process.argv[2]);
const difference = branch.map((n, i) => n - latest[i]).find((n) => n !== 0) ?? 0;
const [major, minor, patch] = latest;
console.log((difference > 0 ? branch : [major, minor, patch + 1]).join('.'));
