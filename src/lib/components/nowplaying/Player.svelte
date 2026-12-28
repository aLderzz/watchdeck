<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { KodiSummary } from '#lib/kodi.ts';
	import { nowInfo } from '#lib/now-info.svelte.ts';
	import { np, position, setDevice } from '#lib/nowplaying.svelte.ts';
	import {
		closeScreen,
		deviceName,
		nextEpisode,
		nowTitle,
		openScreen,
		player,
		seekBy,
		seekTo,
		stop,
		toggle
	} from '#lib/player.svelte.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import PauseIcon from './PauseIcon.svelte';

	/**
	 * Now playing, full screen (TV guide look). The picture takes whatever
	 * height the controls leave, so everything fits without scrolling on
	 * ordinary phones.
	 */
	const devices = $derived((page.data.kodi as KodiSummary | null | undefined)?.devices ?? []);
	const p = $derived(np.playing);
	const title = $derived(nowTitle());
	const image = $derived(
		tmdbImage(p?.backdropPath ?? null, 'w780') ?? tmdbImage(p?.posterPath ?? null, 'w780')
	);

	/** Up to three faces on the Cast and info button, once the cast is here. */
	const faces = $derived(
		(nowInfo.info?.cast ?? []).flatMap((c) => tmdbImage(c.profilePath, 'w185') ?? []).slice(0, 3)
	);

	/** While dragging along the bar, show the drag position instead of Kodi's. */
	let dragging = $state<number | null>(null);
	const time = $derived(dragging ?? position());
	const percent = $derived(p?.total ? Math.min(100, (time / p.total) * 100) : 0);

	// The title opens its page and the episode line its episode's (0.7.0).
	const titleHref = $derived.by(() => {
		if (!p?.tmdbId || p.type === 'other') return null;
		const id = String(p.tmdbId);
		return p.type === 'movie' ? resolve('/movie/[id]', { id }) : resolve('/show/[id]', { id });
	});
	const episodeHref = $derived(
		p?.type === 'episode' && p.tmdbId && p.season != null && p.episode != null
			? resolve('/show/[id]/season/[season]/episode/[episode]', {
					id: String(p.tmdbId),
					season: String(p.season),
					episode: String(p.episode)
				})
			: null
	);

	function clock(s: number): string {
		const t = Math.max(0, Math.floor(s));
		const h = Math.floor(t / 3600);
		const m = Math.floor((t % 3600) / 60);
		const sec = String(t % 60).padStart(2, '0');
		return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
	}

	const square =
		'flex h-[60px] w-[60px] items-center justify-center rounded-lg active:bg-night-track disabled:opacity-60';
	const outline =
		'flex h-12 items-center justify-center rounded-lg border-2 border-night-line text-base font-semibold active:bg-night-track';
	const chip = 'h-[46px] rounded-md bg-night px-4 text-[15px] font-semibold text-white';
</script>

