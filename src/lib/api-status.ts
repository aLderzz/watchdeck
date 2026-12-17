/**
 * Shared (browser-safe) types describing the result of an external API call.
 * Lives outside lib/server so UI components can import it.
 */
export type ApiErrorKind =
	| 'missing_key' // env var not set
	| 'unauthorized' // key rejected (401/403)
	| 'rate_limited' // 429
	| 'network' // DNS, timeout, connection refused…
	| 'http'; // any other non-2xx response

/** Plain, serialisable result for passing from server load functions to pages. */
export type CheckResult<T> =
	{ ok: true; data: T } | { ok: false; kind: ApiErrorKind; message: string };
