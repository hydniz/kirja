import type { TokenStore } from '@/data/api-client';

/** Browsers keep the session in httpOnly cookies, out of reach for scripts. */
export const tokenStore: TokenStore | null = null;
