/**
 * Apply an edit to your library (Phase 6) and drop the cached data it
 * affects, so the next page load shows the change. The tracking provider
 * makes the change (see providers/); this file checks the request first and
 * clears the caches after. If the change can't be made right now, it's saved
 * on the box (waiting.ts) and sent later.
 */
import type { DirectEdit, EditAction, EditResult, EpisodeRef, ShowWatched } from '#lib/edit.ts';
import { invalidate } from './cache';
import { ApiError } from './errors';
import { checkForChanges } from './freshness';
import { prefix } from './library';
import { sameName } from './now-info';
import { provider } from './providers';
import { latestSignInId } from './providers/trakt/signins';
import { DEFAULT_REGION, runAs, userPrefix } from './session';
import { getEpisodes, getTitle } from './tmdb';
import {
	accountsWaiting,
	addWaiting,
	episodesInScope,
	setWaitingReason,
	updateWaiting,
	waitingEdits,
	type Waiting
} from './waiting';
import { noteResult } from './watch-check';

/** Enough to undo a whole long-running show. */
const MAX_EPISODES = 10_000;

const isId = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;
const isType = (v: unknown) => v === 'movie' || v === 'show';
/** An edit request that doesn't make sense (answered with HTTP 400). */
export class BadEdit extends Error {}
const bad = (message: string) => new BadEdit(message);

function checkWatchedAt(at: unknown): void {
	if (at === undefined) return;
	if (typeof at !== 'string' || Number.isNaN(Date.parse(at))) {
		throw bad('watchedAt must be a date.');
	}
	if (Date.parse(at) > Date.now() + 60_000) throw bad("Can't watch in the future.");
}

/** Check untrusted JSON from the browser against the EditAction shapes. */
export function parseEdit(input: unknown): EditAction {
	const b = (input ?? {}) as Record<string, unknown>;
	switch (b.action) {
		case 'watchlist-add':
		case 'watchlist-remove':
			if (!isType(b.type) || !isId(b.tmdbId)) throw bad('Needs a type and tmdbId.');
			break;
		case 'movie-watched':
			if (!isId(b.tmdbId)) throw bad('Needs a tmdbId.');
			checkWatchedAt(b.watchedAt);
			break;
		case 'movie-unwatched':
		case 'show-drop':
		case 'show-undrop':
			if (!isId(b.tmdbId)) throw bad('Needs a tmdbId.');
			break;
		case 'play-remove':
			if (!isType(b.type) || !isId(b.tmdbId) || !isId(b.playId)) throw bad('Needs a playId.');
			break;
		case 'episodes-watched':
		case 'episodes-unwatched': {
			const eps = b.episodes;
			const ok =
				isId(b.tmdbId) &&
				Array.isArray(eps) &&
				eps.length > 0 &&
				eps.length <= MAX_EPISODES &&
				eps.every(
					(e: unknown) =>
						isId((e as EpisodeRef)?.season) && Number.isInteger((e as EpisodeRef)?.number)
				);
			if (!ok) throw bad('Needs a tmdbId and a list of episodes.');
			// Only the fields we checked: nothing else from the browser is stored or sent on.
			const episodes = (eps as EpisodeRef[]).map(({ season, number }) => ({ season, number }));
			const tmdbId = b.tmdbId as number;
			if (b.action === 'episodes-unwatched') return { action: b.action, tmdbId, episodes };
			checkWatchedAt(b.watchedAt);
			return { action: b.action, tmdbId, episodes, watchedAt: b.watchedAt as string | undefined };
		}
		case 'show-watched': {
			const { tmdbId, scope, season, dates } = b;
			if (!isId(tmdbId)) throw bad('Needs a tmdbId.');
			if (scope !== 'all' && scope !== 'season' && scope !== 'latest') throw bad('Unknown scope.');
			if (scope === 'season' && !isId(season)) throw bad('Needs a season.');
			if (dates !== 'now' && dates !== 'aired') throw bad('Unknown dates.');
			return scope === 'season'
				? { action: b.action, tmdbId, scope, season: season as number, dates }
				: { action: b.action, tmdbId, scope, dates };
		}
		case 'list-like':
		case 'list-unlike':
			if (!isId(b.listId)) throw bad('Needs a listId.');
			break;
		default:
			throw bad('Unknown action.');
	}
	return b as EditAction;
}

