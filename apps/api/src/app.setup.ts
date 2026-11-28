import { BadRequestException, INestApplication, ValidationError, ValidationPipe } from '@nestjs/common';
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
