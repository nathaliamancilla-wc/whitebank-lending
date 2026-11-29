import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, Matches } from 'class-validator';
import { MaxCodePoints, Trimmed } from '../common/text-input';
import { DECLINE_REASON_CODE_MESSAGE, DECLINE_REASON_CODES, type DeclineReasonCode } from './decline-reasons';
import {
  COUNTER_AMOUNT_MESSAGE,
  COUNTER_TENOR_MESSAGE,
  DECLINE_REASON_LENGTH_MESSAGE,
  DECLINE_REASON_MESSAGE,
  KIND_MESSAGE,
  OVERRIDE_REASON_CODES,
  type OverrideReasonCode,
  RATIONALE_LENGTH_MESSAGE,
  RATIONALE_MESSAGE,
  REASON_CODE_MESSAGE,
  RECOMMENDATION_KINDS,
  type RecommendationKind,
} from './override-reasons';

/**
 * `POST /cases/:id/referral/recommendation` (design D3 layer 1). Which
 * optional fields a kind needs or refuses is checked in the service (layer 2),
 * because `@IsOptional` lets `null` through as well as a missing field.
 */
export class RecommendationDto {
  @ApiProperty({ enum: RECOMMENDATION_KINDS })
  @IsIn(RECOMMENDATION_KINDS, { message: KIND_MESSAGE })
  kind: RecommendationKind;

  @ApiPropertyOptional({
    description: 'Counter-offer only: whole pesos in centavos',
  })
  @IsOptional()
  @IsInt({ message: COUNTER_AMOUNT_MESSAGE })
  amountCentavos?: number | null;

  @ApiPropertyOptional({ description: 'Counter-offer only' })
  @IsOptional()
  @IsInt({ message: COUNTER_TENOR_MESSAGE })
  tenorMonths?: number | null;

  @ApiPropertyOptional({ enum: OVERRIDE_REASON_CODES })
  @IsOptional()
  @IsIn(OVERRIDE_REASON_CODES, { message: REASON_CODE_MESSAGE })
  overrideReasonCode?: OverrideReasonCode | null;

  @ApiPropertyOptional({ maxLength: 500 })
  @Trimmed()
  @IsOptional()
  @IsString({ message: RATIONALE_MESSAGE })
  @Matches(/\S/, { message: RATIONALE_MESSAGE })
  @MaxCodePoints(500, { message: RATIONALE_LENGTH_MESSAGE })
  rationale?: string | null;
}

/**
 * `POST /cases/:id/referral/decline`: a decline reason code (A-72) and a
 * reason of 1 to 500 characters after trimming (A-52, design D13).
 */
export class DeclineReferralDto {
  @ApiProperty({ enum: DECLINE_REASON_CODES })
  @IsIn(DECLINE_REASON_CODES, { message: DECLINE_REASON_CODE_MESSAGE })
  reasonCode: DeclineReasonCode;

  @ApiProperty({ maxLength: 500 })
  @Trimmed()
  @IsString({ message: DECLINE_REASON_MESSAGE })
  @Matches(/\S/, { message: DECLINE_REASON_MESSAGE })
  @MaxCodePoints(500, { message: DECLINE_REASON_LENGTH_MESSAGE })
  reason: string;
}
