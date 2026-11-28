import { BadRequestException } from '@nestjs/common';
import type { Request } from 'express';
import { containsNul, NUL_IN_BODY_DETAIL, rejectNulInBodies } from './body-nul';

/** A value nested `levels` deep whose innermost value is `inner`. */
function nested(levels: number, inner: unknown): unknown {
  let value: unknown = { a: inner };
  for (let i = 1; i < levels; i++) value = { a: value };
  return value;
}

describe('containsNul', () => {
  it('finds null characters in values and field names', () => {
    for (const value of [
      { username: 'paolo.tan\u0000' },
      { 'pass\u0000word': 'x' },
      { list: ['ok', 'b\u0000d'] },
      ['\u0000'],
      nested(32, 'deep\u0000'),
      nested(32, { 'k\u0000': 1 }),
    ]) {
      expect(containsNul(value)).toBe(true);
    }

    for (const value of [
      {},
      [],
      null,
      undefined,
      42,
      true,
      { username: 'paolo.tan', password: 'Ünïcode ✓ 名前' },
      { text: 'other controls \u0001 and \u001f and \u007f stay' },
      { list: [1, null, false, { a: 'b' }] },
    ]) {
      expect(containsNul(value)).toBe(false);
    }

    // No recursion, so no depth can overflow it.
    expect(() => containsNul(nested(100_000, 'x'))).not.toThrow();
    expect(containsNul(nested(100_000, 'x\u0000'))).toBe(true);
  });
});

describe('rejectNulInBodies', () => {
  /** A fake request whose `is()` answers like Express's for the given content type. */
  function requestWith(body: unknown, contentType: string): Request {
    return { body, is: (type: string) => (contentType.startsWith(type) ? type : false) } as unknown as Request;
  }

  it('middleware rejects only JSON bodies with null characters', () => {
    const next = jest.fn();
    rejectNulInBodies(requestWith({ username: 'paolo.tan\u0000', password: 'x' }, 'application/json'), {} as never, next);
    expect(next).toHaveBeenCalledTimes(1);
    const err = next.mock.calls[0][0] as BadRequestException;
    expect(err).toBeInstanceOf(BadRequestException);
    expect(err.getStatus()).toBe(400);
    expect(err.message).toBe(NUL_IN_BODY_DETAIL);

    for (const req of [
      requestWith({ username: 'paolo.tan', password: 'x' }, 'application/json'),
      requestWith({ username: 'paolo.tan\u0000' }, 'application/x-www-form-urlencoded'),
      requestWith(undefined, 'application/json'),
    ]) {
      next.mockClear();
      rejectNulInBodies(req, {} as never, next);
      expect(next).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith();
    }
  });
});
