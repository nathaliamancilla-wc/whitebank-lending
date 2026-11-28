import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { MaxBytes } from './max-bytes.decorator';

/** Sign-in body. No identity or role fields: the global pipe rejects any extra field. */
export class SignInDto {
  @ApiProperty({ example: 'paolo.tan', maxLength: 64 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  username: string;

  @ApiProperty({ description: 'At most 72 bytes (bcrypt limit).' })
  @IsString()
  @IsNotEmpty()
  @MaxBytes(72)
  password: string;
}
