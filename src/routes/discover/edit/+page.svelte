<script lang="ts">
	import { resolve } from '$app/paths';
	import Chip from '#lib/components/Chip.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import type { LikedList } from '#lib/library.ts';
	import {
		defaultTitle,
		isChart,
		LIMITS,
		MAX_SHELVES,
		MAX_TITLE,
		newShelf,
		sameSource,
		SERVICES,
		sourceLabel,
		type Layout,
		type ShelfConfig,
		type ShelfSource
	} from '#lib/shelves.ts';
	import { showToast } from '#lib/toast.svelte.ts';
	import type { PageProps } from './$types';

	/**
	 * Edit shelves (customisable Discover, 0.6.0): add, remove, rename and
	 * reorder the shelves on Discover. Every change saves straight away, to
	 * the box, so the layout follows your account to any phone.
	 */
	let { data }: PageProps = $props();

	// A copy to edit; the page's data is only the starting point.
	// svelte-ignore state_referenced_locally
	let shelves = $state<ShelfConfig[]>(structuredClone(data.layout.shelves));
	// svelte-ignore state_referenced_locally
	let custom = $state(data.layout.custom);

	/** The shelf whose options are open. */
	let open = $state<string | null>(null);
	let adding = $state(false);
	let addTab = $state<'built-in' | 'lists'>('built-in');
	let status = $state<'saved' | 'saving' | 'idle'>('idle');
	let confirmReset = $state(false);

	// ---------------------------------------------------------------------------
	// Saving: wait for a pause in typing, then send the whole layout.
	// ---------------------------------------------------------------------------

	let timer: ReturnType<typeof setTimeout> | undefined;

	async function send(body: unknown): Promise<Layout & { custom: boolean }> {
		const res = await fetch('/api/discover/layout', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
		const answer = (await res.json().catch(() => ({}))) as {
			layout?: Layout & { custom: boolean };
			message?: string;
		};
		if (!res.ok || !answer.layout) throw new Error(answer.message ?? `Error ${res.status}`);
		return answer.layout;
	}

	function save(delay = 0) {
		status = 'saving';
		clearTimeout(timer);
		timer = setTimeout(() => void flush(), delay);
	}

	/** Saves run one after another, each sending the layout as it is then, so the last one wins. */
	let queue: Promise<void> = Promise.resolve();

	function flush() {
		queue = queue.then(async () => {
			try {
				await send({ shelves: $state.snapshot(shelves) });
				custom = true;
				status = 'saved';
			} catch (err) {
				status = 'idle';
				showToast(`Couldn't save: ${err instanceof Error ? err.message : String(err)}`, true);
			}
		});
		return queue;
	}

	async function reset() {
		if (!confirmReset) {
			confirmReset = true;
			setTimeout(() => (confirmReset = false), 4000);
			return;
		}
		confirmReset = false;
		clearTimeout(timer);
		try {
			const layout = await send({ reset: true });
			shelves = layout.shelves;
			custom = false;
			open = null;
			status = 'saved';
		} catch (err) {
			showToast(`Couldn't reset: ${err instanceof Error ? err.message : String(err)}`, true);
		}
	}

	// ---------------------------------------------------------------------------
	// Changes
	// ---------------------------------------------------------------------------

	function move(index: number, by: -1 | 1) {
		const to = index + by;
		if (to < 0 || to >= shelves.length) return;
		[shelves[index], shelves[to]] = [shelves[to], shelves[index]];
		save();
	}

	function remove(id: string) {
		shelves = shelves.filter((s) => s.id !== id);
		open = null;
		save();
	}

	function change<K extends keyof ShelfConfig>(shelf: ShelfConfig, key: K, value: ShelfConfig[K]) {
		shelf[key] = value;
		save(key === 'title' ? 600 : 0);
	}

	// Plain random ids: crypto.randomUUID() needs HTTPS, and the LAN is plain HTTP.
	const newId = () => Math.random().toString(36).slice(2, 10);

	function add(source: ShelfSource) {
		if (shelves.length >= MAX_SHELVES) return;
		const shelf = newShelf(source, newId());
		shelves.push(shelf);
		adding = false;
		open = shelf.id;
		save();
	}

	const added = (source: ShelfSource) => shelves.some((s) => sameSource(s.source, source));
	const full = $derived(shelves.length >= MAX_SHELVES);

	const builtIns: ShelfSource[] = [
		{ kind: 'top-picks' },
		{ kind: 'services' },
		...SERVICES.map((s) => ({ kind: 'service' as const, service: s.code })),
		{ kind: 'trending' },
		{ kind: 'most-watched' },
		{ kind: 'anticipated' }
	];

	const listSource = (l: LikedList): ShelfSource => ({
		kind: 'list',
		id: l.id,
		name: l.name,
		owner: l.owner
	});

	const smallButton =
		'flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-zinc-300 ring-1 ring-zinc-700 hover:text-white disabled:opacity-30';
	const label = 'mb-1.5 text-xs font-semibold tracking-wide text-zinc-400 uppercase';
</script>

<svelte:head>
	<title>Edit shelves · Discover · Watchdeck</title>
</svelte:head>

<a href={resolve('/discover')} class="mb-3 inline-block text-sm text-zinc-400 hover:text-white">
	‹ Discover
</a>

<PageHeader
	title="Edit shelves"
	subtitle="Choose what's on Discover, and in what order. Changes save to this box, for every phone you use."
	keepSubtitle
/>

<p class="mb-3 h-4 text-xs text-zinc-400" aria-live="polite">
	{status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : ''}
</p>

<ol class="mb-6 max-w-lg space-y-2">
	{#each shelves as shelf, i (shelf.id)}
		<li class="rounded-lg bg-zinc-900 ring-1 ring-zinc-800">
			<div class="flex items-center gap-2 p-2 pl-3">
				<button
					type="button"
					class="min-w-0 flex-1 text-left"
					aria-expanded={open === shelf.id}
					onclick={() => (open = open === shelf.id ? null : shelf.id)}
				>
					<span class="block truncate font-medium">
						{shelf.title ?? defaultTitle(shelf.source)}
					</span>
					<span class="block truncate text-xs text-zinc-400">{sourceLabel(shelf.source)}</span>
				</button>
				<button
					type="button"
					class={smallButton}
					disabled={i === 0}
					onclick={() => move(i, -1)}
					aria-label="Move up"
				>
					<svg
						viewBox="0 0 24 24"
						class="h-5 w-5"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
					>
						<path d="M6 15l6-6 6 6" stroke-linecap="round" stroke-linejoin="round" />
					</svg>
				</button>
				<button
					type="button"
					class={smallButton}
					disabled={i === shelves.length - 1}
					onclick={() => move(i, 1)}
					aria-label="Move down"
				>
					<svg
						viewBox="0 0 24 24"
						class="h-5 w-5"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
					>
						<path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round" />
					</svg>
				</button>
			</div>

			{#if open === shelf.id}
				<div class="space-y-4 border-t border-zinc-800 p-3">
					<label class="block">
						<span class={label}>Name</span>
						<input
							type="text"
							value={shelf.title ?? ''}
							maxlength={MAX_TITLE}
							placeholder={defaultTitle(shelf.source)}
							oninput={(e) => change(shelf, 'title', e.currentTarget.value || null)}
							class="mt-1.5 w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm focus:border-red-500 focus:outline-none"
						/>
					</label>

					<div>
						<p class={label}>Show</p>
						<div class="flex flex-wrap gap-2">
							{#each [['both', isChart(shelf.source) ? 'Films or shows (switch)' : 'Films and shows'], ['movie', 'Films'], ['show', 'Shows']] as const as [media, text] (media)}
								<Chip pressed={shelf.media === media} onclick={() => change(shelf, 'media', media)}>
									{text}
								</Chip>
							{/each}
						</div>
					</div>

					<div>
						<p class={label}>Hide</p>
						<div class="flex flex-wrap gap-2">
							<Chip
								pressed={shelf.hideWatched}
								onclick={() => change(shelf, 'hideWatched', !shelf.hideWatched)}
							>
								Watched
							</Chip>
							<Chip
								pressed={shelf.hideWatchlisted}
								onclick={() => change(shelf, 'hideWatchlisted', !shelf.hideWatchlisted)}
							>
								On your watchlist
							</Chip>
						</div>
					</div>

					<div>
						<p class={label}>Show up to</p>
						<div class="flex flex-wrap gap-2">
							{#each LIMITS as limit (limit)}
								<Chip pressed={shelf.limit === limit} onclick={() => change(shelf, 'limit', limit)}>
									{limit}
								</Chip>
							{/each}
						</div>
					</div>

					<button
						type="button"
						onclick={() => remove(shelf.id)}
						class="rounded-md px-3 py-1.5 text-sm text-red-400 ring-1 ring-red-900 hover:bg-red-950/40"
					>
						Remove shelf
					</button>
				</div>
			{/if}
		</li>
	{:else}
		<li class="text-sm text-zinc-400">No shelves. Discover will show only the banner.</li>
	{/each}
</ol>

<div class="max-w-lg">
	{#if full}
		<p class="mb-4 text-sm text-zinc-400">
			Discover has the most shelves it can hold ({MAX_SHELVES}). Remove one to add another.
		</p>
	{:else if !adding}
		<button
			type="button"
			onclick={() => (adding = true)}
			class="mb-6 rounded-md bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-900 hover:bg-white"
		>
			Add a shelf
		</button>
	{:else}
		<section class="mb-6 rounded-lg bg-zinc-900 p-3 ring-1 ring-zinc-800">
			<div class="mb-3 flex items-center justify-between gap-2">
				<div class="flex gap-2">
					<Chip pressed={addTab === 'built-in'} onclick={() => (addTab = 'built-in')}>
						Built-in
					</Chip>
					<Chip pressed={addTab === 'lists'} onclick={() => (addTab = 'lists')}>Your lists</Chip>
				</div>
				<button
					type="button"
					onclick={() => (adding = false)}
					class="text-sm text-zinc-400 hover:text-white"
				>
					Cancel
				</button>
			</div>

			{#if addTab === 'built-in'}
				<ul class="divide-y divide-zinc-800">
					{#each builtIns as source (JSON.stringify(source))}
						{@render option(source, defaultTitle(source), sourceLabel(source))}
					{/each}
				</ul>
			{:else}
				{@render listGroup('Your lists', data.ownLists, "You haven't made any lists yet.")}
				{@render listGroup('Lists you like', data.likedLists, "You haven't liked any lists yet.")}
			{/if}
		</section>
	{/if}

	<div class="mb-8 border-t border-zinc-800 pt-4">
		<button
			type="button"
			onclick={reset}
			disabled={!custom}
			class="rounded-md px-3 py-1.5 text-sm ring-1 ring-zinc-700 hover:bg-zinc-800 disabled:opacity-40"
		>
			{confirmReset ? 'Tap again to reset' : 'Reset to default shelves'}
		</button>
	</div>
</div>

{#snippet option(source: ShelfSource, title: string, detail: string)}
	{@const done = added(source)}
	<li>
		<button
			type="button"
			disabled={done}
			onclick={() => add(source)}
			class="flex w-full items-center gap-3 py-2.5 text-left disabled:opacity-50"
		>
			<span class="min-w-0 flex-1">
				<span class="block truncate text-sm font-medium">{title}</span>
				<span class="block truncate text-xs text-zinc-400">{detail}</span>
			</span>
			<span class="shrink-0 text-xs text-zinc-400">{done ? 'Added' : 'Add'}</span>
		</button>
	</li>
{/snippet}

{#snippet listGroup(
	heading: string,
	lists: { ok: true; data: LikedList[] } | { ok: false; message: string },
	empty: string
)}
	<h3 class="mt-2 {label}">{heading}</h3>
	{#if !lists.ok}
		<p class="mb-3 text-sm text-red-400">Couldn't load them: {lists.message}</p>
	{:else if !lists.data.length}
		<p class="mb-3 text-sm text-zinc-400">{empty}</p>
	{:else}
		<ul class="mb-3 divide-y divide-zinc-800">
			{#each lists.data as list (list.id)}
				{@render option(
					listSource(list),
					list.name,
					`${list.owner ? `By ${list.owner} · ` : ''}${list.itemCount} titles`
				)}
			{/each}
		</ul>
	{/if}
{/snippet}
