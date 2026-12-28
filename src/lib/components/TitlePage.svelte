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
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import PosterCard from './PosterCard.svelte';
	import PosterGrid from './PosterGrid.svelte';
	import { episodeCode, type PlayTarget } from '#lib/kodi.ts';
	import PlayButton from './PlayButton.svelte';
	import Seasons from './Seasons.svelte';
	import TitleActions from './TitleActions.svelte';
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

	const backdrop = $derived(tmdbImage(title.backdropPath, 'w1280'));
	const poster = $derived(tmdbImage(title.posterPath, 'w500'));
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

	/** Colour for a 0–100 score. */
	function scoreColour(score: number): string {
		if (score >= 75) return 'bg-teal';
		if (score >= 55) return 'bg-page';
		return 'bg-pink';
	}
</script>

<svelte:head>
	<title>{title.title}{title.year ? ` (${title.year})` : ''} · Watchdeck</title>
</svelte:head>

<!-- Backdrop header: full-bleed image fading into navy, with white text on it. -->
<section class="relative -mx-4 mb-8 overflow-hidden bg-night text-white sm:-mt-8">
	{#if backdrop}
		<img src={backdrop} alt="" class="absolute inset-0 h-full w-full object-cover opacity-40" />
	{/if}
	<div class="absolute inset-0 bg-gradient-to-t from-night via-night/70 to-night/30"></div>

	<div class="relative px-4 pt-6 pb-6 sm:pt-16">
		<!-- Poster beside the text on phones too, so the actions show without scrolling (Phase 12). -->
		<div class="flex items-end gap-4 sm:gap-6">
			{#if poster}
				<img
					src={poster}
					alt="{title.title} poster"
					class="w-28 shrink-0 rounded-md shadow-2xl ring-1 ring-line sm:w-48"
				/>
			{/if}
			<div class="min-w-0">
				<h1 class="text-4xl font-bold sm:text-4xl">{title.title}</h1>
				{#if title.tagline}
					<p class="mt-1 hidden italic sm:block">{title.tagline}</p>
				{/if}
				<p class="mt-3 flex flex-wrap gap-x-3 text-[15px]">
					{#each facts as fact, i (i)}
						<span>{fact}</span>
					{/each}
				</p>
				{#if title.crew.length}
					<p class="mt-2 text-[15px]">
						{title.type === 'movie' ? 'Directed by' : 'Created by'}
						{#each title.crew as person, i (person.id)}
							{i > 0 ? (i === title.crew.length - 1 ? ' & ' : ', ') : ''}<a
								href={resolve('/person/[id]', { id: String(person.id) })}
								class="font-medium underline underline-offset-2"
							>
								{person.name}
							</a>
						{/each}
					</p>
				{/if}
				{#if library.ok && library.data.watched}
					<p class="mt-3 flex gap-2">
						{#if showState}
							<span
								class="rounded px-2 py-0.5 text-xs font-medium {showState === 'progress'
									? 'bg-raised text-ink'
									: showState === 'caught-up'
										? 'bg-night ring-1 ring-white'
										: 'bg-teal text-ink'}"
							>
								{SHOW_STATE_LABEL[showState]}
							</span>
						{:else}
							<span class="rounded bg-teal px-2 py-0.5 text-xs font-medium text-ink">
								✓ Watched
							</span>
						{/if}
					</p>
				{/if}
			</div>
		</div>
		<div class="sm:pl-54">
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
			/>
			{#if title.genres.length}
				<p class="mt-4 flex flex-wrap gap-2">
					{#each title.genres as genre (genre)}
						<span class="rounded-full bg-night-track px-2.5 py-0.5 text-xs">{genre}</span>
					{/each}
				</p>
			{/if}
		</div>
	</div>
</section>

<!-- Next up (0.7.0): only once you've started the show, so a new show's page isn't cluttered. -->
{#if nextUp?.started}
	<div class="mb-8">
		<EpisodeCard
			heading="Next up"
			showId={title.id}
			showTitle={title.title}
			episode={nextUp.episode}
		>
			{#snippet actions()}
				<button
					type="button"
					onclick={() => nextUp && tickNext(nextUp.episode)}
					disabled={ticking}
					class="rounded-md bg-teal px-3 py-1.5 text-sm font-medium ring-1 ring-ink hover:bg-teal/80 disabled:opacity-60"
				>
					✓ Mark watched
				</button>
			{/snippet}
		</EpisodeCard>
	</div>
{/if}

<!-- Ratings: every source via MDBList; falls back to TMDB's own rating if MDBList is unavailable. -->
<section class="mb-8">
	<div class="-mx-4 flex [scrollbar-width:none] items-stretch gap-2 overflow-x-auto px-4 pb-1">
		{#if ratings.ok}
			{#if ratings.data.score !== null}
				<div
					class="flex h-16 w-24 shrink-0 flex-col items-center justify-center rounded-md {scoreColour(
						ratings.data.score
					)}"
					title="MDBList score: a weighted blend of all sources"
				>
					<span class="text-2xl leading-none font-bold">{ratings.data.score}</span>
					<span class="text-xs tracking-wide uppercase">MDBList</span>
				</div>
			{/if}
			{#each ratings.data.ratings as rating (rating.source)}
				{@const shown = describeRating(rating)}
				<div
					class="flex h-16 w-24 shrink-0 flex-col justify-center rounded-md bg-panel px-2.5 ring-1 ring-line"
				>
					<p class="truncate text-xs text-ink-soft">{shown.label}</p>
					<p class="font-semibold">{shown.text}</p>
					{#if rating.votes}
						<p class="text-xs text-ink-soft">{compactNumber(rating.votes)} votes</p>
					{/if}
				</div>
			{/each}
		{:else if title.rating}
			<div
				class="flex items-center gap-3 rounded-md px-4 py-2 {scoreColour(title.rating.value * 10)}"
				title="TMDB user rating"
			>
				<span class="text-2xl leading-none font-bold">{title.rating.value.toFixed(1)}</span>
				<span class="text-xs leading-tight">
					TMDB<br />{compactNumber(title.rating.votes)} votes
				</span>
			</div>
		{/if}
	</div>
	{#if !ratings.ok}
		<p class="mt-2 text-xs text-ink-soft">Other ratings unavailable: {ratings.message}</p>
	{/if}
</section>

<div class="grid gap-8 lg:grid-cols-[2fr_1fr]">
	<section>
		<h2 class="mb-2 text-[27px] font-semibold">Overview</h2>
		<p class="leading-relaxed text-ink">{title.overview || 'No overview available.'}</p>
	</section>

	<section>
		<h2 class="mb-2 text-[27px] font-semibold">Where to watch (UK)</h2>
		{#if title.streaming.flatrate.length === 0}
			<p class="text-sm text-ink-soft">Not on any streaming service in the UK.</p>
		{:else}
			<div class="flex flex-wrap gap-2">
				{#each title.streaming.flatrate as provider (provider.id)}
					{@const logo = tmdbImage(provider.logoPath, 'w92')}
					{#if logo}
						<img
							src={logo}
							alt={provider.name}
							title={provider.name}
							class="h-10 w-10 rounded-md"
						/>
					{:else}
						<span class="rounded bg-raised px-2 py-1 text-xs">{provider.name}</span>
					{/if}
				{/each}
			</div>
			<p class="mt-3 text-xs text-ink-soft">Streaming data from JustWatch.</p>
		{/if}
	</section>
</div>

{#if show?.ok && title.seasons.length}
	<Seasons
		showId={title.id}
		showTitle={title.title}
		seasons={title.seasons}
		progress={show.data}
		{watched}
	/>
{:else if show && !show.ok}
	<p class="mt-10 text-sm text-ink-soft">Episodes unavailable: {show.message}</p>
{/if}

{#if title.cast.length}
	<section class="mt-10">
		<h2 class="mb-3 text-[27px] font-semibold">Cast</h2>
		<div class="flex gap-4 overflow-x-auto pb-2">
			{#each title.cast as person (person.id)}
				{@const photo = tmdbImage(person.profilePath, 'w185')}
				<a href={resolve('/person/[id]', { id: String(person.id) })} class="group w-24 shrink-0">
					<div
						class="aspect-[2/3] overflow-hidden rounded-md bg-raised ring-1 ring-line transition group-hover:ring-ink"
					>
						{#if photo}
							<img src={photo} alt="" loading="lazy" class="h-full w-full object-cover" />
						{/if}
					</div>
					<p class="mt-1 truncate text-xs font-medium group-hover:text-ink">{person.name}</p>
					<p class="truncate text-xs text-ink-soft">{person.character}</p>
				</a>
			{/each}
		</div>
	</section>
{/if}

{#if recommendations.length}
	<section class="mt-10">
		<h2 class="mb-3 text-[27px] font-semibold">You might also like</h2>
		<PosterGrid>
			{#each recommendations as rec (rec.id)}
				<PosterCard {...rec} />
			{/each}
		</PosterGrid>
	</section>
{/if}

{#if trailerOpen && title.trailerUrl}
	<TrailerPlayer url={title.trailerUrl} title={title.title} onclose={() => (trailerOpen = false)} />
{/if}

<!-- Room for the phone's sticky Play bar (0.9.5), so it never covers the last lines. -->
{#if playTarget && !playTarget.unavailable}<div
		class="h-14 sm:hidden"
		aria-hidden="true"
	></div>{/if}
