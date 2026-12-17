/**
 * Rating sources from MDBList and how to display each one (browser-safe).
 * MDBList's `value` is in each site's own scale, e.g. IMDb 8.7/10, Letterboxd 4.2/5.
 */
export type Rating = { source: string; value: number; votes: number | null };

export type TitleRatings = {
	/** MDBList's combined score, 0–100. */
	score: number | null;
	ratings: Rating[];
};

type SourceInfo = { label: string; format: (v: number) => string };

const outOf = (max: number) => (v: number) => `${v}/${max}`;
const percent = (v: number) => `${v}%`;

const SOURCES: Record<string, SourceInfo> = {
	imdb: { label: 'IMDb', format: outOf(10) },
	tomatoes: { label: 'Rotten Tomatoes', format: percent },
	popcorn: { label: 'RT Audience', format: percent },
	metacritic: { label: 'Metacritic', format: String },
	metacriticuser: { label: 'Metacritic users', format: outOf(10) },
	letterboxd: { label: 'Letterboxd', format: outOf(5) },
	trakt: { label: 'Trakt', format: percent },
	tmdb: { label: 'TMDB', format: percent },
	rogerebert: { label: 'Roger Ebert', format: outOf(4) },
	myanimelist: { label: 'MyAnimeList', format: outOf(10) }
};

export function describeRating(r: Rating): { label: string; text: string } {
	const info = SOURCES[r.source];
	return info
		? { label: info.label, text: info.format(r.value) }
		: { label: r.source, text: String(r.value) };
}
