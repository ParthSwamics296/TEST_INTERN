
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const jobTypes = ['Temporary', 'Permanent'];
const statuses = ['Working', 'Part Time', 'Not working', 'Blacklisted'];
const insuranceStatuses = ['Active', 'No Insurance', 'Inactive'];
const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export class CreateEmployeeDto {
  @IsString()
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  role?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  personalNumber?: string;

  @IsOptional()
  @IsString()
  currentAddress?: string;

  @IsOptional()
  @IsString()
  permanentAddress?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  jobType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  insuranceStatus?: string;

  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @IsInt()
  @Min(0)
  @Max(5)
  employeeRating?: number;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  accountNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(11)
  ifscCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  aadhaarNumber?: string;

  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @IsDateString()
  joiningDate?: string;

  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @IsDateString()
  idExpiryDate?: string;

  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @IsDateString()
  dateOfBirth?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  bloodGroup?: string;

  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @IsEmail()
  @MaxLength(254)
  personalEmail?: string;

  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @IsEmail()
  @MaxLength(254)
  officialEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  officialContact?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  emergencyContact?: string;

  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @IsDateString()
  leavingDate?: string;
}
