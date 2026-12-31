<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { friendlyDate, SHOW_STATE_LABEL, type ShowState as LibraryState } from '#lib/library.ts';
	import type { CheckResult } from '#lib/api-status.ts';
	import { compactNumber } from '#lib/format.ts';
	import { describeRating, type TitleRatings } from '#lib/ratings.ts';
	import type { Episode, TitleDetails } from '#lib/server/tmdb.ts';
	import { SvelteSet } from 'svelte/reactivity';
	import { edit } from '#lib/edit.ts';
	import { trySave } from '#lib/toast.svelte.ts';
	import EpisodeCard from './EpisodeCard.svelte';
	import { namePoster } from '#lib/grow.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import Backdrop from './Backdrop.svelte';
	import Panel from './Panel.svelte';
	import PeopleRow from './PeopleRow.svelte';
	import PosterCard from './PosterCard.svelte';
	import { episodeCode, type PlayTarget } from '#lib/kodi.ts';
	import PlayButton from './PlayButton.svelte';
	import Seasons from './Seasons.svelte';
	import TitleActions from './TitleActions.svelte';
	import WatchedSheet from './WatchedSheet.svelte';
	import TrailerPlayer from './TrailerPlayer.svelte';
	import type { Play } from '#lib/server/library.ts';
	import type { ShowState } from '#lib/server/title-page.ts';

	type Props = {
		title: TitleDetails;
		ratings: CheckResult<TitleRatings>;
		library: CheckResult<{ onWatchlist: boolean; watched: boolean }>;
		plays: CheckResult<Play[]>;
		show: CheckResult<ShowState> | null;
	};

	let { title, ratings, library, plays, show }: Props = $props();

	let trailerOpen = $state(false);
	let watchedOpen = $state(false);

	const today = new Date().toISOString().slice(0, 10);

	/**
	 * What ▶ Play starts: the film once it's out; for shows, the first aired
	 * episode after the last one you watched (S1E1 if you haven't started).
	 */
	const playTarget = $derived.by(
		(): { target: PlayTarget; label: string; unavailable?: string } | null => {
			if (title.type === 'movie') {
				const target: PlayTarget = { type: 'movie', tmdbId: title.id };
				if (title.releaseDate && title.releaseDate <= today) return { target, label: '' };
				// Not out yet: a greyed-out button says when (0.9.5), so it's clear Play will come.
				return {
					target,
					label: '',
					unavailable: title.releaseDate ? `Out ${friendlyDate(title.releaseDate)}` : 'Date TBA'
				};
			}
			if (!nextUp) return null;
			const { episode: next, started } = nextUp;
			const code = episodeCode(next.season, next.number);
			return {
				target: { type: 'episode', tmdbId: title.id, season: next.season, episode: next.number },
				label: started ? `Play next: ${code}` : `Play ${code}`
			};
		}
	);

	/**
	 * Watched "season:episode" keys, shared by the Next up card and the
	 * Seasons list so a tick in one shows in the other (0.7.0). Rebuilt when
	 * another show loads.
	 */
	const watched = $derived(new SvelteSet(show?.ok ? show.data.watched : []));

	/** The first aired episode after the last one you watched (S1E1 if you haven't started). */
	const nextUp = $derived.by((): { episode: Episode; started: boolean } | null => {
		// Without your watched episodes (e.g. MDBList's limit reached) we can't tell, so no guess.
		if (!show?.ok || show.data.progressError) return null;
		const aired = title.seasons
			.flatMap((s) => show.data.episodes[s.number] ?? [])
			.filter((e) => e.airDate && e.airDate <= today);
		let last = -1;
		aired.forEach((e, i) => {
			if (watched.has(`${e.season}:${e.number}`)) last = i;
		});
		const next = aired.slice(last + 1).find((e) => !watched.has(`${e.season}:${e.number}`));
		return next ? { episode: next, started: last !== -1 } : null;
	});

	let ticking = $state(false);

	/** Next up card's tick: mark the episode watched; the card then moves on to the next one. */
	async function tickNext(e: Episode) {
		if (ticking) return;
		ticking = true;
		const k = `${e.season}:${e.number}`;
		const set = watched;
		set.add(k);
		const code = episodeCode(e.season, e.number);
		const ok = await trySave(
			() =>
				edit({
					action: 'episodes-watched',
					tmdbId: title.id,
					episodes: [{ season: e.season, number: e.number }]
				}),
			`${code} watched`
		);
		if (!ok) set.delete(k);
		ticking = false;
	}

	// The poster cards' size: the one you tapped is already on the phone.
	const poster = $derived(tmdbImage(title.posterPath, 'w342'));
	// Shows you've started that haven't ended: in progress, caught up, or new since you caught up.
	const showState = $derived(
		title.type === 'show'
			? ((page.data.showStates as Record<number, LibraryState> | undefined)?.[title.id] ?? null)
			: null
	);
	// Suggestions with no artwork are rarely worth a tap.
	const recommendations = $derived(title.recommendations.filter((r) => r.posterPath));

	const facts = $derived(
		[
			title.year,
			title.certification,
			title.runtime ? formatRuntime(title.runtime, title.type) : null,
			title.showInfo
		].filter(Boolean)
	);

	function formatRuntime(minutes: number, type: 'movie' | 'show'): string {
		const h = Math.floor(minutes / 60);
		const m = minutes % 60;
		const text = h ? `${h}h ${m}m` : `${m}m`;
		return type === 'show' ? `${text} episodes` : text;
	}

	const score = 'flex h-16 w-24 shrink-0 flex-col justify-center rounded-pic bg-raised px-2.5';
