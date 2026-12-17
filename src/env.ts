/**
 * Environment variables (SvelteKit 3). Values come from `.env` in dev, or the
 * process environment in production. Private by default: importable only from
 * server code, via `$app/env/private`.
 *
 * All are optional at startup so the app still runs without them; the sign-in
 * page and /status explain what's missing instead.
 *
 * MDBList is per person (Phase 7): each visitor signs in with their own
 * account, so there's no MDBList key here, only the app's sign-in details.
 */
import { defineEnvVars } from '@sveltejs/kit/env';

/** Treat unset or blank as "not configured". */
const optional = (value: string | undefined) => value?.trim() || undefined;

export const variables = defineEnvVars({
	TMDB_READ_TOKEN: {
		description: 'TMDB API Read Access Token (themoviedb.org > Settings > API)',
		schema: optional
	},
	SESSION_SECRET: {
		description: 'Random string that encrypts sign-in cookies. Changing it signs everyone out.',
		schema: optional
	},
	// Phase 13 (Kodi add-on): the add-on keeps caches in Kodi's add-on data
	// folder, which survives updates. Unset means ./cache, as before.
	CACHE_DIR: {
		description: 'Folder for the JSON cache files (default: ./cache)',
		schema: optional
	},
	// Trakt integration: where Trakt sign-ins are kept (encrypted). Not the
	// cache folder, so clearing caches doesn't sign anyone out. The Kodi add-on
	// points it at its data folder. Unset means ./data.
	DATA_DIR: {
		description: 'Folder for saved sign-ins (default: ./data)',
		schema: optional
	},
	// Trakt integration: the built-in Trakt app's client ID. Not a secret (it's
	// sent with every request and shown on Trakt's activate page), but kept out
	// of the code like other settings. The release workflow builds it into the
	// add-on zip. People can still use their own app's ID on the Welcome page.
	TRAKT_CLIENT_ID: {
		description: 'Client ID of the Watchdeck app on Trakt (trakt.tv › Settings › Your API Apps)',
		schema: optional
	},
	// Phase 13 (Kodi add-on): the Kodi that Watchdeck runs beside. The add-on
	// reads these from Kodi's own settings, so the box is already filled in.
	// Unset on the PC, where every box is added by hand as before.
	KODI_LOCAL_PORT: {
		description: 'Port of the Kodi web server on this machine (set by the Kodi add-on)',
		schema: optional
	},
	KODI_LOCAL_USERNAME: {
		description: 'Kodi web server username (set by the Kodi add-on)',
		schema: optional
	},
	KODI_LOCAL_PASSWORD: {
		description: 'Kodi web server password (set by the Kodi add-on)',
		schema: optional
	},
	KODI_LOCAL_NAME: {
		description: 'Name shown for this Kodi box (set by the Kodi add-on)',
		schema: optional
	}
});
