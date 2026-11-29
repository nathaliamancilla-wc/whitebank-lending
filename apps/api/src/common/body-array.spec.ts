import { BadRequestException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ARRAY_BODY_DETAIL, rejectArrayBodies } from './body-array';

/** Runs the middleware on a fake request and returns what it passed to `next`. */
function run(body: unknown, json = true): unknown {
  const req = { body, is: (type: string) => (json && type === 'application/json' ? type : false) } as unknown as Request;
  // Not a password: what `next` was called with (the rule matches the name "passed").
  let passed: unknown = 'not called'; // nosemgrep: ajinabraham.njsscan.generic.hardcoded_secrets.node_password
  rejectArrayBodies(req, {} as Response, (err?: unknown) => {
    passed = err;
  });
  return passed;
}

describe('array request bodies', () => {
  it('P4: an array JSON body is refused with a fixed 400', () => {
    for (const body of [[], [{ x: 1 }], [1, 2]]) {
      const err = run(body);
      expect(err).toBeInstanceOf(BadRequestException);
      expect((err as BadRequestException).message).toBe(ARRAY_BODY_DETAIL);
    }
  });

  it('P4: objects, empty objects and non-JSON bodies pass through', () => {
    expect(run({ kind: 'DECLINE' })).toBeUndefined();
    expect(run({})).toBeUndefined();
    expect(run(undefined)).toBeUndefined();
    expect(run([1], false)).toBeUndefined();
  });
});
