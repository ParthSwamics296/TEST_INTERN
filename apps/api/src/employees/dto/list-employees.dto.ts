
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const statuses = ['Working', 'Part Time', 'Not working', 'Blacklisted'];
const jobTypes = ['Temporary', 'Permanent'];
const insuranceStatuses = ['Active', 'No Insurance', 'Inactive'];
const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export class ListEmployeesDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  jobType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  insuranceStatus?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  bloodGroup?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  role?: string;

  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  hasPhoto?: boolean | string;

  @IsOptional()
  @IsString()
  joiningDateFrom?: string;

  @IsOptional()
  @IsString()
  joiningDateTo?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit = 25;

  @IsOptional()
  @IsIn([
    'employeeNumber',
    'name',
    'role',
    'status',
    'jobType',
    'joiningDate',
    'createdAt',
  ])
  sortBy = 'employeeNumber';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder: 'asc' | 'desc' = 'asc';

  @IsOptional()
  @Transform(({ value }) => value === 'true' ? true : value === 'false' ? false : value)
  @IsIn([true, false])
  includeDeleted = false;
}
