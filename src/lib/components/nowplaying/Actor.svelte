<script lang="ts">
	import { resolve } from '$app/paths';
	import type { NowPerson, NowPersonTitle } from '#lib/kodi.ts';
	import { nowInfo } from '#lib/now-info.svelte.ts';
	import { closeScreen } from '#lib/player.svelte.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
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
	// First names on one line, the surname on the next.
	const words = $derived(name.split(' '));
	const photo = $derived(tmdbImage(member?.profilePath ?? person?.profilePath ?? null, 'h632'));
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

{#snippet title(t: NowPersonTitle, size: string)}
	{@const src = tmdbImage(t.posterPath, 'w92')}
	<a href={href(t)} class="flex h-full min-w-0 flex-1 items-center gap-3.5">
		<span class="{size} w-[42px] shrink-0 overflow-hidden rounded bg-raised">
			{#if src}
				<img {src} alt="" loading="lazy" class="h-full w-full object-cover" />
			{/if}
		</span>
		<span class="min-w-0 flex-1">
			<span class="block truncate text-lg leading-tight font-bold">{t.title}</span>
			<span class="mt-px block truncate text-[15px] leading-[1.3]">{t.note}</span>
		</span>
	</a>
{/snippet}

<div class="relative min-h-[214px] overflow-hidden bg-peach">
	{#if photo}
		<img
			src={photo}
			alt=""
			class="absolute top-1 -right-2 h-[210px] w-[210px] object-cover object-[50%_25%]"
		/>
	{/if}
	<button
		type="button"
		onclick={closeScreen}
		aria-label="Back to cast"
		class="absolute top-[calc(14px+env(safe-area-inset-top))] left-3.5 z-10 flex h-[46px] w-[46px] items-center justify-center rounded-md bg-night text-white"
	>
		<svg
			viewBox="0 0 24 24"
			aria-hidden="true"
			class="h-6 w-6 fill-none stroke-current stroke-[2.6]"
			stroke-linecap="round"
			stroke-linejoin="round"
		>
			<path d="M15 5l-7 7 7 7" />
		</svg>
	</button>
	<!-- Kept off the photo; a long surname is set smaller to fit. -->
	<div
		class="relative flex min-h-[214px] flex-col justify-end px-[18px] pt-[calc(68px+env(safe-area-inset-top))] pb-4 {photo
			? 'mr-[180px] pr-0'
			: ''}"
	>
		<h1
			class="leading-[.95] {photo && words.some((w) => w.length > 8) ? 'text-[34px]' : 'text-5xl'}"
		>
			{#if words.length > 1}
				{words.slice(0, -1).join(' ')}<br />{words.at(-1)}
			{:else}{name}{/if}
		</h1>
		{#if role}<p class="mt-1.5 text-base leading-[1.3] font-semibold">{role}</p>{/if}
	</div>
</div>

{#if person}
	{#if seen.length}
		<section class="pt-4 pr-3 pb-2 pl-[18px]">
			<h2 class="mb-1.5 text-[27px]">You've seen them in</h2>
			{#each seen as t (`${t.type}-${t.id}`)}
				<div class="flex h-[72px] items-center border-t-2 border-line">
					{@render title(t, 'h-[58px]')}
				</div>
			{/each}
		</section>
	{/if}
	{#if rest.length}
		<section class="block-teal pt-3.5 pr-3 pl-[18px]">
			<h2 class="mb-1.5 text-[27px]">Also in</h2>
			{#each all ? rest : rest.slice(0, SHORT) as t (`${t.type}-${t.id}`)}
				<div class="flex h-[78px] items-center gap-3.5 border-t-2 border-line">
					{@render title(t, 'h-[60px]')}
					<WatchlistButton type={t.type} id={t.id} title={t.title} large />
				</div>
			{/each}
			{#if !all && rest.length > SHORT}
				<button
					type="button"
					onclick={() => (all = true)}
					class="h-12 w-full border-t-2 border-line text-left text-base font-bold"
				>
					All {person.titles.length} films and shows
				</button>
			{/if}
		</section>
	{/if}
	{#if !others.length}
		<p class="px-[18px] py-4 text-[17px]">Nothing else listed.</p>
	{/if}
{:else if error}
	<div class="px-[18px] py-4">
		<p class="text-[17px]" role="alert">Couldn't load their films and shows. {error}</p>
		<button
			type="button"
			onclick={() => attempt++}
			class="mt-3 h-12 rounded-md bg-night px-5 text-base font-bold text-white"
		>
			Try again
		</button>
	</div>
{:else}
	<p class="px-[18px] py-4 text-[17px]" role="status">Loading…</p>
{/if}