</script>

<svelte:head>
	<title>{title.title}{title.year ? ` (${title.year})` : ''} · Watchdeck</title>
</svelte:head>

<Backdrop src={poster} />

<!-- Poster beside the text on phones too, so the actions show without scrolling (Phase 12). -->
<section class="mb-4 px-1">
	<div class="flex items-end gap-4 sm:gap-6">
		{#if poster}
			<img
				src={poster}
				alt="{title.title} poster"
				{@attach namePoster}
				class="aspect-[2/3] w-[38%] max-w-[150px] shrink-0 rounded-pic object-cover sm:max-w-48"
			/>
		{/if}
		<div class="min-w-0 flex-1">
			<h1 class="text-[26px] break-words sm:text-[34px]">{title.title}</h1>
			{#if title.tagline}
				<p class="mt-1 hidden italic sm:block">{title.tagline}</p>
			{/if}
			<!-- Full-strength text: soft grey is too faint straight on bright artwork. -->
			<p class="mt-2 text-[15px]">{facts.join(', ')}</p>
			{#if title.crew.length}
				<p class="mt-1.5 text-[15px]">
					{title.type === 'movie' ? 'Directed by' : 'Created by'}
					{#each title.crew as person, i (person.id)}
						{i > 0 ? (i === title.crew.length - 1 ? ' & ' : ', ') : ''}<a
							href={resolve('/person/[id]', { id: String(person.id) })}
							class="underline underline-offset-2"
						>
							{person.name}
						</a>
					{/each}
				</p>
			{/if}
			{#if library.ok && library.data.watched}
				<p class="mt-2.5">
					<span
						class="inline-block rounded-lg px-2 py-0.5 text-[13px] font-semibold {showState?.startsWith(
							'new'
						)
							? 'bg-play text-play-ink'
							: 'bg-raised'}"
					>
						{showState ? SHOW_STATE_LABEL[showState] : 'Watched'}
					</span>
				</p>
			{/if}
		</div>
	</div>
	<!-- Play straight under the title, before anything else (0.9.5): it's the app's main feature. -->
	{#if playTarget}
		<div class="mt-4">
			<PlayButton
				wide
				sticky
				target={playTarget.target}
				label={playTarget.label || undefined}
				unavailable={playTarget.unavailable}
				what={playTarget.target.type === 'episode'
					? `${title.title} ${episodeCode(playTarget.target.season, playTarget.target.episode)}`
					: title.title}
			/>
		</div>
	{/if}
	<TitleActions
		{title}
		{library}
		{plays}
		dropped={show?.ok ? show.data.dropped : null}
		ontrailer={title.trailerUrl ? () => (trailerOpen = true) : undefined}
		onwatched={title.type === 'show' ? () => (watchedOpen = true) : undefined}
	/>
</section>

<!-- Next up (0.7.0): only once you've started the show, so a new show's page isn't cluttered. -->
{#if nextUp?.started}
	<EpisodeCard heading="Next up" showId={title.id} showTitle={title.title} episode={nextUp.episode}>
		{#snippet actions()}
			<button
				type="button"
				onclick={() => nextUp && tickNext(nextUp.episode)}
				disabled={ticking}
				class="h-[46px] rounded-pic bg-raised px-4 text-[15px] font-medium text-ink ring-1 ring-line hover:bg-selected disabled:opacity-60"
			>
				Mark watched
			</button>
		{/snippet}
	</EpisodeCard>
{/if}

<Panel title="About">
	<p class="text-base leading-normal">{title.overview || 'No overview available.'}</p>
	{#if title.genres.length}
		<p class="mt-3 text-[15px] text-ink-soft">{title.genres.join(', ')}</p>
	{/if}

	<!-- Ratings: every source via MDBList; falls back to TMDB's own rating if MDBList is unavailable. -->
	{#if ratings.ok || title.rating}
		<div class="-mx-3.5 mt-4 flex [scrollbar-width:none] gap-2 overflow-x-auto px-3.5">
			{#if ratings.ok}
				{#if ratings.data.score !== null}
					<div class={score} title="MDBList score: a weighted blend of all sources">
						<p class="text-[13px] text-ink-soft">MDBList</p>
						<p class="text-xl leading-tight font-semibold">{ratings.data.score}</p>
					</div>
				{/if}
				{#each ratings.data.ratings as rating (rating.source)}
					{@const shown = describeRating(rating)}
					<div class={score}>
						<p class="truncate text-[13px] text-ink-soft">{shown.label}</p>
						<p class="leading-tight font-semibold">{shown.text}</p>
						{#if rating.votes}
							<p class="truncate text-xs text-ink-soft">{compactNumber(rating.votes)} votes</p>
						{/if}
					</div>
				{/each}
			{:else if title.rating}
				<div class={score} title="TMDB user rating">
					<p class="text-[13px] text-ink-soft">TMDB</p>
					<p class="leading-tight font-semibold">{title.rating.value.toFixed(1)}</p>
					<p class="truncate text-xs text-ink-soft">{compactNumber(title.rating.votes)} votes</p>
				</div>
			{/if}
		</div>
	{/if}
	{#if !ratings.ok}
		<p class="mt-2 text-sm text-ink-soft">Other ratings unavailable: {ratings.message}</p>
	{/if}

	<h3 class="mt-4 mb-2 text-base font-semibold">Where to watch (UK)</h3>
	{#if title.streaming.flatrate.length === 0}
		<p class="text-[15px] text-ink-soft">Not on any streaming service in the UK.</p>
	{:else}
		<div class="flex flex-wrap gap-2">
			{#each title.streaming.flatrate as provider (provider.id)}
				{@const logo = tmdbImage(provider.logoPath, 'w92')}
				{#if logo}
					<img
						src={logo}
						alt={provider.name}
						title={provider.name}
						class="h-10 w-10 rounded-[10px]"
					/>
				{:else}
					<span class="rounded-lg bg-raised px-2.5 py-1.5 text-sm">{provider.name}</span>
				{/if}
			{/each}
		</div>
		<p class="mt-2 text-[13px] text-ink-soft">Streaming data from JustWatch.</p>
	{/if}
</Panel>

{#if show?.ok && title.seasons.length}
	<Seasons
		showId={title.id}
		showTitle={title.title}
		seasons={title.seasons}
		progress={show.data}
		{watched}
	/>
{:else if show && !show.ok}
	<Panel title="Seasons">
		<p class="text-base" role="alert">Episodes unavailable: {show.message}</p>
	</Panel>
{/if}

{#if title.cast.length}
	<Panel title="Cast"><PeopleRow people={title.cast} /></Panel>
{/if}

{#if recommendations.length}
	<Panel title="You might also like">
		<div class="-mx-3.5 flex [scrollbar-width:none] gap-3 overflow-x-auto px-3.5">
			{#each recommendations as rec (rec.id)}
				<div class="w-[116px] shrink-0 sm:w-36"><PosterCard {...rec} /></div>
			{/each}
		</div>
	</Panel>
{/if}

{#if trailerOpen && title.trailerUrl}
	<TrailerPlayer url={title.trailerUrl} title={title.title} onclose={() => (trailerOpen = false)} />
{/if}

{#if watchedOpen}
	<WatchedSheet
		{title}
		episodes={show?.ok ? title.seasons.flatMap((s) => show.data.episodes[s.number] ?? []) : null}
		watched={show?.ok && !show.data.progressError ? watched : null}
		onclose={() => (watchedOpen = false)}
	/>
{/if}

<!-- Room for the phone's sticky Play bar (0.9.5), so it never covers the last lines. -->
{#if playTarget && !playTarget.unavailable}<div
		class="h-14 sm:hidden"
		aria-hidden="true"
	></div>{/if}
