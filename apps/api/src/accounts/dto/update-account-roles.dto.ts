import { ArrayUnique, IsArray, IsUUID } from 'class-validator';

export class UpdateAccountRolesDto {
  @IsArray()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  roleIds!: string[];
}
