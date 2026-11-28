import { Transform } from 'class-transformer';
import { ValidateBy, ValidationOptions } from 'class-validator';

/**
 * Trims a string field before validation (add-referral-approval design D13);
 * other values pass through unchanged so the type validators still see them.
 * Needs the global ValidationPipe's `transform: true`.
 */
export function Trimmed(): PropertyDecorator {
  return Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value));
}

/**
 * The string is at most `max` Unicode code points: what PostgreSQL
 * `char_length` counts. validator.js `isLength` (behind `MaxLength`) skips
 * variation selectors, so a text it accepts could still fail a database
 * length CHECK with a 500 (design D13).
 */
export function MaxCodePoints(max: number, options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'maxCodePoints',
      constraints: [max],
      validator: {
        validate: (value: unknown) => typeof value === 'string' && Array.from(value).length <= max,
        defaultMessage: () => `$property must be at most ${max} characters`,
      },
    },
    options,
  );
}
