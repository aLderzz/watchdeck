<script lang="ts">
	import { resolve } from '$app/paths';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { friendlyDate, type HistoryEntry } from '#lib/library.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	/** Group entries by local day, keeping newest-first order. */
	const days = $derived.by(() => {
		const groups: { label: string; entries: HistoryEntry[] }[] = [];
		for (const entry of data.history.ok ? data.history.data : []) {
			const label = friendlyDate(entry.watchedAt);
			const last = groups.at(-1);
			if (last?.label === label) last.entries.push(entry);
			else groups.push({ label, entries: [entry] });
		}
		return groups;
	});

	const time = (iso: string) =>
		new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

	const href = (e: HistoryEntry) =>
		e.type === 'movie'
			? resolve('/movie/[id]', { id: String(e.tmdbId) })
			: resolve('/show/[id]', { id: String(e.tmdbId) });
</script>

<svelte:head>
	<title>History · Watchdeck</title>
</svelte:head>

<PageHeader title="History" subtitle="Your 100 most recent films and episodes." />

{#if !data.history.ok}
	<p class="glass p-4 text-sm">{data.history.message}</p>
{:else if days.length === 0}
	<p class="py-12 text-center text-ink-soft">Nothing watched yet.</p>
{:else}
	<div class="space-y-3">
		{#each days as day (day.label)}
			<section class="glass px-3.5 pt-4 pb-1">
				<h2 class="mb-2 text-xl">{day.label}</h2>
				<ul class="divide-y divide-line">
					<!-- By position too: a season marked watched at once shares one time, and a repeated key stops the page. -->
					{#each day.entries as entry, i (`${entry.type}-${entry.tmdbId}-${entry.watchedAt}-${i}`)}
						{@const poster = tmdbImage(entry.posterPath, 'w92')}
						<li>
							<a href={href(entry)} class="flex items-center gap-3 py-2">
								<div class="h-12 w-8 shrink-0 overflow-hidden rounded-md bg-raised">
									{#if poster}<img
											src={poster}
											alt=""
											loading="lazy"
											class="h-full w-full object-cover"
										/>{/if}
								</div>
								<div class="min-w-0 flex-1">
									<p class="truncate text-sm font-medium">{entry.title}</p>
									<p class="truncate text-xs text-ink-soft">{entry.detail ?? 'Film'}</p>
								</div>
								<span class="text-xs text-ink-soft">{time(entry.watchedAt)}</span>
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{/each}
	</div>
{/if}
