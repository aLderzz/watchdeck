<script lang="ts">
	import type { MediaType } from '#lib/media.ts';
	import { isFollowing, isListed, toggleWatchlist } from '#lib/watchlist.svelte.ts';

	/**
	 * One-tap + (TV guide look): adds a title to your watchlist and turns into a
	 * tick at once. A show you already follow has a tick you can't tap: adding it
	 * would do nothing useful (Trakt takes watched shows off the watchlist again).
	 * Hidden when the tracker couldn't say what's on the watchlist.
	 */
	type Props = {
		type: MediaType;
		id: number;
		title: string;
		/** `large`: the whole 48 px tap area is filled (an actor's titles). */
		large?: boolean;
	};
	let { type, id, title, large = false }: Props = $props();

	const listed = $derived(isListed(type, id));
	const following = $derived(isFollowing(type, id));
	const on = $derived(following || !!listed);
	// The square is 36 px, but the tap area around it is 46 px.
	const outer = $derived(
		`flex shrink-0 items-center justify-center ${large ? 'h-12 w-12' : 'h-[46px] w-[46px]'}`
	);
</script>

{#snippet square()}
	<span
		class="flex items-center justify-center rounded-md {large ? 'h-12 w-12' : 'h-9 w-9'} {on
			? 'bg-night text-page'
			: 'bg-white text-ink'}"
	>
		<svg
			viewBox="0 0 24 24"
			aria-hidden="true"
			class="{large ? 'h-6 w-6' : 'h-[21px] w-[21px]'} fill-none stroke-current stroke-3"
			stroke-linecap="round"
			stroke-linejoin="round"
		>
			<path d={on ? 'M5 12.5l4.5 4.5L19 7.5' : 'M12 5v14M5 12h14'} />
		</svg>
	</span>
{/snippet}

{#if listed !== null}
	{#if following}
		<span class={outer} role="img" aria-label="You’re following {title}">{@render square()}</span>
	{:else}
		<button
			type="button"
			onclick={() => toggleWatchlist({ type, id, title })}
			aria-pressed={on}
			aria-label="{title}: on your watchlist"
			title={on ? 'Remove from watchlist' : 'Add to watchlist'}
			class={outer}
		>
			{@render square()}
		</button>
	{/if}
{/if}
