import { BadRequestException, INestApplication, Logger, ValidationError, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { ProblemDetailsFilter } from './common/problem-details.filter';
import { requestIdMiddleware } from './common/request-id.middleware';

/** Flattens class-validator errors into { field, messages } pairs, including nested fields. */
export function toFieldErrors(errors: ValidationError[], parent = ''): { field: string; messages: string[] }[] {
  return errors.flatMap((e) => {
    const field = parent ? `${parent}.${e.property}` : e.property;
    const own = e.constraints ? [{ field, messages: Object.values(e.constraints) }] : [];
    return [...own, ...toFieldErrors(e.children ?? [], field)];
  });
}

/**
 * Global behaviour shared by main.ts and the e2e tests, so tests exercise the
 * same validation and error format the running app uses.
 */
export function configureApp(app: INestApplication): void {
  app.use(requestIdMiddleware);
  // Reads the session cookie. No cookie secret: the session token is signed itself.
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strip properties not declared on the DTO
      forbidNonWhitelisted: true, // and reject requests that send them
      transform: true,
      exceptionFactory: (errors) =>
        new BadRequestException({ message: 'Some fields are invalid.', errors: toFieldErrors(errors) }),
    }),
  );
  app.useGlobalFilters(new ProblemDetailsFilter());
}

/**
 * Mounts Swagger at /docs and /docs-json only when ENABLE_API_DOCS=true
 * (local development). These routes sit outside Nest controllers, so the
 * guards never see them; that is why they are off by default (ADR-002 R3).
 * Returns whether the docs were mounted.
 */
export function setupApiDocs(app: INestApplication, env: Record<string, string | undefined> = process.env): boolean {
  if (env.ENABLE_API_DOCS !== 'true') return false;
  const swagger = new DocumentBuilder()
    .setTitle('WhiteBank Lending API')
    .setDescription('MVP: personal loan from application to booking. External services are simulated.')
    .setVersion('0.1.0')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swagger));
  new Logger('Bootstrap').warn('API docs mounted at /docs (ENABLE_API_DOCS=true). Local development only.');
  return true;
}
