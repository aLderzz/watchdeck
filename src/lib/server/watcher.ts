/**
 * Missed-watch check: looks at what this box's own Kodi is playing and, once
 * something passes 80%, saves a check for a few minutes later (see
 * watch-check.ts for why).
 *
 * It runs on the box, so it works with every phone locked, and asks only
 * Kodi: no Trakt, MDBList or TMDB request is made from here.
 */
import { episodeCode } from '#lib/kodi.ts';
import { startWaiting } from './edit';
import { KodiError, localDevice, nowPlaying, type RawNowPlaying } from './kodi';
import { DEFAULT_REGION, runAs } from './session';
import { addWaiting, waitingEdits, type Check } from './waiting';
import { checkedAccount, noteChecking, noteProblem, type CheckedAccount } from './watch-check';

const EVERY = 30_000;
/** POV marks something watched at 80%, so that's when there's something to check. */
const WATCHED_AT = 0.8;
/** Time for POV's own try to arrive (MDBList can take most of a minute to show it). */
const WAIT = 5 * 60_000;
/** An MDBList account that never opens the app shouldn't fill the queue. */
const MOST_CHECKS = 100;

let timer: ReturnType<typeof setTimeout> | undefined;
/** What's already been noted, so one viewing is noted once. */
let noted: string | null = null;

/** Start looking, if it's turned on. Safe to call again. */
export function startWatcher(): void {
	if (timer || !localDevice()) return;
	const look = async () => {
		const account = await checkedAccount();
		if (!account) {
			timer = undefined;
			return;
		}
		await lookOnce(account).catch((err: unknown) => {
			// Kodi restarting or its web server off: Settings says so, and we try again.
			if (err instanceof KodiError) noteProblem(err.message);
			else console.error('Missed-watch check failed:', err);
		});
		next(EVERY);
	};
	const next = (delay: number) => {
		timer = setTimeout(() => void look(), delay);
		timer.unref();
	};
	next(0);
}

async function lookOnce(account: CheckedAccount): Promise<void> {
	const device = localDevice();
	if (!device) return;
	const now = await nowPlaying(device);
	noteProblem(null);
	if (!now) {
		noted = null;
		return;
	}
	const { type, tmdbId, season, episode, time, total } = now;
	// Specials are left out: the trackers don't report them with the rest.
	if (!tmdbId || type === 'other' || (type === 'episode' && (!season || !episode))) return;
	if (total < 60 || time / total < WATCHED_AT) return;
	const key = `${account.account}${type}:${tmdbId}:${season}:${episode}`;
	if (noted === key) return;
	noted = key;
	// The queue belongs to an account, found through the viewer. MDBList's key
	// isn't here (it's only in the phone's cookie) and isn't needed to save this.
	const cred =
		account.kind === 'trakt'
			? { kind: 'trakt' as const, sid: '' }
			: { kind: 'key' as const, key: '' };
	await runAs({ uid: account.uid, name: account.name, cred, region: DEFAULT_REGION }, () =>
		save(now, tmdbId)
	);
}

async function save(now: RawNowPlaying, tmdbId: number): Promise<void> {
	const waiting = await waitingEdits();
	if (waiting.filter((w) => w.check).length >= MOST_CHECKS) return;
	// Still waiting from before (the server restarted partway through the credits).
	const already = waiting.some(
		({ check, change: c }) =>
			check &&
			'tmdbId' in c &&
			c.tmdbId === tmdbId &&
			(c.action === 'episodes-watched'
				? c.episodes.some((e) => e.season === now.season && e.number === now.episode)
				: now.type === 'movie')
	);
	if (already) return;

	const at = new Date().toISOString();
	const film = now.type === 'movie';
	const check: Check = {
		after: Date.now() + WAIT,
		name: (film ? now.title : now.showTitle) ?? ''
	};
	const { id } = await addWaiting(
		film
			? { action: 'movie-watched', tmdbId, watchedAt: at }
			: {
					action: 'episodes-watched',
					tmdbId,
					watchedAt: at,
					episodes: [{ season: now.season!, number: now.episode! }]
				},
		check
	);
	const what = film ? now.title : `${check.name} ${episodeCode(now.season!, now.episode!)}`;
	await noteChecking({ id, what, at });
	startWaiting();
}
