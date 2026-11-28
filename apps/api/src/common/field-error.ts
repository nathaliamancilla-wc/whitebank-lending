import { BadRequestException } from '@nestjs/common';

/** A 400 in the same shape the global ValidationPipe produces, for checks that run outside it. */
export function fieldError(field: string, message: string): BadRequestException {
  return fieldErrors([{ field, message }]);
}

/** The same 400 with one entry per field (add-referral-approval design D3). */
export function fieldErrors(entries: { field: string; message: string }[]): BadRequestException {
  return new BadRequestException({ message: 'Some fields are invalid.', errors: entries.map(({ field, message }) => ({ field, messages: [message] })) });
}