/** What changes when you watch something. */
function watchedChanged(type: 'movie' | 'show', tmdbId: number) {
	const own = type === 'movie' ? `plays:movie:${tmdbId}` : `episodes-watched:${tmdbId}`;
	for (const key of ['watched-ids', 'history', 'upnext', own]) invalidate(`${prefix()}${key}`);
	// Some providers (MDBList) update Up Next and history in the background, so a
	// refetch right now can still be stale: drop those cached copies again once
	// it has caught up.
	const keyPrefix = prefix();
	for (const delay of provider().settleDelays) {
		setTimeout(() => {
			for (const key of ['history', 'upnext', own]) invalidate(`${keyPrefix}${key}`);
		}, delay);
	}
}

/** Which cached data an edit makes stale. */
function dropAffectedCaches(change: DirectEdit): void {
	const drop = (...keys: string[]) => {
		for (const key of keys) invalidate(`${prefix()}${key}`);
	};
	switch (change.action) {
		case 'watchlist-add':
		case 'watchlist-remove':
			// The watchlist also feeds upcoming episodes and the calendar.
			return drop('watchlist', 'upcoming', 'calendar');
		case 'movie-watched':
		case 'movie-unwatched':
			return watchedChanged('movie', change.tmdbId);
		case 'play-remove':
			return watchedChanged(change.type, change.tmdbId);
		case 'episodes-watched':
		case 'episodes-unwatched':
			return watchedChanged('show', change.tmdbId);
		case 'show-drop':
		case 'show-undrop':
			return drop('dropped', 'upnext');
		case 'list-like':
		case 'list-unlike':
			// Liked lists also feed Discover's top picks.
			return drop('liked', 'discover');
	}
}

// ---------------------------------------------------------------------------
// Making a change, or keeping it for later
// ---------------------------------------------------------------------------

/** After the service couldn't be reached, save new changes without trying it first. */
const DOWN_FOR = 30_000;
const downUntil = new Map<string, number>();

/** Out of reach or over a limit: worth sending again later. Anything else is a real refusal. */
const worthRetrying = (err: ApiError): boolean =>
	err.kind === 'network' ||
	err.kind === 'rate_limited' ||
	(err.kind === 'http' && (err.status ?? 500) >= 500);

/**
 * One change at a time per account: a change you make while waiting ones are
 * being sent mustn't overtake an older one for the same title.
 */
const turns = new Map<string, Promise<unknown>>();
function inTurn<T>(fn: () => Promise<T>): Promise<T> {
	const account = userPrefix();
	const work = (turns.get(account) ?? Promise.resolve()).then(fn);
	const settled = work.catch(() => {});
	turns.set(account, settled);
	void settled.then(() => {
		if (turns.get(account) === settled) turns.delete(account);
	});
	return work;
}

/** Record when you tapped, not when it finally reaches the service. */
function stamp(change: EditAction): EditAction {
	switch (change.action) {
		case 'movie-watched':
		case 'episodes-watched':
		case 'show-watched':
			return { ...change, watchedAt: change.watchedAt ?? new Date().toISOString() };
		default:
			return change;
	}
}

type Subject = 'watchlist' | 'dropped' | 'watched';

/** What a change is about, for finding older ones it replaces or must follow. Null: never waits. */
function subject(c: EditAction): { about: Subject; type: 'movie' | 'show'; id: number } | null {
	switch (c.action) {
		case 'watchlist-add':
		case 'watchlist-remove':
			return { about: 'watchlist', type: c.type, id: c.tmdbId };
		case 'show-drop':
		case 'show-undrop':
			return { about: 'dropped', type: 'show', id: c.tmdbId };
		case 'movie-watched':
		case 'movie-unwatched':
			return { about: 'watched', type: 'movie', id: c.tmdbId };
		case 'episodes-watched':
		case 'episodes-unwatched':
		case 'show-watched':
			return { about: 'watched', type: 'show', id: c.tmdbId };
		default:
			return null;
	}
}

