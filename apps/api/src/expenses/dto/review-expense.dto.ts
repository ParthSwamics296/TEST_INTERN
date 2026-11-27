import { IsArray, IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';

export enum ReviewAction {
  MARKED = 'MARKED',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export class ReviewExpenseDto {
  @IsEnum(ReviewAction)
  action!: ReviewAction;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class BulkReviewDto {
  @IsArray()
  @IsUUID('4', { each: true })
  ids!: string[];

  @IsEnum(ReviewAction)
  action!: ReviewAction;

  @IsOptional()
  @IsString()
  reason?: string;
}
