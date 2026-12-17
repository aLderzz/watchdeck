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
	<p class="rounded-md border border-red-900 bg-red-950/40 p-4 text-sm">{data.history.message}</p>
{:else if days.length === 0}
	<p class="py-12 text-center text-zinc-400">Nothing watched yet.</p>
{:else}
	<div class="space-y-8">
		{#each days as day (day.label)}
			<section>
				<h2 class="mb-2 text-sm font-semibold text-zinc-400 uppercase">{day.label}</h2>
				<ul class="divide-y divide-zinc-800 rounded-lg bg-zinc-900 ring-1 ring-zinc-800">
					{#each day.entries as entry (`${entry.type}-${entry.tmdbId}-${entry.watchedAt}`)}
						{@const poster = tmdbImage(entry.posterPath, 'w92')}
						<li>
							<a href={href(entry)} class="flex items-center gap-3 px-3 py-2 hover:bg-zinc-800/60">
								<div class="h-12 w-8 shrink-0 overflow-hidden rounded bg-zinc-800">
									{#if poster}<img
											src={poster}
											alt=""
											loading="lazy"
											class="h-full w-full object-cover"
										/>{:else}<span
											class="flex h-full items-center justify-center text-xs text-zinc-500"
										>
											{entry.type === 'movie' ? '🎬' : '📺'}
										</span>{/if}
								</div>
								<div class="min-w-0 flex-1">
									<p class="truncate text-sm font-medium">{entry.title}</p>
									<p class="truncate text-xs text-zinc-400">{entry.detail ?? 'Film'}</p>
								</div>
								<span class="text-xs text-zinc-500">{time(entry.watchedAt)}</span>
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{/each}
	</div>
{/if}
