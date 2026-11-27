import {
  ArrayUnique,
  IsArray,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreateAccountDto {
  @IsUUID()
  employeeId!: string;

  @IsArray()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  roleIds!: string[];

  @IsString()
  @MaxLength(150)
  displayName!: string;
}
