<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { episodeCode, sendKodi, type KodiCommand, type KodiSummary } from '#lib/kodi.ts';
	import {
		chooseDevice,
		np,
		pollSoon,
		position,
		setDevice,
		startPolling
	} from '#lib/nowplaying.svelte.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import { showToast } from '#lib/toast.svelte.ts';

	/**
	 * Now playing (Phase 9): a bar at the bottom while Kodi plays something,
	 * expanding to a panel with seeking, subtitles, audio and next episode.
	 */

	const kodi = $derived(page.data.kodi as KodiSummary | null | undefined);
	const devices = $derived(kodi?.devices ?? []);
	const device = $derived(devices.find((d) => d.id === np.deviceId));

	// Poll only once a Kodi box exists, and follow the right box.
	$effect(() => {
		if (!devices.length) return;
		chooseDevice(devices, kodi?.defaultId ?? null);
		return startPolling();
	});

	let expanded = $state(false);

	// Close the controls panel whenever the page changes (0.9.3). Otherwise a
	// link tapped in the bar opens its page underneath the open panel, which
	// covers most of a phone screen, so it looks as if nothing happened.
	afterNavigate(() => {
		expanded = false;
	});
	let busy = $state(false);
	/** While dragging the scrub bar, show the drag position instead of Kodi's. */
	let dragging = $state<number | null>(null);

	const p = $derived(np.playing);
	const time = $derived(dragging ?? position());
	const percent = $derived(p?.total ? Math.min(100, (time / p.total) * 100) : 0);
	const poster = $derived(tmdbImage(p?.posterPath ?? null, 'w92'));
	const code = $derived(
		p?.season != null && p.episode != null ? episodeCode(p.season, p.episode) : ''
	);
	const heading = $derived(p?.type === 'episode' ? (p.showTitle ?? p.title) : (p?.title ?? ''));
	const subheading = $derived(p?.type === 'episode' ? `${code} · ${p.title}` : '');
	const link = $derived.by(() => {
		if (!p?.tmdbId || p.type === 'other') return null;
		return p.type === 'movie'
			? resolve('/movie/[id]', { id: String(p.tmdbId) })
			: resolve('/show/[id]', { id: String(p.tmdbId) });
	});

	// What's on Kodi now: the episode line opens its episode page (0.7.0),
	// e.g. to look up a guest star mid-episode.
	const episodeLink = $derived.by(() => {
		if (p?.type !== 'episode' || !p.tmdbId || p.season == null || p.episode == null) return null;
		return resolve('/show/[id]/season/[season]/episode/[episode]', {
			id: String(p.tmdbId),
			season: String(p.season),
			episode: String(p.episode)
		});
	});

	function clock(s: number): string {
		const t = Math.max(0, Math.floor(s));
		const h = Math.floor(t / 3600);
		const m = Math.floor((t % 3600) / 60);
		const sec = String(t % 60).padStart(2, '0');
		return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
	}

	async function run(cmd: KodiCommand) {
		if (!np.deviceId || busy) return;
		busy = true;
		try {
			const message = await sendKodi(np.deviceId, cmd);
			if (message) showToast(message);
		} catch (err) {
			showToast(`Kodi: ${err instanceof Error ? err.message : String(err)}`, true);
		} finally {
			busy = false;
			pollSoon(400);
		}
	}

	/**
	 * Subtitle timing: Kodi doesn't report its current delay, so keep a running total of
	 * what we've shifted for this video (in 0.1 s steps); it resets when the video changes.
	 */
	let delaySteps = $state(0);
	const videoKey = $derived(p ? `${p.title}|${p.season}|${p.episode}|${p.total}` : '');
	$effect(() => {
		void videoKey;
		delaySteps = 0;
	});

	async function shiftSubtitles(steps: number) {
		if (!np.deviceId || busy || steps === 0) return;
		busy = true;
		try {
			await sendKodi(np.deviceId, { command: 'subtitle-delay', steps });
			delaySteps += steps;
		} catch (err) {
			showToast(`Kodi: ${err instanceof Error ? err.message : String(err)}`, true);
		} finally {
			busy = false;
		}
	}

	const delayLabel = $derived(
		delaySteps === 0
			? 'In sync'
			: `${delaySteps > 0 ? '+' : '−'}${(Math.abs(delaySteps) / 10).toFixed(1)} s`
	);

	function toggle() {
		if (np.playing) {
			// Show the change straight away; the next poll confirms it.
			np.playing.time = position();
			np.polledAt = Date.now();
			np.playing.paused = !np.playing.paused;
		}
		void run({ command: 'toggle' });
	}

	function stop() {
		if (!confirm(`Stop ${heading}${code ? ` ${code}` : ''} on ${device?.name ?? 'Kodi'}?`)) return;
		expanded = false;
		void run({ command: 'stop' });
	}

	function nextEpisode() {
		if (!confirm(`Play the next episode of ${heading} on ${device?.name ?? 'Kodi'}?`)) return;
		expanded = false;
		np.pending = { what: `${heading} next episode`, until: Date.now() + 90_000 };
		void run({ command: 'next-episode' });
	}

	function seekBy(seconds: number) {
		if (np.playing) {
			np.playing.time = Math.max(0, position() + seconds);
			np.polledAt = Date.now();
		}
		void run({ command: 'seek', seconds });
	}

	function seekTo(seconds: number) {
		dragging = null;
		if (!p?.total) return;
		np.playing!.time = seconds;
		np.polledAt = Date.now();
		void run({ command: 'seek-to', percentage: (seconds / p.total) * 100 });
	}

	const iconButton =
		'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-200 hover:bg-zinc-800 disabled:opacity-50';
	/** Which panel section is open (one at a time). */
	let section = $state<'subs' | 'audio' | null>(null);
	const currentSubtitle = $derived(
		p?.subtitle === null || !p
			? 'Off'
			: (p.subtitles.find((t) => t.index === p.subtitle)?.label ?? 'On')
	);
	const currentAudio = $derived(p?.audio.find((t) => t.index === p.audioIndex)?.label ?? '');
	const rowButton = 'flex w-full items-center gap-3 px-3 py-3 text-left text-sm hover:bg-zinc-900';
	const option =
		'flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-zinc-900 disabled:opacity-60';

	const chip = (active: boolean) =>
		`rounded-full px-3 py-1 text-sm ring-1 ${active ? 'bg-red-600 text-white ring-red-500' : 'ring-zinc-700 hover:bg-zinc-800'}`;
