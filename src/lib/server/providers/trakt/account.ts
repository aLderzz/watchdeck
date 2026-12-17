/**
 * Who a Trakt sign-in belongs to (Trakt integration, session 2).
 */
import { createHash } from 'node:crypto';
import { errorFromStatus, safeFetch } from '../../errors';
import { SERVICE } from './auth';
import { headers } from './client';

/** The parts of GET /users/settings we use. */
export type RawSettings = {
	user: {
		username: string;
		name?: string | null;
		vip?: boolean;
		ids: { slug: string; trakt?: number | null; uuid: string };
	};
};

/**
 * Trakt's account number, or a stable number made from the account's uuid
 * when Trakt doesn't send one. Watchdeck uses it to keep each person's
 * cached data apart.
 */
function accountNumber(ids: RawSettings['user']['ids']): number {
	if (typeof ids.trakt === 'number') return ids.trakt;
	return createHash('sha256').update(ids.uuid).digest().readUInt32BE(0);
}

/** Read the account for a fresh token (before there's a session to run as). */
export async function fetchSettings(clientId: string, accessToken: string): Promise<RawSettings> {
	const res = await safeFetch(SERVICE, new URL('https://api.trakt.tv/users/settings'), {
		headers: headers({ clientId, accessToken })
	});
	if (!res.ok) throw errorFromStatus(SERVICE, res.status);
	return (await res.json()) as RawSettings;
}

export function accountOf(settings: RawSettings): { uid: number; name: string } {
	return { uid: accountNumber(settings.user.ids), name: settings.user.username };
}
