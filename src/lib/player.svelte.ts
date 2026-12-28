/**
 * What the Now playing bar and its full screen share (TV guide look; split out
 * of the Phase 9 bar): the controls, and opening and closing the screens.
 */
import { pushState } from '$app/navigation';
import { page } from '$app/state';
import { plainCode } from '#lib/format.ts';
import { episodeCode, sendKodi, type KodiCommand, type KodiSummary } from '#lib/kodi.ts';
import { np, pollSoon, position } from '#lib/nowplaying.svelte.ts';
import { showToast } from '#lib/toast.svelte.ts';

export const player = $state({
	/** A command is on its way to Kodi. */
	busy: false,
	/** Subtitle shift for this video, in 0.1 s steps: Kodi doesn't report its own. */
	delaySteps: 0
});

/** The followed box's name, for "Playing on …". */
export function deviceName(): string {
	const kodi = page.data.kodi as KodiSummary | null | undefined;
	return kodi?.devices.find((d) => d.id === np.deviceId)?.name ?? 'Kodi';
}

/** The title and the line under it: "The Last Harbour" / "S2 E4, Low Water". */
export function nowTitle(): { heading: string; sub: string } {
	const p = np.playing;
	if (!p) return { heading: '', sub: '' };
	if (p.type !== 'episode') return { heading: p.title, sub: '' };
	const code =
		p.season != null && p.episode != null ? plainCode(episodeCode(p.season, p.episode)) : '';
	return {
		heading: p.showTitle ?? p.title,
		sub: [code, p.title].filter(Boolean).join(', ')
	};
}

// ---------------------------------------------------------------------------
// Screens. Each one is a history entry (SvelteKit's shallow routing), so the
// phone's Back button closes it instead of leaving the page underneath.
// ---------------------------------------------------------------------------

export function openScreen(screen: App.NowScreen['screen'], person?: number) {
	void pushState('', { now: { screen, person, depth: (page.state.now?.depth ?? 0) + 1 } });
}

/**
 * Going back takes a moment, so a second tap (or the title changing at the same
 * time) would go back twice and leave the page underneath.
 */
let leftAt = 0;
function goBack(steps: number) {
	if (steps < 1 || Date.now() - leftAt < 400) return;
	leftAt = Date.now();
	history.go(-steps);
}

/** From the mini bar: open the player, or go back to it from a screen on top of it. */
export function showPlayer() {
	const depth = page.state.now?.depth ?? 0;
	if (depth === 0) openScreen('playing');
	else goBack(depth - 1);
}

/** Back one screen. */
export const closeScreen = () => goBack(page.state.now ? 1 : 0);

/** All the way back to the page underneath. */
export function closeScreens() {
	goBack(page.state.now?.depth ?? 0);
}

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------

async function send(cmd: KodiCommand): Promise<boolean> {
	if (!np.deviceId || player.busy) return false;
	player.busy = true;
	try {
		const message = await sendKodi(np.deviceId, cmd);
		if (message) showToast(message);
		return true;
	} catch (err) {
		showToast(`Kodi: ${err instanceof Error ? err.message : String(err)}`, true);
		return false;
	} finally {
		player.busy = false;
		pollSoon(400);
	}
}

export const run = (cmd: KodiCommand) => void send(cmd);

/** Show the change straight away; the next poll confirms it. */
function moveTo(seconds: number) {
	if (!np.playing) return;
	np.playing.time = Math.max(0, seconds);
	np.polledAt = Date.now();
}

export function toggle() {
	if (!np.playing || player.busy) return;
	moveTo(position());
	np.playing.paused = !np.playing.paused;
	run({ command: 'toggle' });
}

export function seekBy(seconds: number) {
	if (player.busy) return;
	moveTo(position() + seconds);
	run({ command: 'seek', seconds });
}

export function seekTo(seconds: number) {
	if (!np.playing?.total || player.busy) return;
	moveTo(seconds);
	run({ command: 'seek-to', percentage: (seconds / np.playing.total) * 100 });
}

export function stop() {
	const { heading, sub } = nowTitle();
	if (!confirm(`Stop ${[heading, sub].filter(Boolean).join(', ')} on ${deviceName()}?`)) return;
	closeScreens();
	run({ command: 'stop' });
}

export function nextEpisode() {
	const { heading } = nowTitle();
	if (!confirm(`Play the next episode of ${heading} on ${deviceName()}?`)) return;
	closeScreens();
	np.pending = { what: `${heading} next episode`, until: Date.now() + 90_000 };
	run({ command: 'next-episode' });
}

export async function shiftSubtitles(steps: number) {
	if (steps && (await send({ command: 'subtitle-delay', steps }))) player.delaySteps += steps;
}
