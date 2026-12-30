<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { removeWaiting, retryWaiting, type WaitingSummary } from '#lib/edit.ts';
	import { showToast } from '#lib/toast.svelte.ts';

	/**
	 * "2 changes waiting for MDBList": saved on the box because the service
	 * couldn't be reached. While the app is open this asks the server to try
	 * again, which is the only way MDBList ones go out (its key is only in this
	 * phone's cookie). The server decides whether it's too soon to try.
	 */
	type Props = { waiting: WaitingSummary; service: string; showReason?: boolean };
	let { waiting, service, showReason = true }: Props = $props();

	const EVERY = 60_000;
	let trying = $state(false);

	async function run(ask: () => Promise<WaitingSummary | null>, tapped: boolean) {
		if (trying) return;
		trying = true;
		const before = waiting.count;
		try {
			const left = await ask();
			if (before && !left?.count && !left?.failed.length) showToast(`Saved to ${service}`);
			else if (tapped && left?.count) showToast(left.reason ?? `Still waiting for ${service}.`);
			// Reload only if something went through: a failed try changes nothing on the page.
			if ((left?.count ?? 0) !== before || (left?.failed.length ?? 0) !== waiting.failed.length) {
				await invalidateAll();
			}
		} catch {
			// The box itself can't be reached; the next try may.
			if (tapped) showToast("Couldn't reach Watchdeck.", true);
		} finally {
			trying = false;
		}
	}

	const some = $derived(waiting.count > 0);
	$effect(() => {
		if (!some) return;
		const retry = () => {
			if (!document.hidden) void run(() => retryWaiting(), false);
		};
		// Soon after opening the app, then every minute, and on coming back to it.
		const soon = setTimeout(retry, 1500);
		const timer = setInterval(retry, EVERY);
		document.addEventListener('visibilitychange', retry);
		return () => {
			clearTimeout(soon);
			clearInterval(timer);
			document.removeEventListener('visibilitychange', retry);
		};
	});

	const button =
		'-my-1 min-h-11 shrink-0 px-2 text-[15px] font-semibold text-selected-ink disabled:opacity-60';
</script>

{#if waiting.count}
	<div class="mb-3 flex items-center gap-2 glass px-3 py-2 text-sm text-ink" role="status">
		<span class="min-w-0 flex-1">
			Saved here: {waiting.count}
			{waiting.count === 1 ? 'change' : 'changes'} waiting for {service}.
			{(showReason && waiting.reason) || ''}
		</span>
		<button
			type="button"
			disabled={trying}
			onclick={() => run(() => retryWaiting(true), true)}
			class={button}
		>
			{trying ? 'Trying…' : 'Try now'}
		</button>
	</div>
{/if}
{#each waiting.failed as f (f.id)}
	<div class="mb-3 flex items-center gap-2 glass px-3 py-2 text-sm text-ink" role="alert">
		<span class="min-w-0 flex-1">A change couldn’t be saved: {f.message}</span>
		<button type="button" onclick={() => run(() => removeWaiting(f.id), false)} class={button}>
			Dismiss
		</button>
	</div>
{/each}
