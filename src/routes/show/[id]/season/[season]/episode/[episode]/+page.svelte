<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { BLUR_IMAGE, BLUR_TEXT } from '#lib/spoilers.ts';
	import { edit } from '#lib/edit.ts';
	import { episodeCode } from '#lib/kodi.ts';
	import { friendlyDate } from '#lib/library.ts';
	import type { Episode } from '#lib/server/tmdb.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import { trySave } from '#lib/toast.svelte.ts';
	import EpisodeCard from '#lib/components/EpisodeCard.svelte';
	import PlayButton from '#lib/components/PlayButton.svelte';
	import type { PageProps } from './$types';

	/**
	 * One episode of a show (episode pages, 0.7.0): still, synopsis, crew and
	 * guest stars, with Play, the watched tick and previous/next.
	 */
	let { data }: PageProps = $props();

	const show = $derived(data.show);
	const ep = $derived(data.episode);
	const code = $derived(episodeCode(ep.season, ep.number));
	const today = new Date().toISOString().slice(0, 10);
	const aired = $derived(!!ep.airDate && ep.airDate <= today);

	// Ticked straight away and put back if the save fails. A writable $derived
	// resets itself when previous/next loads another episode.
	let watched = $derived(data.progress?.watched ?? false);
	let earlier = $derived(data.progress?.earlierUnwatched ?? []);
	let busy = $state(false);

	// Spoiler blur (0.7.0): unwatched episodes stay blurred until you tap "Show".
	// `revealed` resets when previous/next loads another episode.
	let revealed = $derived.by(() => (void ep.id, false));
	const blurred = $derived(page.data.hideSpoilers === true && !watched && !revealed);

	const still = $derived(tmdbImage(ep.stillPath ?? show.backdropPath, 'w1280'));
	const episodeHref = (e: Episode) =>
		resolve('/show/[id]/season/[season]/episode/[episode]', {
			id: String(show.id),
			season: String(e.season),
			episode: String(e.number)
		});

	async function save(refs: { season: number; number: number }[], watch: boolean, message: string) {
		if (busy || !refs.length) return false;
		busy = true;
		const ok = await trySave(
			() =>
				edit({
					action: watch ? 'episodes-watched' : 'episodes-unwatched',
					tmdbId: show.id,
					episodes: refs
				}),
			message
		);
		busy = false;
		return ok;
	}

	// Ticking with unwatched episodes before this one asks "just this one or up to here?".
	// Resets to false when previous/next loads another episode.
	let asking = $derived.by(() => (void ep.id, false));

	async function toggle() {
		const watch = !watched;
		if (watch && earlier.length && !asking) {
			asking = true;
			return;
		}
		asking = false;
		watched = watch;
		const ok = await save(
			[{ season: ep.season, number: ep.number }],
			watch,
			`${code} ${watch ? 'watched' : 'unwatched'}`
		);
		if (!ok) watched = !watch;
	}

	async function watchUpTo() {
		asking = false;
		const refs = [...earlier, { season: ep.season, number: ep.number }];
		const before = earlier;
		watched = true;
		earlier = [];
		const ok = await save(refs, true, `${refs.length} episodes watched`);
		if (!ok) {
			watched = false;
			earlier = before;
		}
	}

	function formatRuntime(minutes: number): string {
		const h = Math.floor(minutes / 60);
		const m = minutes % 60;
		return h ? `${h}h ${m}m` : `${m}m`;
	}

	/** Colour for a 0–10 rating (same bands as the title page). */
	function ratingColour(value: number): string {
		if (value >= 7.5) return 'bg-emerald-600';
		if (value >= 5.5) return 'bg-amber-600';
		return 'bg-red-700';
	}
</script>

<svelte:head>
	<title>{show.title} {code} · Watchdeck</title>
</svelte:head>

