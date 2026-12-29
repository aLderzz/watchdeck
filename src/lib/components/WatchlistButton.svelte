<script lang="ts">
	import type { MediaType } from '#lib/media.ts';
	import { isFollowing, isListed, toggleWatchlist } from '#lib/watchlist.svelte.ts';

	/**
	 * One-tap +: adds a title to your watchlist and turns into a
	 * tick at once. A show you already follow has a tick you can't tap: adding it
	 * would do nothing useful (Trakt takes watched shows off the watchlist again).
	 * Hidden when the tracker couldn't say what's on the watchlist.
	 */
	type Props = { type: MediaType; id: number; title: string };
	let { type, id, title }: Props = $props();

	const listed = $derived(isListed(type, id));
	const following = $derived(isFollowing(type, id));
	const on = $derived(following || !!listed);
	// The square is 36 px, but the tap area around it is 48 px.
	const outer = 'flex h-12 w-12 shrink-0 items-center justify-center';
</script>

{#snippet square()}
	<span
		class="flex h-9 w-9 items-center justify-center rounded-pic {on
			? 'bg-selected text-selected-ink'
			: 'bg-on-art text-ink'}"
	>
		<svg
			viewBox="0 0 24 24"
			aria-hidden="true"
			class="h-5 w-5 fill-none stroke-current stroke-[2.4]"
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
