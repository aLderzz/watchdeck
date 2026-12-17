<script lang="ts">
	import { resolve } from '$app/paths';
	import PosterCard from '#lib/components/PosterCard.svelte';
	import PosterGrid from '#lib/components/PosterGrid.svelte';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const watchlist = $derived(new Set(data.marks?.watchlist ?? []));
	const watched = $derived(new Set(data.marks?.watched ?? []));

	const tabs = [
		{ kind: 'all', label: 'All' },
		{ kind: 'movie', label: 'Movies' },
		{ kind: 'show', label: 'Shows' }
	] as const;

	function tabHref(kind: string): string {
		const params = new URLSearchParams({ q: data.query, type: kind });
		return `${resolve('/search')}?${params}`;
	}
</script>

<svelte:head>
	<title>{data.query ? `${data.query} · Search` : 'Search'} · Watchdeck</title>
</svelte:head>

<!-- Phones have no search box in the header; it lives here instead. -->
<form action={resolve('/search')} method="GET" class="mb-6 sm:hidden">
	<!-- svelte-ignore a11y_autofocus -->
	<input
		type="search"
		name="q"
		value={data.query}
		placeholder="Search films, TV and people…"
		aria-label="Search films, TV and people"
		autofocus={!data.query}
		class="w-full rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-base placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
	/>
</form>

{#if !data.query}
	<p class="py-16 text-center text-zinc-400">
		<span class="hidden sm:inline">Search for a film, show or person using the box above.</span>
		<span class="sm:hidden">Search for a film, show or person.</span>
	</p>
{:else}
	<div class="mb-6 flex flex-wrap items-center justify-between gap-4">
		<h1 class="text-2xl font-semibold">Results for “{data.query}”</h1>
		<nav class="flex gap-1 rounded-md bg-zinc-900 p-1 text-sm">
			{#each tabs as tab (tab.kind)}
				<!-- eslint-disable svelte/no-navigation-without-resolve -- path is resolve()d in tabHref; only the query string is added -->
				<a
					href={tabHref(tab.kind)}
					class="rounded px-3 py-1 {data.kind === tab.kind
						? 'bg-zinc-700 text-white'
						: 'text-zinc-400 hover:text-white'}"
				>
					{tab.label}
				</a>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			{/each}
		</nav>
	</div>

	{#if data.results && !data.results.ok}
		<p class="rounded-md border border-red-900 bg-red-950/40 p-4 text-sm">
			{data.results.message}
		</p>
	{:else if data.results && data.results.data.hits.length === 0 && data.results.data.people.length === 0}
		<p class="py-12 text-center text-zinc-400">No matches found.</p>
	{:else if data.results}
		{#if data.results.data.people.length}
			<section class="mb-8">
				<h2 class="mb-3 text-sm font-semibold text-zinc-400 uppercase">People</h2>
				<div class="-mx-4 flex [scrollbar-width:none] gap-3 overflow-x-auto px-4 pb-2">
					{#each data.results.data.people as person (person.id)}
						{@const photo = tmdbImage(person.profilePath, 'w185')}
						<a
							href={resolve('/person/[id]', { id: String(person.id) })}
							class="flex w-64 shrink-0 items-center gap-3 rounded-lg bg-zinc-900 p-2 ring-1 ring-zinc-800 transition hover:ring-red-500"
						>
							<div class="h-16 w-12 shrink-0 overflow-hidden rounded bg-zinc-800">
								{#if photo}
									<img src={photo} alt="" loading="lazy" class="h-full w-full object-cover" />
								{/if}
							</div>
							<div class="min-w-0">
								<p class="truncate font-medium">{person.name}</p>
								<p class="truncate text-xs text-zinc-400">
									{[person.knownFor, ...person.knownForTitles.slice(0, 2)]
										.filter(Boolean)
										.join(' · ')}
								</p>
							</div>
						</a>
					{/each}
				</div>
			</section>
		{/if}
		<PosterGrid>
			{#each data.results.data.hits as hit (`${hit.type}-${hit.id}`)}
				<PosterCard
					{...hit}
					watched={watched.has(`${hit.type}-${hit.id}`)}
					onWatchlist={watchlist.has(`${hit.type}-${hit.id}`)}
				/>
			{/each}
		</PosterGrid>
	{/if}
{/if}