{#snippet lineIcon(d: string, size = 28)}
	<svg
		viewBox="0 0 24 24"
		width={size}
		height={size}
		aria-hidden="true"
		class="fill-none stroke-current stroke-[2.6]"
		stroke-linecap="round"
		stroke-linejoin="round"
	>
		<path {d} />
	</svg>
{/snippet}

<div class="flex min-h-full flex-col">
	<div class="relative min-h-40 flex-1 bg-night-track">
		{#if image}
			<img src={image} alt="" class="absolute inset-0 h-full w-full object-cover" />
		{/if}
		<div
			class="absolute inset-x-3.5 top-[calc(14px+env(safe-area-inset-top))] flex justify-between"
		>
			<button
				type="button"
				onclick={closeScreen}
				aria-label="Close"
				class="flex h-[46px] w-[46px] items-center justify-center rounded-md bg-night"
			>
				{@render lineIcon('M5 9l7 7 7-7', 24)}
			</button>
			{#if devices.length > 1}
				<select
					value={np.deviceId}
					onchange={(e) => setDevice(e.currentTarget.value)}
					aria-label="Kodi box"
					class="{chip} max-w-[60%]"
				>
					{#each devices as d (d.id)}<option value={d.id}>{d.name}</option>{/each}
				</select>
			{:else}
				<span class="{chip} max-w-[60%] truncate leading-[46px]">{deviceName()}</span>
			{/if}
		</div>
	</div>

	<div class="px-5 pt-5 pb-[calc(20px+env(safe-area-inset-bottom))]">
		{#if p}
			<h1 class="text-[42px] leading-none">
				{#if titleHref}
					<a href={titleHref} class="line-clamp-2">{title.heading}</a>
				{:else}
					<span class="line-clamp-2">{title.heading}</span>
				{/if}
			</h1>
			{#if title.sub}
				<p class="mt-1.5 truncate text-[17px] leading-[1.35]">
					{#if episodeHref}<a href={episodeHref}>{title.sub}</a>{:else}{title.sub}{/if}
				</p>
			{/if}

			{#if p.total}
				<!-- The bar is drawn; an invisible slider on top of it does the work. -->
				<div
					class="relative mt-5 rounded has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-page"
				>
					<div class="h-2 overflow-hidden rounded bg-night-track">
						<div class="h-full rounded bg-pink" style="width: {percent}%"></div>
					</div>
					<input
						type="range"
						min="0"
						max={Math.round(p.total)}
						step="1"
						value={Math.round(time)}
						oninput={(e) => (dragging = Number(e.currentTarget.value))}
						onchange={(e) => {
							dragging = null;
							seekTo(Number(e.currentTarget.value));
						}}
						aria-label="Position"
						aria-valuetext={clock(time)}
						class="absolute inset-x-0 -top-3 h-8 w-full cursor-pointer opacity-0"
					/>
				</div>
				<div class="mt-2 flex justify-between text-[15px] font-semibold tabular-nums">
					<span>{clock(time)}</span><span>{clock(p.total - time)} left</span>
				</div>
			{/if}

			<div class="mt-2.5 flex items-center justify-between">
				<button
					type="button"
					onclick={stop}
					disabled={player.busy}
					aria-label="Stop"
					class={square}
				>
					{@render lineIcon('M6 6h12v12H6z')}
				</button>
				<button
					type="button"
					onclick={() => seekBy(-30)}
					disabled={player.busy}
					aria-label="Back 30 seconds"
					class="{square} font-display text-[25px] font-bold"
				>
					-30
				</button>
				<button
					type="button"
					onclick={toggle}
					disabled={player.busy}
					aria-label={p.paused ? 'Resume' : 'Pause'}
					class="flex h-20 w-20 items-center justify-center rounded-lg bg-page text-ink"
				>
					<PauseIcon paused={p.paused} size={34} />
				</button>
				<button
					type="button"
					onclick={() => seekBy(30)}
					disabled={player.busy}
					aria-label="Forward 30 seconds"
					class="{square} font-display text-[25px] font-bold"
				>
					+30
				</button>
				{#if p.type === 'episode' && p.tmdbId}
					<button
						type="button"
						onclick={nextEpisode}
						disabled={player.busy}
						aria-label="Next episode"
						class={square}
					>
						{@render lineIcon('M5 5l10 7-10 7zM19 5v14')}
					</button>
				{:else}
					<!-- Keeps Pause in the middle. -->
					<span class="w-[60px]"></span>
				{/if}
			</div>

			{#if p.hasInfo}
				<button
					type="button"
					onclick={() => openScreen('info')}
					class="mt-5 flex h-[76px] w-full items-center gap-3.5 rounded-lg bg-pink px-4 text-left text-ink"
				>
					{#if faces.length}
						<span class="flex">
							{#each faces as src (src)}
								<img
									{src}
									alt=""
									class="h-[46px] w-[46px] rounded-md border-2 border-line object-cover object-[50%_25%] not-first:-ml-3"
								/>
							{/each}
						</span>
					{/if}
					<span class="flex-1 text-[19px] font-bold">Cast and info</span>
					{@render lineIcon('M9 5l7 7-7 7', 24)}
				</button>
			{/if}

			<div class="mt-3 grid auto-cols-fr grid-flow-col gap-2.5">
				<button type="button" onclick={() => openScreen('subtitles')} class={outline}>
					Subtitles
				</button>
				{#if p.audio.length > 1}
					<button type="button" onclick={() => openScreen('audio')} class={outline}>Audio</button>
				{/if}
				<a href={resolve('/remote')} class={outline}>Remote</a>
			</div>
		{:else}
			<p class="py-10 text-[17px]" role="status">Checking {deviceName()}…</p>
		{/if}
	</div>
</div>
