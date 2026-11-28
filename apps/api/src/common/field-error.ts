import { BadRequestException } from '@nestjs/common';

/** A 400 in the same shape the global ValidationPipe produces, for checks that run outside it. */
export function fieldError(field: string, message: string): BadRequestException {
  return new BadRequestException({ message: 'Some fields are invalid.', errors: [{ field, messages: [message] }] });
}
