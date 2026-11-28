import { createHmac } from 'node:crypto';
import type { INestApplication, ModuleMetadata } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request, { type Response, type Test as SupertestRequest } from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { AUTH_CONFIG, type AuthConfig, SESSION_COOKIE, SESSION_TTL_SECONDS } from '../src/auth/auth.config';

export const DEMO_PASSWORD = (): string => process.env.DEMO_PASSWORD as string;

/**
 * A fresh Nest app (and so fresh in-memory throttler storage) wired exactly
 * like main.ts. Each `describe` creates its own, so rate limits never carry over.
 */
export async function createTestApp(
  options: {
    authConfig?: AuthConfig;
    imports?: ModuleMetadata['imports'];
    /** Runs after configureApp and before init (e.g. mounting docs, as main.ts does before listen). */
    beforeInit?: (app: INestApplication) => void;
  } = {},
): Promise<INestApplication> {
  let builder = Test.createTestingModule({ imports: [AppModule, ...(options.imports ?? [])] });
  if (options.authConfig) builder = builder.overrideProvider(AUTH_CONFIG).useValue(options.authConfig);
  const app = (await builder.compile()).createNestApplication<NestExpressApplication>();
  configureApp(app);
  options.beforeInit?.(app);
  await app.init();
  return app;
}

export function signIn(app: INestApplication, username: unknown, password: unknown = DEMO_PASSWORD()): SupertestRequest {
  return request(app.getHttpServer()).post('/auth/sign-in').send({ username, password });
}

export function setCookies(res: Response): string[] {
  const raw = res.headers['set-cookie'] as unknown;
  return Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
}

/** The `wb_session=<token>` pair to send back, or undefined if none was set. */
export function sessionCookie(res: Response): string | undefined {
  return setCookies(res)
    .find((c) => c.startsWith(`${SESSION_COOKIE}=`))
    ?.split(';')[0];
}

export function tokenOf(cookie: string): string {
  return cookie.slice(`${SESSION_COOKIE}=`.length);
}

/** A correctly signed session token that expired a minute ago. */
export function expiredSessionCookie(userId: string, role: string): string {
  const iat = Math.floor(Date.now() / 1000) - SESSION_TTL_SECONDS - 60;
  const token = new JwtService({ secret: process.env.SESSION_SECRET }).sign(
    { sub: userId, role, iat, exp: iat + SESSION_TTL_SECONDS },
    { algorithm: 'HS256' },
  );
  return `${SESSION_COOKIE}=${token}`;
}

/** A session cookie whose payload was edited (role changed) without re-signing. */
export function tamperedSessionCookie(cookie: string): string {
  const [header, payload, signature] = tokenOf(cookie).split('.');
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString()) as Record<string, unknown>;
  const altered = Buffer.from(JSON.stringify({ ...claims, role: 'APPROVER' })).toString('base64url');
  return `${SESSION_COOKIE}=${header}.${altered}.${signature}`;
}

export function decodeClaims(cookie: string): { sub: string; role: string; iat: number; exp: number } {
  return JSON.parse(Buffer.from(tokenOf(cookie).split('.')[1], 'base64url').toString());
}

export function expectProblem(res: Response, status: number): void {
  if (res.status !== status) throw new Error(`Expected ${status}, got ${res.status}: ${JSON.stringify(res.body)}`);
  if (!String(res.headers['content-type']).includes('application/problem+json')) {
    throw new Error(`Expected problem+json, got ${String(res.headers['content-type'])}`);
  }
  if (res.body.status !== status || typeof res.body.requestId !== 'string') {
    throw new Error(`Malformed problem body: ${JSON.stringify(res.body)}`);
  }
}

/** Signs `username` in with the demo password and returns the `wb_session=<token>` cookie pair. */
export async function cookieFor(app: INestApplication, username: string): Promise<string> {
  const res = await signIn(app, username);
  const cookie = sessionCookie(res);
  if (res.status !== 200 || !cookie) throw new Error(`Sign-in as ${username} failed: ${res.status}`);
  return cookie;
}

/** A session cookie signed with the real secret but carrying no `exp` claim. */
export function noExpirySessionCookie(userId: string, role: string): string {
  const token = new JwtService({ secret: process.env.SESSION_SECRET }).sign({ sub: userId, role }, { algorithm: 'HS256' });
  return `${SESSION_COOKIE}=${token}`;
}

/**
 * A session cookie signed with the real secret whose `exp` is a string. Built by
 * hand: jsonwebtoken.sign refuses a non-number `exp`.
 */
export function stringExpirySessionCookie(userId: string, role: string): string {
  const enc = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const body = `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc({ sub: userId, role, exp: '9999999999' })}`;
  const signature = createHmac('sha256', process.env.SESSION_SECRET as string).update(body).digest('base64url');
  return `${SESSION_COOKIE}=${body}.${signature}`;
}
