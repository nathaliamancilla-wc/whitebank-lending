import { BadRequestException } from '@nestjs/common';
import { IdempotencyKeyPipe } from './idempotency-key.pipe';

describe('IdempotencyKeyPipe', () => {
  const pipe = new IdempotencyKeyPipe();

  it('accepts 8-64 letters, digits and hyphens', () => {
    expect(pipe.transform('k-0001-abcd')).toBe('k-0001-abcd');
    expect(pipe.transform('6c1e4f2a-8b3d-4e5f-9a01-2b3c4d5e6f01')).toBe('6c1e4f2a-8b3d-4e5f-9a01-2b3c4d5e6f01');
    expect(pipe.transform('a'.repeat(64))).toHaveLength(64);
  });

  it.each([
    ['missing', undefined],
    ['too short', 'short'],
    ['65 characters', 'a'.repeat(65)],
    ['space and punctuation', 'has space!'],
    ['two header values joined', 'k-0001-abcd, k-0002-abcd'],
  ])('rejects a key that is %s with a field error for Idempotency-Key', (_label, value) => {
    try {
      pipe.transform(value);
      throw new Error('expected a BadRequestException');
    } catch (e) {
      expect(e).toBeInstanceOf(BadRequestException);
      expect((e as BadRequestException).getResponse()).toEqual({
        message: 'Some fields are invalid.',
        errors: [{ field: 'Idempotency-Key', messages: ['Send an Idempotency-Key header of 8 to 64 letters, digits or hyphens.'] }],
      });
    }
  });
});
