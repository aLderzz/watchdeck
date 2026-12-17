/**
 * Which tracking provider serves the current request (Trakt integration,
 * session 1). Each account uses one provider, picked by how it signed in:
 * today everyone signs in with an MDBList API key, so it's always MDBList.
 * Trakt sign-ins will choose the Trakt provider here.
 */
import { viewer } from '../session';
import { mdblist } from './mdblist/index';
import type { TrackingProvider } from './provider';

export type * from './provider';

export function provider(): TrackingProvider {
	switch (viewer().cred.kind) {
		case 'key':
			return mdblist;
	}
}
