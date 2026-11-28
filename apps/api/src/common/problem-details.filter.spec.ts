import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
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

  it('hides the internals of unexpected errors', () => {
    const p = filter.toProblem(new Error('connection string postgres://secret@db leaked'), req);
    expect(p.status).toBe(500);
    expect(p.detail).not.toContain('postgres');
    expect(p.requestId).toBe('req-12345678');
  });
});
