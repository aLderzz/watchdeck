<script lang="ts">
	import { np } from '#lib/nowplaying.svelte.ts';
	import { closeScreen, deviceName, player, run, shiftSubtitles } from '#lib/player.svelte.ts';
	import { showToast } from '#lib/toast.svelte.ts';

	/** Subtitles (with their timing) or audio, in a sheet over Now playing. */
	let { kind }: { kind: 'subtitles' | 'audio' } = $props();

	const p = $derived(np.playing);
	const delay = $derived(
		player.delaySteps === 0
			? 'In sync'
			: `${player.delaySteps > 0 ? '+' : '−'}${(Math.abs(player.delaySteps) / 10).toFixed(1)} s`
	);

	const shifts = [
		{ steps: -5, label: '−0.5', name: 'Subtitles 0.5 seconds earlier' },
		{ steps: -1, label: '−0.1', name: 'Subtitles 0.1 seconds earlier' },
		{ steps: 1, label: '+0.1', name: 'Subtitles 0.1 seconds later' },
		{ steps: 5, label: '+0.5', name: 'Subtitles 0.5 seconds later' }
	];
	const step = 'h-11 rounded-pic bg-raised text-base font-semibold ring-1 ring-line';
</script>

{#snippet row(label: string, on: boolean, choose: () => void, detail?: string)}
	<li>
		<button
			type="button"
			onclick={choose}
			disabled={player.busy}
			aria-pressed={on}
			class="flex min-h-[52px] w-full items-center gap-3 border-t border-line py-1.5 text-left"
		>
			<span class="min-w-0 flex-1">
				<span class="block text-[17px] {on ? 'font-semibold text-selected-ink' : ''}">{label}</span>
				{#if detail}<span class="block truncate text-sm">{detail}</span>{/if}
			</span>
			{#if on}
				<svg
					viewBox="0 0 24 24"
					aria-hidden="true"
					class="h-6 w-6 shrink-0 fill-none stroke-current stroke-[2.4] text-selected-ink"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<path d="M5 12.5l4.5 4.5L19 7.5" />
				</svg>
			{/if}
		</button>
	</li>
{/snippet}

{#if p}
	<div
		class="absolute inset-x-0 bottom-0 max-h-[80%] overflow-y-auto overscroll-contain rounded-t-[20px] bg-panel px-[18px] pt-3.5 pb-[calc(16px+env(safe-area-inset-bottom))] text-ink"
	>
		<div class="mb-1.5 flex items-center justify-between">
			<h2 class="text-xl">{kind === 'audio' ? 'Audio' : 'Subtitles'}</h2>
			<button type="button" onclick={closeScreen} class="-mr-3 h-11 px-3 text-base font-semibold">
				Done
			</button>
		</div>
		<ul>
			{#if kind === 'audio'}
				{#each p.audio as t (t.index)}
					{@render row(
						t.label,
						p.audioIndex === t.index,
						() => run({ command: 'audio', index: t.index }),
						t.detail
					)}
				{/each}
			{:else}
				{@render row('Off', p.subtitle === null, () => run({ command: 'subtitle', index: null }))}
				{#each p.subtitles as t (t.index)}
					{@render row(t.label, p.subtitle === t.index, () =>
						run({ command: 'subtitle', index: t.index })
					)}
				{/each}
				{@render row('Search on the TV', false, () => {
					run({ command: 'subtitle-search' });
					showToast(`Subtitle search opened on ${deviceName()}`);
				})}
			{/if}
		</ul>
		{#if kind === 'subtitles' && p.subtitle !== null}
			<div class="border-t border-line pt-2.5">
				<div class="flex h-9 items-center justify-between">
					<span class="text-[17px] font-semibold" aria-live="polite">Timing: {delay}</span>
					{#if player.delaySteps}
						<button
							type="button"
							onclick={() => shiftSubtitles(-player.delaySteps)}
							disabled={player.busy}
							class="h-9 font-semibold underline"
						>
							Reset
						</button>
					{/if}
				</div>
				<p class="mb-2 text-sm">Tap − if they come late, + if they come early.</p>
				<div class="grid grid-cols-4 gap-2" role="group" aria-label="Subtitle timing">
					{#each shifts as s (s.steps)}
						<button
							type="button"
							onclick={() => shiftSubtitles(s.steps)}
							disabled={player.busy}
							aria-label={s.name}
							class={step}
						>
							{s.label}
						</button>
					{/each}
				</div>
			</div>
		{/if}
	</div>
{/if}
