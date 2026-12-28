<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	/**
	 * Phone navigation (Phase 10): a tab bar along the bottom, like most apps.
	 * Hidden from the sm breakpoint up, where the header links are shown instead.
	 * The TV guide look keeps these six and their symbols (its mock-ups show words).
	 */

	type Icon = 'upnext' | 'discover' | 'search' | 'calendar' | 'remote' | 'more';
	const tabs: { href: string; label: string; icon: Icon }[] = [
		{ href: resolve('/'), label: 'Home', icon: 'upnext' },
		{ href: resolve('/discover'), label: 'Discover', icon: 'discover' },
		{ href: resolve('/search'), label: 'Search', icon: 'search' },
		{ href: resolve('/calendar'), label: 'Calendar', icon: 'calendar' },
		{ href: resolve('/remote'), label: 'Remote', icon: 'remote' }
	];
	const more = [
		{ href: resolve('/up-next'), label: 'Up Next' },
		{ href: resolve('/watchlist'), label: 'Watchlist' },
		{ href: resolve('/history'), label: 'History' },
		{ href: resolve('/settings'), label: 'Settings' }
	];

	let moreOpen = $state(false);
	const path = $derived(page.url.pathname);
	const inMore = $derived(more.some((m) => path.startsWith(m.href)));

	// Close the More menu after navigating.
	$effect(() => {
		void path;
		moreOpen = false;
	});

	const tabClass = (active: boolean) =>
		`flex h-[54px] flex-col items-center justify-center gap-0.5 rounded-md ${active ? 'bg-page text-ink' : ''}`;
</script>

{#snippet icon(name: Icon)}
	<svg
		viewBox="0 0 24 24"
		aria-hidden="true"
		class="h-6 w-6 fill-none stroke-current stroke-[1.8]"
		stroke-linecap="round"
		stroke-linejoin="round"
	>
		{#if name === 'upnext'}
			<rect x="3" y="5" width="18" height="12" rx="2" /><path d="M10 9l4 2-4 2z" /><path
				d="M8 20h8"
			/>
		{:else if name === 'discover'}
			<circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5z" />
		{:else if name === 'search'}
			<circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" />
		{:else if name === 'calendar'}
			<rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" />
		{:else if name === 'remote'}
			<rect x="7" y="2.5" width="10" height="19" rx="3" /><circle cx="12" cy="9" r="2.2" /><path
				d="M10 15h4M10 18h4"
			/>
		{:else}
			<circle cx="5.5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle
				cx="18.5"
				cy="12"
				r="1.2"
			/>
		{/if}
	</svg>
{/snippet}

{#if moreOpen}
	<button
		type="button"
		aria-label="Close menu"
		onclick={() => (moreOpen = false)}
		class="fixed inset-0 z-40 bg-night/50 sm:hidden"
	></button>
	<div
		class="fixed right-0 bottom-[var(--tabs)] z-50 w-52 bg-pink px-4 pt-1 pb-2 text-ink sm:hidden"
	>
		{#each more as m (m.href)}
			<a
				href={m.href}
				aria-current={path.startsWith(m.href) ? 'page' : undefined}
				class="block border-line py-3 text-lg font-bold not-first:border-t-2 aria-[current]:underline"
			>
				{m.label}
			</a>
		{/each}
	</div>
{/if}

<nav
	aria-label="Main"
	class="fixed inset-x-0 bottom-0 z-40 bg-night pb-[env(safe-area-inset-bottom)] text-white sm:hidden"
>
	<div class="grid h-[66px] grid-cols-6 items-center px-1.5 text-xs font-semibold">
		{#each tabs as tab (tab.href)}
			{@const active = tab.href === '/' ? path === '/' : path.startsWith(tab.href)}
			<a href={tab.href} aria-current={active ? 'page' : undefined} class={tabClass(active)}>
				{@render icon(tab.icon)}
				{tab.label}
			</a>
		{/each}
		<button
			type="button"
			onclick={() => (moreOpen = !moreOpen)}
			aria-expanded={moreOpen}
			class={tabClass(inMore || moreOpen)}
		>
			{@render icon('more')}
			More
		</button>
	</div>
</nav>
