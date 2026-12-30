<script lang="ts">
	import './layout.css';
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { afterNavigate, beforeNavigate, goto, onNavigate } from '$app/navigation';
	import { navigating, page, updated } from '$app/state';
	import PageSkeleton from '#lib/components/PageSkeleton.svelte';
	import PullToRefresh from '#lib/components/PullToRefresh.svelte';
	import StaleNotice from '#lib/components/StaleNotice.svelte';
	import WaitingNotice from '#lib/components/WaitingNotice.svelte';
	import NowPlaying from '#lib/components/nowplaying/NowPlaying.svelte';
	import QuickActions from '#lib/components/QuickActions.svelte';
	import KodiSetupSheet from '#lib/components/KodiSetupSheet.svelte';
	import TabBar from '#lib/components/TabBar.svelte';
	import { np } from '#lib/nowplaying.svelte.ts';
	import { canGoBack, noteFirstPage } from '#lib/back.ts';
	import { canGrow, grown } from '#lib/grow.ts';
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
		const path = navigating.to.url.pathname;
		const timer = setTimeout(() => {
			// A tapped poster grows into the placeholders too, so a slow page still answers at once.
			if (!canGrow(path)) slow = true;
			else
				document.startViewTransition(() => {
					slow = true;
					return tick();
				});
		}, 250);
		const longTimer = setTimeout(() => (verySlow = true), 4000);
		return () => {
			clearTimeout(timer);
			clearTimeout(longTimer);
			slow = false;
			verySlow = false;
		};
	});

	/** A tapped poster grows into its page (black glass look). Everything else just changes. */
	onNavigate((navigation) => {
		if (!navigation.to || !canGrow(navigation.to.url.pathname)) return;
		return new Promise((ready) => {
			document.startViewTransition(async () => {
				ready();
				await navigation.complete;
				grown();
			});
		});
	});

	/** Pages without a tab have a Back button on phones: an app from the home screen may have no other. */
	const goBack = () => (canGoBack() ? history.back() : void goto(resolve('/')));
	afterNavigate(noteFirstPage);

	/**
	 * Pages that must fit the phone screen exactly, with no scrolling (the
	 * remote). The page fills the space between the header and the bottom bars.
	 */
	const fitScreen = $derived(page.url.pathname === '/remote');

	/** Phones: the page's name in the header, or null for pages with their own heading. */
	const phoneTitle = $derived(data.user ? headerTitle(page.url.pathname) : null);
	const onHome = $derived(page.url.pathname === '/');
	const backButton = $derived(!!data.user && !phoneTitle && !onHome && !fitScreen);

	// Keep the search box filled in while on the results page.
	const currentQuery = $derived(page.url.searchParams.get('q') ?? '');

	const nav = [
		{ href: resolve('/up-next'), label: 'Up Next' },
		{ href: resolve('/calendar'), label: 'Calendar' },
		{ href: resolve('/watchlist'), label: 'Watchlist' },
		{ href: resolve('/history'), label: 'History' },
		{ href: resolve('/discover'), label: 'Discover' },
		{ href: resolve('/remote'), label: 'Remote' },
		{ href: resolve('/settings'), label: 'Settings' },
		{ href: resolve('/more'), label: 'More' }
	];
</script>

<svelte:head>
	<link rel="icon" href="/icon.svg" type="image/svg+xml" />
</svelte:head>

{#if navigating.to}
	<div class="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden" aria-hidden="true">
		<div class="h-full w-1/3 animate-[loading_1s_ease-in-out_infinite] bg-accent"></div>
	</div>
{/if}

<!-- inert: nothing behind the full Now playing screen can be tapped or tabbed to. -->
<div
	inert={!!page.state.now}
	class="flex min-h-screen flex-col {fitScreen
		? 'max-sm:h-dvh max-sm:min-h-0 max-sm:overflow-hidden'
		: ''}"
