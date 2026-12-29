<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Panel from '#lib/components/Panel.svelte';
	import { friendlyDate, type HistoryEntry } from '#lib/library.ts';
	import { isTheme, showTheme, THEME_NAMES, THEMES } from '#lib/theme.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import { showToast } from '#lib/toast.svelte.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Both change at once when tapped, and go back if the save fails.
	let theme = $derived(data.theme);
	let hideSpoilers = $derived(data.hideSpoilers);

	const links = [
		{ href: resolve('/up-next'), label: 'Up Next' },
		{ href: resolve('/watchlist'), label: 'Watchlist' },
		{ href: resolve('/settings'), label: 'All settings' }
	];

	const href = (e: HistoryEntry) =>
		e.type === 'movie'
			? resolve('/movie/[id]', { id: String(e.tmdbId) })
			: resolve('/show/[id]', { id: String(e.tmdbId) });
</script>

<svelte:head>
	<title>More · Watchdeck</title>
</svelte:head>

<PageHeader title="More" />

{#snippet chevron()}
	<svg
		viewBox="0 0 24 24"
		aria-hidden="true"
		class="h-5 w-5 shrink-0 fill-none stroke-current stroke-2 text-ink-soft"
		stroke-linecap="round"
		stroke-linejoin="round"
	>
		<path d="M9 5l7 7-7 7" />
	</svg>
{/snippet}

<Panel title="Light or dark">
	<form
		method="POST"
		action="?/theme"
		use:enhance={({ formData }) => {
			const before = theme;
			const value = formData.get('theme');
			if (isTheme(value)) {
				theme = value;
				showTheme(value);
			}
			return async ({ result, update }) => {
				if (result.type !== 'success') {
					theme = before;
					showTheme(before);
					showToast("Couldn't save that. Try again.", true);
				}
				await update({ reset: false });
			};
		}}
		class="grid grid-cols-3 gap-1 rounded-[14px] bg-raised p-1"
	>
		{#each THEMES as t (t)}
			<button
				name="theme"
				value={t}
				aria-pressed={theme === t}
				class="h-[46px] rounded-[10px] text-[15px] {theme === t
					? 'bg-selected font-semibold text-selected-ink ring-1 ring-line'
					: ''}"
			>
				{THEME_NAMES[t]}
			</button>
		{/each}
	</form>
</Panel>

<Panel class="!py-1">
	<form
		method="POST"
		action="?/spoilers"
		use:enhance={() => {
			hideSpoilers = !hideSpoilers;
			return async ({ result, update }) => {
				if (result.type !== 'success') {
					hideSpoilers = !hideSpoilers;
					showToast("Couldn't save that. Try again.", true);
				}
				await update({ reset: false });
			};
		}}
	>
		<input type="hidden" name="hide" value={hideSpoilers ? 'off' : 'on'} />
		<button
			role="switch"
			aria-checked={hideSpoilers}
			class="flex min-h-[58px] w-full items-center gap-3 text-left"
		>
			<span class="min-w-0 flex-1">
				<span class="block text-[17px] font-semibold">Hide spoilers</span>
				<span class="block text-[15px] text-ink-soft"> Blurs episodes you haven't watched </span>
			</span>
			<span
				class="flex h-8 w-14 shrink-0 items-center rounded-full p-1 ring-1 ring-line {hideSpoilers
					? 'justify-end bg-selected'
					: 'bg-raised'}"
			>
				<span class="h-6 w-6 rounded-full {hideSpoilers ? 'bg-selected-ink' : 'bg-ink-soft'}"
				></span>
			</span>
		</button>
	</form>
	{#each links as link (link.href)}
		<a
			href={link.href}
			class="flex min-h-[54px] items-center justify-between border-t border-line text-[17px] font-semibold"
		>
			{link.label}
			{@render chevron()}
		</a>
	{/each}
</Panel>

<Panel title="Recently watched" class="!pb-1">
	{#if !data.recent.ok}
		<p class="pb-3 text-base" role="alert">{data.recent.message}</p>
	{:else}
		<!-- By position too: a season marked watched at once shares one time, and a repeated key stops the page. -->
		{#each data.recent.data as e, i (`${e.type}-${e.tmdbId}-${e.watchedAt}-${i}`)}
			{@const poster = tmdbImage(e.posterPath, 'w92')}
			<a href={href(e)} class="flex min-h-[74px] items-center gap-3 border-t border-line">
				<span class="h-[58px] w-10 shrink-0 overflow-hidden rounded-md bg-raised">
					{#if poster}
						<img src={poster} alt="" loading="lazy" class="h-full w-full object-cover" />
					{/if}
				</span>
				<span class="min-w-0 flex-1">
					<span class="block truncate text-[17px] leading-tight font-semibold">{e.title}</span>
					<span class="block truncate text-[15px] text-ink-soft">{e.detail ?? 'Film'}</span>
				</span>
				<span class="shrink-0 text-[15px] text-ink-soft">{friendlyDate(e.watchedAt)}</span>
			</a>
		{:else}
			<p class="pb-3 text-base text-ink-soft">Nothing watched yet.</p>
		{/each}
		{#if data.recent.data.length}
			<a
				href={resolve('/history')}
				class="flex min-h-[54px] items-center justify-between border-t border-line text-[17px] font-semibold"
			>
				All your history
				{@render chevron()}
			</a>
		{/if}
	{/if}
</Panel>
