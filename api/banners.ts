/**
 * Vercel Node function for promo banner images.
 * POST prepares a public Blob upload, confirms the bytes, or deletes a banner.
 * The Firebase ID token is verified with Google's public certs. No service account.
 */
import { handleBannerRequest } from '../src/server/bannerHandler.ts';

export function POST(request: Request): Promise<Response> {
  return handleBannerRequest(request);
}

export default {
  fetch(request: Request): Promise<Response> {
    return handleBannerRequest(request);
  },
};
