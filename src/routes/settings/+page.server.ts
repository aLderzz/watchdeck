import { fail, redirect } from '@sveltejs/kit';
import { forget, invalidate } from '#lib/server/cache.ts';
import { check } from '#lib/server/errors.ts';
import {
	clearKodi,
	KodiError,
	localDevice,
	MAX_DEVICES,
	newDeviceId,
	readKodi,
	testDevice,
	validHost,
	writeKodi,
	type KodiDevice,
	type KodiPrefs
} from '#lib/server/kodi.ts';
import { refreshLibrary } from '#lib/server/library.ts';
import { endSignIn } from '#lib/server/providers/trakt/auth.ts';
import {
	clearSession,
	userPrefix,
	viewer,
	writeHideSpoilers,
	writeRegion
} from '#lib/server/session.ts';
import { setWatchCheck, watchCheckStatus } from '#lib/server/watch-check.ts';
import { startWatcher } from '#lib/server/watcher.ts';
import { getRegions } from '#lib/server/tmdb.ts';
import type { Actions, PageServerLoad } from './$types';

/** Every action answers with which section it was for, so the page shows the message there. */
type Result = {
	section: 'region' | 'kodi' | 'sync' | 'spoilers' | 'watch-check';
	ok: boolean;
	message: string;
};
const done = (section: Result['section'], message: string): Result => ({
	section,
	ok: true,
	message
});
const failed = (section: Result['section'], message: string, status = 400) =>
	fail(status, { section, ok: false, message } satisfies Result);

export const load: PageServerLoad = async ({ cookies }) => {
	const kodi = readKodi(cookies);
	return {
		regions: await check(getRegions),
		// Only the add-on can see its own Kodi with the phones locked; null hides the setting.
		watchCheck: localDevice() ? await watchCheckStatus() : null,
		kodi: {
			// Everything but the passwords, for the edit forms.
			devices: kodi.devices.map(({ password, ...d }) => ({ ...d, hasPassword: !!password })),
			defaultId: kodi.defaultId,
			prefs: kodi.prefs,
			max: MAX_DEVICES
		}
	};
};

const text = (form: FormData, name: string) => {
	const value = form.get(name);
	return typeof value === 'string' ? value.trim() : '';
};

async function describeTest(device: KodiDevice): Promise<Result> {
	try {
		const result = await testDevice(device);
		if (!result.pov) {
			return {
				section: 'kodi',
				ok: false,
				message: `Connected to ${device.name} (${result.kodi}), but POV isn’t installed there.`
			};
		}
		if (!result.povEnabled) {
			return {
				section: 'kodi',
				ok: false,
				message: `Connected to ${device.name} (${result.kodi}), but POV ${result.pov} is disabled.`
			};
		}
		return done('kodi', `Connected to ${device.name}: ${result.kodi}, POV ${result.pov}.`);
	} catch (err) {
		if (err instanceof KodiError) return { section: 'kodi', ok: false, message: err.message };
		throw err;
	}
}

export const actions: Actions = {
	region: async ({ request, cookies }) => {
		const value = text(await request.formData(), 'region');
		if (!/^[A-Z]{2}$/.test(value)) return failed('region', 'Pick a country.');
		writeRegion(cookies, value);
		// Up Next, calendar and charts include streaming info for the old region.
		invalidate(userPrefix());
		return done('region', 'Saved.');
	},

	/**
	 * Forget the cached library so every page fetches it fresh from MDBList
	 * (pull-to-reload phase). This used to be pull-down and the Refresh links;
	 * it lives here now so it's used only when needed, to spare the API limit.
	 */
	resync: () => {
		refreshLibrary();
		return done('sync', 'Done. Pages will load fresh.');
	},

	/** Add a Kodi box, or update one (a blank password keeps the saved one); then test it. */
	kodiSave: async ({ request, cookies }) => {
		const form = await request.formData();
		const settings = readKodi(cookies);
		const id = text(form, 'id');
		const existing = settings.devices.find((d) => d.id === id);
		const name = text(form, 'name') || 'Kodi';
		const host = text(form, 'host');
		const port = Number(text(form, 'port') || '8080');
		if (!validHost(host)) return failed('kodi', 'Enter the address as an IP or hostname only.');
		if (!Number.isInteger(port) || port < 1 || port > 65535) {
			return failed('kodi', 'The port should be a number like 8080.');
		}
		if (!existing && settings.devices.length >= MAX_DEVICES) {
			return failed('kodi', `Up to ${MAX_DEVICES} Kodi boxes.`);
		}
		const device: KodiDevice = {
			id: existing?.id ?? newDeviceId(),
			name: name.slice(0, 40),
			host,
			port,
			username: text(form, 'username'),
			password: text(form, 'password') || existing?.password || ''
		};
		settings.devices = existing
			? settings.devices.map((d) => (d.id === device.id ? device : d))
			: [...settings.devices, device];
		writeKodi(cookies, settings);
		const test = await describeTest(device);
		return { ...test, message: `Saved. ${test.message}` };
	},

	kodiTest: async ({ request, cookies }) => {
		const id = text(await request.formData(), 'id');
		const device = readKodi(cookies).devices.find((d) => d.id === id);
		return device ? describeTest(device) : failed('kodi', 'That Kodi box is gone.');
	},

	kodiRemove: async ({ request, cookies }) => {
		const id = text(await request.formData(), 'id');
		const settings = readKodi(cookies);
		settings.devices = settings.devices.filter((d) => d.id !== id);
		writeKodi(cookies, settings);
		return done('kodi', 'Removed.');
	},

	kodiDefault: async ({ request, cookies }) => {
		const id = text(await request.formData(), 'id');
		const settings = readKodi(cookies);
		if (!settings.devices.some((d) => d.id === id)) return failed('kodi', 'That Kodi box is gone.');
		settings.defaultId = id;
		writeKodi(cookies, settings);
		return done('kodi', 'Default Kodi changed.');
	},

	kodiPrefs: async ({ request, cookies }) => {
		const form = await request.formData();
		const sources = text(form, 'sources') as KodiPrefs['sources'];
		if (!['pov', 'auto', 'list'].includes(sources)) {
			return failed('kodi', 'Pick an option.');
		}
		const settings = readKodi(cookies);
		settings.prefs = { sources };
		writeKodi(cookies, settings);
		return done('kodi', 'Saved.');
	},

	spoilers: async ({ request, cookies }) => {
		const value = text(await request.formData(), 'hide');
		if (value !== 'on' && value !== 'off') return failed('spoilers', 'Pick on or off.');
		writeHideSpoilers(cookies, value === 'on');
		return done('spoilers', value === 'on' ? 'Spoilers hidden.' : 'Spoilers shown.');
	},

	watchCheck: async ({ request }) => {
		const value = text(await request.formData(), 'on');
		if (value !== 'on' && value !== 'off') return failed('watch-check', 'Pick on or off.');
		if (!localDevice()) return failed('watch-check', 'This needs the Kodi add-on.');
		await setWatchCheck(value === 'on');
		startWatcher();
		return done('watch-check', '');
	},

	signout: async ({ cookies }) => {
		// Trakt integration: cancel the saved Trakt sign-in too, with Trakt and on the box.
		const { cred } = viewer();
		if (cred.kind === 'trakt') await endSignIn(cred.sid);
		// Forget this account's cached data entirely, fallbacks included.
		forget(userPrefix());
		clearSession(cookies);
		// Kodi logins belong to whoever was signed in on this browser.
		clearKodi(cookies);
		redirect(303, '/welcome');
	}
};