</script>

{#snippet playIcon()}
	<svg viewBox="0 0 16 16" aria-hidden="true" class="h-4 w-4 fill-current">
		<path d="M4 2.5v11l9.5-5.5z" />
	</svg>
{/snippet}
{#snippet pauseIcon()}
	<svg viewBox="0 0 16 16" aria-hidden="true" class="h-4 w-4 fill-current">
		<path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z" />
	</svg>
{/snippet}
{#snippet chevronDown(open: boolean)}
	<svg
		viewBox="0 0 16 16"
		aria-hidden="true"
		class="h-4 w-4 shrink-0 fill-none stroke-current stroke-2 text-zinc-400 transition {open
			? 'rotate-180'
			: ''}"
	>
		<path d="M4 6l4 4 4-4" />
	</svg>
{/snippet}

{#snippet tick(on: boolean)}
	<span
		class="w-4 shrink-0 text-center {on ? 'text-red-500' : 'text-transparent'}"
		aria-hidden="true"
	>
		✓
	</span>{#if on}<span class="sr-only">(current)</span>{/if}
{/snippet}

{#snippet stopIcon()}
	<svg viewBox="0 0 16 16" aria-hidden="true" class="h-3.5 w-3.5 fill-current">
		<path d="M3 3h10v10H3z" />
	</svg>
{/snippet}

{#if p || np.pending}
	<!-- Spacer so the page can scroll clear of the bar (not on the fit-to-screen remote). -->
	<div
		class="h-20 {page.url.pathname === '/remote' ? 'max-sm:hidden' : ''}"
		aria-hidden="true"
	></div>
	<div
		class="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-zinc-800 bg-zinc-950/95 backdrop-blur sm:bottom-0"
		role="region"
		aria-label="Now playing on {device?.name ?? 'Kodi'}"
	>
		{#if expanded && p}
			<div class="mx-auto max-h-[70vh] max-w-3xl overflow-y-auto px-4 pt-4 pb-2">
				<div class="flex items-center justify-between gap-2">
					<p class="text-xs tracking-wide text-zinc-400 uppercase">
						Playing on {device?.name ?? 'Kodi'}
					</p>
					{#if devices.length > 1}
						<select
							value={np.deviceId}
							onchange={(e) => setDevice(e.currentTarget.value)}
							aria-label="Kodi box"
							class="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs"
						>
							{#each devices as d (d.id)}
								<option value={d.id}>{d.name}</option>
							{/each}
						</select>
					{/if}
				</div>

				{#if p.total}
					<input
						type="range"
						min="0"
						max={Math.round(p.total)}
						step="1"
						value={Math.round(time)}
						oninput={(e) => (dragging = Number(e.currentTarget.value))}
						onchange={(e) => seekTo(Number(e.currentTarget.value))}
						aria-label="Position"
						class="mt-3 w-full accent-red-600"
					/>
					<div class="flex justify-between text-xs text-zinc-400 tabular-nums">
						<span>{clock(time)}</span><span>−{clock(p.total - time)}</span>
					</div>
				{/if}

				<div class="mt-2 flex flex-wrap items-center justify-center gap-2">
					<button type="button" onclick={() => seekBy(-10)} disabled={busy} class={chip(false)}>
						−10 s
					</button>
					<button type="button" onclick={() => seekBy(30)} disabled={busy} class={chip(false)}>
						+30 s
					</button>
					{#if p.type === 'episode' && p.tmdbId}
						<button type="button" onclick={nextEpisode} disabled={busy} class={chip(false)}>
							Next episode
						</button>
					{/if}
					<a href={resolve('/remote')} onclick={() => (expanded = false)} class={chip(false)}>
						Remote
					</a>
				</div>

				<!-- Subtitles and Audio: one row each showing the current choice; tap to open (Phase 12). -->
				<div class="mt-4 divide-y divide-zinc-800 overflow-hidden rounded-lg ring-1 ring-zinc-800">
					<section>
						<button
							type="button"
							onclick={() => (section = section === 'subs' ? null : 'subs')}
							aria-expanded={section === 'subs'}
							class={rowButton}
						>
							<span class="font-medium">Subtitles</span>
							<span class="ml-auto truncate text-zinc-400">
								{currentSubtitle}{p.subtitle !== null && delaySteps ? ` · ${delayLabel}` : ''}
							</span>
							{@render chevronDown(section === 'subs')}
						</button>
						{#if section === 'subs'}
							<ul class="pb-1">
								<li>
									<button
										type="button"
										onclick={() => run({ command: 'subtitle', index: null })}
										disabled={busy}
										class={option}
									>
										{@render tick(p.subtitle === null)} Off
									</button>
								</li>
								{#each p.subtitles as s (s.index)}
									<li>
										<button
											type="button"
											onclick={() => run({ command: 'subtitle', index: s.index })}
											disabled={busy}
											class={option}
										>
											{@render tick(p.subtitle === s.index)}
											{s.label}
										</button>
									</li>
								{/each}
								<li>
									<button
										type="button"
										onclick={() => {
											void run({ command: 'subtitle-search' });
											showToast(`Subtitle search opened on ${device?.name ?? 'Kodi'}`);
										}}
										disabled={busy}
										class="{option} text-zinc-400"
									>
										<span class="w-4"></span> Search on TV…
									</button>
								</li>
							</ul>
							{#if p.subtitle !== null}
								<!-- Timing: − shows subtitles earlier, + later (Kodi's subtitle offset). -->
								<div class="border-t border-zinc-800 px-3 pt-2 pb-3">
									<div class="flex items-center justify-between text-xs text-zinc-400">
										<span>Timing · − if subtitles come late, + if early</span>
										{#if delaySteps !== 0}
											<button
												type="button"
												onclick={() => shiftSubtitles(-delaySteps)}
												disabled={busy}
												class="underline hover:text-white"
											>
												Reset
											</button>
										{/if}
									</div>
									<div
										class="mt-1.5 grid grid-cols-5 items-center gap-2"
										role="group"
										aria-label="Subtitle timing"
									>
										<button
											type="button"
											onclick={() => shiftSubtitles(-5)}
											disabled={busy}
											class={chip(false)}
											aria-label="Subtitles 0.5 seconds earlier"
										>
											−0.5
										</button>
										<button
											type="button"
											onclick={() => shiftSubtitles(-1)}
											disabled={busy}
											class={chip(false)}
											aria-label="Subtitles 0.1 seconds earlier"
										>
											−0.1
										</button>
										<span
											class="text-center text-sm tabular-nums {delaySteps
												? 'text-white'
												: 'text-zinc-400'}"
											aria-live="polite"
										>
											{delayLabel}
										</span>
										<button
											type="button"
											onclick={() => shiftSubtitles(1)}
											disabled={busy}
											class={chip(false)}
											aria-label="Subtitles 0.1 seconds later"
										>
											+0.1
										</button>
										<button
											type="button"
											onclick={() => shiftSubtitles(5)}
											disabled={busy}
											class={chip(false)}
											aria-label="Subtitles 0.5 seconds later"
										>
											+0.5
										</button>
									</div>
								</div>
							{/if}
						{/if}
					</section>

					{#if p.audio.length > 1}
						<section>
							<button
								type="button"
								onclick={() => (section = section === 'audio' ? null : 'audio')}
								aria-expanded={section === 'audio'}
								class={rowButton}
							>
								<span class="font-medium">Audio</span>
								<span class="ml-auto truncate text-zinc-400">{currentAudio}</span>
								{@render chevronDown(section === 'audio')}
							</button>
							{#if section === 'audio'}
								<ul class="pb-1">
									{#each p.audio as t (t.index)}
										<li>
											<button
												type="button"
												onclick={() => run({ command: 'audio', index: t.index })}
												disabled={busy}
												class={option}
											>
												{@render tick(p.audioIndex === t.index)}
												<span class="min-w-0">
													<span class="block">{t.label}</span>
													{#if t.detail}<span class="block truncate text-xs text-zinc-500">
															{t.detail}
														</span>{/if}
												</span>
											</button>
										</li>
									{/each}
								</ul>
							{/if}
						</section>
					{/if}
				</div>
			</div>
		{/if}

		<div class="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2">
			{#if p}
				<!-- The poster is a bigger target for the same page as the episode line,
				     or the film's page (0.9.3). -->
				{#if episodeLink ?? link}
					<a
						href={episodeLink ?? link}
						aria-label="Open {subheading || heading}"
						class="block h-14 w-10 shrink-0 overflow-hidden rounded bg-zinc-800"
					>
						{#if poster}<img src={poster} alt="" class="h-full w-full object-cover" />{/if}
					</a>
				{:else}
					<div class="h-14 w-10 shrink-0 overflow-hidden rounded bg-zinc-800">
						{#if poster}<img src={poster} alt="" class="h-full w-full object-cover" />{/if}
					</div>
				{/if}
				<div class="min-w-0 flex-1">
					{#if link}
						<a href={link} class="block truncate text-sm font-medium hover:underline">{heading}</a>
					{:else}
						<p class="truncate text-sm font-medium">{heading}</p>
					{/if}
					{#if episodeLink && subheading}
						<a href={episodeLink} class="block truncate text-xs text-zinc-400 hover:underline">
							{subheading}
						</a>
					{:else}
						<p class="truncate text-xs text-zinc-400">
							{subheading || (p.paused ? 'Paused' : `On ${device?.name ?? 'Kodi'}`)}
						</p>
					{/if}
					<div class="mt-1.5 flex items-center gap-2 text-[10px] text-zinc-500 tabular-nums">
						<span>{clock(time)}</span>
						<span class="h-1 flex-1 overflow-hidden rounded bg-zinc-800">
							<span class="block h-full bg-red-500" style="width: {percent}%"></span>
						</span>
						<span>{clock(p.total)}</span>
					</div>
				</div>
				<button
					type="button"
					onclick={toggle}
					disabled={busy}
					aria-label={p.paused ? 'Resume' : 'Pause'}
					class={iconButton}
				>
					{#if p.paused}{@render playIcon()}{:else}{@render pauseIcon()}{/if}
				</button>
				<button type="button" onclick={stop} disabled={busy} aria-label="Stop" class={iconButton}>
					{@render stopIcon()}
				</button>
				<button
					type="button"
					onclick={() => (expanded = !expanded)}
					aria-label={expanded ? 'Hide controls' : 'More controls'}
					aria-expanded={expanded}
					class={iconButton}
				>
					<svg
						viewBox="0 0 16 16"
						aria-hidden="true"
						class="h-4 w-4 fill-none stroke-current stroke-2 transition {expanded
							? 'rotate-180'
							: ''}"
					>
						<path d="M3.5 10l4.5-4.5 4.5 4.5" />
					</svg>
				</button>
			{:else if np.pending}
				<div class="h-14 w-10 shrink-0 animate-pulse rounded bg-zinc-800"></div>
				<div class="min-w-0 flex-1">
					<p class="truncate text-sm font-medium">{np.pending.what}</p>
					<p class="text-xs text-zinc-400">
						Finding a source on {device?.name ?? 'Kodi'}…
					</p>
				</div>
				<button
					type="button"
					onclick={() => (np.pending = null)}
					aria-label="Hide"
					class="{iconButton} text-zinc-500"
				>
					✕
				</button>
			{/if}
		</div>
	</div>
{/if}
