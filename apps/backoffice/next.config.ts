import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { NextConfig } from 'next';

// Next loads .env only from this app's folder; the repo keeps one shared .env
// at the root (like the API). Values already set in the environment win.
const rootEnv = resolve(process.cwd(), '../../.env');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

/** Where the API lives. Fixed at build time for the rewrite below. */
const apiUrl = (process.env.API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  /**
   * Same-origin API proxy (design D7): the browser only talks to the console's
   * origin, so the session cookie is first-party and the API needs no CORS.
   */
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl}/:path*` }];
  },
};

export default nextConfig;
