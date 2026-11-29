import {
  ArgumentsHost,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  InternalServerErrorException,
  Logger,
  PayloadTooLargeException,
  ServiceUnavailableException,
  UnauthorizedException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { ProblemDetailsFilter } from './problem-details.filter';

describe('ProblemDetailsFilter', () => {
  const filter = new ProblemDetailsFilter();
  const req = { originalUrl: '/applications/APP-1', requestId: 'req-12345678' };

  it('maps a known HTTP error to RFC 9457 fields and keeps its message', () => {
    const p = filter.toProblem(new ForbiddenException('Loan officers cannot approve cases.'), req);
    expect(p).toMatchObject({
      status: 403,
      title: 'Not allowed',
      detail: 'Loan officers cannot approve cases.',
      instance: '/applications/APP-1',
      requestId: 'req-12345678',
    });
    expect(p.type).toContain('403');
  });

  it('carries field-level validation errors through', () => {
    const errors = [{ field: 'amount', messages: ['amount must not be greater than 50000000'] }];
    const p = filter.toProblem(new BadRequestException({ message: 'Some fields are invalid.', errors }), req);
    expect(p.status).toBe(400);
    expect(p.errors).toEqual(errors);
  });

  it('maps conflicts to 409', () => {
    expect(filter.toProblem(new ConflictException('Already booked.'), req).status).toBe(409);
  });

  it('B7: a refused transition is 409 problem details', () => {
    // The exact exception CaseTransitionService throws for an illegal move.
    const p = filter.toProblem(new ConflictException('This case is SUBMITTED and cannot move to BOOKED.'), req);
    expect(p).toMatchObject({
      status: 409,
      title: 'Conflict',
      detail: 'This case is SUBMITTED and cannot move to BOOKED.',
      requestId: 'req-12345678',
    });
    expect(p.type).toContain('409');
  });

  it('hides the internals of unexpected errors', () => {
    const p = filter.toProblem(new Error('connection string postgres://secret@db leaked'), req);
    expect(p.status).toBe(500);
    expect(p.detail).not.toContain('postgres');
    expect(p.requestId).toBe('req-12345678');
  });

  it('titles 413 as "Request too large"', () => {
    const p = filter.toProblem(new PayloadTooLargeException('The request body is too large.'), req);
    expect(p).toMatchObject({ status: 413, title: 'Request too large', detail: 'The request body is too large.' });
  });

  it('titles 415 as "Unsupported content type"', () => {
    const p = filter.toProblem(new UnsupportedMediaTypeException('JSON only.'), req);
    expect(p).toMatchObject({ status: 415, title: 'Unsupported content type' });
  });
});

describe('ProblemDetailsFilter logging', () => {
  const filter = new ProblemDetailsFilter();
  let warn: jest.SpyInstance;
  let error: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  /** A request carrying personal data in every place that must never reach the log. */
  function hostFor(user?: { id: string }): ArgumentsHost {
    const req = {
      method: 'POST',
      originalUrl: '/queues/referrals?name=Paolo%20Tan&birthDate=1990-01-01',
      route: { path: '/queues/:name' },
      requestId: 'req-abcdef12',
      user: user && { ...user, role: 'LOAN_OFFICER', authorityCentavos: null },
      body: { username: 'paolo.tan', password: 'hunter2-secret' },
      headers: { cookie: 'wb_session=eyJtoken.payload.sig', authorization: 'Bearer eyJtoken' },
      cookies: { wb_session: 'eyJtoken.payload.sig' },
    };
    const res = { status: () => res, type: () => res, json: () => res };
    return { switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }) } as unknown as ArgumentsHost;
  }

  const forbidden = ['Paolo', 'birthDate', '?', 'paolo.tan', 'hunter2', 'eyJtoken', 'wb_session', 'Bearer'];

  it('filter logs refusals by route pattern without personal data', () => {
    const cases: [HttpException | Error, jest.SpyInstance, { id: string } | undefined][] = [
      [new UnauthorizedException('Username or password is incorrect.'), warn, undefined],
      [new ForbiddenException('Your role does not allow this action.'), warn, { id: 'user-1234' }],
      [new ThrottlerException('Too many requests.'), warn, undefined],
      [new Error('database timeout'), error, { id: 'user-1234' }],
    ];
    for (const [exception, spy, user] of cases) {
      spy.mockClear();
      filter.catch(exception, hostFor(user));
      expect(spy).toHaveBeenCalledTimes(1);
      const line = spy.mock.calls[0].map(String).join(' ');
      expect(line).toContain('req-abcdef12');
      expect(line).toContain('POST');
      expect(line).toContain('/queues/:name');
      expect(line).toContain(user ? `user=${user.id}` : 'user=-');
      for (const text of forbidden) expect(line).not.toContain(text);
    }
  });

  it('P3: a deliberate 503 is logged as a warning without a stack', () => {
    filter.catch(new ServiceUnavailableException('The e-signature service is unavailable. Try again.'), hostFor({ id: 'user-1234' }));
    expect(error).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
    const args = warn.mock.calls[0].map(String);
    expect(args).toHaveLength(1);
    const line = args[0];
    expect(line).toContain('req-abcdef12');
    expect(line).toContain('POST');
    expect(line).toContain('/queues/:name');
    expect(line).toContain(' 503 ');
    expect(line).toContain('user=user-1234');
    expect(line).not.toContain('e-signature');
    expect(line).not.toContain('    at ');
    for (const text of forbidden) expect(line).not.toContain(text);
  });

  it('P3: an unexpected error is still logged as an error', () => {
    const err = new TypeError('invalid input syntax for type uuid: "Paolo Tan 1990-01-01"');
    filter.catch(err, hostFor({ id: 'user-1234' }));
    expect(warn).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledTimes(1);
    const [line, stack] = error.mock.calls[0].map(String);
    expect(line).toContain('req-abcdef12');
    expect(line).toContain('/queues/:name');
    expect(line).toContain('TypeError');
    expect(stack).toContain('    at ');
    const all = `${line} ${stack}`;
    expect(all).not.toContain('invalid input syntax');
    for (const text of forbidden) expect(all).not.toContain(text);
  });

  it('P3: an error message over several lines is not logged', () => {
    const err = new Error('duplicate key value violates unique constraint\nDETAIL: Key (applicant_id)=(Paolo Tan 1990-01-01) already exists.');
    filter.catch(err, hostFor({ id: 'user-1234' }));
    expect(error).toHaveBeenCalledTimes(1);
    const [line, stack] = error.mock.calls[0].map(String);
    expect(stack).toContain('    at ');
    const all = `${line}\n${stack}`;
    expect(all).not.toContain('duplicate key');
    expect(all).not.toContain('DETAIL');
    for (const text of forbidden) expect(all).not.toContain(text);
  });

  it('a 500 raised on purpose still logs at error with its stack', () => {
    filter.catch(new InternalServerErrorException('fault'), hostFor());
    expect(warn).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0][1])).toContain('    at ');
  });

  it('does not log 400 or 415', () => {
    filter.catch(new BadRequestException('bad'), hostFor());
    filter.catch(new UnsupportedMediaTypeException('json only'), hostFor());
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });
});
