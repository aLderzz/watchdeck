<script lang="ts">
	import { resolve } from '$app/paths';
	import type { NowPerson, NowPersonTitle } from '#lib/kodi.ts';
	import { nowInfo } from '#lib/now-info.svelte.ts';
	import { closeScreen } from '#lib/player.svelte.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import Panel from '../Panel.svelte';
	import WatchlistButton from '../WatchlistButton.svelte';

	/**
	 * One of the cast (cast and info while watching): what you've seen them in,
	 * and what else they've made. Fetched live on each tap and gone when closed.
	 */
	let { id }: { id: number } = $props();

	/** Rows shown before "All … films and shows". */
	const SHORT = 3;

	const guest = $derived(nowInfo.guests.find((p) => p.id === id));
	const member = $derived(nowInfo.info?.cast.find((p) => p.id === id) ?? guest);

	let person = $state<NowPerson | null>(null);
	let error = $state<string | null>(null);
	let all = $state(false);
	let attempt = $state(0);

	$effect(() => {
		void attempt;
		const stop = new AbortController();
		person = null;
		error = null;
		fetch(`/api/person/${id}`, { signal: stop.signal })
			.then(async (res) => {
				const body = (await res.json()) as NowPerson & { message?: string };
				if (!res.ok) throw new Error(body.message ?? `HTTP ${res.status}`);
				person = body;
			})
			.catch((err: unknown) => {
				if (!stop.signal.aborted) error = err instanceof Error ? err.message : String(err);
			});
		return () => stop.abort();
	});

	const name = $derived(member?.name ?? person?.name ?? '');
	// The size the cast row has already loaded.
	const photo = $derived(tmdbImage(member?.profilePath ?? person?.profilePath ?? null, 'w185'));
	const role = $derived(
		member?.character ? `${member.character} in this${guest ? ' episode' : ''}` : ''
	);

	const others = $derived(
		(person?.titles ?? []).filter(
			(t) => !(t.type === nowInfo.info?.type && t.id === nowInfo.info.tmdbId)
		)
	);
	const seen = $derived(others.filter((t) => t.seen));
	const rest = $derived(others.filter((t) => !t.seen));

	const href = (t: NowPersonTitle) =>
		t.type === 'movie'
			? resolve('/movie/[id]', { id: String(t.id) })
			: resolve('/show/[id]', { id: String(t.id) });
</script>

{#snippet title(t: NowPersonTitle)}
	{@const src = tmdbImage(t.posterPath, 'w92')}
	<a href={href(t)} class="flex h-full min-w-0 flex-1 items-center gap-3">
		<span class="h-[58px] w-10 shrink-0 overflow-hidden rounded-md bg-raised">
			{#if src}
				<img {src} alt="" loading="lazy" class="h-full w-full object-cover" />
			{/if}
		</span>
		<span class="min-w-0 flex-1">
			<span class="block truncate text-[17px] leading-tight font-semibold">{t.title}</span>
			<span class="block truncate text-[15px] text-ink-soft">{t.note}</span>
		</span>
	</a>
{/snippet}

<div class="px-3 pt-[calc(14px+env(safe-area-inset-top))]">
	<button
		type="button"
		onclick={closeScreen}
		aria-label="Back to what's playing"
		class="mb-3 ml-0.5 flex h-[46px] w-[46px] items-center justify-center rounded-pic bg-on-art"
	>
		<svg
			viewBox="0 0 24 24"
			aria-hidden="true"
			class="h-6 w-6 fill-none stroke-current stroke-2"
			stroke-linecap="round"
			stroke-linejoin="round"
		>
			<path d="M15 5l-7 7 7 7" />
		</svg>
	</button>
	<div class="mb-4 flex items-center gap-4 px-1">
		<span class="h-[120px] w-[120px] shrink-0 overflow-hidden rounded-pic bg-raised">
			{#if photo}
				<img src={photo} alt="" class="h-full w-full object-cover object-[50%_25%]" />
			{/if}
		</span>
		<div class="min-w-0 flex-1">
			<h1 class="text-[26px] break-words">{name}</h1>
			{#if role}<p class="mt-1.5 text-base">{role}</p>{/if}
		</div>
	</div>

	{#if person}
		{#if seen.length}
			<Panel title="You've seen them in" class="!pb-1">
				{#each seen as t (`${t.type}-${t.id}`)}
					<div class="flex h-[76px] items-center border-t border-line">{@render title(t)}</div>
				{/each}
			</Panel>
		{/if}
		{#if rest.length}
			<Panel title="Also in" class="!pb-1">
				{#each all ? rest : rest.slice(0, SHORT) as t (`${t.type}-${t.id}`)}
					<div class="flex h-[76px] items-center gap-2 border-t border-line">
						{@render title(t)}
						<WatchlistButton type={t.type} id={t.id} title={t.title} />
					</div>
				{/each}
				{#if !all && rest.length > SHORT}
					<button
						type="button"
						onclick={() => (all = true)}
						class="h-12 w-full border-t border-line text-left text-base"
					>
						All {person.titles.length} films and shows
					</button>
				{/if}
			</Panel>
		{/if}
		{#if !others.length}
			<p class="px-1 text-[17px]">Nothing else listed.</p>
		{/if}
	{:else if error}
		<Panel>
			<p class="text-[17px]" role="alert">Couldn't load their films and shows. {error}</p>
			<button
				type="button"
				onclick={() => attempt++}
				class="mt-3 h-12 rounded-pic bg-raised px-5 text-base ring-1 ring-line"
			>
				Try again
			</button>
		</Panel>
	{:else}
		<p class="px-1 text-[17px]" role="status">Loading…</p>
	{/if}
</div>
