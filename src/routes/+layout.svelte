<script lang="ts">
	import './layout.css';
	import { resolve } from '$app/paths';
	import { beforeNavigate } from '$app/navigation';
	import { navigating, page, updated } from '$app/state';
	import PageSkeleton from '#lib/components/PageSkeleton.svelte';
	import PullToRefresh from '#lib/components/PullToRefresh.svelte';
	import StaleNotice from '#lib/components/StaleNotice.svelte';
	import NowPlaying from '#lib/components/nowplaying/NowPlaying.svelte';
	import QuickActions from '#lib/components/QuickActions.svelte';
	import KodiSetupSheet from '#lib/components/KodiSetupSheet.svelte';
	import TabBar from '#lib/components/TabBar.svelte';
	import { np } from '#lib/nowplaying.svelte.ts';
	import { headerTitle } from '#lib/page-title.ts';
	import { hideToast, toast } from '#lib/toast.svelte.ts';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();

	/**
	 * After a new version is deployed, the next tap on a link loads the whole page,
	 * so the phone picks up the new code instead of running the old one (pull-to-reload
	 * phase). SvelteKit notices new versions on server responses, when the tab comes
	 * back into view, and on the poll set in vite.config.ts. Production builds only:
	 * the dev server never reports an update, so pull down to reload there.
	 */
	beforeNavigate(({ willUnload, to }) => {
		if (updated.current && !willUnload && to?.url) location.href = to.url.href;
	});

	// Show placeholders only when a page takes a moment, so fast loads don't flicker.
	// After a few seconds, also say that it's still working (0.5.0): the first load
	// after signing in fetches the whole library and can take a minute, and grey
	// shapes alone can look stuck.
	let slow = $state(false);
	let verySlow = $state(false);
	$effect(() => {
		if (!navigating.to) return;
		const timer = setTimeout(() => (slow = true), 250);
		const longTimer = setTimeout(() => (verySlow = true), 4000);
		return () => {
			clearTimeout(timer);
			clearTimeout(longTimer);
			slow = false;
			verySlow = false;
		};
	});

	// Keep the search box filled in while on the results page.
	/**
	 * Phones: slide the header away while scrolling down, back on any scroll up
	 * (Phase 12). Small jitters (< 8 px) are ignored; near the top it always shows.
	 */
	let headerHidden = $state(false);
	let lastY = 0;
	function onScroll() {
		const y = window.scrollY;
		if (y < 60) headerHidden = false;
		else if (Math.abs(y - lastY) < 8) return;
		else headerHidden = y > lastY;
		lastY = y;
	}
	$effect(() => {
		void page.url.pathname;
		headerHidden = false; // always show it on a new page
	});

	/**
	 * Pages that must fit the phone screen exactly, with no scrolling (the
	 * remote). The page fills the space between the header and the bottom bars.
	 */
	const fitScreen = $derived(page.url.pathname === '/remote');

	/** Phones: the page's name in the header, or null for pages with their own heading. */
	const phoneTitle = $derived(data.user ? headerTitle(page.url.pathname) : null);

	const currentQuery = $derived(page.url.searchParams.get('q') ?? '');

	const nav = [
		{ href: resolve('/up-next'), label: 'Up Next' },
		{ href: resolve('/calendar'), label: 'Calendar' },
		{ href: resolve('/watchlist'), label: 'Watchlist' },
		{ href: resolve('/history'), label: 'History' },
		{ href: resolve('/discover'), label: 'Discover' },
		{ href: resolve('/remote'), label: 'Remote' },
		{ href: resolve('/settings'), label: 'Settings' }
	];
</script>

<svelte:window onscroll={onScroll} />

<svelte:head>
	<link rel="icon" href="/icon.svg" type="image/svg+xml" />
</svelte:head>

{#if navigating.to}
	<div class="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden" aria-hidden="true">
		<div class="h-full w-1/3 animate-[loading_1s_ease-in-out_infinite] bg-pink"></div>
	</div>
{/if}

<!-- inert: nothing behind the full Now playing screen can be tapped or tabbed to. -->
<div
	inert={!!page.state.now}
	class="flex min-h-screen flex-col {fitScreen
		? 'max-sm:h-dvh max-sm:min-h-0 max-sm:overflow-hidden'
		: ''}"
