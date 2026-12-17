/**
 * Starts the Watchdeck server inside the Kodi add-on (Phase 13).
 *
 * The usual `node build` start needs ORIGIN, the one address the app is
 * opened at; any other address (a .local name, a router name) would load
 * pages but fail every form post with 403. Here we start the server ourselves
 * and tell it each request came over plain http, so it trusts whichever name
 * the phone used. Forms posted from other websites are still refused: their
 * Origin header doesn't match the name they were sent to.
 *
 * As a guard against DNS rebinding (a web page that points its own name at
 * this box), only names that are clearly local are accepted: IP addresses,
 * one-word names (`watchdeck`), and `.local`, `.lan`, `.home`, `.internal`
 * and `.home.arpa` names.
 *
 * If the add-on's "Address override" is set, service.py passes ORIGIN and the
 * server uses that one address instead, as before.
 */
import http from 'node:http';
import { handler } from './app/handler.js';

const port = Number(process.env.PORT) || 8095;
const host = process.env.HOST || '0.0.0.0';
const fixedOrigin = Boolean(process.env.ORIGIN);

const LOCAL_NAME = /^(?:[a-z0-9-]+|[a-z0-9.-]+\.(?:local|lan|home|internal|home\.arpa))$/i;
const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;

function isLocalHost(hostHeader = '') {
	const name = hostHeader.replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
	return IPV4.test(name) || name.includes(':') || LOCAL_NAME.test(name);
}

const server = http.createServer((req, res) => {
	if (!fixedOrigin) {
		if (!isLocalHost(req.headers.host)) {
			res.writeHead(421, { 'Content-Type': 'text/plain' });
			res.end('Watchdeck only answers to local addresses.');
			return;
		}
		// Read by the server because service.py sets PROTOCOL_HEADER=x-watchdeck-proto.
		// Our own name, set here on every request, so a phone can't fake it.
		req.headers['x-watchdeck-proto'] = 'http';
	}
	handler(req, res, () => {
		res.writeHead(404);
		res.end('Not found');
	});
});

server.listen(port, host, () => console.log(`Listening on http://${host}:${port}`));

// Kodi shutting down (via service.py): finish open requests, then exit.
function shutdown() {
	server.close(() => process.exit(0));
	server.closeIdleConnections?.();
	setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
