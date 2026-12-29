<script lang="ts">
	/**
	 * Trailer player (Phase 10): plays a YouTube trailer full screen inside
	 * Watchdeck, using YouTube's privacy-enhanced (no-cookie) embed. On phones
	 * it goes full screen and asks for landscape.
	 */
	type Props = { url: string; title: string; onclose: () => void };
	let { url, title, onclose }: Props = $props();

	const videoId = $derived(new URL(url).searchParams.get('v') ?? '');
	const embed = $derived(
		`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0&playsinline=1`
	);

	let box: HTMLDivElement | undefined = $state();

	type LockableOrientation = ScreenOrientation & { lock?: (o: string) => Promise<void> };

	// On touch screens: full screen and landscape, like a video app. Both are
	// best effort; desktop browsers just show the overlay.
	$effect(() => {
		if (!box || !matchMedia('(pointer: coarse)').matches) return;
		box
			.requestFullscreen?.()
			?.then(() => (screen.orientation as LockableOrientation).lock?.('landscape'))
			.catch(() => {});
		return () => {
			if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
		};
	});

	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape') onclose();
	}

	// Leaving full screen (e.g. the phone's back gesture) closes the player.
	function onFullscreenChange() {
		if (!document.fullscreenElement && matchMedia('(pointer: coarse)').matches) onclose();
	}
</script>

<svelte:window onkeydown={onKey} />
<svelte:document onfullscreenchange={onFullscreenChange} />

<div
	bind:this={box}
	role="dialog"
	aria-modal="true"
	aria-label="{title} trailer"
	class="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black"
>
	<button
		type="button"
		onclick={onclose}
		aria-label="Close trailer"
		class="absolute top-3 right-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-panel text-xl text-ink ring-1 ring-line"
	>
		✕
	</button>
	<div class="aspect-video max-h-full w-full max-w-[177.78vh]">
		<iframe
			src={embed}
			title="{title} trailer"
			allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
			allowfullscreen
			class="h-full w-full"
		></iframe>
	</div>
	<!-- White in both themes: the screen behind is always black. -->
	<!-- eslint-disable svelte/no-navigation-without-resolve -- external YouTube link -->
	<a
		href={url}
		target="_blank"
		rel="noopener noreferrer"
		class="absolute bottom-3 text-xs text-white/75 underline"
	>
		Not playing? Open in YouTube
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
</div>
