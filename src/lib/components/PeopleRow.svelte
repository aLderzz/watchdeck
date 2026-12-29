<script lang="ts">
	import { resolve } from '$app/paths';
	import { tmdbImage } from '#lib/tmdb-image.ts';

	/** A sideways row of actors, inside a panel (title and episode pages). */
	type Props = {
		people: { id: number; name: string; character: string; profilePath: string | null }[];
	};
	let { people }: Props = $props();
</script>

<div class="-mx-3.5 flex [scrollbar-width:none] gap-3 overflow-x-auto px-3.5">
	{#each people as person (person.id)}
		{@const photo = tmdbImage(person.profilePath, 'w185')}
		<a href={resolve('/person/[id]', { id: String(person.id) })} class="w-[104px] shrink-0">
			<span class="block h-[104px] overflow-hidden rounded-pic bg-raised">
				{#if photo}
					<img
						src={photo}
						alt=""
						loading="lazy"
						class="h-full w-full object-cover object-[50%_25%]"
					/>
				{/if}
			</span>
			<span class="mt-1.5 block truncate text-[15px] leading-tight font-semibold">
				{person.name}
			</span>
			<span class="block truncate text-sm text-ink-soft">{person.character}</span>
		</a>
	{/each}
</div>