const sameSubject = (a: EditAction, b: EditAction) => {
	const [x, y] = [subject(a), subject(b)];
	return !!x && !!y && x.about === y.about && x.type === y.type && x.id === y.id;
};

const keyOf = (e: EpisodeRef) => `${e.season}:${e.number}`;

/**
 * Take back waiting changes that this one overrules: adding then removing a
 * title leaves only the removal, and unticking an episode takes it out of the
 * ticks still waiting. Says whether there was anything to take back.
 */
async function overrule(change: EditAction): Promise<boolean> {
	const before = await waitingEdits();
	const about = subject(change)?.about;
	const refs =
		change.action === 'episodes-watched' || change.action === 'episodes-unwatched'
			? new Set(change.episodes.map(keyOf))
			: null;
	await updateWaiting((w) => {
		const old = w.change;
		if (!sameSubject(old, change)) return w;
		if (about !== 'watched') return null;
		if (change.action === 'movie-unwatched') return null;
		// You've marked the film yourself, so there's nothing left to check.
		if (w.check && change.action === 'movie-watched') return null;
		if (refs && (old.action === 'episodes-watched' || old.action === 'episodes-unwatched')) {
			const left = old.episodes.filter((e) => !refs.has(keyOf(e)));
			if (left.length === old.episodes.length) return w;
			return left.length ? { ...w, change: { ...old, episodes: left } } : null;
		}
		return w;
	});
	return (await waitingEdits()) !== before;
}

/** A show's episodes and which the tracker says you've watched, both asked for fresh. */
async function episodesAndWatched(tmdbId: number, seasons?: number[]) {
	const wanted = seasons ?? (await getTitle('show', tmdbId)).seasons.map((s) => s.number);
	const bySeason = await getEpisodes(tmdbId, wanted);
	const episodes = wanted.flatMap((n) => bySeason[n] ?? []);
	const today = new Date().toISOString().slice(0, 10);
	const aired = episodes.filter((e) => e.airDate && e.airDate <= today);
	const watched = new Set(aired.length ? await provider().showProgress(tmdbId, aired) : []);
	return { episodes, watched };
}

/** "I've watched this" as the episodes it means, without ones already watched. */
async function toEpisodes(
	change: ShowWatched
): Promise<Extract<EditAction, { action: 'episodes-watched' }>> {
	const { episodes, watched } = await episodesAndWatched(change.tmdbId);
	const now = new Date().toISOString();
	return {
		action: 'episodes-watched',
		tmdbId: change.tmdbId,
		watchedAt: change.watchedAt,
		episodes: episodesInScope(change, episodes)
			.filter((e) => !watched.has(keyOf(e)))
			.map(({ season, number, airDate }) => {
				if (change.dates !== 'aired') return { season, number };
				// Midday, so it's the right day in most time zones; never in the future.
				const at = `${airDate}T12:00:00.000Z`;
				return { season, number, watchedAt: at < now ? at : now };
			})
	};
}

const strip = (episodes: EpisodeRef[]) =>
	episodes.map(({ season, number }) => ({ season, number }));

/** Make one change, or save it on the box if the service can't be reached. */
export async function performEdit(asked: EditAction): Promise<Omit<EditResult, 'at'>> {
	const change = stamp(asked);
	if (!subject(change)) {
		await provider().edit(change as DirectEdit);
		dropAffectedCaches(change as DirectEdit);
		return { waiting: null };
	}
	return inTurn(async () => {
		const tookBack = await overrule(change);

		let now = change;
		const keep = async (): Promise<Omit<EditResult, 'at'>> => {
			const { id } = await addWaiting(now);
			startWaiting();
			return now.action === 'show-watched'
				? { waiting: provider().name, waitingId: id }
				: {
						waiting: provider().name,
						marked: now.action === 'episodes-watched' ? strip(now.episodes) : undefined
					};
		};

		// Older changes to this title go first, so this one joins the queue. A tick
		// does too if it took something back: the queue checks what's already
		// recorded, so an untick and tick that cancel out can't add a second play.
		const queued = (await waitingEdits()).some(
			(w) => !w.failed && !w.check && sameSubject(w.change, change)
		);
		if (queued || (tookBack && change.action === 'episodes-watched')) return keep();
		if ((downUntil.get(userPrefix()) ?? 0) > Date.now()) return keep();

		try {
			if (now.action === 'show-watched') now = await toEpisodes(now);
			if (now.action === 'episodes-watched' && !now.episodes.length) {
				return { waiting: null, marked: [] };
			}
			await provider().edit(now);
			dropAffectedCaches(now);
			return {
				waiting: null,
				marked: now.action === 'episodes-watched' ? strip(now.episodes) : undefined
			};
		} catch (err) {
			if (!(err instanceof ApiError) || !worthRetrying(err)) throw err;
			noteFailure(err);
			const saved = await keep();
			// TMDB is only needed to know which episodes: say what we're really waiting for.
			return { ...saved, waiting: err.service };
		}
	});
}

