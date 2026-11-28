/**
 * The one place that decides which database the API talks to:
 * the test database when NODE_ENV=test, otherwise the development one.
 */
export function databaseUrl(env: Record<string, string | undefined> = process.env): string {
  const key = env.NODE_ENV === 'test' ? 'DATABASE_URL_TEST' : 'DATABASE_URL';
  const url = env[key];
  if (!url) throw new Error(`${key} is not set. Copy .env.example to .env.`);
  return url;
}
