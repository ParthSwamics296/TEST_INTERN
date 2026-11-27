import { IsOptional, IsString, IsUUID } from 'class-validator';

export class UpdateLeadManagementDto {
  @IsOptional()
  @IsUUID()
  assignedToAccountId?: string | null;

  @IsOptional()
  @IsString()
  managementNote?: string;
}
