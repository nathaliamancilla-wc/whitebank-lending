import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsUUID, ValidateBy, type ValidationOptions } from 'class-validator';
import { isWholePesos } from '../../common/money';
import {
  AMOUNT_MAX_CENTAVOS,
  AMOUNT_MESSAGE,
  AMOUNT_MIN_CENTAVOS,
  APPLICANT_MESSAGE,
  INCOME_MAX_CENTAVOS,
  INCOME_MESSAGE,
  INCOME_MIN_CENTAVOS,
  TENOR_MAX_MONTHS,
  TENOR_MESSAGE,
  TENOR_MIN_MONTHS,
} from '../product';

/** One constraint per field, so a failing field gets exactly one plain-language message. */
function WholePesosBetween(min: number, max: number, options: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'wholePesosBetween',
      constraints: [min, max],
      validator: { validate: (v: unknown) => isWholePesos(v) && v >= min && v <= max },
    },
    options,
  );
}

function IntegerBetween(min: number, max: number, options: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'integerBetween',
      constraints: [min, max],
      validator: { validate: (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max },
    },
    options,
  );
}

/**
 * Application body (design D5). Money is integer centavos (ADR-001 R1). There
 * is no creator field: the officer comes from the session (ADR-002 R6), and the
 * global pipe rejects any undeclared field. Strings are never converted to
 * numbers (no implicit conversion), so "15000000" is rejected.
 */
export class CreateCaseDto {
  /**
   * Lower-cased before validation: PostgreSQL returns UUIDs in lower case, and
   * the replay check compares the stored ID with this one, so an identical
   * retry in upper case must still count as the same request (A-20).
   */
  @ApiProperty({ format: 'uuid', description: 'A seeded applicant (GET /applicants).' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.toLowerCase() : value))
  @IsUUID('4', { message: APPLICANT_MESSAGE })
  applicantId: string;

  @ApiProperty({ example: 15_000_000, description: 'Centavos, whole pesos, ₱20,000 to ₱500,000.' })
  @WholePesosBetween(AMOUNT_MIN_CENTAVOS, AMOUNT_MAX_CENTAVOS, { message: AMOUNT_MESSAGE })
  amountCentavos: number;

  @ApiProperty({ example: 24, description: 'Whole months, 6 to 36.' })
  @IntegerBetween(TENOR_MIN_MONTHS, TENOR_MAX_MONTHS, { message: TENOR_MESSAGE })
  tenorMonths: number;

  @ApiProperty({ example: 8_500_000, description: 'Centavos, whole pesos, ₱1 to ₱10,000,000.' })
  @WholePesosBetween(INCOME_MIN_CENTAVOS, INCOME_MAX_CENTAVOS, { message: INCOME_MESSAGE })
  declaredMonthlyIncomeCentavos: number;
}
