import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @IsString()
  @Matches(/^RCX\d{5}$/i, {
    message: 'Login ID must contain RCX followed by five digits',
  })
  loginCode!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;
}