function noteFailure(err: ApiError): void {
	setWaitingReason(err.message);
	if (err.service === provider().name) downUntil.set(userPrefix(), Date.now() + DOWN_FOR);
}

// ---------------------------------------------------------------------------
// Sending what's waiting
// ---------------------------------------------------------------------------

/** First retry after a minute, then ever slower, up to half an hour. In memory only. */
const RETRY_FIRST = 60_000;
const RETRY_MOST = 30 * 60_000;
type Attempt = { tries: number; next: number; last: number };
const attempts = new Map<string, Attempt>();

/**
 * MDBList adds a film to your history up to 40 seconds after accepting it.
 * Checking sooner could miss one that did arrive, and record it twice.
 */
const FILM_SETTLES = 45_000;
/** A play this close to when you tapped is the one we were trying to save. */
const SAME_PLAY = 2 * 60_000;

/** Send one waiting change, unless the service turns out to have it already. */
async function deliver(w: Waiting): Promise<void> {
	let change = w.change;
	if (change.action === 'show-watched') {
		change = await toEpisodes(change);
		// From here it may reach the service even if the answer gets lost, so remember which.
		const resolved = change;
		if (resolved.episodes.length) {
			await updateWaiting((x) => (x.id === w.id ? { ...x, change: resolved } : x));
		}
	} else if (change.action === 'episodes-watched') {
		const seasons = [...new Set(change.episodes.map((e) => e.season))].sort((a, b) => a - b);
		const { watched } = await episodesAndWatched(change.tmdbId, seasons);
		change = { ...change, episodes: change.episodes.filter((e) => !watched.has(keyOf(e))) };
	} else if (change.action === 'movie-watched') {
		const at = Date.parse(change.watchedAt ?? '');
		const plays = await provider().moviePlays(change.tmdbId);
		if (plays.some((p) => Math.abs(Date.parse(p.watchedAt) - at) < SAME_PLAY)) {
			return dropAffectedCaches(change);
		}
	}
	if (change.action !== 'episodes-watched' || change.episodes.length) {
		await provider().edit(change);
	}
	dropAffectedCaches(change);
}

/** Until 06:00 UTC the day after the air date: late US evening shows are out by then. */
const AIRED_AFTER = 30 * 60 * 60_000;

/**
 * A missed-watch check: see whether what finished on Kodi was recorded, and
 * record it if not. Something you'd watched before counts as recorded: we
 * can't tell a missed rewatch from one that was saved.
 */
async function lookUp(
	w: Waiting,
	name: string
): Promise<'recorded' | 'added' | 'skipped' | { after: number }> {
	const { change } = w;
	if (change.action !== 'movie-watched' && change.action !== 'episodes-watched') return 'skipped';
	const film = change.action === 'movie-watched';
	const title = await getTitle(film ? 'movie' : 'show', change.tmdbId);
	if (!sameName(title.title, name)) return 'skipped';
	let recorded: boolean;
	if (film) recorded = (await provider().moviePlays(change.tmdbId)).length > 0;
	else {
		const [wanted] = change.episodes;
		const { episodes, watched } = await episodesAndWatched(change.tmdbId, [wanted.season]);
		const airs = episodes.find((e) => keyOf(e) === keyOf(wanted))?.airDate;
		if (!airs) return 'skipped';
		// Out early: the trackers only list watched episodes that have aired, so one
		// recorded already would look missing. Look again once its date has passed.
		const listed = Date.parse(airs) + AIRED_AFTER;
		if (listed > Date.now()) return { after: listed };
		recorded = watched.has(keyOf(wanted));
	}
	if (recorded) {
		// POV saved it at least five minutes ago, so this picks it up if a page hasn't yet.
		await checkForChanges();
		return 'recorded';
	}
	await provider().edit(change);
	dropAffectedCaches(change);
	return 'added';
}

