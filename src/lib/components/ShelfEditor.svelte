<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Chip from '#lib/components/Chip.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import type { LikedList } from '#lib/library.ts';
	import {
		DECADES,
		defaultTitle,
		GENRES,
		hasHomeLimit,
		HOME_LIMITS,
		HOME_SECTIONS,
		isChart,
		LIMITS,
		LIST_SERVICE_NAMES,
		MAX_SHELVES,
		MAX_TITLE,
		newShelf,
		sameSource,
		SERVICES,
		SORTS,
		sourceLabel,
		type FilterSource,
		type Layout,
		type LayoutPage,
		type ListService,
		type PublicList,
		type ShelfConfig,
		type ShelfMedia,
		type ShelfSource
	} from '#lib/shelves.ts';
	import { showToast } from '#lib/toast.svelte.ts';

	/**
	 * The shelf editor (customisable Discover, 0.6.0): add, remove, rename and
	 * reorder the shelves on a page. Every change saves straight away, to the
	 * box, so the layout follows your account to any phone.
	 *
	 * Shared by Discover and Home since 0.10.0. On Home, the page's own
	 * sections (Up next, This week…) sit in the same list as shelves, so they
	 * move the same way; they only have a name (and some a length) to change.
	 */
	type ListsResult = { ok: true; data: LikedList[] } | { ok: false; message: string };
	type Props = {
		page: LayoutPage;
		data: {
			layout: Layout & { custom: boolean };
			ownLists: ListsResult;
			likedLists: ListsResult;
			listServices: ListService[];
		};
	};
	let { page, data }: Props = $props();

	const pageName = $derived(page === 'home' ? 'Home' : 'Discover');
	const pageHref = $derived(page === 'home' ? resolve('/') : resolve('/discover'));

	// A copy to edit; the page's data is only the starting point.
	// svelte-ignore state_referenced_locally
	let shelves = $state<ShelfConfig[]>(structuredClone(data.layout.shelves));
	// svelte-ignore state_referenced_locally
	let custom = $state(data.layout.custom);

	/** The shelf whose options are open. */
	let open = $state<string | null>(null);
	let adding = $state(false);
	let addTab = $state<'built-in' | 'lists' | 'find' | 'filters'>('built-in');
	let status = $state<'saved' | 'saving' | 'idle'>('idle');
	let confirmReset = $state(false);

	// ---------------------------------------------------------------------------
	// Saving: wait for a pause in typing, then send the whole layout.
	// ---------------------------------------------------------------------------

	let timer: ReturnType<typeof setTimeout> | undefined;

	async function send(body: unknown): Promise<Layout & { custom: boolean }> {
		const res = await fetch(`/api/${page}/layout`, {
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

	/**
	 * Back to the page. Changes are already saved as you go; this only
	 * finishes a save still waiting (e.g. mid-rename) before leaving.
	 */
	let leaving = $state(false);
	async function done() {
		leaving = true;
		if (status === 'saving') {
			clearTimeout(timer);
			await flush();
			// Read through a function: TypeScript can't see that flush() changed it.
			const saved = () => status === 'saved';
			if (!saved()) {
				leaving = false;
				return; // The save failed: stay, so nothing is lost (a message says why).
			}
		}
		await goto(pageHref);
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

	function add(source: ShelfSource, media: ShelfMedia = 'both') {
		if (shelves.length >= MAX_SHELVES) return;
		const shelf = newShelf(source, newId(), media);
		shelves.push(shelf);
		adding = false;
		open = shelf.id;
		save();
	}

	const added = (source: ShelfSource) => shelves.some((s) => sameSource(s.source, source));
	const full = $derived(shelves.length >= MAX_SHELVES);

	/** Home's own sections, offered again on Home once removed. */
	const homeSections = $derived<ShelfSource[]>(
		page === 'home' ? HOME_SECTIONS.map((h) => ({ kind: 'home' as const, section: h.key })) : []
	);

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

	// ---------------------------------------------------------------------------
	// Find lists: anyone's public lists, by search, the charts of lists, or a link.
	// ---------------------------------------------------------------------------

	// svelte-ignore state_referenced_locally
	let findService = $state<ListService>(data.listServices[0] ?? 'trakt');
	let query = $state('');
	let found = $state<{ title: string; lists: PublicList[] }[] | null>(null);
	let finding = $state(false);
	let findError = $state<string | null>(null);
	let searchTimer: ReturnType<typeof setTimeout> | undefined;
	/** Answers can come back out of order; only show the latest. */
	let latest = 0;

	const looksLikeLink = (q: string) => /trakt\.tv\/|mdblist\.com\//i.test(q);

	async function find() {
		const q = query.trim();
		const params = new URLSearchParams(
			looksLikeLink(q) ? { link: q } : q ? { service: findService, q } : { service: findService }
		);
		const ticket = ++latest;
		finding = true;
		findError = null;
		try {
			const res = await fetch(`/api/lists?${params}`);
			const answer = (await res.json().catch(() => ({}))) as {
				shelves?: { title: string; lists: PublicList[] }[];
				list?: PublicList;
				message?: string;
			};
			if (ticket !== latest) return;
			if (!res.ok) throw new Error(answer.message ?? `Error ${res.status}`);
			found = answer.list
				? [{ title: 'From your link', lists: [answer.list] }]
				: (answer.shelves ?? []);
		} catch (err) {
			if (ticket !== latest) return;
			found = null;
			findError = err instanceof Error ? err.message : String(err);
		} finally {
			if (ticket === latest) finding = false;
		}
	}

	function onQuery() {
		clearTimeout(searchTimer);
		searchTimer = setTimeout(() => void find(), looksLikeLink(query) ? 0 : 500);
	}

	function openFind() {
		addTab = 'find';
		if (!found && !finding) void find();
	}

	const publicSource = (l: PublicList): ShelfSource => ({
		kind: 'public-list',
		service: l.service,
		id: l.id,
		name: l.name,
		owner: l.owner
	});

	const listDetail = (l: PublicList) =>
		[
			l.owner && `By ${l.owner}`,
			`${l.itemCount} titles`,
			l.likes ? `${l.likes.toLocaleString()} likes` : '',
			LIST_SERVICE_NAMES[l.service]
		]
			.filter(Boolean)
			.join(' · ');

	// ---------------------------------------------------------------------------
	// Filters: build a shelf from a genre, decade and service (TMDB).
	// ---------------------------------------------------------------------------

	let filter = $state<FilterSource>({
		kind: 'filter',
		genre: null,
		decade: null,
		service: null,
		sort: 'popular'
	});
	/** Films, shows or both, chosen with the filters (still changeable in the shelf's options). */
	let filterMedia = $state<ShelfMedia>('both');
	/** A copy, so later changes to the filter don't change the added shelf. */
	const addFilter = () => add({ ...$state.snapshot(filter) }, filterMedia);
	// The same filters for films and for shows are two different shelves.
	const filterAdded = $derived(
		shelves.some((s) => sameSource(s.source, filter) && s.media === filterMedia)
	);

	const smallButton =
		'flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-zinc-300 ring-1 ring-zinc-700 hover:text-white disabled:opacity-30';
	const label = 'mb-1.5 text-xs font-semibold tracking-wide text-zinc-400 uppercase';
</script>

<svelte:head>
	<title>Edit {page === 'home' ? 'Home' : 'shelves · Discover'} · Watchdeck</title>
</svelte:head>

<PageHeader
	title={page === 'home' ? 'Edit Home' : 'Edit shelves'}
	subtitle="Choose what's on {pageName}, and in what order. Changes save as you go, to this box, for every phone you use."
	keepSubtitle
/>

{#snippet doneButton()}
	<button
		type="button"
		onclick={() => void done()}
		disabled={leaving}
		class="rounded-md bg-zinc-100 px-4 py-1.5 text-sm font-semibold text-zinc-900 hover:bg-white disabled:opacity-60"
	>
		{leaving ? 'Saving…' : 'Done'}
	</button>
{/snippet}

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
						{shelf.title ?? defaultTitle(shelf.source, shelf.media)}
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
							placeholder={defaultTitle(shelf.source, shelf.media)}
							oninput={(e) => change(shelf, 'title', e.currentTarget.value || null)}
							class="mt-1.5 w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm focus:border-red-500 focus:outline-none"
						/>
					</label>

					{#if shelf.source.kind !== 'home'}
						<div>
							<p class={label}>Show</p>
							<div class="flex flex-wrap gap-2">
								{#each [['both', isChart(shelf.source) ? 'Films or shows (switch)' : 'Films and shows'], ['movie', 'Films'], ['show', 'Shows']] as const as [media, text] (media)}
									<Chip
										pressed={shelf.media === media}
										onclick={() => change(shelf, 'media', media)}
									>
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
					{/if}

					{#if shelf.source.kind !== 'home' || hasHomeLimit(shelf.source)}
						<div>
							<p class={label}>Show up to</p>
							<div class="flex flex-wrap gap-2">
								{#each hasHomeLimit(shelf.source) ? HOME_LIMITS : LIMITS as limit (limit)}
									<Chip
										pressed={shelf.limit === limit}
										onclick={() => change(shelf, 'limit', limit)}
									>
										{limit}
									</Chip>
								{/each}
							</div>
						</div>
					{/if}

					<button
						type="button"
						onclick={() => remove(shelf.id)}
						class="rounded-md px-3 py-1.5 text-sm text-red-400 ring-1 ring-red-900 hover:bg-red-950/40"
					>
						{shelf.source.kind === 'home' ? `Remove from ${pageName}` : 'Remove shelf'}
					</button>
				</div>
			{/if}
		</li>
	{:else}
		<li class="text-sm text-zinc-400">
			{page === 'home'
				? 'Nothing on Home. Add a section or a shelf below.'
				: 'No shelves. Discover will show only the banner.'}
		</li>
	{/each}
</ol>

<div class="max-w-lg">
	{#if full}
		<p class="mb-4 text-sm text-zinc-400">
			{pageName} has the most shelves it can hold ({MAX_SHELVES}). Remove one to add another.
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
			<div class="mb-3 flex items-start justify-between gap-2">
				<div class="flex flex-wrap gap-2">
					<Chip pressed={addTab === 'built-in'} onclick={() => (addTab = 'built-in')}>
						Built-in
					</Chip>
					<Chip pressed={addTab === 'lists'} onclick={() => (addTab = 'lists')}>Your lists</Chip>
					{#if data.listServices.length}
						<Chip pressed={addTab === 'find'} onclick={openFind}>Find lists</Chip>
					{/if}
					<Chip pressed={addTab === 'filters'} onclick={() => (addTab = 'filters')}>Filters</Chip>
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
				{#if homeSections.length}
					<h3 class="mt-2 {label}">Home's sections</h3>
					<ul class="mb-3 divide-y divide-zinc-800">
						{#each homeSections as source (JSON.stringify(source))}
							{@render option(source, defaultTitle(source), sourceLabel(source))}
						{/each}
					</ul>
					<h3 class="mt-2 {label}">Shelves from Discover</h3>
				{/if}
				<ul class="divide-y divide-zinc-800">
					{#each builtIns as source (JSON.stringify(source))}
						{@render option(source, defaultTitle(source), sourceLabel(source))}
					{/each}
				</ul>
			{:else if addTab === 'find'}
				{@render findLists()}
			{:else if addTab === 'filters'}
				{@render filters()}
			{:else}
				{@render listGroup('Your lists', data.ownLists, "You haven't made any lists yet.")}
				{@render listGroup('Lists you like', data.likedLists, "You haven't liked any lists yet.")}
			{/if}
		</section>
	{/if}

	<div class="mb-4 border-t border-zinc-800 pt-4">
		<button
			type="button"
			onclick={reset}
			disabled={!custom}
			class="rounded-md px-3 py-1.5 text-sm ring-1 ring-zinc-700 hover:bg-zinc-800 disabled:opacity-40"
		>
			{confirmReset
				? 'Tap again to reset'
				: page === 'home'
					? 'Reset Home to how it was'
					: 'Reset to default shelves'}
		</button>
	</div>
</div>

<!-- Always in reach: a Done button above the tab bar, with the save status beside it. -->
<div
	class="sticky z-20 -mx-4 mb-4 flex max-w-lg items-center justify-between gap-3 border-t border-zinc-800 bg-zinc-950/95 px-4 py-3 backdrop-blur max-sm:bottom-[calc(var(--bars)-0.75rem)] sm:bottom-0"
>
	<p class="text-xs text-zinc-400" aria-live="polite">
		{status === 'saving' ? 'Saving…' : status === 'saved' ? 'All changes saved' : ''}
	</p>
	{@render doneButton()}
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

{#snippet filters()}
	<p class="mb-3 text-sm text-zinc-400">Pick any mix. Titles come from TMDB.</p>
	{@render filterRow(
		'Genre',
		[{ value: null, text: 'Any' }, ...GENRES.map((g) => ({ value: g.key, text: g.name }))],
		filter.genre,
		(v) => (filter.genre = v as FilterSource['genre'])
	)}
	{@render filterRow(
		'Decade',
		[{ value: null, text: 'Any' }, ...DECADES.map((d) => ({ value: d, text: `${d}s` }))],
		filter.decade,
		(v) => (filter.decade = v as FilterSource['decade'])
	)}
	{@render filterRow(
		'On',
		[{ value: null, text: 'Anywhere' }, ...SERVICES.map((x) => ({ value: x.code, text: x.name }))],
		filter.service,
		(v) => (filter.service = v as FilterSource['service'])
	)}
	{@render filterRow(
		'Show',
		[
			{ value: 'both', text: 'Films and shows' },
			{ value: 'movie', text: 'Films' },
			{ value: 'show', text: 'Shows' }
		],
		filterMedia,
		(v) => (filterMedia = v as ShelfMedia)
	)}
	{@render filterRow(
		'Order',
		SORTS.map((x) => ({ value: x.key, text: x.name })),
		filter.sort,
		(v) => (filter.sort = v as FilterSource['sort'])
	)}
	{@const genre = GENRES.find((g) => g.key === filter.genre)}
	{#if genre?.tv === null && filterMedia !== 'movie'}
		<p class="mb-3 text-xs {filterMedia === 'show' ? 'text-amber-400' : 'text-zinc-400'}">
			TMDB has no {genre.name} genre for TV, so this shelf {filterMedia === 'show'
				? 'would be empty. Choose Films instead.'
				: 'shows films only.'}
		</p>
	{/if}
	<div class="flex items-center justify-between gap-3 border-t border-zinc-800 pt-3">
		<p class="min-w-0 text-sm font-medium">{defaultTitle(filter, filterMedia)}</p>
		<button
			type="button"
			disabled={filterAdded || (genre?.tv === null && filterMedia === 'show')}
			onclick={addFilter}
			class="shrink-0 rounded-md bg-zinc-100 px-3 py-1.5 text-sm font-semibold text-zinc-900 hover:bg-white disabled:opacity-50"
		>
			{filterAdded ? 'Added' : 'Add'}
		</button>
	</div>
{/snippet}

{#snippet filterRow(
	heading: string,
	choices: { value: string | number | null; text: string }[],
	current: string | number | null,
	choose: (value: string | number | null) => void
)}
	<p class={label}>{heading}</p>
	<div class="mb-3 flex flex-wrap gap-2">
		{#each choices as c (c.value ?? 'any')}
			<Chip pressed={current === c.value} onclick={() => choose(c.value)}>{c.text}</Chip>
		{/each}
	</div>
{/snippet}

{#snippet findLists()}
	{#if data.listServices.length > 1}
		<div class="mb-3 flex gap-2">
			{#each data.listServices as service (service)}
				<Chip
					pressed={findService === service}
					onclick={() => {
						findService = service;
						void find();
					}}
				>
					{LIST_SERVICE_NAMES[service]}
				</Chip>
			{/each}
		</div>
	{/if}
	<form
		onsubmit={(e) => {
			e.preventDefault();
			clearTimeout(searchTimer);
			void find();
		}}
	>
		<input
			type="search"
			bind:value={query}
			oninput={onQuery}
			maxlength={500}
			placeholder="Search lists, or paste a trakt.tv or mdblist.com link"
			aria-label="Search lists, or paste a link"
			class="mb-3 w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
		/>
	</form>
	{#if findError}
		<p class="mb-3 text-sm text-red-400">{findError}</p>
	{:else if finding && !found}
		<p class="mb-3 text-sm text-zinc-400">Looking…</p>
	{/if}
	{#each found ?? [] as group (group.title)}
		<h3 class="mt-2 {label}">{group.title}</h3>
		{#if group.lists.length}
			<ul class="mb-3 divide-y divide-zinc-800 {finding ? 'opacity-60' : ''}">
				{#each group.lists as list (`${list.service}-${list.id}`)}
					{@render option(publicSource(list), list.name, listDetail(list))}
				{/each}
			</ul>
		{:else}
			<p class="mb-3 text-sm text-zinc-400">No lists found.</p>
		{/if}
	{/each}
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
