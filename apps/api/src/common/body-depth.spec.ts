import { BadRequestException } from '@nestjs/common';
import type { Request } from 'express';
import { BODY_TOO_DEEP_DETAIL, exceedsDepth, MAX_BODY_DEPTH, rejectDeepBodies } from './body-depth';

/** A value with exactly `levels` levels of nesting (the outermost is level 1). */
function nested(levels: number, wrap: (inner: unknown) => unknown = (inner) => ({ a: inner })): unknown {
  let value: unknown = wrap(1);
  for (let i = 1; i < levels; i++) value = wrap(value);
  return value;
}
const inArray = (inner: unknown): unknown => [inner];
let toggle = false;
const mixed = (inner: unknown): unknown => ((toggle = !toggle) ? { a: inner } : [inner]);

describe('exceedsDepth', () => {
  it('measures nesting without recursion', () => {
    for (const wrap of [undefined, inArray, mixed]) {
      expect(exceedsDepth(nested(MAX_BODY_DEPTH, wrap), MAX_BODY_DEPTH)).toBe(false);
      expect(exceedsDepth(nested(MAX_BODY_DEPTH + 1, wrap), MAX_BODY_DEPTH)).toBe(true);
    }
    // Far deeper than any recursive walk could survive.
    expect(() => exceedsDepth(nested(100_000), MAX_BODY_DEPTH)).not.toThrow();
    expect(exceedsDepth(nested(100_000), MAX_BODY_DEPTH)).toBe(true);
    // A deep branch next to shallow ones is still found.
    expect(exceedsDepth({ x: 1, y: [1, 2], z: nested(MAX_BODY_DEPTH) }, MAX_BODY_DEPTH)).toBe(true);
    for (const value of [1, 'text', true, null, undefined, {}, []]) {
      expect(exceedsDepth(value, MAX_BODY_DEPTH)).toBe(false);
    }
  });
});

describe('rejectDeepBodies', () => {
  /** A fake request whose `is()` answers like Express's for the given content type. */
  function requestWith(body: unknown, contentType: string): Request {
    return { body, is: (type: string) => (contentType.startsWith(type) ? type : false) } as unknown as Request;
  }

  it('middleware rejects only deep JSON bodies', () => {
    const next = jest.fn();
    rejectDeepBodies(requestWith(nested(MAX_BODY_DEPTH + 1), 'application/json'), {} as never, next);
    expect(next).toHaveBeenCalledTimes(1);
    const err = next.mock.calls[0][0] as BadRequestException;
    expect(err).toBeInstanceOf(BadRequestException);
    expect(err.getStatus()).toBe(400);
    expect(err.message).toBe(BODY_TOO_DEEP_DETAIL);

    for (const req of [
      requestWith(nested(MAX_BODY_DEPTH), 'application/json'),
      requestWith({ username: 'paolo.tan', password: 'x' }, 'application/json'),
      requestWith(nested(MAX_BODY_DEPTH + 1), 'application/x-www-form-urlencoded'),
      requestWith(undefined, 'application/json'),
    ]) {
      next.mockClear();
      rejectDeepBodies(req, {} as never, next);
      expect(next).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith();
    }
  });
});
