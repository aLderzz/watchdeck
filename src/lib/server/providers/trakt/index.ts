/**
 * Trakt as a tracking provider (Trakt integration).
 *
 * Session 2 builds the sign-in and the account card on /status. The library
 * itself (Up Next, history, watchlist, lists, calendar, Discover charts,
 * ratings and edits) arrives in session 3; until then those pages show a
 * "coming soon" message instead of crashing (pages wrap loads in `check`).
 */
import { ApiError } from '../../errors';
import { viewer } from '../../session';
import type { TrackingProvider } from '../provider';
import { SERVICE, activeSignIn } from './auth';
import { get } from './client';
import type { RawSettings } from './account';

const notYet = (): Promise<never> =>
	Promise.reject(
		new ApiError(SERVICE, 'http', 'Trakt support for this page is coming in the next update.')
	);

export const trakt: TrackingProvider = {
	name: SERVICE,
	// Trakt applies edits straight away; nothing to wait for.
	settleDelays: [],

	watchlist: notYet,
	upcomingEpisodes: notYet,
	upNext: notYet,
	history: notYet,
	watchedIds: notYet,
	watchedTitles: notYet,
	moviePlays: notYet,
	showProgress: notYet,
	droppedIds: notYet,
	likedLists: notYet,
	listInfo: notYet,
	listItems: notYet,
	calendar: notYet,
	chart: notYet,
	streamingTop10: notYet,
	ratings: notYet,
	edit: notYet,

	async status() {
		const { cred } = viewer();
		if (cred.kind !== 'trakt')
			throw new ApiError(SERVICE, 'unauthorized', 'Not signed in to Trakt.');
		const [{ data }, signIn] = await Promise.all([
			get<RawSettings>('/users/settings'),
			activeSignIn(cred.sid)
		]);
		return {
			rows: [
				{ label: 'Account', value: data.user.username },
				{ label: 'VIP', value: data.user.vip ? 'Yes' : 'No' },
				{ label: 'App', value: signIn.ownApp ? 'Your own Trakt app' : 'Watchdeck (built in)' },
				{ label: 'Sign-in renews', value: new Date(signIn.expiresAt).toISOString(), time: true }
			]
		};
	}
};
