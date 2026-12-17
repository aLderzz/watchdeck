/**
 * Which tracking provider serves the current request (Trakt integration).
 * Each account uses one provider, picked by how it signed in: an MDBList API
 * key means MDBList, "Sign in with Trakt" means Trakt.
 */
import { viewer } from '../session';
import { mdblist } from './mdblist/index';
import { trakt } from './trakt/index';
import type { TrackingProvider } from './provider';

export type * from './provider';

export function provider(): TrackingProvider {
	switch (viewer().cred.kind) {
		case 'key':
			return mdblist;
		case 'trakt':
			return trakt;
	}
}
