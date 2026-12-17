/**
 * Where Watchdeck keeps the little it saves itself: Trakt sign-ins and Discover
 * layouts. Kept apart from the cache folder, so clearing caches loses nothing.
 * On the Kodi box this is inside the add-on's profile, which survives updates.
 */
import path from 'node:path';
import * as env from '$app/env/private';

export const DATA_DIR = path.resolve(env.DATA_DIR ?? 'data');
