/** POST /api/kodi/input { deviceId, key } or { deviceId, text }: the Kodi remote. */
import { json } from '@sveltejs/kit';
import { REMOTE_KEYS, type RemoteKey } from '#lib/kodi.ts';
import { KodiError, pressKey, readKodi, sendText } from '#lib/server/kodi.ts';
import type { RequestHandler } from './$types';

const isKey = (v: unknown): v is RemoteKey => REMOTE_KEYS.includes(v as RemoteKey);

export const POST: RequestHandler = async ({ request, cookies }) => {
	// JSON only, so a form on another site can't press buttons.
	if (!request.headers.get('content-type')?.startsWith('application/json')) {
		return json({ message: 'Expected JSON.' }, { status: 415 });
	}
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	const device = readKodi(cookies).devices.find((d) => d.id === body?.deviceId);
	if (!device) return json({ message: 'Unknown Kodi box.' }, { status: 400 });

	try {
		if (isKey(body?.key)) {
			await pressKey(device, body.key);
		} else if (typeof body?.text === 'string' && body.text.length <= 200) {
			await sendText(device, body.text);
		} else {
			return json({ message: 'Unknown button.' }, { status: 400 });
		}
		return json({ ok: true });
	} catch (err) {
		if (err instanceof KodiError) return json({ message: err.message }, { status: 502 });
		throw err;
	}
};