>
	<header
		class="sticky top-0 z-10 bg-page transition-transform duration-200 sm:translate-y-0 {headerHidden
			? '-translate-y-full'
			: ''}"
	>
		<nav
			class="mx-auto flex max-w-6xl items-center gap-x-6 py-3 pr-2.5 pl-[18px] max-sm:h-[74px] max-sm:gap-x-1 sm:px-4"
		>
			{#if phoneTitle}
				<!-- 40px, or less when a long date ("Wednesday 23 September") needs it to fit
				     beside Search: a letter is a little under half as wide as it is tall. -->
				<h1
					class="min-w-0 flex-1 truncate leading-tight font-bold sm:hidden"
					style:font-size={`min(40px, calc((100vw - 76px) / ${(phoneTitle.length * 0.46).toFixed(2)}))`}
				>
					{phoneTitle}
				</h1>
			{/if}
			<a
				href={resolve('/')}
				class="font-display text-[34px] leading-none font-bold max-sm:flex-1 {phoneTitle
					? 'max-sm:hidden'
					: ''}"
			>
				Watchdeck
			</a>
			{#if data.user}
				{#if page.url.pathname !== '/search'}
					<a
						href={resolve('/search')}
						aria-label="Search"
						class="flex h-11 w-11 shrink-0 items-center justify-center sm:hidden"
					>
						<svg
							viewBox="0 0 24 24"
							aria-hidden="true"
							class="h-6 w-6 fill-none stroke-current stroke-[2.6]"
							stroke-linecap="round"
						>
							<circle cx="11" cy="11" r="7" /><path d="M16.5 16.5L21 21" />
						</svg>
					</a>
				{/if}
				<form action={resolve('/search')} method="GET" class="hidden sm:block sm:flex-1">
					<input
						type="search"
						name="q"
						value={currentQuery}
						placeholder="Search films and TV…"
						aria-label="Search films and TV"
						class="w-full max-w-md rounded-md border border-line bg-panel px-3 py-1.5 text-sm placeholder:text-ink-soft focus:border-ink focus:outline-none"
					/>
				</form>
				<div class="hidden gap-4 text-sm whitespace-nowrap sm:flex">
					{#each nav as link (link.href)}
						<a
							href={link.href}
							class={page.url.pathname.startsWith(link.href)
								? 'font-bold text-ink underline decoration-2 underline-offset-4'
								: 'text-ink-soft hover:text-ink'}
						>
							{link.label}
						</a>
					{/each}
				</div>
			{/if}
		</nav>
	</header>

	<main
		class="mx-auto w-full max-w-6xl flex-1 px-4 pb-8 sm:pt-8 {fitScreen
			? 'max-sm:flex max-sm:min-h-0 max-sm:flex-col max-sm:pb-[var(--bars)]'
			: ''}"
		style:--bars={`calc(var(--tabs) + ${np.playing || np.pending ? 'var(--mini) + ' : ''}10px)`}
	>
		{#if slow && navigating.to}
			{#if verySlow}
				<p
					class="mb-6 flex items-center gap-2 rounded-lg bg-panel px-3 py-2 text-sm text-ink ring-1 ring-line"
					role="status"
				>
					<svg
						viewBox="0 0 24 24"
						class="h-4 w-4 shrink-0 animate-spin text-danger"
						fill="none"
						aria-hidden="true"
					>
						<circle
							cx="12"
							cy="12"
							r="9"
							stroke="currentColor"
							stroke-opacity="0.25"
							stroke-width="3"
						/>
						<path
							d="M21 12a9 9 0 0 0-9-9"
							stroke="currentColor"
							stroke-width="3"
							stroke-linecap="round"
						/>
					</svg>
					Still loading. The first load after signing in can take a minute.
				</p>
			{/if}
			<PageSkeleton path={navigating.to.url.pathname} />
		{:else}
			{#if data.stale && !fitScreen}
				<StaleNotice notice={data.stale} />
			{/if}
			{@render children()}
		{/if}
	</main>

	<footer class="px-4 py-6 text-center text-xs text-ink-soft {fitScreen ? 'max-sm:hidden' : ''}">
		<p>
			{#if data.user?.service === 'Trakt'}
				Data via <a href="https://trakt.tv" class="underline hover:text-ink">Trakt</a>. Watchdeck
				uses Trakt but is not endorsed or certified by Trakt.
			{:else}
				Data via <a href="https://mdblist.com" class="underline hover:text-ink">MDBList</a>.
			{/if}
			This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming data from
			<a href="https://www.justwatch.com" class="underline hover:text-ink">JustWatch</a>.
		</p>
	</footer>
</div>

{#if data.user}
	<!-- Room for the phone tab bar under the footer, including the gesture-bar area. -->
	{#if !fitScreen}
		<div class="h-[var(--tabs)] sm:hidden" aria-hidden="true"></div>
	{/if}
	<NowPlaying />
	<div inert={!!page.state.now}><TabBar /></div>
	<QuickActions />
	<KodiSetupSheet />
	<PullToRefresh />
{/if}

{#if toast.message}
	<div
		role="status"
		class="fixed inset-x-3 z-[60] mx-auto flex min-h-12 max-w-md items-center gap-3 rounded-md px-4 py-1 font-semibold shadow-lg {np.playing ||
		np.pending
			? 'bottom-[calc(var(--tabs)+var(--mini)+10px)] sm:bottom-24'
			: 'bottom-[calc(var(--tabs)+10px)] sm:bottom-4'} {toast.error
			? 'bg-peach text-ink ring-2 ring-line'
			: 'bg-night text-white ring-2 ring-white'}"
	>
		<span class="min-w-0 flex-1 py-2 text-[15px] leading-snug">{toast.message}</span>
		{#if toast.action}
			{@const action = toast.action}
			<button
				type="button"
				onclick={() => {
					// Taken out first: hiding the message clears its action too.
					const { run } = action;
					hideToast();
					run();
				}}
				class="-mr-2 h-11 shrink-0 px-3 text-base font-bold text-page"
			>
				{action.label}
			</button>
		{/if}
	</div>
{/if}
