/**
 * Builds the Kodi repository (going public), so Kodi updates Watchdeck by itself.
 *
 *   npm run build && npm run kodi:zip   # dist/service.watchdeck-<version>.zip
 *   npm run kodi:repo                   # this script
 *
 * How it fits together:
 * - repository.watchdeck is a tiny add-on that people install once from zip.
 *   It tells Kodi where to look: addons.xml on GitHub Pages, zips on GitHub
 *   Releases (see kodi-repository/addon.xml).
 * - addons.xml lists the newest version of each add-on. Each entry has a
 *   <path>, e.g. v0.3.0/service.watchdeck-0.3.0.zip, which Kodi adds to the
 *   Releases address. So the 80+ MB zip never goes on Pages.
 * - Kodi checks addons.xml against addons.xml.sha256, and each zip against a
 *   <zip>.sha256 file uploaded beside it on the release.
 *
 * Writes into dist/:
 *   repository.watchdeck-<v>.zip, and a .sha256 for it and the service zip
 *     (the release workflow uploads these with the service zip)
 *   pages/  the whole GitHub Pages site: index.html (also browsable from
 *     Kodi's file manager), the repository zip, addons.xml (+ .sha256) and
 *     art/<tag>/ (icons and screenshots for Kodi's add-on pages)
 *
 * GITHUB_REPOSITORY (set in GitHub Actions) picks the owner/repo, so a fork
 * builds a repository of its own.
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { writeZip } from './kodi-zip.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const dist = path.join(ROOT, 'dist');
const pages = path.join(dist, 'pages');

const SERVICE_ID = 'service.watchdeck';
const REPO_ID = 'repository.watchdeck';

const slug = process.env.GITHUB_REPOSITORY ?? 'aLderzz/watchdeck';
const [owner, name] = slug.split('/');
// Pages addresses are always lower case; Releases keep the repo's own spelling.
const PAGES = `https://${owner.toLowerCase()}.github.io/${name}/`;
const RELEASES = `https://github.com/${slug}/releases/download/`;

const { version } = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const tag = `v${version}`;
const serviceZip = path.join(dist, `${SERVICE_ID}-${version}.zip`);
if (!existsSync(serviceZip)) {
	console.error(`No ${path.relative(ROOT, serviceZip)} yet: run \`npm run kodi:zip\` first.`);
	process.exit(1);
}

const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/** Writes <file>.sha256 in the usual "hash  name" form; Kodi reads up to the first space. */
function writeSha256(file) {
	const line = `${sha256(readFileSync(file))}  ${path.basename(file)}\n`;
	writeFileSync(`${file}.sha256`, line);
}

/**
 * One add-on's addon.xml as an addons.xml entry: no XML declaration or
 * comments, and a <path> telling Kodi where its zip is under datadir.
 */
function entry(xml, zipPath) {
	const body = xml
		.replace(/<\?xml[^>]*\?>/, '')
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/\n[ \t]*(?=\n)/g, '') // lines the comments leave empty
		.trim();
	const metadata = /<extension point="xbmc\.addon\.metadata">/;
	if (!metadata.test(body)) throw new Error('addon.xml has no xbmc.addon.metadata extension');
	return body.replace(metadata, (open) => `${open}\n\t\t<path>${zipPath}</path>`);
}

// --- Repository add-on zip -----------------------------------------------------

const repoXml = readFileSync(path.join(ROOT, 'kodi-repository', 'addon.xml'), 'utf8')
	.replaceAll('@PAGES@', PAGES)
	.replaceAll('@RELEASES@', RELEASES);
const repoVersion = repoXml.match(/<addon id="repository\.watchdeck"[^>]*\bversion="([^"]+)"/)?.[1];
if (!repoVersion) throw new Error('kodi-repository/addon.xml has no version');

const icon = readFileSync(path.join(ROOT, 'kodi-addon', 'resources', 'media', 'icon.png'));
const licence = readFileSync(path.join(ROOT, 'LICENSE'));
const repoZip = path.join(dist, `${REPO_ID}-${repoVersion}.zip`);
writeZip(repoZip, [
	{ name: `${REPO_ID}/addon.xml`, data: Buffer.from(repoXml), mode: 0o644 },
	{ name: `${REPO_ID}/icon.png`, data: icon, mode: 0o644 },
	{ name: `${REPO_ID}/LICENSE.txt`, data: licence, mode: 0o644 }
]);
writeSha256(repoZip);
writeSha256(serviceZip);

// --- Pages site ------------------------------------------------------------------

rmSync(pages, { recursive: true, force: true });
mkdirSync(pages, { recursive: true });

const serviceXml = readFileSync(path.join(ROOT, 'kodi-addon', 'addon.xml'), 'utf8').replace(
	'@VERSION@',
	version
);
const addonsXml =
	'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<addons>\n' +
	entry(serviceXml, `${tag}/${path.basename(serviceZip)}`) +
	'\n' +
	entry(repoXml, `${tag}/${path.basename(repoZip)}`) +
	'\n</addons>\n';
writeFileSync(path.join(pages, 'addons.xml'), addonsXml);
writeFileSync(path.join(pages, 'addons.xml.sha256'), `${sha256(addonsXml)}  addons.xml\n`);

// Kodi looks for an add-on's artwork at artdir + the folder of its <path> +
// the asset's own path, e.g. art/v0.3.0/resources/media/icon.png.
const art = path.join(pages, 'art', tag);
cpSync(path.join(ROOT, 'kodi-addon', 'resources', 'media'), path.join(art, 'resources', 'media'), {
	recursive: true
});
writeFileSync(path.join(art, 'icon.png'), icon);

// The repository zip, for the one-time install. Kodi's file manager can add
// this site as a source and list the zip from index.html's link.
//
// index.html must also link addons.xml and its .sha256: Kodi remembers the
// files a source listed (its directory cache) and then refuses to open any
// other file in that folder, so after browsing the source the repository's
// own checksum read failed ("Could not connect to repository", v0.3.0).
cpSync(repoZip, path.join(pages, path.basename(repoZip)));
const repoName = path.basename(repoZip);
writeFileSync(
	path.join(pages, 'index.html'),
	`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Watchdeck repository for Kodi</title>
</head>
<body>
<h1>Watchdeck repository for Kodi</h1>
<p>Install this once, then Kodi keeps Watchdeck up to date by itself.</p>
<p><a href="${repoName}">${repoName}</a></p>
<p>Files Kodi reads: <a href="addons.xml">addons.xml</a>, <a href="addons.xml.sha256">addons.xml.sha256</a></p>
<ol>
<li>In Kodi: Settings › System › Add-ons: turn on <b>Unknown sources</b>.</li>
<li>Settings › File manager › Add source: <code>${PAGES}</code></li>
<li>Add-ons › Install from zip file: pick that source, then <code>${repoName}</code>.</li>
<li>Add-ons › Install from repository › Watchdeck repository › Services › Watchdeck.</li>
</ol>
<p>Latest Watchdeck: ${version}. <a href="https://github.com/${slug}">Source and instructions</a>.</p>
</body>
</html>
`
);

console.log(
	`Wrote ${path.relative(ROOT, repoZip)}, .sha256 files and ${path.relative(ROOT, pages)}/ ` +
		`(Watchdeck ${version}, repository ${repoVersion}, ${PAGES})`
);
