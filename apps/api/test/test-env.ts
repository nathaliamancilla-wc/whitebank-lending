/**
 * Test-only defaults, applied when a value is not already set (by CI or .env).
 * CI sets the same values in .github/workflows/ci.yml.
 */
export const TEST_ENV_DEFAULTS = {
  DATABASE_URL_TEST: 'postgres://whitebank:whitebank@localhost:5432/whitebank_lending_test',
  SESSION_SECRET: 'test-only-session-secret-0123456789abcdef',
  DEMO_PASSWORD: 'demo-password-for-tests',
} as const;
