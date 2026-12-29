<script lang="ts">
	import { resolve } from '$app/paths';
	import { plainCode } from '#lib/format.ts';
	import { page } from '$app/state';
	import { BLUR_IMAGE, BLUR_TEXT } from '#lib/spoilers.ts';
	import { edit } from '#lib/edit.ts';
	import { episodeCode } from '#lib/kodi.ts';
	import { friendlyDate } from '#lib/library.ts';
	import type { Episode } from '#lib/server/tmdb.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import { trySave } from '#lib/toast.svelte.ts';
	import Backdrop from '#lib/components/Backdrop.svelte';
	import EpisodeCard from '#lib/components/EpisodeCard.svelte';
	import Panel from '#lib/components/Panel.svelte';
	import PeopleRow from '#lib/components/PeopleRow.svelte';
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
</script>

<svelte:head>
	<title>{show.title} {code} · Watchdeck</title>
</svelte:head>

<!-- Blurred far too much to spoil anything, even with an unwatched episode's still. -->
<Backdrop src={still} />

<!-- The episode's still, fading into the page. -->
<div
	class="-mx-3 h-[240px] overflow-hidden bg-raised fade-down sm:mx-0 sm:h-[400px] sm:rounded-panel"
>
	{#if still}
		<img
			src={still}
			alt=""
			class="h-full w-full object-cover {blurred && ep.stillPath ? BLUR_IMAGE : ''}"
		/>
	{/if}
</div>
<section class="relative -mt-[34px] mb-3 glass px-4 py-4">
	<div>
		<a
			href={resolve('/show/[id]', { id: String(show.id) })}
			class="text-base font-medium underline underline-offset-2"
		>
			{show.title}
		</a>
		<h1 class="mt-1.5 text-[25px]">{ep.name}</h1>
		<p class="mt-1 text-[15px] text-ink-soft">
			{ep.season === 0 ? `Special ${ep.number}` : plainCode(code)}
		</p>
		<p class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-ink-soft">
			<span>
				{ep.airDate
					? aired
						? friendlyDate(ep.airDate)
						: `Airs ${friendlyDate(ep.airDate)}`
					: 'Date TBA'}
			</span>
			{#if ep.runtime}<span>{formatRuntime(ep.runtime)}</span>{/if}
			{#if ep.rating}
				<span title="TMDB rating from {ep.rating.votes} votes">
					{ep.rating.value.toFixed(1)} on TMDB
				</span>
			{/if}
			{#if watched}
				<span class="rounded-lg bg-raised px-2 text-[13px] font-semibold text-ink">Watched</span>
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
						class="h-[46px] flex-1 rounded-pic bg-raised px-4 text-[15px] font-medium text-ink ring-1 ring-line hover:bg-selected disabled:opacity-60"
					>
						Just this one
					</button>
					<button
						type="button"
						onclick={watchUpTo}
						disabled={busy}
						class="h-[46px] flex-1 rounded-pic bg-raised px-4 text-[15px] font-medium text-ink ring-1 ring-line hover:bg-selected disabled:opacity-60"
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
					class="h-[46px] shrink-0 rounded-pic bg-raised px-4 text-[15px] font-medium text-ink ring-1 ring-line hover:bg-selected disabled:opacity-60"
				>
					{watched ? 'Mark unwatched' : 'Mark watched'}
				</button>
			{/if}
		</div>
	</div>
</section>

{#if data.progressError}
	<p class="mb-6 text-xs text-ink-soft">Watched state unavailable: {data.progressError}</p>
{/if}

<!-- Once this one's watched, the next one you haven't seen is a tap away. -->
{#if watched && data.progress?.nextUnwatched}
	<div>
		<EpisodeCard
			heading="Up next"
			showId={show.id}
			showTitle={show.title}
			episode={data.progress.nextUnwatched}
		/>
	</div>
{/if}

<Panel title="Synopsis">
	{#if blurred && ep.overview}
		<!-- The whole blurred block is the button, so it's easy to hit on a phone. -->
		<button
			type="button"
			onclick={() => (revealed = true)}
			class="relative block w-full text-left"
			aria-label="Show the synopsis and still"
		>
			<p class="leading-relaxed text-ink {BLUR_TEXT}" aria-hidden="true">{ep.overview}</p>
			<span class="absolute inset-0 flex items-center justify-center">
				<span class="rounded-full bg-panel px-3 py-1.5 text-sm ring-1 ring-line">
					Hidden to avoid spoilers. Tap to show.
				</span>
			</span>
		</button>
	{:else}
		<p class="leading-relaxed text-ink">{ep.overview || 'No synopsis yet.'}</p>
	{/if}
	{#if ep.directors.length || ep.writers.length}
		<dl class="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
			{#each [['Directed by', ep.directors], ['Written by', ep.writers]] as const as [label, people] (label)}
				{#if people.length}
					<dt class="text-ink-soft">{label}</dt>
					<dd>
						{#each people as person, i (person.id)}
							{i > 0 ? (i === people.length - 1 ? ' & ' : ', ') : ''}<a
								href={resolve('/person/[id]', { id: String(person.id) })}
								class="font-medium underline decoration-ink underline-offset-2 hover:decoration-ink"
							>
								{person.name}
							</a>
						{/each}
					</dd>
				{/if}
			{/each}
		</dl>
	{/if}
</Panel>

{#if ep.guestStars.length}
	<Panel title="Guest stars"><PeopleRow people={ep.guestStars} /></Panel>
{/if}

<!-- Previous / next episode across seasons. -->
{#if data.prev || data.next}
	<nav class="grid grid-cols-2 gap-2" aria-label="Other episodes">
		{#if data.prev}
			<a href={episodeHref(data.prev)} class="min-w-0 glass px-3.5 py-2.5">
				<span class="block text-sm text-ink-soft">
					Previous, {plainCode(episodeCode(data.prev.season, data.prev.number))}
				</span>
				<span class="block truncate text-sm">{data.prev.name}</span>
			</a>
		{:else}
			<span></span>
		{/if}
		{#if data.next}
			<a href={episodeHref(data.next)} class="min-w-0 glass px-3.5 py-2.5 text-right">
				<span class="block text-sm text-ink-soft">
					Next, {plainCode(episodeCode(data.next.season, data.next.number))}
				</span>
				<span class="block truncate text-sm">{data.next.name}</span>
			</a>
		{/if}
	</nav>
{/if}

<!-- Room for the phone's sticky Play bar (0.9.5), so it never covers the last lines. -->
{#if aired}<div class="h-14 sm:hidden" aria-hidden="true"></div>{/if}
