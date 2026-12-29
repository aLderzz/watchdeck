<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { KodiSummary, NowInfoPerson } from '#lib/kodi.ts';
	import { loadGuests, nowInfo, retryInfo } from '#lib/now-info.svelte.ts';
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
	import Panel from '../Panel.svelte';
	import PauseIcon from './PauseIcon.svelte';

	/**
	 * Now playing, full screen. One page to scroll since the
	 * black glass look: the picture, the controls, the cast, then what it's
	 * about. The summary is the series', never the episode's, so it can't spoil
	 * what you're watching.
	 */
	const devices = $derived((page.data.kodi as KodiSummary | null | undefined)?.devices ?? []);
	const p = $derived(np.playing);
	const title = $derived(nowTitle());
	const info = $derived(nowInfo.info);
	const image = $derived(
		tmdbImage(p?.backdropPath ?? null, 'w780') ?? tmdbImage(p?.posterPath ?? null, 'w780')
	);

	/** While dragging along the bar, show the drag position instead of Kodi's. */
	let dragging = $state<number | null>(null);
	const time = $derived(dragging ?? position());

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

	/** What the buttons say: the track that's on now. */
	const subtitles = $derived(
		p?.subtitle == null
			? 'Subtitles off'
			: (p.subtitles.find((t) => t.index === p.subtitle)?.label ?? 'Subtitles')
	);
	const audio = $derived(p?.audio.find((t) => t.index === p.audioIndex)?.label ?? 'Audio');

	// Guests cost a request of their own, so they wait until you scroll to the
	// cast. They belong to the episode: ask again when the next one starts.
	let castSeen = $state(false);
	function watchCast(node: HTMLElement) {
		const observer = new IntersectionObserver(([entry]) => {
			if (entry.isIntersecting) castSeen = true;
		});
		observer.observe(node);
		return () => observer.disconnect();
	}
	// Text, not `p`: every 2 s poll makes a new `p`, which would ask again each time after a failure.
	const episode = $derived(p ? `${p.season}|${p.episode}` : '');
	$effect(() => {
		void episode;
		// Untracked: a failed answer must not set this off again.
		if (castSeen && info?.tmdbId) untrack(() => void loadGuests());
	});
	const people = $derived([
		...(info?.cast ?? []).map((c) => ({ c, note: c.character })),
		...nowInfo.guests.map((c) => ({
			c,
			note: c.character ? `${c.character}, this episode` : 'This episode'
		}))
	]);
	const initials = (name: string) =>
		name
			.split(/\s+/)
			.map((w) => w[0])
			.slice(0, 2)
			.join('');

	const round =
		'flex h-[58px] w-[58px] items-center justify-center rounded-full active:bg-raised disabled:opacity-60';
	const button =
		'flex h-12 min-w-0 items-center justify-center rounded-pic bg-raised px-2 text-[15px] font-medium ring-1 ring-line active:bg-selected';
	const chip = 'h-[46px] rounded-pic bg-on-art px-4 text-[15px] font-medium text-ink';
</script>

