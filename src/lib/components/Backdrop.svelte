<script lang="ts">
	/**
	 * The artwork behind a page, blurred and nearly grey (black glass look). It
	 * stays still while the page scrolls, so the browser blurs it once and reuses
	 * the result. Pass a picture the page shows anyway: it's downloaded only once.
	 * No picture leaves the plain page colour.
	 */
	type Props = {
		src: string | null;
		/** Inside a box (the player) instead of behind the whole page. */
		boxed?: boolean;
	};
	let { src, boxed = false }: Props = $props();
</script>

{#if src}
	<div
		class="pointer-events-none {boxed ? 'absolute' : 'fixed'} inset-0 -z-10 overflow-hidden"
		aria-hidden="true"
	>
		<!-- Bigger than the screen, so the blur's soft edge stays out of sight. -->
		<img
			{src}
			alt=""
			class="absolute -inset-[60px] h-[calc(100%+120px)] w-[calc(100%+120px)] max-w-none object-cover opacity-[.24] [filter:blur(44px)_grayscale(.72)]"
		/>
	</div>
{/if}
