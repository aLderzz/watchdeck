<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { np } from '#lib/nowplaying.svelte.ts';
	import { loadGuests, nowInfo, retryInfo } from '#lib/now-info.svelte.ts';
	import { closeScreen, nowTitle, openScreen } from '#lib/player.svelte.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import type { NowInfoPerson } from '#lib/kodi.ts';

	/**
	 * Cast and info for what's on (cast and info while watching). The summary is
	 * the series', never the episode's, so it can't spoil what you're watching.
	 */
	const info = $derived(nowInfo.info);
	let more = $state(false);

	// Guests belong to the episode: ask again when the next one starts.
	$effect(() => {
		void np.playing?.episode;
		void np.playing?.season;
		// Untracked: a failed answer must not set this off again.
		if (info?.tmdbId) untrack(() => void loadGuests());
	});

	const people = $derived([
		...(info?.cast ?? []).map((p) => ({ p, note: p.character })),
		...nowInfo.guests.map((p) => ({
			p,
			note: p.character ? `${p.character}, this episode` : 'This episode'
		}))
	]);
	const initials = (name: string) =>
		name
			.split(/\s+/)
			.map((w) => w[0])
			.slice(0, 2)
			.join('');
</script>

{#snippet row(p: NowInfoPerson, note: string)}
	{@const src = tmdbImage(p.profilePath, 'w185')}
	<span
		class="flex h-[68px] w-[68px] shrink-0 items-center justify-center overflow-hidden rounded-md bg-raised font-display text-2xl font-bold"
	>
		{#if src}
			<img {src} alt="" loading="lazy" class="h-full w-full object-cover object-[50%_25%]" />
		{:else}<span aria-hidden="true">{initials(p.name)}</span>{/if}
	</span>
	<span class="min-w-0 flex-1">
		<span class="block truncate text-[19px] leading-tight font-bold">{p.name}</span>
		{#if note}<span class="mt-px block truncate text-base leading-[1.3]">{note}</span>{/if}
	</span>
{/snippet}

<div class="block-pink px-[18px] pt-[calc(14px+env(safe-area-inset-top))] pb-2">
	<div class="flex items-start justify-between gap-2.5">
		<h1 class="min-w-0 self-center text-[38px] leading-none break-words">
			{info?.title ?? nowTitle().heading}
		</h1>
		<button
			type="button"
			onclick={closeScreen}
			aria-label="Close"
			class="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-md bg-night text-white"
		>
			<svg
				viewBox="0 0 24 24"
				aria-hidden="true"
				class="h-6 w-6 fill-none stroke-current stroke-[2.6]"
				stroke-linecap="round"
			>
				<path d="M6 6l12 12M18 6L6 18" />
			</svg>
		</button>
	</div>
	{#if info?.about}<p class="mt-1 text-[15px] leading-[1.4] font-semibold">{info.about}</p>{/if}
	{#if info?.overview}
		<p class="mt-3 text-[17px] leading-[1.45] {more ? '' : 'line-clamp-5'}">{info.overview}</p>
		{#if !more && info.overview.length > 200}
			<button type="button" onclick={() => (more = true)} class="mr-5 h-11 text-base font-bold">
				Read more
			</button>
		{/if}
	{/if}
	{#if info?.tmdbId}
		<a
			href={info.type === 'movie'
				? resolve('/movie/[id]', { id: String(info.tmdbId) })
				: resolve('/show/[id]', { id: String(info.tmdbId) })}
			class="inline-block text-base leading-[44px] font-bold underline underline-offset-2"
		>
			Open {info.type === 'movie' ? 'film' : 'show'} page
		</a>
	{/if}
</div>

<div class="pt-3.5 pr-3 pb-4 pl-[18px]">
	<h2 class="mb-1.5 text-[27px]">Cast</h2>
	{#if info}
		{#if !info.tmdbId}
			<p class="pb-2 text-[15px]">TMDB isn't answering, so these names come from Kodi.</p>
		{/if}
		<ul>
			{#each people as { p, note }, i (`${p.id ?? i}-${p.name}`)}
				<li class="border-t-2 border-line">
					{#if p.id}
						{@const id = p.id}
						<button
							type="button"
							onclick={() => openScreen('actor', id)}
							class="flex h-[86px] w-full items-center gap-3.5 text-left"
						>
							{@render row(p, note)}
							<svg
								viewBox="0 0 24 24"
								aria-hidden="true"
								class="h-6 w-6 shrink-0 fill-none stroke-current stroke-[2.6]"
								stroke-linecap="round"
								stroke-linejoin="round"
							>
								<path d="M9 5l7 7-7 7" />
							</svg>
						</button>
					{:else}
						<div class="flex h-[86px] items-center gap-3.5">{@render row(p, note)}</div>
					{/if}
				</li>
			{:else}
				<li class="text-[17px]">No cast listed.</li>
			{/each}
		</ul>
	{:else if nowInfo.error}
		<p class="text-[17px]" role="alert">Couldn't load the cast. {nowInfo.error}</p>
		<button
			type="button"
			onclick={retryInfo}
			class="mt-3 h-12 rounded-md bg-night px-5 text-base font-bold text-white"
		>
			Try again
		</button>
	{:else}
		<p class="text-[17px]" role="status">Loading…</p>
	{/if}
</div>
