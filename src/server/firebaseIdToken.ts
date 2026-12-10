/**
 * Verify a Firebase ID token without a service account.
 * The signature is checked against Google's public securetoken JWKS.
 * Relative imports need a .ts extension. Vercel compiles each file on its own.
 */
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import appletConfig from '../../firebase-applet-config.json' with { type: 'json' };

export interface FirebaseIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
}

const JWKS_URL = new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');

let remoteKeys: JWTVerifyGetKey | null = null;

function googleSecureTokenKeys(): JWTVerifyGetKey {
  if (!remoteKeys) remoteKeys = createRemoteJWKSet(JWKS_URL);
  return remoteKeys;
}

export async function verifyFirebaseIdToken(
  idToken: string,
  options: { projectId?: string; getKey?: JWTVerifyGetKey } = {}
): Promise<FirebaseIdentity> {
  const projectId = options.projectId || appletConfig.projectId;
  const { payload } = await jwtVerify(idToken, options.getKey ?? googleSecureTokenKeys(), {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
    algorithms: ['RS256'],
  });
  const uid = typeof payload.sub === 'string' ? payload.sub : '';
  if (!uid) throw new Error('token');
  return {
    uid,
    email: typeof payload.email === 'string' ? payload.email : '',
    emailVerified: payload.email_verified === true,
  };
}
