import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { Equals, IsDefined, IsObject, IsString, Matches, MaxLength, ValidateNested } from 'class-validator';

const CONFIRM = 'Confirm this checklist item.';

/** The maker's confirmation of each pre-booking checklist item (A-37). The API re-checks each against stored records. */
export class ChecklistConfirmationDto {
  @ApiProperty({ enum: [true] })
  @Equals(true, { message: CONFIRM })
  decisionComplete: boolean;

  @ApiProperty({ enum: [true] })
  @Equals(true, { message: CONFIRM })
  offerAccepted: boolean;

  @ApiProperty({ enum: [true] })
  @Equals(true, { message: CONFIRM })
  documentsSigned: boolean;
}

/**
 * `POST /cases/:id/booking`. `@IsDefined` because class-validator skips nested
 * validation of undefined; `@Type` so the nested object is an instance and its
 * rules and whitelisting apply (add-booking design D9).
 */
export class PrepareBookingDto {
  @ApiProperty({ type: ChecklistConfirmationDto })
  @IsDefined({ message: 'Confirm the pre-booking checklist.' })
  @IsObject({ message: 'Confirm the pre-booking checklist.' })
  @ValidateNested()
  @Type(() => ChecklistConfirmationDto)
  checklist: ChecklistConfirmationDto;
}

/** `POST /cases/:id/booking/rejection` (A-41): a reason of 1 to 500 characters, not only spaces. */
export class RejectBookingDto {
  @ApiProperty({ maxLength: 500 })
  @IsString({ message: 'Give a reason for rejecting the booking.' })
  @Matches(/\S/, { message: 'Give a reason for rejecting the booking.' })
  @MaxLength(500, { message: 'The reason must be 500 characters or fewer.' })
  reason: string;
}
