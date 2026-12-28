<script lang="ts">
	import { np, position } from '#lib/nowplaying.svelte.ts';
	import { deviceName, nowTitle, openScreen, player, toggle } from '#lib/player.svelte.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import PauseIcon from './PauseIcon.svelte';

	/** The slim bar above the tabs while Kodi plays (or looks for a source). */
	const p = $derived(np.playing);
	const title = $derived(nowTitle());
	const poster = $derived(tmdbImage(p?.posterPath ?? null, 'w92'));
	const percent = $derived(p?.total ? Math.min(100, (position() / p.total) * 100) : 0);
</script>

<div class="h-[var(--mini)] bg-night text-white">
	<div class="h-[5px] bg-night-track">
		<div class="h-full bg-pink" style="width: {percent}%"></div>
	</div>
	<div class="mx-auto flex h-[71px] max-w-6xl items-center gap-3 px-3.5">
		{#if p}
			<button
				type="button"
				onclick={() => openScreen('playing')}
				aria-label="Now playing: {[title.heading, title.sub].filter(Boolean).join(', ')}"
				class="flex h-full min-w-0 flex-1 items-center gap-3 text-left"
			>
				<span class="h-[46px] w-[46px] shrink-0 overflow-hidden rounded bg-night-track">
					{#if poster}<img src={poster} alt="" class="h-full w-full object-cover" />{/if}
				</span>
				<span class="min-w-0 flex-1">
					<span class="block truncate text-base leading-tight font-bold">
						{[title.heading, title.sub.split(',')[0]].filter(Boolean).join(', ')}
					</span>
					<span class="block truncate text-sm">
						{p.paused ? 'Paused' : 'Playing'} on {deviceName()}
					</span>
				</span>
			</button>
			<button
				type="button"
				onclick={toggle}
				disabled={player.busy}
				aria-label={p.paused ? 'Resume' : 'Pause'}
				class="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-page text-ink"
			>
				<PauseIcon paused={p.paused} size={20} />
			</button>
		{:else if np.pending}
			<span class="h-[46px] w-[46px] shrink-0 animate-pulse rounded bg-night-track"></span>
			<div class="min-w-0 flex-1" role="status">
				<p class="truncate text-base leading-tight font-bold">{np.pending.what}</p>
				<p class="truncate text-sm">Finding a source on {deviceName()}…</p>
			</div>
			<button
				type="button"
				onclick={() => (np.pending = null)}
				class="h-12 shrink-0 px-3 font-semibold text-page"
			>
				Hide
			</button>
		{/if}
	</div>
</div>
