/** A short message at the bottom of the screen (e.g. "Couldn't save: …"). */
export type ToastAction = { label: string; run: () => void };

export const toast = $state<{
	message: string | null;
	error: boolean;
	/** One button beside the message, e.g. Undo (one-tap +). */
	action: ToastAction | null;
}>({ message: null, error: false, action: null });

let timer: ReturnType<typeof setTimeout> | undefined;

export function hideToast() {
	clearTimeout(timer);
	toast.message = null;
	toast.action = null;
}

export function showToast(message: string, error = false, action: ToastAction | null = null) {
	toast.message = message;
	toast.error = error;
	toast.action = action;
	clearTimeout(timer);
	// Longer when there's something to read or tap.
	timer = setTimeout(hideToast, error || action ? 6000 : 3000);
}

/** Run a save; on failure show why, and return false so the caller can undo its optimistic change. */
export async function trySave(save: () => Promise<unknown>, success?: string): Promise<boolean> {
	try {
		const saved = (await save()) as { waiting?: string | null } | undefined;
		// Kept on the box because the service can't be reached: say so, whatever it was.
		if (saved?.waiting) showToast(`Saved, waiting for ${saved.waiting}`);
		else if (success) showToast(success);
		return true;
	} catch (err) {
		showToast(`Couldn't save: ${err instanceof Error ? err.message : String(err)}`, true);
		return false;
	}
}
