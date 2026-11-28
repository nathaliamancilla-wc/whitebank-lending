import { Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../../app.setup';
import { JsonOnlyGuard } from './json-only.guard';

/** A test-only route; never registered in the app. Runs on real Express so `req.is` is the real one. */
@Controller('json-only-test')
class JsonOnlyTestController {
  @Post()
  @HttpCode(204)
  @UseGuards(JsonOnlyGuard)
  accept(): void {}
}

describe('JsonOnlyGuard', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [JsonOnlyTestController] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('JsonOnlyGuard rejects non-JSON content types', async () => {
    const server = app.getHttpServer();
    await request(server).post('/json-only-test').send({}).expect(204);
    await request(server).post('/json-only-test').set('Content-Type', 'application/json; charset=utf-8').send('{}').expect(204);

    const refused = [
      request(server).post('/json-only-test').type('form').send('username=a&password=b'),
      request(server).post('/json-only-test').set('Content-Type', 'text/plain').send('hello'),
      request(server).post('/json-only-test'), // no content type at all
    ];
    for (const res of await Promise.all(refused)) {
      expect(res.status).toBe(415);
      expect(res.headers['content-type']).toContain('application/problem+json');
      expect(res.body).toMatchObject({
        status: 415,
        title: 'Unsupported content type',
        detail: 'This endpoint accepts JSON only. Send the request with Content-Type: application/json.',
      });
    }
  });
});