>
	<!-- Home starts with its picture, so phones have no header there. -->
	<header class="z-10 sm:sticky sm:top-0 sm:bg-page {onHome && data.user ? 'max-sm:hidden' : ''}">
		<nav
			class="mx-auto flex max-w-6xl items-center gap-x-6 px-[18px] sm:px-4 sm:py-3 {fitScreen
				? 'max-sm:py-3'
				: 'max-sm:h-[60px]'} {backButton ? 'max-sm:mt-2 max-sm:mb-1.5 max-sm:h-[46px]' : ''}"
		>
			{#if phoneTitle}
				<h1 class="min-w-0 flex-1 truncate text-[27px] sm:hidden">{phoneTitle}</h1>
			{:else if backButton}
				<button
					type="button"
					onclick={goBack}
					aria-label="Back"
					class="-ml-0.5 flex h-[46px] w-[46px] items-center justify-center rounded-pic bg-on-art sm:hidden"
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
			{/if}
			<a
				href={resolve('/')}
				class="text-lg font-semibold max-sm:flex-1 {phoneTitle || backButton
					? 'max-sm:hidden'
					: ''}"
			>
				Watchdeck
			</a>
			{#if data.user}
				<form action={resolve('/search')} method="GET" class="hidden sm:block sm:flex-1">
					<input
						type="search"
						name="q"
						value={currentQuery}
						placeholder="Search films and TV…"
						aria-label="Search films and TV"
						class="w-full max-w-md rounded-pic border border-line bg-panel px-3 py-1.5 text-sm placeholder:text-ink-soft focus:border-ink focus:outline-none"
					/>
				</form>
				<div class="hidden gap-4 text-sm whitespace-nowrap sm:flex">
					{#each nav as link (link.href)}
						<a
							href={link.href}
							class={page.url.pathname.startsWith(link.href)
								? 'font-semibold text-selected-ink'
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
		class="mx-auto w-full max-w-6xl flex-1 pb-6 sm:px-4 sm:pt-8 {fitScreen
			? 'px-4 max-sm:flex max-sm:min-h-0 max-sm:flex-col max-sm:pt-4 max-sm:pb-[var(--bars)]'
			: 'px-3'}"
		style:--bars={`calc(var(--tabs) + ${np.playing || np.pending ? 'var(--mini) + ' : ''}10px)`}
	>
		{#if slow && navigating.to}
			{#if verySlow}
				<p class="mb-3 flex items-center gap-2 glass px-3 py-2 text-sm" role="status">
					<svg
						viewBox="0 0 24 24"
						class="h-4 w-4 shrink-0 animate-spin text-ink-soft"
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
			{#if data.waiting && !fitScreen}
				<!-- The reason once is enough when the line above already gives it. -->
				<WaitingNotice
					waiting={data.waiting}
					service={data.user?.service ?? 'your tracker'}
					showReason={data.waiting.reason !== data.stale?.message}
				/>
			{/if}
			{@render children()}
		{/if}
	</main>

	<footer class="px-4 py-6 text-center text-xs {fitScreen ? 'max-sm:hidden' : ''}">
		<p>
			{#if data.user?.service === 'Trakt'}
				Data via <a href="https://trakt.tv" class="underline">Trakt</a>. Watchdeck uses Trakt but is
				not endorsed or certified by Trakt.
			{:else}
				Data via <a href="https://mdblist.com" class="underline">MDBList</a>.
			{/if}
			This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming data from
			<a href="https://www.justwatch.com" class="underline">JustWatch</a>.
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
		class="fixed inset-x-3 z-[60] mx-auto flex min-h-12 max-w-md items-center gap-3 rounded-[14px] bg-raised px-4 py-1 font-medium text-ink shadow-lg ring-1 ring-line {np.playing ||
		np.pending
			? 'bottom-[calc(var(--tabs)+var(--mini)+10px)] sm:bottom-24'
			: 'bottom-[calc(var(--tabs)+10px)] sm:bottom-4'}"
	>
		{#if toast.error}
			<!-- Red alone no longer says "error": it's also the colour of play and dates. -->
			<svg
				viewBox="0 0 24 24"
				aria-hidden="true"
				class="h-6 w-6 shrink-0 fill-none stroke-current stroke-2 text-danger"
				stroke-linecap="round"
				stroke-linejoin="round"
			>
				<path d="M12 3 2 21h20L12 3ZM12 10v4M12 17.5v.01" />
			</svg>
		{/if}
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
				class="-mr-2 h-11 shrink-0 px-3 text-base font-semibold text-selected-ink"
			>
				{action.label}
			</button>
		{/if}
	</div>
{/if}
