import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

describe('API (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health returns ok with a request ID header', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', service: 'whitebank-lending-api' });
    expect(res.headers['x-request-id']).toBeDefined();
  });

  it('unknown routes return RFC 9457 problem details', async () => {
    const res = await request(app.getHttpServer()).get('/nope').set('x-request-id', 'trace-abcdef12').expect(404);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body).toMatchObject({ status: 404, title: 'Not found', instance: '/nope', requestId: 'trace-abcdef12' });
  });

  it('ignores an unsafe caller-supplied request ID', async () => {
    const res = await request(app.getHttpServer()).get('/health').set('x-request-id', '<script>').expect(200);
    expect(res.headers['x-request-id']).not.toBe('<script>');
  });
});
