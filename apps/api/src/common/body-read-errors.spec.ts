import { HttpException } from '@nestjs/common';
import {
  BODY_ENCODING_DETAIL,
  BODY_TOO_LARGE_DETAIL,
  BODY_UNREADABLE_DETAIL,
  bodyReadErrors,
  toBodyReadException,
} from './body-read-errors';

/** Shaped like the http-errors that body-parser 2 passes to `next` (status, expose, type). */
function bodyParserError<E extends Error>(err: E, status: number, type: string): E {
  return Object.assign(err, { status, statusCode: status, expose: status < 500, type });
}

describe('toBodyReadException', () => {
  it('maps body-parser errors to fixed details', () => {
    const cases: [Error, number, string][] = [
      [bodyParserError(new SyntaxError(`Unexpected token 'n', "null" is not valid JSON`), 400, 'entity.parse.failed'), 400, BODY_UNREADABLE_DETAIL],
      [bodyParserError(new Error('request entity too large'), 413, 'entity.too.large'), 413, BODY_TOO_LARGE_DETAIL],
      [bodyParserError(new Error('unsupported charset "LATIN1"'), 415, 'charset.unsupported'), 415, BODY_ENCODING_DETAIL],
      [bodyParserError(new Error('request size did not match content length'), 400, 'request.size.invalid'), 400, BODY_UNREADABLE_DETAIL],
    ];
    for (const [err, status, detail] of cases) {
      const mapped = toBodyReadException(err);
      expect(mapped).toBeInstanceOf(HttpException);
      expect((mapped as HttpException).getStatus()).toBe(status);
      expect((mapped as HttpException).message).toBe(detail);
      expect(JSON.stringify((mapped as HttpException).getResponse())).not.toContain(err.message);
    }
  });

  it('leaves other errors alone', () => {
    const plain = new Error('database is down');
    const serverFault = bodyParserError(new Error('stream encoding should not be set'), 500, 'stream.encoding.set');
    const noExpose = Object.assign(new Error('not from body-parser'), { status: 400 });
    for (const err of [plain, serverFault, noExpose, 'a string', undefined]) {
      expect(toBodyReadException(err)).toBe(err);
    }
  });

  it('middleware passes the mapped error on', () => {
    const next = jest.fn();
    bodyReadErrors(bodyParserError(new Error('request entity too large'), 413, 'entity.too.large'), {} as never, {} as never, next);
    expect(next).toHaveBeenCalledWith(expect.any(HttpException));
    expect((next.mock.calls[0][0] as HttpException).getStatus()).toBe(413);
  });
});
