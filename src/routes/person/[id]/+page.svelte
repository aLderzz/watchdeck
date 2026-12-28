<script lang="ts">
	import Shelf from '#lib/components/discover/Shelf.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import PosterCard from '#lib/components/PosterCard.svelte';
	import PosterGrid from '#lib/components/PosterGrid.svelte';
	import { friendlyDate, type LibraryItem } from '#lib/library.ts';
	import type { Department, PersonCredit } from '#lib/server/tmdb.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const person = $derived(data.person);
	const photo = $derived(tmdbImage(person.profilePath, 'h632'));
	const watched = $derived(new Set(data.watched));
	const k = (c: { type: string; id: number }) => `${c.type}-${c.id}`;

	const today = new Date().toISOString().slice(0, 10);
	const isReleased = (c: PersonCredit) => !!c.date && c.date <= today;
	/** Enough votes for a rating to mean something. */
	const wellRated = (c: PersonCredit) => c.votes >= (c.type === 'movie' ? 100 : 50);

	function toItem(c: PersonCredit, note?: string): LibraryItem {
		return {
			type: c.type,
			tmdbId: c.id,
			title: c.title,
			year: c.year,
			posterPath: c.posterPath,
			score: null,
			releaseDate: c.date,
			addedAt: null,
			comingUp: null,
			note: note ?? c.roles[0]
		};
	}

	// --- Header facts ---------------------------------------------------------

	function age(from: string, to?: string | null): number {
		const a = new Date(from);
		const b = to ? new Date(to) : new Date();
		let years = b.getFullYear() - a.getFullYear();
		if (b < new Date(b.getFullYear(), a.getMonth(), a.getDate())) years--;
		return years;
	}

	const facts = $derived(
		[
			person.knownFor,
			person.birthday &&
				(person.deathday
					? `${person.birthday.slice(0, 4)}–${person.deathday.slice(0, 4)} (aged ${age(person.birthday, person.deathday)})`
					: `Born ${friendlyDate(person.birthday)} (age ${age(person.birthday)})`),
			person.placeOfBirth
		].filter(Boolean)
	);

	let bioOpen = $state(false);

	// --- Your stats -------------------------------------------------------------

	const released = $derived(person.credits.filter(isReleased));
	const seen = $derived(released.filter((c) => watched.has(k(c))).length);
	const percent = $derived(released.length ? Math.round((seen / released.length) * 100) : 0);

	// --- Shelves ----------------------------------------------------------------

	/** Their best-known work in what they're known for (TMDB: most votes). */
	const knownFor = $derived.by(() => {
		const dept = (['Acting', 'Directing', 'Writing'] as const).find((d) =>
			person.knownFor?.startsWith(d.slice(0, 5))
		);
		return person.credits
			.filter((c) => !dept || c.departments.includes(dept))
			.sort((a, b) => b.votes - a.votes)
			.slice(0, 12)
			.map((c) => toItem(c));
	});

	const bestUnseen = $derived(
		released
			.filter((c) => !watched.has(k(c)) && wellRated(c))
			.sort((a, b) => b.vote - a.vote)
			.slice(0, 15)
			.map((c) => toItem(c, `★ ${c.vote.toFixed(1)} · ${c.roles[0] ?? ''}`.replace(/ · $/, '')))
	);

	// --- Filmography ------------------------------------------------------------

	let kind = $state<'all' | 'movie' | 'show'>('all');
	let department = $state<'all' | Department>('all');
	let sort = $state<'newest' | 'rating' | 'popular'>('newest');
	let hideWatched = $state(false);

	const departments = $derived(
		(['Acting', 'Directing', 'Writing'] as const).filter((d) =>
			person.credits.some((c) => c.departments.includes(d))
		)
	);

	const filmography = $derived.by(() => {
		const list = person.credits.filter(
			(c) =>
				(kind === 'all' || c.type === kind) &&
				(department === 'all' || c.departments.includes(department)) &&
				!(hideWatched && watched.has(k(c))) &&
				// Titles with no artwork are mostly obscure or unmade; keep them only if you've seen them.
				(c.posterPath !== null || watched.has(k(c)))
		);
		const byDate = (a: PersonCredit, b: PersonCredit) =>
			// Newest first; undated (in development) titles last.
			(b.date ?? '').localeCompare(a.date ?? '');
		if (sort === 'newest') return list.sort(byDate);
		if (sort === 'popular') return list.sort((a, b) => b.popularity - a.popularity);
		return list.sort(
			(a, b) => Number(wellRated(b)) - Number(wellRated(a)) || b.vote - a.vote || byDate(a, b)
		);
	});

	const tabClass = (active: boolean) =>
		`rounded px-3 py-1 ${active ? 'bg-night text-white' : 'text-ink-soft hover:text-ink'}`;