{#snippet lineIcon(d: string, size = 24)}
	<svg
		viewBox="0 0 24 24"
		width={size}
		height={size}
		aria-hidden="true"
		class="shrink-0 fill-none stroke-current stroke-2"
		stroke-linecap="round"
		stroke-linejoin="round"
	>
		<path {d} />
	</svg>
{/snippet}

{#snippet face(c: NowInfoPerson, note: string)}
	{@const src = tmdbImage(c.profilePath, 'w185')}
	<span
		class="flex h-[104px] w-[104px] items-center justify-center overflow-hidden rounded-pic bg-raised text-2xl font-semibold text-ink-soft"
	>
		{#if src}
			<img {src} alt="" loading="lazy" class="h-full w-full object-cover object-[50%_25%]" />
		{:else}<span aria-hidden="true">{initials(c.name)}</span>{/if}
	</span>
	<span class="mt-1.5 block truncate text-[15px] leading-tight font-semibold">{c.name}</span>
	{#if note}<span class="block truncate text-sm text-ink-soft">{note}</span>{/if}
{/snippet}

<div class="relative h-[330px] sm:h-[280px]">
	<div class="h-full bg-raised fade-down">
		{#if image}<img src={image} alt="" class="h-full w-full object-cover" />{/if}
	</div>
	<div
		class="absolute inset-x-3.5 top-[calc(14px+env(safe-area-inset-top))] flex justify-between gap-3"
	>
		<button
			type="button"
			onclick={closeScreen}
			aria-label="Close"
			class="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-pic bg-on-art"
		>
			{@render lineIcon('M5 9l7 7 7-7')}
		</button>
		{#if devices.length > 1}
			<select
				value={np.deviceId}
				onchange={(e) => setDevice(e.currentTarget.value)}
				aria-label="Kodi box"
				class="{chip} min-w-0"
			>
				{#each devices as d (d.id)}<option value={d.id}>{d.name}</option>{/each}
			</select>
		{:else}
			<span class="{chip} min-w-0 truncate leading-[46px]">{deviceName()}</span>
		{/if}
	</div>
</div>

<div class="relative -mt-[46px] px-3 pb-[env(safe-area-inset-bottom)]">
	<Panel>
		{#if p}
			<h1 class="text-[25px]">
				{#if titleHref}
					<a href={titleHref} class="line-clamp-2">{title.heading}</a>
				{:else}
					<span class="line-clamp-2">{title.heading}</span>
				{/if}
			</h1>
			{#if title.sub}
				<p class="mt-1 truncate text-base text-ink-soft">
					{#if episodeHref}<a href={episodeHref}>{title.sub}</a>{:else}{title.sub}{/if}
				</p>
			{/if}

			{#if p.total}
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
					class="mt-1.5 block h-11 w-full cursor-pointer accent-accent"
				/>
				<div class="-mt-1 flex justify-between text-[15px] tabular-nums">
					<span>{clock(time)}</span><span>{clock(p.total - time)} left</span>
				</div>
			{/if}

			<div class="mt-2.5 flex items-center justify-between">
				<button type="button" onclick={stop} disabled={player.busy} aria-label="Stop" class={round}>
					{@render lineIcon('M6 6h12v12H6z')}
				</button>
				<button
					type="button"
					onclick={() => seekBy(-30)}
					disabled={player.busy}
					aria-label="Back 30 seconds"
					class="{round} text-xl"
				>
					−30
				</button>
				<button
					type="button"
					onclick={toggle}
					disabled={player.busy}
					aria-label={p.paused ? 'Resume' : 'Pause'}
					class="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-play text-play-ink"
				>
					<PauseIcon paused={p.paused} size={28} />
				</button>
				<button
					type="button"
					onclick={() => seekBy(30)}
					disabled={player.busy}
					aria-label="Forward 30 seconds"
					class="{round} text-xl"
				>
					+30
				</button>
				{#if p.type === 'episode' && p.tmdbId}
					<button
						type="button"
						onclick={nextEpisode}
						disabled={player.busy}
						aria-label="Next episode"
						class={round}
					>
						{@render lineIcon('M5 5l10 7-10 7zM19 5v14')}
					</button>
				{:else}
					<!-- Keeps Pause in the middle. -->
					<span class="w-[58px]"></span>
				{/if}
			</div>

			<div class="mt-3 grid auto-cols-fr grid-flow-col gap-2">
				<button
					type="button"
					onclick={() => openScreen('subtitles')}
					aria-label="Subtitles: {p.subtitle == null ? 'off' : subtitles}"
					class={button}
				>
					<span class="truncate">{subtitles}</span>
				</button>
				{#if p.audio.length > 1}
					<button
						type="button"
						onclick={() => openScreen('audio')}
						aria-label="Audio: {audio}"
						class={button}
					>
						<span class="truncate">{audio}</span>
					</button>
				{/if}
				<a href={resolve('/remote')} class={button}>Remote</a>
			</div>
		{:else}
			<p class="py-6 text-[17px]" role="status">Checking {deviceName()}…</p>
		{/if}
	</Panel>

	{#if p?.hasInfo}
		<div {@attach watchCast}>
			<Panel title="Cast">
				{#if info}
					{#if !info.tmdbId}
						<p class="-mt-1 mb-3 text-[15px] text-ink-soft">
							TMDB isn't answering, so these names come from Kodi.
						</p>
					{/if}
					<ul class="-mx-3.5 flex [scrollbar-width:none] gap-3 overflow-x-auto px-3.5">
						{#each people as { c, note }, i (`${c.id ?? i}-${c.name}`)}
							<li class="w-[104px] shrink-0">
								{#if c.id}
									{@const id = c.id}
									<button
										type="button"
										onclick={() => openScreen('actor', id)}
										class="block w-full text-left"
									>
										{@render face(c, note)}
									</button>
								{:else}
									{@render face(c, note)}
								{/if}
							</li>
						{:else}
							<li class="text-base text-ink-soft">No cast listed.</li>
						{/each}
					</ul>
				{:else if nowInfo.error}
					<p class="text-base" role="alert">Couldn't load the cast. {nowInfo.error}</p>
					<button type="button" onclick={retryInfo} class="{button} mt-3 px-5">Try again</button>
				{:else}
					<p class="text-base text-ink-soft" role="status">Loading…</p>
				{/if}
			</Panel>
		</div>
		{#if info && (info.overview || info.tmdbId)}
			<Panel title="About">
				{#if info.about}<p class="-mt-1 mb-2 text-[15px] text-ink-soft">{info.about}</p>{/if}
				{#if info.overview}<p class="text-[17px] leading-normal">{info.overview}</p>{/if}
				{#if info.tmdbId}
					<a
						href={info.type === 'movie'
							? resolve('/movie/[id]', { id: String(info.tmdbId) })
							: resolve('/show/[id]', { id: String(info.tmdbId) })}
						class="-mb-2 inline-block text-base leading-[44px] font-medium underline underline-offset-2"
					>
						Open {info.type === 'movie' ? 'film' : 'show'} page
					</a>
				{/if}
			</Panel>
		{/if}
	{/if}
</div>
