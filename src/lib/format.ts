/** Small display helpers (browser-safe). */

/** 12345 → "12K", 2300263 → "2.3M". */
export function compactNumber(n: number): string {
	return new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 }).format(
		n
	);
}
