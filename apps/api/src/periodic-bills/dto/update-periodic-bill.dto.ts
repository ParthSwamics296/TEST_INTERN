import { PartialType } from '@nestjs/mapped-types';
import { CreatePeriodicBillDto } from './create-periodic-bill.dto.js';

export class UpdatePeriodicBillDto extends PartialType(CreatePeriodicBillDto) {}
