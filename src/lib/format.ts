/** Small display helpers (browser-safe). */

/** 12345 → "12K", 2300263 → "2.3M". */
export function compactNumber(n: number): string {
	return new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 }).format(
		n
	);
}

/** "S02E04" → "S2 E4", and a binge drop "S03E01–E08" → "S3 E1–8" (TV guide look). */
export function plainCode(code: string): string {
	const m = /^S(\d+)E(\d+)(?:–E(\d+))?$/.exec(code);
	if (!m) return code;
	return `S${Number(m[1])} E${Number(m[2])}${m[3] ? `–${Number(m[3])}` : ''}`;
}