</script>

<svelte:head>
	<title>{person.name} · Watchdeck</title>
</svelte:head>

<section class="mb-8 flex flex-col gap-6 sm:flex-row">
	<div class="w-36 shrink-0 sm:w-48">
		<div class="aspect-[2/3] overflow-hidden rounded-md bg-raised ring-1 ring-line">
			{#if photo}<img src={photo} alt={person.name} class="h-full w-full object-cover" />{/if}
		</div>
	</div>
	<div class="min-w-0 flex-1">
		<h1 class="text-3xl font-bold sm:text-4xl">{person.name}</h1>
		<p class="mt-2 flex flex-wrap gap-x-3 text-sm text-ink">
			{#each facts as fact, i (i)}<span>{fact}</span>{/each}
		</p>

		{#if released.length && !data.marksError}
			<div class="mt-4 max-w-sm">
				<p class="text-sm">
					You've seen <strong>{seen}</strong> of {released.length} · {percent}%
				</p>
				<div class="mt-1 h-2 overflow-hidden rounded-full bg-raised">
					<div class="h-full bg-teal" style="width: {percent}%"></div>
				</div>
			</div>
		{/if}

		{#if person.biography}
			<p
				class="mt-4 max-w-3xl text-sm leading-relaxed whitespace-pre-line text-ink {bioOpen
					? ''
					: 'line-clamp-4'}"
			>
				{person.biography}
			</p>
			<button
				type="button"
				onclick={() => (bioOpen = !bioOpen)}
				class="mt-1 text-sm text-ink-soft hover:text-ink"
			>
				{bioOpen ? 'Show less' : 'Read more'}
			</button>
		{/if}
	</div>
</section>

{#if data.marksError}
	<p class="mb-6 text-xs text-ink-soft">Watched marks unavailable: {data.marksError}</p>
{/if}

<Shelf title="Known for" items={knownFor} {watched} />
<Shelf
	title="Best you haven't seen"
	subtitle="Their highest-rated work you haven't watched"
	items={bestUnseen}
	{watched}
/>

<section>
	<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
		<h2 class="text-[27px] font-semibold">
			Filmography <span class="text-sm font-normal text-ink-soft">({filmography.length})</span>
		</h2>
		<Chip pressed={hideWatched} onclick={() => (hideWatched = !hideWatched)}>Hide watched</Chip>
	</div>

	<div class="mb-5 flex flex-wrap gap-3 text-sm">
		<div class="flex gap-1 rounded-md bg-panel p-1">
			{#each [['all', 'All'], ['movie', 'Films'], ['show', 'Shows']] as const as [value, label] (value)}
				<button type="button" class={tabClass(kind === value)} onclick={() => (kind = value)}>
					{label}
				</button>
			{/each}
		</div>
		{#if departments.length > 1}
			<div class="flex gap-1 rounded-md bg-panel p-1">
				<button
					type="button"
					class={tabClass(department === 'all')}
					onclick={() => (department = 'all')}
				>
					Any role
				</button>
				{#each departments as d (d)}
					<button type="button" class={tabClass(department === d)} onclick={() => (department = d)}>
						{d}
					</button>
				{/each}
			</div>
		{/if}
		<select
			bind:value={sort}
			class="rounded-md bg-panel px-3 py-1.5 text-ink ring-1 ring-line"
			aria-label="Sort"
		>
			<option value="newest">Newest first</option>
			<option value="rating">Highest rated</option>
			<option value="popular">Most popular</option>
		</select>
	</div>

	{#if filmography.length === 0}
		<p class="py-8 text-center text-ink-soft">Nothing to show with these filters.</p>
	{:else}
		<PosterGrid>
			{#each filmography as c (k(c))}
				<div>
					<PosterCard
						type={c.type}
						id={c.id}
						title={c.title}
						year={c.year}
						posterPath={c.posterPath}
						comingUp={c.date && c.date > today
							? { date: c.date, label: c.type === 'movie' ? 'Film release' : 'Series premiere' }
							: null}
						watched={watched.has(k(c))}
					/>
					<p class="truncate text-xs text-ink-soft" title={c.roles.join(', ')}>
						{c.roles.join(', ') || (c.date ? '' : 'In development')}
					</p>
				</div>
			{/each}
		</PosterGrid>
	{/if}
</section>
