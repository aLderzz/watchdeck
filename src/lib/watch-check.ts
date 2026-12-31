/** Missed-watch check: what Settings shows about it. */

export type WatchCheckResult = {
	id: string;
	/** "The Last Harbour S02E04", or a film's title. */
	what: string;
	/** When it passed 80%, as an ISO time. */
	at: string;
	/** `skipped`: we couldn't tell for sure which title it was, so it was left alone. */
	result: 'checking' | 'recorded' | 'added' | 'skipped';
};

export type WatchCheckStatus = {
	/** Whose account it's on for, or null when it's off. */
	on: { name: string; service: string; you: boolean } | null;
	/** Why Kodi can't be read right now, e.g. a wrong password. */
	problem: string | null;
	/** Your last few, newest first (never someone else's). */
	recent: WatchCheckResult[];
};
