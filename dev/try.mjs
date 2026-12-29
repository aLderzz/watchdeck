/**
 * Try the current branch on a computer or phone before merging.
 *
 *   npm run try:pretend     made-up titles, accounts and Kodi; nothing real is touched
 *   npm run try:real        your real accounts, with the tokens from .env
 *
 * Both build the app first, then open it on http://localhost:5199. For a phone, add
 * one of these after "--", e.g. npm run try:pretend -- --wifi
 *   --tailscale   also on this computer's Tailscale address (encrypted)
 *   --wifi        also on its home network addresses. Pretend only: it is plain
 *                 HTTP, so a real API key could be read on the way.
 *
 * Sign-ins and caches go in data/try-* and cache/try-*, apart from npm run dev's.
 */
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import http from 'node:http';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fakeKodi } from './fake-kodi.mjs';
import { fakeServices } from './fake-services.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PORT = 5199;
const APP_PORT = 5198; // this computer only; the front door below passes requests on
const KODI_PORT = 8080;
const SERVICES_PORT = 8090;

const [mode, ...options] = process.argv.slice(2);
const pretend = mode === 'pretend';
const unknown = options.find((o) => o !== '--tailscale' && o !== '--wifi');
if ((!pretend && mode !== 'real') || unknown) {
	stop(unknown ? `Unknown option: ${unknown}` : 'Use: node dev/try.mjs pretend|real');
}
if (!pretend && options.includes('--wifi')) {
	stop('--wifi is for pretend data only: it would send your real key unencrypted.');
}

const hosts = ['127.0.0.1'];
if (options.includes('--tailscale')) hosts.push(...addresses(isTailscale, 'Tailscale'));
if (options.includes('--wifi')) hosts.push(...addresses(isHome, 'home network'));

// --- Build -------------------------------------------------------------------

// The pretend build gets a folder of its own, so it can't end up in a Kodi zip.
const build = pretend ? 'build-pretend' : 'build';
execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], {
	cwd: ROOT,
	stdio: 'inherit',
	env: {
		...process.env,
		BUILD_DIR: build,
		VITE_TMDB_IMAGES: pretend ? '/pretend-art/' : ''
	}
});

// --- Run ---------------------------------------------------------------------

const env = {
	...process.env,
	HOST: '127.0.0.1',
	PORT: String(APP_PORT),
	// Lets sign-in work from every address, without the ORIGIN setting.
	PROTOCOL_HEADER: 'x-forwarded-proto',
	HOST_HEADER: 'x-forwarded-host',
	DATA_DIR: path.join(ROOT, 'data', `try-${mode}`),
	CACHE_DIR: path.join(ROOT, 'cache', `try-${mode}`)
};
const nodeOptions = [];
if (pretend) {
	await listen(fakeServices().server, SERVICES_PORT);
	await listen(fakeKodi().server, KODI_PORT);
	// Something already playing.
	await fetch(
		`http://127.0.0.1:${KODI_PORT}/test/play?tmdb=101&season=2&episode=4&show=The%20Last%20Harbour&title=Low%20Water`
	);
	nodeOptions.push('--import', './dev/fake-services.mjs');
	Object.assign(env, {
		TMDB_READ_TOKEN: 'pretend',
		TRAKT_CLIENT_ID: 'pretend',
		SESSION_SECRET: randomBytes(32).toString('base64'), // new each run: sign in again
		KODI_LOCAL_PORT: String(KODI_PORT),
		KODI_LOCAL_USERNAME: 'kodi',
		KODI_LOCAL_PASSWORD: 'kodi',
		KODI_LOCAL_NAME: 'Pretend Kodi'
	});
} else {
	nodeOptions.push(`--env-file=${envFile()}`);
}

const app = spawn(process.execPath, [...nodeOptions, build], { cwd: ROOT, env, stdio: 'inherit' });
app.on('exit', (code) => process.exit(code ?? 1));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => app.kill());
process.on('exit', () => app.kill());

/** The front door: pretend artwork from the pretend TMDB, everything else from the app. */
function front(req, res) {
	const art = pretend && req.url.startsWith('/pretend-art/');
	const to = http.request(
		{
			host: '127.0.0.1',
			port: art ? SERVICES_PORT : APP_PORT,
			method: art ? 'GET' : req.method,
			path: art ? req.url.replace('/pretend-art/', '/image.tmdb.org/t/p/') : req.url,
			headers: {
				...req.headers,
				'x-forwarded-proto': 'http',
				'x-forwarded-host': req.headers.host
			}
		},
		(from) => {
			res.writeHead(from.statusCode, from.headers);
			from.pipe(res);
		}
	);
	to.on('error', () =>
		res.headersSent ? res.destroy() : res.writeHead(502).end('Starting, try again.')
	);
	res.on('close', () => to.destroy());
	req.pipe(to);
}
for (const host of hosts) {
	await listen(http.createServer(front), PORT, host);
	console.log(`Open on http://${host === '127.0.0.1' ? 'localhost' : host}:${PORT}`);
}

// --- Helpers -----------------------------------------------------------------

function stop(message) {
	console.error(message);
	process.exit(1);
}

function listen(server, port, host = '127.0.0.1') {
	return new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(port, host, resolve);
	});
}

/** This computer's IPv4 addresses that pass the test, leaving out Hyper-V and WSL's own. */
function addresses(test, name) {
	const found = Object.entries(networkInterfaces())
		.filter(([adapter]) => !adapter.startsWith('vEthernet'))
		.flatMap(([, list]) => list)
		.filter((a) => a.family === 'IPv4' && !a.internal && test(a.address.split('.').map(Number)))
		.map((a) => a.address);
	if (!found.length) stop(`No ${name} address found on this computer.`);
	return found;
}

/** Tailscale hands out 100.64.0.0 to 100.127.255.255. */
function isTailscale([a, b]) {
	return a === 100 && b >= 64 && b <= 127;
}

function isHome([a, b]) {
	return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

/** .env here, or the main checkout's when this is a git worktree. Only Node reads it. */
function envFile() {
	const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], {
		cwd: ROOT,
		encoding: 'utf8'
	}).trim();
	const file = [ROOT, path.dirname(common)].map((d) => path.join(d, '.env')).find(existsSync);
	return file ?? stop('No .env found: copy .env.example and fill it in.');
}
