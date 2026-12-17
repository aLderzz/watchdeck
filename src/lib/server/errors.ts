/**
 * Errors from external APIs, reduced to a small set of kinds the UI can explain.
 *
 * The message is always safe to show and log: it never contains the request URL
 * (MDBList puts the API key in the query string) or the raw upstream error.
 */
import type { ApiErrorKind, CheckResult } from '#lib/api-status.ts';

export class ApiError extends Error {
	constructor(
		public readonly service: string,
		public readonly kind: ApiErrorKind,
		message: string,
		public readonly status?: number
	) {
		super(message);
		this.name = 'ApiError';
	}
}

/** Map a non-2xx HTTP status to an ApiError. */
export function errorFromStatus(service: string, status: number): ApiError {
	if (status === 401 || status === 403) {
		return new ApiError(
			service,
			'unauthorized',
			`${service} rejected the API key (HTTP ${status}).`,
			status
		);
	}
	if (status === 429) {
		return new ApiError(
			service,
			'rate_limited',
			`${service} rate limit reached (HTTP 429).`,
			status
		);
	}
	return new ApiError(service, 'http', `${service} returned HTTP ${status}.`, status);
}

/** Wrap fetch so network failures become ApiErrors without leaking the URL. */
export async function safeFetch(service: string, url: URL, init?: RequestInit): Promise<Response> {
	try {
		return await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
	} catch (err) {
		const timedOut = err instanceof DOMException && err.name === 'TimeoutError';
		throw new ApiError(
			service,
			'network',
			timedOut ? `${service} did not respond within 10 seconds.` : `Could not reach ${service}.`
		);
	}
}

/** Run an API call and turn any error into a CheckResult the page can render. */
export async function check<T>(fn: () => Promise<T>): Promise<CheckResult<T>> {
	try {
		return { ok: true, data: await fn() };
	} catch (err) {
		if (err instanceof ApiError) return { ok: false, kind: err.kind, message: err.message };
		console.error('Unexpected error during API check:', err);
		return { ok: false, kind: 'http', message: 'Unexpected error — see server log.' };
	}
}
