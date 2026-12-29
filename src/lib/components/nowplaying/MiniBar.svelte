<script lang="ts">
	import { np, position } from '#lib/nowplaying.svelte.ts';
	import { deviceName, nowTitle, player, showPlayer, stop, toggle } from '#lib/player.svelte.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import PauseIcon from './PauseIcon.svelte';

	/** The slim bar above the tabs while Kodi plays (or looks for a source). */
	const p = $derived(np.playing);
	const title = $derived(nowTitle());
	const poster = $derived(tmdbImage(p?.posterPath ?? null, 'w92'));
	const percent = $derived(p?.total ? Math.min(100, (position() / p.total) * 100) : 0);
	/** Asks first: it's right beside Pause. Stop inside the player, on its own, doesn't. */
	function askStop() {
		if (confirm(`Stop ${title.heading} on ${deviceName()}?`)) stop();
	}
	const square =
		'flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-pic disabled:opacity-60';
</script>

<div class="relative h-[var(--mini)] bar-glass text-ink">
	<div class="absolute inset-x-0 top-0 h-[3px] bg-line">
		<div class="h-full bg-accent" style="width: {percent}%"></div>
	</div>
	<div class="mx-auto flex h-full max-w-6xl items-center gap-2 px-3.5 pt-[3px]">
		{#if p}
			<button
				type="button"
				onclick={showPlayer}
				aria-label="Now playing: {[title.heading, title.sub].filter(Boolean).join(', ')}"
				class="flex h-full min-w-0 flex-1 items-center gap-3 text-left"
			>
				<span class="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-raised">
					{#if poster}<img src={poster} alt="" class="h-full w-full object-cover" />{/if}
				</span>
				<span class="min-w-0 flex-1">
					<span class="block truncate text-base leading-tight font-semibold">{title.heading}</span>
					<span class="block truncate text-sm">
						{[p.paused ? 'Paused' : '', title.sub || deviceName()].filter(Boolean).join(', ')}
					</span>
				</span>
			</button>
			<button
				type="button"
				onclick={toggle}
				disabled={player.busy}
				aria-label={p.paused ? 'Resume' : 'Pause'}
				class="{square} bg-play text-play-ink"
			>
				<PauseIcon paused={p.paused} size={20} />
			</button>
			<button
				type="button"
				onclick={askStop}
				disabled={player.busy}
				aria-label="Stop"
				class="{square} bg-raised"
			>
				<svg
					viewBox="0 0 24 24"
					aria-hidden="true"
					class="h-[22px] w-[22px] fill-none stroke-current stroke-2"
					stroke-linejoin="round"
				>
					<path d="M6 6h12v12H6z" />
				</svg>
			</button>
		{:else if np.pending}
			<span class="h-10 w-10 shrink-0 animate-pulse rounded-lg bg-raised"></span>
			<div class="min-w-0 flex-1" role="status">
				<p class="truncate text-base leading-tight font-semibold">{np.pending.what}</p>
				<p class="truncate text-sm">Finding a source on {deviceName()}…</p>
			</div>
			<button type="button" onclick={() => (np.pending = null)} class="h-12 shrink-0 px-3">
				Hide
			</button>
		{/if}
	</div>
</div>
