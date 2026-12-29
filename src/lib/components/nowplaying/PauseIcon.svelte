<script lang="ts">
	let { paused, size }: { paused: boolean; size: number } = $props();
</script>

<svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" class="fill-current">
	<path d={paused ? 'M4 2v12l9.5-6z' : 'M3.5 2h3v12h-3zM9.5 2h3v12h-3z'} />
</svg>