<!-- The episode's still as a full-bleed header, fading into the page. -->
<section class="relative -mx-4 -mt-8 mb-6 overflow-hidden">
	{#if still}
		<img
			src={still}
			alt=""
			class="absolute inset-0 h-full w-full object-cover opacity-60 {blurred && ep.stillPath
				? BLUR_IMAGE
				: ''}"
		/>
	{/if}
	<div class="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/60 to-zinc-950/10"></div>
	<div class="relative px-4 pt-32 pb-5 sm:pt-48">
		<a
			href={resolve('/show/[id]', { id: String(show.id) })}
			class="text-sm font-medium text-zinc-300 underline decoration-zinc-600 underline-offset-2 hover:text-white hover:decoration-red-500"
		>
			{show.title}
		</a>
		<p class="mt-2 font-mono text-xs text-zinc-400">
			{ep.season === 0 ? `Special ${ep.number}` : code}
		</p>
		<h1 class="text-2xl font-bold tracking-tight sm:text-4xl">{ep.name}</h1>
		<p class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-zinc-300">
			<span>
				{ep.airDate
					? aired
						? friendlyDate(ep.airDate)
						: `Airs ${friendlyDate(ep.airDate)}`
					: 'Date TBA'}
			</span>
			{#if ep.runtime}<span>{formatRuntime(ep.runtime)}</span>{/if}
			{#if ep.rating}
				<span
					class="rounded px-1.5 py-0.5 text-xs font-semibold {ratingColour(ep.rating.value)}"
					title="TMDB rating from {ep.rating.votes} votes"
				>
					{ep.rating.value.toFixed(1)} TMDB
				</span>
			{/if}
			{#if watched}
				<span class="rounded bg-emerald-700 px-1.5 py-0.5 text-xs font-medium">✓ Watched</span>
			{/if}
		</p>
		<!-- Play and the watched tick sit in the header, right under the title (0.9.5),
		     so they're on the first screen of a phone. Before it airs, a greyed-out
		     button says when, so it's clear Play will come. -->
		<div class="mt-4 flex flex-wrap items-center gap-2">
			<div class="min-w-0 flex-1 sm:flex-none">
				<PlayButton
					wide
					sticky
					label="Play {code}"
					unavailable={aired ? null : ep.airDate ? `Airs ${friendlyDate(ep.airDate)}` : 'Date TBA'}
					target={{ type: 'episode', tmdbId: show.id, season: ep.season, episode: ep.number }}
					what="{show.title} {code}"
				/>
			</div>
			{#if aired && data.progress && asking}
				<!-- "Up to here" also ticks the earlier unwatched episodes. -->
				<div class="flex w-full gap-2">
					<button
						type="button"
						onclick={toggle}
						disabled={busy}
						class="flex-1 rounded-md bg-zinc-950/60 px-3 py-2 text-sm ring-1 ring-zinc-600 hover:bg-zinc-800 disabled:opacity-60"
					>
						Just this one
					</button>
					<button
						type="button"
						onclick={watchUpTo}
						disabled={busy}
						class="flex-1 rounded-md bg-emerald-800 px-3 py-2 text-sm font-medium ring-1 ring-emerald-600 hover:bg-emerald-700 disabled:opacity-60"
					>
						Up to here ({earlier.length + 1})
					</button>
				</div>
			{:else if aired && data.progress}
				<button
					type="button"
					onclick={toggle}
					disabled={busy}
					aria-pressed={watched}
					class="shrink-0 rounded-md px-3 py-3 text-sm font-medium ring-1 disabled:opacity-60 sm:py-1.5 {watched
						? 'bg-zinc-950/60 text-zinc-300 ring-zinc-700 hover:text-white'
						: 'bg-emerald-800 ring-emerald-600 hover:bg-emerald-700'}"
				>
					{watched ? 'Mark unwatched' : '✓ Mark watched'}
				</button>
			{/if}
		</div>
	</div>
</section>

{#if data.progressError}
	<p class="mb-6 text-xs text-zinc-500">Watched state unavailable: {data.progressError}</p>
{/if}

<!-- Once this one's watched, the next one you haven't seen is a tap away. -->
{#if watched && data.progress?.nextUnwatched}
	<div class="mb-8">
		<EpisodeCard
			heading="Up next"
			showId={show.id}
			showTitle={show.title}
			episode={data.progress.nextUnwatched}
		/>
	</div>
{/if}

<section class="mb-8">
	<h2 class="mb-2 text-lg font-semibold">Synopsis</h2>
	{#if blurred && ep.overview}
		<!-- The whole blurred block is the button, so it's easy to hit on a phone. -->
		<button
			type="button"
			onclick={() => (revealed = true)}
			class="relative block w-full text-left"
			aria-label="Show the synopsis and still"
		>
			<p class="leading-relaxed text-zinc-300 {BLUR_TEXT}" aria-hidden="true">{ep.overview}</p>
			<span class="absolute inset-0 flex items-center justify-center">
				<span class="rounded-full bg-zinc-900/90 px-3 py-1.5 text-sm ring-1 ring-zinc-700">
					Hidden to avoid spoilers · Tap to show
				</span>
			</span>
		</button>
	{:else}
		<p class="leading-relaxed text-zinc-300">{ep.overview || 'No synopsis yet.'}</p>
	{/if}
	{#if ep.directors.length || ep.writers.length}
		<dl class="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
			{#each [['Directed by', ep.directors], ['Written by', ep.writers]] as const as [label, people] (label)}
				{#if people.length}
					<dt class="text-zinc-500">{label}</dt>
					<dd>
						{#each people as person, i (person.id)}
							{i > 0 ? (i === people.length - 1 ? ' & ' : ', ') : ''}<a
								href={resolve('/person/[id]', { id: String(person.id) })}
								class="font-medium underline decoration-zinc-600 underline-offset-2 hover:decoration-red-500"
							>
								{person.name}
							</a>
						{/each}
					</dd>
				{/if}
			{/each}
		</dl>
	{/if}
</section>

{#if ep.guestStars.length}
	<section class="mb-8">
		<h2 class="mb-3 text-lg font-semibold">Guest stars</h2>
		<div class="-mx-4 flex gap-4 overflow-x-auto px-4 pb-2">
			{#each ep.guestStars as person (person.id)}
				{@const photo = tmdbImage(person.profilePath, 'w185')}
				<a href={resolve('/person/[id]', { id: String(person.id) })} class="group w-24 shrink-0">
					<div
						class="aspect-[2/3] overflow-hidden rounded-md bg-zinc-800 ring-1 ring-zinc-800 transition group-hover:ring-red-500"
					>
						{#if photo}
							<img src={photo} alt="" loading="lazy" class="h-full w-full object-cover" />
						{/if}
					</div>
					<p class="mt-1 truncate text-xs font-medium group-hover:text-white">{person.name}</p>
					<p class="truncate text-xs text-zinc-500">{person.character}</p>
				</a>
			{/each}
		</div>
	</section>
{/if}

<!-- Previous / next episode across seasons. -->
{#if data.prev || data.next}
	<nav class="grid grid-cols-2 gap-2" aria-label="Other episodes">
		{#if data.prev}
			<a
				href={episodeHref(data.prev)}
				class="min-w-0 rounded-lg bg-zinc-900 px-3 py-2 ring-1 ring-zinc-800 hover:ring-red-500"
			>
				<span class="block text-[11px] text-zinc-500">
					‹ Previous · {episodeCode(data.prev.season, data.prev.number)}
				</span>
				<span class="block truncate text-sm">{data.prev.name}</span>
			</a>
		{:else}
			<span></span>
		{/if}
		{#if data.next}
			<a
				href={episodeHref(data.next)}
				class="min-w-0 rounded-lg bg-zinc-900 px-3 py-2 text-right ring-1 ring-zinc-800 hover:ring-red-500"
			>
				<span class="block text-[11px] text-zinc-500">
					{episodeCode(data.next.season, data.next.number)} · Next ›
				</span>
				<span class="block truncate text-sm">{data.next.name}</span>
			</a>
		{/if}
	</nav>
{/if}

<!-- Room for the phone's sticky Play bar (0.9.5), so it never covers the last lines. -->
{#if aired}<div class="h-14 sm:hidden" aria-hidden="true"></div>{/if}
