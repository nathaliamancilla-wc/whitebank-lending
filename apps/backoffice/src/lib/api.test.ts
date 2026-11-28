import { describe, expect, it } from 'vitest';
import { apiBaseUrl, fetchApiHealth } from './api';

describe('apiBaseUrl', () => {
  it('prefers the server-side API_URL and strips trailing slashes', () => {
    expect(apiBaseUrl({ API_URL: 'http://api:4000//', NEXT_PUBLIC_API_URL: 'http://x' })).toBe('http://api:4000');
  });

  it('falls back to localhost', () => {
    expect(apiBaseUrl({})).toBe('http://localhost:4000');
  });
});

describe('fetchApiHealth', () => {
  it('reports a healthy API', async () => {
    const fake = (async () => new Response(JSON.stringify({ status: 'ok' }), { status: 200 })) as typeof fetch;
    expect(await fetchApiHealth(fake, 'http://api')).toEqual({ reachable: true, status: 'ok' });
  });

  it('reports a non-2xx answer without throwing', async () => {
    const fake = (async () => new Response('nope', { status: 503 })) as typeof fetch;
    expect(await fetchApiHealth(fake, 'http://api')).toEqual({ reachable: false, reason: 'API answered 503' });
  });

  it('reports a network failure without throwing', async () => {
    const fake = (async () => {
      throw new TypeError('fetch failed');
    }) as typeof fetch;
    expect(await fetchApiHealth(fake, 'http://api')).toEqual({ reachable: false, reason: 'API is not reachable' });
  });
});
