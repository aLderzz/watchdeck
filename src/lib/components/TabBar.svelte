<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	/**
	 * Phone navigation (Phase 10; words instead of icons since the TV guide
	 * look). Hidden from the sm breakpoint up, where the header links are shown
	 * instead. Search is in the header, and Remote opens from Now playing; it's
	 * in More as well, for when nothing is playing.
	 */
	const tabs = [
		{ href: resolve('/'), label: 'Home' },
		{ href: resolve('/discover'), label: 'Discover' },
		{ href: resolve('/calendar'), label: 'Calendar' },
		{ href: resolve('/watchlist'), label: 'Watchlist' }
	];
	const more = [
		{ href: resolve('/up-next'), label: 'Up Next' },
		{ href: resolve('/history'), label: 'History' },
		{ href: resolve('/remote'), label: 'Remote' },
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

	const tab = (active: boolean) =>
		`flex h-11 items-center justify-center rounded-md ${active ? 'bg-page text-ink' : ''}`;
</script>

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
	<div class="grid h-[66px] grid-cols-5 items-center px-1.5 text-sm font-semibold">
		{#each tabs as t (t.href)}
			{@const active = t.href === '/' ? path === '/' : path.startsWith(t.href)}
			<a href={t.href} aria-current={active ? 'page' : undefined} class={tab(active)}>{t.label}</a>
		{/each}
		<button
			type="button"
			onclick={() => (moreOpen = !moreOpen)}
			aria-expanded={moreOpen}
			class={tab(inMore || moreOpen)}
		>
			More
		</button>
	</div>
</nav>