/** Try the signed-in account's waiting changes, oldest first. `now` skips the wait between tries. */
export async function sendWaiting(now = false): Promise<void> {
	/** Titles whose older change is still waiting: later ones must wait behind it. */
	const blocked: EditAction[] = [];
	for (const { id } of await waitingEdits()) {
		const carryOn = await inTurn(async () => {
			// Read again: it may have been undone while the one before was sent.
			const w = (await waitingEdits()).find((x) => x.id === id);
			if (!w || w.failed) return true;
			// Not due yet, even with Try now. It doesn't hold up your own changes.
			if (w.check && w.check.after > Date.now()) return true;
			const tried = attempts.get(id);
			const wait = now
				? w.change.action === 'movie-watched'
					? (tried?.last ?? 0) + FILM_SETTLES
					: 0
				: (tried?.next ?? 0);
			if (wait > Date.now() || blocked.some((b) => sameSubject(b, w.change))) {
				blocked.push(w.change);
				return true;
			}
			try {
				if (w.check) {
					const { check } = w;
					const result = await lookUp(w, check.name);
					if (typeof result === 'object') {
						await updateWaiting((x) =>
							x.id === id ? { ...x, check: { ...check, after: result.after } } : x
						);
						return true;
					}
					await noteResult(id, result);
				} else await deliver(w);
				attempts.delete(id);
				downUntil.delete(userPrefix());
				await updateWaiting((x) => (x.id === id ? null : x));
				return true;
			} catch (err) {
				if (!(err instanceof ApiError)) throw err;
				if (!worthRetrying(err) && err.kind !== 'unauthorized') {
					if (w.check) {
						// Nothing you asked for, so nothing to report: just let it go.
						await noteResult(id, 'skipped');
						await updateWaiting((x) => (x.id === id ? null : x));
						return true;
					}
					// Refused for good: keep it to show why, but don't send it again.
					await updateWaiting((x) => (x.id === id ? { ...x, failed: err.message } : x));
					return true;
				}
				const tries = (tried?.tries ?? 0) + 1;
				const last = Date.now();
				const next = last + Math.min(RETRY_FIRST * 2 ** (tries - 1), RETRY_MOST);
				attempts.set(id, { tries, next, last });
				noteFailure(err);
				blocked.push(w.change);
				// The tracker itself is out: the rest would fail too. (TMDB being out only stops shows.)
				return err.service !== provider().name;
			}
		});
		if (!carryOn) return;
	}
}

/** Forget one waiting change: Undo, or Dismiss on a refused one. */
export function forgetWaiting(id: string): Promise<void> {
	return inTurn(() => updateWaiting((w) => (w.id === id ? null : w)));
}

/**
 * Trakt sign-ins are on the box, so Trakt changes go out with every phone
 * locked. MDBList ones can't (the key is only in the phone's cookie): the
 * open app asks for those (WaitingNotice). The timer runs only while there's
 * something for it to send.
 */
const TRAKT_EVERY = 2 * 60_000;
let timer: ReturnType<typeof setTimeout> | undefined;

export function startWaiting(): void {
	if (timer) return;
	timer = setTimeout(() => {
		timer = undefined;
		void sendTrakt().catch((err: unknown) => console.error('Sending waiting changes failed:', err));
	}, TRAKT_EVERY);
	timer.unref();
}

async function sendTrakt(): Promise<void> {
	let more = false;
	for (const account of await accountsWaiting()) {
		const uid = Number(/^t(\d+):$/.exec(account)?.[1]);
		const sid = uid ? await latestSignInId(uid) : null;
		// MDBList, or signed out: it waits for you to open the app.
		if (!sid) continue;
		more = true;
		const cred = { kind: 'trakt' as const, sid };
		await runAs({ uid, name: '', cred, region: DEFAULT_REGION }, () => sendWaiting());
	}
	if (more) startWaiting();
}
