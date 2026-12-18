<script lang="ts">
	import { onMount } from 'svelte';
	import type { UsageReport } from '#lib/server/providers/provider.ts';

	/**
	 * MDBList usage (0.9.7): what's left of today's 1,000 requests, what
	 * Watchdeck spent them on, when, and how many went somewhere else (POV,
	 * the MDBList website, or another copy of Watchdeck on the same key).
	 */
	let { usage }: { usage: UsageReport } = $props();

	// Times are shown in the phone's own time zone, so only once the page runs
	// in the browser (the server's zone may differ; StaleNotice does the same).
	let mounted = $state(false);
	onMount(() => (mounted = true));

	const today = $derived(usage.today);
	const seen = $derived(today.lastSeen);
	const used = $derived(seen ? seen.limit - seen.remaining : null);
	const low = $derived(seen !== undefined && seen.remaining < 200);

	const causes = $derived(
		usage.causes
			.map((c) => ({ ...c, count: today.byCause[c.id] ?? 0 }))
			.filter((c) => c.count > 0)
			.sort((a, b) => b.count - a.count)
	);
	const topCause = $derived(Math.max(1, ...causes.map((c) => c.count)));
	const topHour = $derived(Math.max(1, ...today.byHour));

	/** A UTC hour of today as a local clock time, e.g. "09:00". */
	function hourLabel(utcHour: number): string {
		const d = new Date(`${today.day}T${String(utcHour).padStart(2, '0')}:00:00Z`);
		return mounted
			? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
			: `${String(utcHour).padStart(2, '0')}:00 UTC`;
	}

	function timeLabel(iso: string | null): string {
		if (!iso) return 'midnight UTC';
		const d = new Date(iso);
		return mounted
			? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
			: `${d.toISOString().slice(11, 16)} UTC`;
	}

	function dayLabel(day: string): string {
		if (!mounted) return day;
		const d = new Date(`${day}T12:00:00Z`);
		return d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
	}

	// Tapping an hour's bar says how many requests it had (no hover on phones).
	let picked = $state<number | null>(null);
	const n = (x: number) => x.toLocaleString();
</script>

<section class="rounded-lg border border-zinc-800 bg-zinc-900 p-5 md:col-span-2">
	<header class="mb-4">
		<h2 class="text-lg font-semibold">MDBList usage today</h2>
		<p class="text-xs text-zinc-400">Counted by this copy of Watchdeck, since midnight UTC.</p>
	</header>

	{#if seen && used !== null}
		<div class="mb-1 flex items-baseline justify-between gap-3 text-sm">
			<span>
				<span class="text-2xl font-semibold">{n(seen.remaining)}</span>
				<span class="text-zinc-400">of {n(seen.limit)} left</span>
			</span>
			<span class="text-xs text-zinc-400">Resets {timeLabel(seen.resetsAt)}</span>
		</div>
		<div
			class="h-2 overflow-hidden rounded-full bg-zinc-800"
			role="meter"
			aria-label="MDBList requests used today"
			aria-valuemin="0"
			aria-valuemax={seen.limit}
			aria-valuenow={used}
		>
			<div
				class="h-full rounded-full {low ? 'bg-amber-500' : 'bg-sky-500'}"
				style:width="{Math.min(100, (used / seen.limit) * 100)}%"
			></div>
		</div>
		{#if low}
			<p class="mt-1.5 text-xs text-amber-400">Running low: ratings pause below 200.</p>
		{/if}
	{/if}

	<dl class="mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
		<dt class="text-zinc-400">Sent by Watchdeck</dt>
		<dd class="text-right tabular-nums">{n(today.total)}</dd>
		{#if today.background}
			<dt class="pl-3 text-zinc-400">of which in the background</dt>
			<dd class="text-right tabular-nums">{n(today.background)}</dd>
		{/if}
		<dt class="text-zinc-400">Used elsewhere</dt>
		<dd class="text-right tabular-nums">{usage.elsewhere === null ? '—' : n(usage.elsewhere)}</dd>
	</dl>
	<p class="mt-1 text-xs text-zinc-500">
		"Elsewhere" is POV, the MDBList website, or another copy of Watchdeck (such as the dev server)
		using the same API key.
	</p>

	{#if causes.length}
		<h3 class="mt-5 mb-2 text-sm font-semibold">What they were for</h3>
		<ul class="space-y-1.5 text-sm">
			{#each causes as cause (cause.id)}
				<li class="grid grid-cols-[8.5rem_1fr_2.5rem] items-center gap-2">
					<span class="truncate text-zinc-300">{cause.label}</span>
					<span class="h-2 rounded-r bg-zinc-800">
						<span
							class="block h-full rounded-r bg-sky-500"
							style:width="{(cause.count / topCause) * 100}%"
						></span>
					</span>
					<span class="text-right tabular-nums">{n(cause.count)}</span>
				</li>
			{/each}
		</ul>

		<h3 class="mt-5 mb-2 text-sm font-semibold">By hour</h3>
		<div class="flex h-16 items-end gap-0.5" role="group" aria-label="Requests by hour">
			{#each today.byHour as count, hour (hour)}
				<button
					type="button"
					class="flex h-full flex-1 items-end"
					aria-label="{hourLabel(hour)}: {count} requests"
					onclick={() => (picked = picked === hour ? null : hour)}
				>
					<span
						class="block w-full rounded-t-sm {!count
							? 'bg-zinc-700'
							: picked === hour
								? 'bg-sky-300'
								: 'bg-sky-500'}"
						style:height={count ? `${Math.max(6, (count / topHour) * 100)}%` : '1px'}
					></span>
				</button>
			{/each}
		</div>
		<div class="mt-1 flex justify-between text-[11px] text-zinc-500">
			<span>{hourLabel(0)}</span>
			<span>{hourLabel(12)}</span>
			<span>{hourLabel(23)}</span>
		</div>
		<p class="mt-1 h-4 text-xs text-zinc-400">
			{#if picked !== null}
				{hourLabel(picked)}: {n(today.byHour[picked])} requests
			{:else}
				Tap a bar for its hour.
			{/if}
		</p>
	{:else}
		<p class="mt-4 text-sm text-zinc-400">No requests yet today.</p>
	{/if}

	{#if usage.days.length}
		<h3 class="mt-5 mb-2 text-sm font-semibold">Earlier days</h3>
		<table class="w-full text-sm">
			<thead class="text-xs text-zinc-500">
				<tr>
					<th class="text-left font-normal">Day</th>
					<th class="text-right font-normal">Watchdeck</th>
					<th class="text-right font-normal">Elsewhere</th>
				</tr>
			</thead>
			<tbody>
				{#each usage.days as day (day.day)}
					<tr>
						<td class="text-zinc-300">{dayLabel(day.day)}</td>
						<td class="text-right tabular-nums">{n(day.total)}</td>
						<td class="text-right tabular-nums">
							{day.elsewhere === null ? '—' : n(day.elsewhere)}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{/if}
</section>
