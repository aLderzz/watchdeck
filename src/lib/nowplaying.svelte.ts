/**
 * Now playing state (Phase 9), shared by the bar and the Play buttons.
 *
 * The page asks the server what Kodi is playing: every 2 s while something
 * plays (or a Play was just sent), every 15 s when idle, and not at all while
 * the tab is hidden. Between polls the position ticks along locally, so the
 * time doesn't jump in 2 s steps.
 */
import { getNowPlaying, type NowPlaying } from '#lib/kodi.ts';

const FAST_MS = 2_000;
const IDLE_MS = 15_000;
/** How long "Finding a source…" waits for Kodi to start playing. */
const PENDING_MS = 90_000;
const DEVICE_KEY = 'watchdeck:kodi:device';

export const np = $state<{
	deviceId: string | null;
	playing: NowPlaying | null;
	/** Set when a Play was just sent, until Kodi reports something playing. */
	pending: { what: string; until: number } | null;
	/** When `playing` was last fetched (ms), for the local clock. */
	polledAt: number;
	/** Ticks once a second while playing. */
	now: number;
}>({ deviceId: null, playing: null, pending: null, polledAt: 0, now: Date.now() });

let timer: ReturnType<typeof setTimeout> | undefined;
let running = false;
/** Polls in a row that got no answer. One lost reply shouldn't close the screen. */
let misses = 0;
const MAX_MISSES = 2;

/** The box the bar follows: the last one sent a Play from this browser, else the default. */
export function chooseDevice(devices: { id: string }[], defaultId: string | null) {
	const saved = localStorage.getItem(DEVICE_KEY);
	const id = devices.find((d) => d.id === saved)?.id ?? defaultId ?? devices[0]?.id ?? null;
	if (id !== np.deviceId) {
		np.deviceId = id;
		np.playing = null;
	}
}

export function setDevice(id: string) {
	localStorage.setItem(DEVICE_KEY, id);
	np.deviceId = id;
	np.playing = null;
	np.polledAt = 0; // not asked this box yet
	pollSoon(0);
}

/** Called by Play buttons: follow that box and show "Finding a source…". */
export function notePlay(deviceId: string, what: string) {
	if (deviceId !== np.deviceId) setDevice(deviceId);
	np.pending = { what, until: Date.now() + PENDING_MS };
	pollSoon(FAST_MS);
}

async function poll() {
	timer = undefined;
	const id = np.deviceId;
	if (!id || !running || document.hidden) return;
	try {
		const playing = await getNowPlaying(id);
		if (id !== np.deviceId) return; // switched box while waiting
		np.playing = playing;
		misses = 0;
		if (playing) np.pending = null;
	} catch {
		if (id !== np.deviceId) return;
		// Kodi off or unreachable: hide the bar quietly rather than nag on every page.
		// The position keeps ticking along from the last answer in the meantime.
		if (np.playing && ++misses <= MAX_MISSES) return pollSoon(FAST_MS);
		np.playing = null;
	}
	np.polledAt = Date.now();
	if (np.pending && np.pending.until < Date.now()) np.pending = null;
	pollSoon(np.playing || np.pending ? FAST_MS : IDLE_MS);
}

export function pollSoon(ms = 300) {
	clearTimeout(timer);
	if (running) timer = setTimeout(() => void poll(), ms);
}

/** Start polling (from the layout); returns a stop function. */
export function startPolling(): () => void {
	running = true;
	const onVisible = () => {
		if (!document.hidden) pollSoon(0);
	};
	document.addEventListener('visibilitychange', onVisible);
	const tick = setInterval(() => (np.now = Date.now()), 1000);
	pollSoon(0);
	return () => {
		running = false;
		clearTimeout(timer);
		clearInterval(tick);
		document.removeEventListener('visibilitychange', onVisible);
	};
}

/** Current position in seconds, moving on between polls while playing. */
export function position(): number {
	const p = np.playing;
	if (!p) return 0;
	const moved = p.paused ? 0 : Math.max(0, (np.now - np.polledAt) / 1000);
	return Math.min(p.time + moved, p.total || Infinity);
}
