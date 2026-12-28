<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import type { KodiSummary } from '#lib/kodi.ts';
	import { chooseDevice, np, startPolling } from '#lib/nowplaying.svelte.ts';
	import { closeScreen, closeScreens, deviceName, player, showPlayer } from '#lib/player.svelte.ts';
	import { showToast } from '#lib/toast.svelte.ts';
	import { dropInfo, loadInfo, nowInfo, titleKey } from '#lib/now-info.svelte.ts';
	import Actor from './Actor.svelte';
	import Info from './Info.svelte';
	import MiniBar from './MiniBar.svelte';
	import Player from './Player.svelte';
	import Tracks from './Tracks.svelte';

	/**
	 * Now playing (Phase 9; full screen since the TV guide look): a bar above
	 * the tabs while Kodi plays something, opening to a screen with the picture
	 * and the controls.
	 */
	const kodi = $derived(page.data.kodi as KodiSummary | null | undefined);
	const devices = $derived(kodi?.devices ?? []);

	// Poll only once a Kodi box exists, and follow the right box.
	$effect(() => {
		if (!devices.length) return;
		chooseDevice(devices, kodi?.defaultId ?? null);
		return startPolling();
	});

	const now = $derived(page.state.now);
	const open = $derived(!!now && devices.length > 0);

	// Nothing is playing any more (the end, or stopped at the TV): leave the screen.
	$effect(() => {
		if (!open || np.playing || !np.polledAt) return;
		if (!np.pending) showToast(`Nothing playing on ${deviceName()}`);
		closeScreens();
	});

	// Cast and info: loaded with the screen, dropped when another title plays or it stops.
	$effect(() => {
		const key = np.playing?.hasInfo ? titleKey(np.playing) : null;
		if (nowInfo.key !== null && nowInfo.key !== key) dropInfo();
		// Untracked: a failed answer must not set this off again.
		if (open && key) untrack(() => void loadInfo());
	});

	const onTop = $derived(now?.screen === 'info' || now?.screen === 'actor');
	/** The actor on screen is no longer in what's playing (the next show started). */
	const actorGone = $derived(
		now?.screen === 'actor' &&
			nowInfo.key !== null &&
			!nowInfo.loading &&
			![...(nowInfo.info?.cast ?? []), ...nowInfo.guests].some((c) => c.id === now.person)
	);
	$effect(() => {
		if (open && np.playing && ((onTop && !np.playing.hasInfo) || actorGone)) showPlayer();
	});

	// The running subtitle shift belongs to one video.
	const videoKey = $derived(
		np.playing
			? `${np.playing.title}|${np.playing.season}|${np.playing.episode}|${np.playing.total}`
			: ''
	);
	$effect(() => {
		void videoKey;
		player.delaySteps = 0;
	});

	/** Moves focus into the screen, keeps the page behind still, and undoes both. */
	function modal(node: HTMLElement) {
		const before = document.activeElement as HTMLElement | null;
		node.focus({ preventScroll: true });
		document.body.style.overflow = 'hidden';
		return () => {
			document.body.style.overflow = '';
			before?.focus?.({ preventScroll: true });
		};
	}
</script>

<svelte:window
	onkeydown={(e: KeyboardEvent) => {
		if (open && e.key === 'Escape') closeScreen();
	}}
/>

{#if np.playing || np.pending}
	<!-- Spacer so the page can scroll clear of the bar (not on the fit-to-screen remote). -->
	<div
		class="h-[var(--mini)] {page.url.pathname === '/remote' ? 'max-sm:hidden' : ''}"
		aria-hidden="true"
	></div>
	<div
		class="fixed inset-x-0 bottom-[var(--tabs)] z-30 sm:bottom-0"
		role="region"
		aria-label="Now playing"
		inert={open}
	>
		<MiniBar />
	</div>
{/if}

{#if open && now}
	<!-- Wider screens: a panel at the side, over a dimmed page. -->
	<button
		type="button"
		tabindex="-1"
		aria-label="Close"
		onclick={closeScreens}
		class="fixed inset-0 z-[52] bg-night/50 max-sm:hidden"
	></button>
	<!-- No preloading: a finger resting on a title here shouldn't cost TMDB calls. -->
	<div
		role="dialog"
		aria-modal="true"
		aria-label="Now playing"
		tabindex="-1"
		{@attach modal}
		data-sveltekit-preload-data="off"
		class="fixed inset-y-0 right-0 z-[54] w-full bg-night text-white outline-none sm:w-[420px]"
	>
		<div class="h-full overflow-y-auto overscroll-contain" inert={now.screen !== 'playing'}>
			<Player />
		</div>
		{#if onTop}
			<div class="absolute inset-0 flex flex-col bg-page text-ink">
				<!-- Info stays underneath, so Back returns to the same place in the list. -->
				<div class="relative min-h-0 flex-1">
					<div class="h-full overflow-y-auto overscroll-contain" inert={now.screen === 'actor'}>
						<Info />
					</div>
					{#if now.screen === 'actor' && now.person}
						<div class="absolute inset-0 overflow-y-auto overscroll-contain bg-page">
							{#key now.person}<Actor id={now.person} />{/key}
						</div>
					{/if}
				</div>
				<div class="bg-night pb-[env(safe-area-inset-bottom)]"><MiniBar /></div>
			</div>
		{/if}
		{#if now.screen === 'subtitles' || now.screen === 'audio'}
			<button
				type="button"
				tabindex="-1"
				aria-label="Close"
				onclick={closeScreen}
				class="absolute inset-0 bg-night/60"
			></button>
			<Tracks kind={now.screen} />
		{/if}
	</div>
{/if}
