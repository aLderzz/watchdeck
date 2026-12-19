/**
 * The switches inside a shelf (films or shows, which service), remembered
 * per shelf in this browser (customisable Discover, 0.6.0). The shelves
 * themselves are saved on the box. Shared by Discover and Home (0.10.0):
 * shelf ids are unique, so one store serves both pages.
 */
const SWITCH_KEY = 'watchdeck:discover:switches';

export type ChartKind = 'movies' | 'shows';
export type Switch = { kind?: ChartKind; service?: string };

export const switches = $state<Record<string, Switch>>({});

let loaded = false;

/** Read the saved switches once, in the browser (call from an effect). */
export function loadSwitches() {
	if (loaded) return;
	loaded = true;
	try {
		const saved = JSON.parse(localStorage.getItem(SWITCH_KEY) ?? 'null') as Record<
			string,
			Switch
		> | null;
		if (saved && typeof saved === 'object') Object.assign(switches, saved);
		else {
			// Before 0.6.0 these lived under another key, for the three chart rows.
			const old = JSON.parse(localStorage.getItem('watchdeck:discover:chart') ?? '{}') as {
				service?: string;
				kinds?: Record<string, ChartKind>;
			};
			Object.assign(switches, {
				top10: { kind: old.kinds?.top10, service: old.service },
				trending: { kind: old.kinds?.trending },
				mostWatched: { kind: old.kinds?.mostWatched }
			});
		}
	} catch {
		// Ignore a corrupt saved value; the defaults stand.
	}
}

export function setSwitch(id: string, change: Switch) {
	switches[id] = { ...switches[id], ...change };
	localStorage.setItem(SWITCH_KEY, JSON.stringify(switches));
}
