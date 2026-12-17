/** A short message at the bottom of the screen (e.g. "Couldn't save: …"). */
export const toast = $state<{ message: string | null; error: boolean }>({
	message: null,
	error: false
});

let timer: ReturnType<typeof setTimeout> | undefined;

export function showToast(message: string, error = false) {
	toast.message = message;
	toast.error = error;
	clearTimeout(timer);
	timer = setTimeout(() => (toast.message = null), error ? 6000 : 3000);
}

/** Run a save; on failure show why, and return false so the caller can undo its optimistic change. */
export async function trySave(save: () => Promise<void>, success?: string): Promise<boolean> {
	try {
		await save();
		if (success) showToast(success);
		return true;
	} catch (err) {
		showToast(`Couldn't save: ${err instanceof Error ? err.message : String(err)}`, true);
		return false;
	}
}
