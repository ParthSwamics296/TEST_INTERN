import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  CreateCustomOptionDto,
  UpdateCustomOptionDto,
} from './dto/custom-option.dto.js';

export interface DefaultCategorySeed {
  category: string;
  items: Array<{ key: string; label: string; color?: string; expenseType?: string; creditType?: string; sortOrder: number }>;
}

export const SYSTEM_DEFAULT_OPTIONS: DefaultCategorySeed[] = [
  {
    category: 'INSTALLATION_TYPE',
    items: [
      { key: 'Rental', label: 'Rental', color: 'bg-indigo-50 text-indigo-700 ring-indigo-700/20', sortOrder: 1 },
      { key: 'Permanent', label: 'Permanent', color: 'bg-emerald-50 text-emerald-700 ring-emerald-700/20', sortOrder: 2 },
    ],
  },
  {
    category: 'LIGHTING_FIXTURE_TYPE',
    items: [
      { key: 'Pixel', label: 'Pixel', color: 'bg-cyan-50 text-cyan-700 ring-cyan-700/20', sortOrder: 1 },
      { key: 'Gobo', label: 'Gobo', color: 'bg-violet-50 text-violet-700 ring-violet-700/20', sortOrder: 2 },
      { key: 'Projector', label: 'Projector', color: 'bg-blue-50 text-blue-700 ring-blue-700/20', sortOrder: 3 },
      { key: 'Par Light', label: 'Par Light', color: 'bg-amber-50 text-amber-700 ring-amber-700/20', sortOrder: 4 },
      { key: 'Rope Light', label: 'Rope Light', color: 'bg-rose-50 text-rose-700 ring-rose-700/20', sortOrder: 5 },
    ],
  },
  {
    category: 'LEAD_STATUS',
    items: [
      { key: 'NEW', label: 'New Lead', color: 'bg-blue-50 text-blue-700 ring-blue-700/10', sortOrder: 1 },
      { key: 'CONTACTED', label: 'Contacted', color: 'bg-sky-50 text-sky-700 ring-sky-700/10', sortOrder: 2 },
      { key: 'QUALIFIED', label: 'Qualified', color: 'bg-teal-50 text-teal-700 ring-teal-700/10', sortOrder: 3 },
      { key: 'NOT_QUALIFIED', label: 'Not Qualified', color: 'bg-slate-100 text-slate-700 ring-slate-600/10', sortOrder: 4 },
      { key: 'SITE_VISIT', label: 'Site Visit', color: 'bg-amber-50 text-amber-700 ring-amber-700/10', sortOrder: 5 },
      { key: 'QUOTATION_SENT', label: 'Proposal / Quote Sent', color: 'bg-purple-50 text-purple-700 ring-purple-700/10', sortOrder: 6 },
      { key: 'NEGOTIATION', label: 'In Negotiation', color: 'bg-orange-50 text-orange-700 ring-orange-700/10', sortOrder: 7 },
      { key: 'WON', label: 'Won', color: 'bg-emerald-50 text-emerald-700 ring-emerald-700/10', sortOrder: 8 },
      { key: 'LOST', label: 'Lost', color: 'bg-rose-50 text-rose-700 ring-rose-700/10', sortOrder: 9 },
      { key: 'ON_HOLD', label: 'On Hold', color: 'bg-slate-200 text-slate-700 ring-slate-700/10', sortOrder: 10 },
    ],
  },
  {
    category: 'EVENT_TYPE',
    items: [
      { key: 'Wedding', label: 'Wedding', sortOrder: 1 },
      { key: 'Corporate Event', label: 'Corporate Event', sortOrder: 2 },
      { key: 'Exhibition', label: 'Exhibition', sortOrder: 3 },
      { key: 'Birthday Party', label: 'Birthday Party', sortOrder: 4 },
      { key: 'Concert', label: 'Concert', sortOrder: 5 },
      { key: 'Private Gathering', label: 'Private Gathering', sortOrder: 6 },
    ],
  },
  {
    category: 'FOLLOW_UP_TYPE',
    items: [
      { key: 'PHONE_CALL', label: 'Phone Call', sortOrder: 1 },
      { key: 'CHAT', label: 'WhatsApp / Chat', sortOrder: 2 },
      { key: 'IN_PERSON_MEETING', label: 'In-Person Meeting', sortOrder: 3 },
      { key: 'EMAIL', label: 'Email', sortOrder: 4 },
      { key: 'OTHER', label: 'Other Conversation', sortOrder: 5 },
    ],
  },
  {
    category: 'EMPLOYEE_STATUS',
    items: [
      { key: 'Working', label: 'Working', color: 'bg-emerald-50 text-emerald-700 ring-emerald-700/20', sortOrder: 1 },
      { key: 'Part Time', label: 'Part Time', color: 'bg-teal-50 text-teal-700 ring-teal-700/20', sortOrder: 2 },
      { key: 'Not working', label: 'Not working', color: 'bg-slate-100 text-slate-700 ring-slate-600/10', sortOrder: 3 },
      { key: 'Blacklisted', label: 'Blacklisted', color: 'bg-rose-50 text-rose-700 ring-rose-700/20', sortOrder: 4 },
      { key: 'Resigned', label: 'Resigned', color: 'bg-amber-50 text-amber-700 ring-amber-700/20', sortOrder: 5 },
      { key: 'Terminated', label: 'Terminated', color: 'bg-red-50 text-red-700 ring-red-700/20', sortOrder: 6 },
    ],
  },
  {
    category: 'EMPLOYEE_JOB_TYPE',
    items: [
      { key: 'Permanent', label: 'Permanent', color: 'bg-blue-50 text-blue-700 ring-blue-700/20', sortOrder: 1 },
      { key: 'Temporary', label: 'Temporary', color: 'bg-purple-50 text-purple-700 ring-purple-700/20', sortOrder: 2 },
      { key: 'Contract', label: 'Contract', color: 'bg-amber-50 text-amber-700 ring-amber-700/20', sortOrder: 3 },
      { key: 'Daily Wages', label: 'Daily Wages', color: 'bg-cyan-50 text-cyan-700 ring-cyan-700/20', sortOrder: 4 },
      { key: 'Freelance', label: 'Freelance', color: 'bg-emerald-50 text-emerald-700 ring-emerald-700/20', sortOrder: 5 },
    ],
  },
  {
    category: 'EMPLOYEE_ROLE',
    items: [
      { key: 'Technician', label: 'Technician', sortOrder: 1 },
      { key: 'Electrician', label: 'Electrician', sortOrder: 2 },
      { key: 'Driver', label: 'Driver', sortOrder: 3 },
      { key: 'Manager', label: 'Manager', sortOrder: 4 },
      { key: 'Supervisor', label: 'Supervisor', sortOrder: 5 },
      { key: 'Sales Executive', label: 'Sales Executive', sortOrder: 6 },
      { key: 'Helper', label: 'Helper', sortOrder: 7 },
      { key: 'Accountant', label: 'Accountant', sortOrder: 8 },
    ],
  },
  {
    category: 'EMPLOYEE_INSURANCE_STATUS',
    items: [
      { key: 'Active', label: 'Active', color: 'bg-emerald-50 text-emerald-700 ring-emerald-700/20', sortOrder: 1 },
      { key: 'No Insurance', label: 'No Insurance', color: 'bg-slate-100 text-slate-700 ring-slate-600/10', sortOrder: 2 },
      { key: 'Inactive', label: 'Inactive', color: 'bg-rose-50 text-rose-700 ring-rose-700/20', sortOrder: 3 },
      { key: 'Pending', label: 'Pending', color: 'bg-amber-50 text-amber-700 ring-amber-700/20', sortOrder: 4 },
    ],
  },
  {
    category: 'EMPLOYEE_BLOOD_GROUP',
    items: [
      { key: 'A+', label: 'A+', sortOrder: 1 },
      { key: 'A-', label: 'A-', sortOrder: 2 },
      { key: 'B+', label: 'B+', sortOrder: 3 },
      { key: 'B-', label: 'B-', sortOrder: 4 },
      { key: 'AB+', label: 'AB+', sortOrder: 5 },
      { key: 'AB-', label: 'AB-', sortOrder: 6 },
      { key: 'O+', label: 'O+', sortOrder: 7 },
      { key: 'O-', label: 'O-', sortOrder: 8 },
    ],
  },
  {
    category: 'BUDGETARY_PIXEL_PITCH',
    items: [
      { key: '6.5 x 6 inches', label: '6.5 x 6 inches', sortOrder: 1 },
      { key: '7 x 6 inches', label: '7 x 6 inches', sortOrder: 2 },
      { key: '8 x 6 inches', label: '8 x 6 inches', sortOrder: 3 },
      { key: '10 x 8 inches', label: '10 x 8 inches', sortOrder: 4 },
      { key: '12 x 8 inches', label: '12 x 8 inches', sortOrder: 5 },
    ],
  },
  {
    category: 'PROJECT_STATUS',
    items: [
      { key: 'Upcoming', label: 'Upcoming', color: 'bg-blue-50 text-blue-700 ring-blue-700/20', sortOrder: 1 },
      { key: 'Executing', label: 'Executing', color: 'bg-sky-50 text-sky-700 ring-sky-700/20', sortOrder: 2 },
      { key: 'Active', label: 'Active', color: 'bg-purple-50 text-purple-700 ring-purple-700/20', sortOrder: 3 },
      { key: 'Closed', label: 'Closed', color: 'bg-emerald-50 text-emerald-700 ring-emerald-700/20', sortOrder: 4 },
      { key: 'Aborted', label: 'Aborted', color: 'bg-rose-50 text-rose-700 ring-rose-700/20', sortOrder: 5 },
    ],
  },
  {
    category: 'PROJECT_CATEGORY',
    items: [
      { key: 'Wedding', label: 'Wedding', sortOrder: 1 },
      { key: 'Interior', label: 'Interior', sortOrder: 2 },
      { key: 'Advertisement', label: 'Advertisement', sortOrder: 3 },
      { key: 'Event Illumination', label: 'Event Illumination', sortOrder: 4 },
      { key: 'Diwali', label: 'Diwali', sortOrder: 5 },
      { key: 'Commercial', label: 'Commercial', sortOrder: 6 },
    ],
  },
  {
    category: 'CLIENT_TYPE',
    items: [
      { key: 'Individual', label: 'Individual', sortOrder: 1 },
      { key: 'Commercial', label: 'Commercial', sortOrder: 2 },
      { key: 'Government', label: 'Government', sortOrder: 3 },
      { key: 'Hospitality', label: 'Hospitality', sortOrder: 4 },
      { key: 'Agency', label: 'Agency', sortOrder: 5 },
      { key: 'Corporate', label: 'Corporate', sortOrder: 6 },
    ],
  },
  {
    category: 'CLIENT_STATUS',
    items: [
      { key: 'Active', label: 'Active', color: 'bg-emerald-50 text-emerald-700 ring-emerald-700/20', sortOrder: 1 },
      { key: 'Inactive', label: 'Inactive', color: 'bg-amber-50 text-amber-700 ring-amber-700/20', sortOrder: 2 },
      { key: 'Blocked', label: 'Blocked', color: 'bg-rose-50 text-rose-700 ring-rose-700/20', sortOrder: 3 },
    ],
  },
  {
    category: 'PROJECT_CREW_ROLE',
    items: [
      { key: 'Project Lead', label: 'Project Lead', sortOrder: 1 },
      { key: 'Electrician', label: 'Electrician', sortOrder: 2 },
      { key: 'Technician', label: 'Technician', sortOrder: 3 },
      { key: 'Programmer', label: 'Programmer', sortOrder: 4 },
      { key: 'Helper', label: 'Helper', sortOrder: 5 },
      { key: 'Operator', label: 'Operator', sortOrder: 6 },
    ],
  },
  {
    category: 'EXPENSE_CATEGORY',
    items: [
      // Project Costs
      { key: 'Project Material', label: 'Project Material', expenseType: 'Project Costs', sortOrder: 1 },

      // Project & Operational
      { key: 'Fooding', label: 'Fooding', expenseType: 'Project & Operational', sortOrder: 2 },
      { key: 'Travelling', label: 'Travelling', expenseType: 'Project & Operational', sortOrder: 3 },
      { key: 'Transportation', label: 'Transportation', expenseType: 'Project & Operational', sortOrder: 4 },
      { key: 'Lodging', label: 'Lodging', expenseType: 'Project & Operational', sortOrder: 5 },
      { key: 'Wages', label: 'Wages', expenseType: 'Project & Operational', sortOrder: 6 },
      { key: 'Repair & Maintenance', label: 'Repair & Maintenance', expenseType: 'Project & Operational', sortOrder: 7 },
      { key: 'Fuel', label: 'Fuel', expenseType: 'Project & Operational', sortOrder: 8 },
      { key: 'Medical', label: 'Medical', expenseType: 'Project & Operational', sortOrder: 9 },
      { key: 'Insurance', label: 'Insurance', expenseType: 'Project & Operational', sortOrder: 10 },
      { key: 'Documentation', label: 'Documentation', expenseType: 'Project & Operational', sortOrder: 11 },
      { key: 'IT', label: 'IT', expenseType: 'Project & Operational', sortOrder: 12 },
      { key: 'Marketing', label: 'Marketing', expenseType: 'Project & Operational', sortOrder: 13 },
      { key: 'Professional Fees', label: 'Professional Fees', expenseType: 'Project & Operational', sortOrder: 14 },
      { key: 'Service', label: 'Service', expenseType: 'Project & Operational', sortOrder: 15 },

      // Operational Costs
      { key: 'Salary', label: 'Salary', expenseType: 'Operational Costs', sortOrder: 16 },
      { key: 'Rent', label: 'Rent', expenseType: 'Operational Costs', sortOrder: 17 },
      { key: 'Electricity', label: 'Electricity', expenseType: 'Operational Costs', sortOrder: 18 },
      { key: 'Internet & Mobile Recharge', label: 'Internet & Mobile Recharge', expenseType: 'Operational Costs', sortOrder: 19 },
      { key: 'Office Expense', label: 'Office Expense', expenseType: 'Operational Costs', sortOrder: 20 },
      { key: 'Staff Expenses', label: 'Staff Expenses', expenseType: 'Operational Costs', sortOrder: 21 },
      { key: 'Staff Welfare', label: 'Staff Welfare', expenseType: 'Operational Costs', sortOrder: 22 },
      { key: 'Bank Charges', label: 'Bank Charges', expenseType: 'Operational Costs', sortOrder: 23 },

      // Finance
      { key: 'Fund Transfer', label: 'Fund Transfer', expenseType: 'Finance', sortOrder: 24 },
      { key: 'Temporary Loan Given', label: 'Temporary Loan Given', expenseType: 'Finance', sortOrder: 25 },
      { key: 'Credit Card Bill', label: 'Credit Card Bill', expenseType: 'Finance', sortOrder: 26 },
      { key: 'Cash Conversion', label: 'Cash Conversion', expenseType: 'Finance', sortOrder: 27 },

      // Debt
      { key: 'Loan Repayment', label: 'Loan Repayment', expenseType: 'Debt', sortOrder: 28 },
      { key: 'Interest Payment', label: 'Interest Payment', expenseType: 'Debt', sortOrder: 29 },

      // Assets
      { key: 'Asset', label: 'Asset', expenseType: 'Assets', sortOrder: 30 },
      { key: 'One Time Use Asset', label: 'One Time Use Asset', expenseType: 'Assets', sortOrder: 31 },

      // Tax
      { key: 'GST Payment', label: 'GST Payment', expenseType: 'Tax', sortOrder: 32 },
      { key: 'Income Tax', label: 'Income Tax', expenseType: 'Tax', sortOrder: 33 },

      // Other
      { key: 'CSR', label: 'CSR', expenseType: 'Other', sortOrder: 34 },
      { key: 'Refund', label: 'Refund', expenseType: 'Other', sortOrder: 35 },
      { key: 'Personal', label: 'Personal', expenseType: 'Other', sortOrder: 36 },
      { key: 'Grocery', label: 'Grocery', expenseType: 'Other', sortOrder: 37 },
    ],
  },
  {
    category: 'CREDIT_CATEGORY',
    items: [
      { key: 'Project Payment', label: 'Project Payment', creditType: 'Operating Revenue', sortOrder: 1, color: 'bg-emerald-50 text-emerald-700 ring-emerald-700/20' },
      { key: 'Temporary Loan Received', label: 'Temporary Loan Received', creditType: 'Financing & Debt', sortOrder: 2, color: 'bg-amber-50 text-amber-700 ring-amber-700/20' },
      { key: 'Loan Received', label: 'Loan Received', creditType: 'Financing & Debt', sortOrder: 3, color: 'bg-rose-50 text-rose-700 ring-rose-700/20' },
      { key: 'Fund Transfer', label: 'Fund Transfer', creditType: 'Internal & Liquidity', sortOrder: 4, color: 'bg-purple-50 text-purple-700 ring-purple-700/20' },
      { key: 'Cash Conversion', label: 'Cash Conversion', creditType: 'Internal & Liquidity', sortOrder: 5, color: 'bg-sky-50 text-sky-700 ring-sky-700/20' },
      { key: 'Refund Received', label: 'Refund Received', creditType: 'Other Inflows', sortOrder: 6, color: 'bg-teal-50 text-teal-700 ring-teal-700/20' },
      { key: 'Fund Received', label: 'Fund Received', creditType: 'Other Inflows', sortOrder: 7, color: 'bg-blue-50 text-blue-700 ring-blue-700/20' },
      { key: 'Other Income', label: 'Other Income', creditType: 'Other Inflows', sortOrder: 8, color: 'bg-slate-100 text-slate-700 ring-slate-600/10' },
    ],
  },
  {
    category: 'EXPENSE_PAYMENT_MODE',
    items: [
      { key: 'UPI', label: 'UPI', sortOrder: 1 },
      { key: 'IMPS', label: 'IMPS', sortOrder: 2 },
      { key: 'NEFT', label: 'NEFT', sortOrder: 3 },
      { key: 'Credit Card', label: 'Credit Card', sortOrder: 4 },
      { key: 'Debit Card', label: 'Debit Card', sortOrder: 5 },
      { key: 'Auto Debit', label: 'Auto Debit', sortOrder: 6 },
      { key: 'Cash', label: 'Cash', sortOrder: 7 },
      { key: 'Cheque', label: 'Cheque', sortOrder: 8 },
      { key: 'Pay Later', label: 'Pay Later', sortOrder: 9 },
      { key: 'Wallet', label: 'Wallet', sortOrder: 10 },
    ],
  },
  {
    category: 'EXPENSE_LOCATION',
    items: [
      { key: 'Andaman and Nicobar Islands', label: 'Andaman and Nicobar Islands', sortOrder: 1 },
      { key: 'Andhra Pradesh', label: 'Andhra Pradesh', sortOrder: 2 },
      { key: 'Arunachal Pradesh', label: 'Arunachal Pradesh', sortOrder: 3 },
      { key: 'Assam', label: 'Assam', sortOrder: 4 },
      { key: 'Bihar', label: 'Bihar', sortOrder: 5 },
      { key: 'Chandigarh', label: 'Chandigarh', sortOrder: 6 },
      { key: 'Chhattisgarh', label: 'Chhattisgarh', sortOrder: 7 },
      { key: 'Dadra and Nagar Haveli and Daman and Diu', label: 'Dadra and Nagar Haveli and Daman and Diu', sortOrder: 8 },
      { key: 'Delhi', label: 'Delhi', sortOrder: 9 },
      { key: 'Goa', label: 'Goa', sortOrder: 10 },
      { key: 'Gujarat', label: 'Gujarat', sortOrder: 11 },
      { key: 'Haryana', label: 'Haryana', sortOrder: 12 },
      { key: 'Himachal Pradesh', label: 'Himachal Pradesh', sortOrder: 13 },
      { key: 'Jammu and Kashmir', label: 'Jammu and Kashmir', sortOrder: 14 },
      { key: 'Jharkhand', label: 'Jharkhand', sortOrder: 15 },
      { key: 'Karnataka', label: 'Karnataka', sortOrder: 16 },
      { key: 'Kerala', label: 'Kerala', sortOrder: 17 },
      { key: 'Ladakh', label: 'Ladakh', sortOrder: 18 },
      { key: 'Lakshadweep', label: 'Lakshadweep', sortOrder: 19 },
      { key: 'Madhya Pradesh', label: 'Madhya Pradesh', sortOrder: 20 },
      { key: 'Maharashtra', label: 'Maharashtra', sortOrder: 21 },
      { key: 'Manipur', label: 'Manipur', sortOrder: 22 },
      { key: 'Meghalaya', label: 'Meghalaya', sortOrder: 23 },
      { key: 'Mizoram', label: 'Mizoram', sortOrder: 24 },
      { key: 'Nagaland', label: 'Nagaland', sortOrder: 25 },
      { key: 'Odisha', label: 'Odisha', sortOrder: 26 },
      { key: 'Puducherry', label: 'Puducherry', sortOrder: 27 },
      { key: 'Punjab', label: 'Punjab', sortOrder: 28 },
      { key: 'Rajasthan', label: 'Rajasthan', sortOrder: 29 },
      { key: 'Sikkim', label: 'Sikkim', sortOrder: 30 },
      { key: 'Tamil Nadu', label: 'Tamil Nadu', sortOrder: 31 },
      { key: 'Telangana', label: 'Telangana', sortOrder: 32 },
      { key: 'Tripura', label: 'Tripura', sortOrder: 33 },
      { key: 'Uttar Pradesh', label: 'Uttar Pradesh', sortOrder: 34 },
      { key: 'Uttarakhand', label: 'Uttarakhand', sortOrder: 35 },
      { key: 'West Bengal', label: 'West Bengal', sortOrder: 36 },
    ],
  },
];

@Injectable()
export class CrmCustomOptionsService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) { }

  private seededCategories = new Set<string>();

  async onModuleInit() {
    await this.ensureDefaultsSeeded();
  }

  private async ensureDefaultsSeeded(category?: string) {
    if (category && this.seededCategories.has(category)) {
      return;
    }
    if (!category && this.seededCategories.has('__ALL__')) {
      return;
    }

    const categoriesToCheck = category
      ? SYSTEM_DEFAULT_OPTIONS.filter((c) => c.category === category)
      : SYSTEM_DEFAULT_OPTIONS;

    for (const cat of categoriesToCheck) {
      for (const item of cat.items) {
        await this.prisma.customFieldOption.upsert({
          where: {
            category_key: {
              category: cat.category,
              key: item.key,
            },
          },
          update: {
            label: item.label,
            color: item.color,
            expenseType: item.expenseType,
            creditType: item.creditType,
            sortOrder: item.sortOrder,
          },
          create: {
            category: cat.category,
            key: item.key,
            label: item.label,
            color: item.color,
            managedType:
              cat.category === 'EXPENSE_CATEGORY' && ['Rent', 'Salary', 'Wages'].includes(item.key)
                ? 'MANAGED'
                : 'UNMANAGED',
            expenseType: item.expenseType,
            creditType: item.creditType,
            sortOrder: item.sortOrder,
            isSystem: true,
            isActive: true,
          },
        }).catch(() => null);
      }

      if (cat.category === 'EXPENSE_CATEGORY') {
        // Migrate legacy 'Temporary Loan' key to 'Temporary Loan Given'
        await this.prisma.expenseRecord.updateMany({
          where: { categoryKey: 'Temporary Loan' },
          data: { categoryKey: 'Temporary Loan Given' },
        }).catch(() => null);

        await this.prisma.customFieldOption.deleteMany({
          where: {
            category: 'EXPENSE_CATEGORY',
            key: 'Temporary Loan',
            isSystem: true,
          },
        }).catch(() => null);

        // Ensure all existing Expense categories have their expenseType populated from default map
        for (const item of cat.items) {
          if (item.expenseType) {
            await this.prisma.customFieldOption.updateMany({
              where: { category: 'EXPENSE_CATEGORY', key: item.key, expenseType: null },
              data: { expenseType: item.expenseType },
            }).catch(() => null);
          }
        }
      }

      if (cat.category === 'PROJECT_STATUS') {
        // Clean up obsolete legacy system options
        await this.prisma.customFieldOption.deleteMany({
          where: {
            category: 'PROJECT_STATUS',
            key: { in: ['In Progress', 'Execution', 'Completed', 'Cancelled'] },
            isSystem: true,
          },
        }).catch(() => null);

        // Migrate historical project status records to maintain consistency
        await this.prisma.project.updateMany({
          where: { status: { in: ['Execution', 'In Progress'] } },
          data: { status: 'Executing' },
        }).catch(() => null);

        await this.prisma.project.updateMany({
          where: { status: 'Completed' },
          data: { status: 'Closed' },
        }).catch(() => null);

        await this.prisma.project.updateMany({
          where: { status: 'Cancelled' },
          data: { status: 'Aborted' },
        }).catch(() => null);
      }

      this.seededCategories.add(cat.category);
    }

    if (!category) {
      this.seededCategories.add('__ALL__');
    }
  }

  async getOptions(category?: string, includeUsage = false) {
    await this.ensureDefaultsSeeded(category);

    const where: { category?: string } = {};
    if (category) where.category = category;

    const options = await this.prisma.customFieldOption.findMany({
      where,
      orderBy: [{ category: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
    });

    if (!includeUsage) {
      return options;
    }

    const withUsage = await Promise.all(
      options.map(async (opt) => {
        const usageCount = await this.getUsageCount(opt.category, opt.key, opt.label);
        return {
          ...opt,
          usageCount,
        };
      }),
    );

    return withUsage;
  }

  async getUsageCount(category: string, key: string, label: string): Promise<number> {
    switch (category) {
      case 'INSTALLATION_TYPE':
        return this.prisma.lead.count({
          where: {
            deletedAt: null,
            OR: [
              { installationType: key },
              { installationType: label },
              { installationType: { equals: key, mode: 'insensitive' } },
            ],
          },
        });

      case 'LIGHTING_FIXTURE_TYPE':
        return this.prisma.lead.count({
          where: {
            deletedAt: null,
            lightingTypes: {
              hasSome: [key, label],
            },
          },
        });

      case 'LEAD_STATUS':
        return this.prisma.lead.count({
          where: {
            deletedAt: null,
            status: key as any,
          },
        });

      case 'EVENT_TYPE':
        return this.prisma.lead.count({
          where: {
            deletedAt: null,
            OR: [
              { eventType: key },
              { eventType: label },
              { eventType: { equals: key, mode: 'insensitive' } },
            ],
          },
        });

      case 'EMPLOYEE_STATUS':
        return this.prisma.employee.count({
          where: {
            deletedAt: null,
            OR: [
              { status: key },
              { status: label },
              { status: { equals: key, mode: 'insensitive' } },
            ],
          },
        });

      case 'EMPLOYEE_JOB_TYPE':
        return this.prisma.employee.count({
          where: {
            deletedAt: null,
            OR: [
              { jobType: key },
              { jobType: label },
              { jobType: { equals: key, mode: 'insensitive' } },
            ],
          },
        });

      case 'EMPLOYEE_ROLE':
        return this.prisma.employee.count({
          where: {
            deletedAt: null,
            OR: [
              { role: key },
              { role: label },
              { role: { equals: key, mode: 'insensitive' } },
            ],
          },
        });

      case 'EMPLOYEE_INSURANCE_STATUS':
        return this.prisma.employee.count({
          where: {
            deletedAt: null,
            OR: [
              { insuranceStatus: key },
              { insuranceStatus: label },
              { insuranceStatus: { equals: key, mode: 'insensitive' } },
            ],
          },
        });

      case 'EMPLOYEE_BLOOD_GROUP':
        return this.prisma.employee.count({
          where: {
            deletedAt: null,
            bloodGroup: key,
          },
        });

      case 'PROJECT_STATUS':
        return this.prisma.project.count({
          where: {
            deletedAt: null,
            OR: [
              { status: key },
              { status: label },
              { status: { equals: key, mode: 'insensitive' } },
            ],
          },
        });

      case 'PROJECT_CATEGORY':
        return this.prisma.project.count({
          where: {
            deletedAt: null,
            OR: [
              { category: key },
              { category: label },
              { category: { equals: key, mode: 'insensitive' } },
            ],
          },
        });

      case 'CLIENT_TYPE':
        return this.prisma.client.count({
          where: {
            deletedAt: null,
            OR: [
              { type: key },
              { type: label },
              { type: { equals: key, mode: 'insensitive' } },
            ],
          },
        });

      case 'CLIENT_STATUS':
        return this.prisma.client.count({
          where: {
            deletedAt: null,
            OR: [
              { status: key },
              { status: label },
              { status: { equals: key, mode: 'insensitive' } },
            ],
          },
        });

      case 'PROJECT_CREW_ROLE':
        return this.prisma.projectMember.count({
          where: {
            OR: [
              { role: key },
              { role: label },
              { role: { equals: key, mode: 'insensitive' } },
            ],
          },
        });

      case 'EXPENSE_CATEGORY':
        return this.prisma.expenseRecord.count({
          where: {
            deletedAt: null,
            OR: [
              { categoryKey: key },
              { categoryKey: label },
              { categoryKey: { equals: key, mode: 'insensitive' } },
            ],
          },
        });

      case 'CREDIT_CATEGORY':
        return this.prisma.creditRecord.count({
          where: {
            deletedAt: null,
            OR: [
              { categoryKey: key },
              { categoryKey: label },
              { categoryKey: { equals: key, mode: 'insensitive' } },
            ],
          },
        });

      case 'EXPENSE_PAYMENT_MODE':
        return this.prisma.expenseRecord.count({
          where: {
            deletedAt: null,
            OR: [
              { paymentMode: key },
              { paymentMode: label },
              { paymentMode: { equals: key, mode: 'insensitive' } },
            ],
          },
        });

      case 'EXPENSE_LOCATION':
        return this.prisma.expenseRecord.count({
          where: {
            deletedAt: null,
            OR: [
              { location: key },
              { location: label },
              { location: { equals: key, mode: 'insensitive' } },
            ],
          },
        });

      default:
        return 0;
    }
  }

  async getOptionById(id: string) {
    return this.prisma.customFieldOption.findUnique({
      where: { id },
    });
  }

  async create(dto: CreateCustomOptionDto, actorAccountId: string) {
    const category = dto.category.trim().toUpperCase();
    const label = dto.label.trim();
    const key = (dto.key?.trim() || label.toUpperCase().replace(/\s+/g, '_')).trim();

    const existing = await this.prisma.customFieldOption.findUnique({
      where: {
        category_key: { category, key },
      },
    });

    if (existing) {
      throw new ConflictException(
        `An option with key "${key}" already exists in category "${category}".`,
      );
    }

    const highestSort = await this.prisma.customFieldOption.findFirst({
      where: { category },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    });

    const sortOrder = dto.sortOrder ?? ((highestSort?.sortOrder ?? 0) + 1);

    const created = await this.prisma.customFieldOption.create({
      data: {
        category,
        key,
        label,
        color: dto.color?.trim() || null,
        managedType:
          dto.managedType?.trim() ||
          (category === 'EXPENSE_CATEGORY' && ['RENT', 'SALARY', 'WAGES'].includes(key.toUpperCase())
            ? 'MANAGED'
            : 'UNMANAGED'),
        expenseType: dto.expenseType?.trim() || null,
        creditType: dto.creditType?.trim() || null,
        sortOrder,
        isSystem: false,
        isActive: true,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorAccountId,
        action: 'CUSTOM_OPTION_CREATED',
        targetType: 'CustomFieldOption',
        targetId: created.id,
        outcome: 'SUCCESS',
        summary: `Created option "${created.label}" in category "${category}"`,
        metadata: { category, key: created.key, label: created.label, managedType: created.managedType },
      },
    });

    return created;
  }

  async update(id: string, dto: UpdateCustomOptionDto, actorAccountId: string) {
    const existing = await this.prisma.customFieldOption.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Custom option not found.');
    }

    const updated = await this.prisma.customFieldOption.update({
      where: { id },
      data: {
        label: dto.label?.trim() !== undefined ? dto.label.trim() : existing.label,
        color: dto.color !== undefined ? (dto.color?.trim() || null) : existing.color,
        managedType: dto.managedType !== undefined ? (dto.managedType?.trim() || 'UNMANAGED') : existing.managedType,
        expenseType: dto.expenseType !== undefined ? (dto.expenseType?.trim() || null) : existing.expenseType,
        creditType: dto.creditType !== undefined ? (dto.creditType?.trim() || null) : existing.creditType,
        sortOrder: dto.sortOrder !== undefined ? dto.sortOrder : existing.sortOrder,
        isActive: dto.isActive !== undefined ? dto.isActive : existing.isActive,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorAccountId,
        action: 'CUSTOM_OPTION_UPDATED',
        targetType: 'CustomFieldOption',
        targetId: id,
        outcome: 'SUCCESS',
        summary: `Updated option "${updated.label}" in category "${existing.category}"`,
        metadata: { category: existing.category, oldLabel: existing.label, newLabel: updated.label },
      },
    });

    return updated;
  }

  async delete(id: string, mergeIntoId: string | undefined, actorAccountId: string) {
    const option = await this.prisma.customFieldOption.findUnique({
      where: { id },
    });

    if (!option) {
      throw new NotFoundException('Custom option not found.');
    }

    const usageCount = await this.getUsageCount(option.category, option.key, option.label);

    if (usageCount > 0 && !mergeIntoId) {
      throw new ConflictException({
        statusCode: 409,
        inUseCount: usageCount,
        message: `Option "${option.label}" is currently assigned to ${usageCount} active record(s). You must select another choice to merge all related records into before this option can be deleted.`,
      });
    }

    let targetOption: { id: string; key: string; label: string; category: string } | null = null;
    if (mergeIntoId) {
      if (mergeIntoId === id) {
        throw new BadRequestException('Cannot merge an option into itself.');
      }

      targetOption = await this.prisma.customFieldOption.findUnique({
        where: { id: mergeIntoId },
      });

      if (!targetOption || targetOption.category !== option.category) {
        throw new BadRequestException('Target merge option not found in the same category.');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      let mergedRecords = 0;

      if (targetOption && usageCount > 0) {
        if (option.category === 'INSTALLATION_TYPE') {
          const res = await tx.lead.updateMany({
            where: {
              deletedAt: null,
              OR: [
                { installationType: option.key },
                { installationType: option.label },
                { installationType: { equals: option.key, mode: 'insensitive' } },
              ],
            },
            data: {
              installationType: targetOption.label,
            },
          });
          mergedRecords = res.count;
        } else if (option.category === 'LIGHTING_FIXTURE_TYPE') {
          const leads = await tx.lead.findMany({
            where: {
              deletedAt: null,
              lightingTypes: {
                hasSome: [option.key, option.label],
              },
            },
            select: { id: true, lightingTypes: true },
          });

          for (const lead of leads) {
            const filtered = lead.lightingTypes.filter(
              (t) => t !== option.key && t !== option.label,
            );
            if (!filtered.includes(targetOption.label)) {
              filtered.push(targetOption.label);
            }
            await tx.lead.update({
              where: { id: lead.id },
              data: { lightingTypes: filtered },
            });
          }
          mergedRecords = leads.length;
        } else if (option.category === 'LEAD_STATUS') {
          const res = await tx.lead.updateMany({
            where: {
              deletedAt: null,
              status: option.key as any,
            },
            data: {
              status: targetOption.key as any,
            },
          });
          mergedRecords = res.count;
        } else if (option.category === 'EVENT_TYPE') {
          const res = await tx.lead.updateMany({
            where: {
              deletedAt: null,
              OR: [
                { eventType: option.key },
                { eventType: option.label },
                { eventType: { equals: option.key, mode: 'insensitive' } },
              ],
            },
            data: {
              eventType: targetOption.label,
            },
          });
          mergedRecords = res.count;
        } else if (option.category === 'EMPLOYEE_STATUS') {
          const res = await tx.employee.updateMany({
            where: {
              deletedAt: null,
              OR: [
                { status: option.key },
                { status: option.label },
                { status: { equals: option.key, mode: 'insensitive' } },
              ],
            },
            data: {
              status: targetOption.label,
            },
          });
          mergedRecords = res.count;
        } else if (option.category === 'EMPLOYEE_JOB_TYPE') {
          const res = await tx.employee.updateMany({
            where: {
              deletedAt: null,
              OR: [
                { jobType: option.key },
                { jobType: option.label },
                { jobType: { equals: option.key, mode: 'insensitive' } },
              ],
            },
            data: {
              jobType: targetOption.label,
            },
          });
          mergedRecords = res.count;
        } else if (option.category === 'EMPLOYEE_ROLE') {
          const res = await tx.employee.updateMany({
            where: {
              deletedAt: null,
              OR: [
                { role: option.key },
                { role: option.label },
                { role: { equals: option.key, mode: 'insensitive' } },
              ],
            },
            data: {
              role: targetOption.label,
            },
          });
          mergedRecords = res.count;
        } else if (option.category === 'EMPLOYEE_INSURANCE_STATUS') {
          const res = await tx.employee.updateMany({
            where: {
              deletedAt: null,
              OR: [
                { insuranceStatus: option.key },
                { insuranceStatus: option.label },
                { insuranceStatus: { equals: option.key, mode: 'insensitive' } },
              ],
            },
            data: {
              insuranceStatus: targetOption.label,
            },
          });
          mergedRecords = res.count;
        } else if (option.category === 'EMPLOYEE_BLOOD_GROUP') {
          const res = await tx.employee.updateMany({
            where: {
              deletedAt: null,
              bloodGroup: option.key,
            },
            data: {
              bloodGroup: targetOption.label,
            },
          });
          mergedRecords = res.count;
        } else if (option.category === 'PROJECT_STATUS') {
          const res = await tx.project.updateMany({
            where: {
              deletedAt: null,
              OR: [
                { status: option.key },
                { status: option.label },
                { status: { equals: option.key, mode: 'insensitive' } },
              ],
            },
            data: {
              status: targetOption.label,
            },
          });
          mergedRecords = res.count;
        } else if (option.category === 'PROJECT_CATEGORY') {
          const res = await tx.project.updateMany({
            where: {
              deletedAt: null,
              OR: [
                { category: option.key },
                { category: option.label },
                { category: { equals: option.key, mode: 'insensitive' } },
              ],
            },
            data: {
              category: targetOption.label,
            },
          });
          mergedRecords = res.count;
        } else if (option.category === 'CLIENT_TYPE') {
          const res = await tx.client.updateMany({
            where: {
              deletedAt: null,
              OR: [
                { type: option.key },
                { type: option.label },
                { type: { equals: option.key, mode: 'insensitive' } },
              ],
            },
            data: {
              type: targetOption.label,
            },
          });
          mergedRecords = res.count;
        } else if (option.category === 'CLIENT_STATUS') {
          const res = await tx.client.updateMany({
            where: {
              deletedAt: null,
              OR: [
                { status: option.key },
                { status: option.label },
                { status: { equals: option.key, mode: 'insensitive' } },
              ],
            },
            data: {
              status: targetOption.label,
            },
          });
          mergedRecords = res.count;
        } else if (option.category === 'PROJECT_CREW_ROLE') {
          const res = await tx.projectMember.updateMany({
            where: {
              OR: [
                { role: option.key },
                { role: option.label },
                { role: { equals: option.key, mode: 'insensitive' } },
              ],
            },
            data: {
              role: targetOption.label,
            },
          });
          mergedRecords = res.count;
        } else if (option.category === 'EXPENSE_CATEGORY') {
          const res = await tx.expenseRecord.updateMany({
            where: {
              deletedAt: null,
              OR: [
                { categoryKey: option.key },
                { categoryKey: option.label },
                { categoryKey: { equals: option.key, mode: 'insensitive' } },
              ],
            },
            data: {
              categoryKey: targetOption.label,
            },
          });
          mergedRecords = res.count;
        } else if (option.category === 'CREDIT_CATEGORY') {
          const res = await tx.creditRecord.updateMany({
            where: {
              deletedAt: null,
              OR: [
                { categoryKey: option.key },
                { categoryKey: option.label },
                { categoryKey: { equals: option.key, mode: 'insensitive' } },
              ],
            },
            data: {
              categoryKey: targetOption.label,
            },
          });
          mergedRecords = res.count;
        } else if (option.category === 'EXPENSE_PAYMENT_MODE') {
          const res = await tx.expenseRecord.updateMany({
            where: {
              deletedAt: null,
              OR: [
                { paymentMode: option.key },
                { paymentMode: option.label },
                { paymentMode: { equals: option.key, mode: 'insensitive' } },
              ],
            },
            data: {
              paymentMode: targetOption.label,
            },
          });
          mergedRecords = res.count;
        } else if (option.category === 'EXPENSE_LOCATION') {
          const res = await tx.expenseRecord.updateMany({
            where: {
              deletedAt: null,
              OR: [
                { location: option.key },
                { location: option.label },
                { location: { equals: option.key, mode: 'insensitive' } },
              ],
            },
            data: {
              location: targetOption.label,
            },
          });
          mergedRecords = res.count;
        }
      }

      await tx.customFieldOption.delete({
        where: { id },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,
          action: 'CUSTOM_OPTION_DELETED',
          targetType: 'CustomFieldOption',
          targetId: id,
          outcome: 'SUCCESS',
          summary: targetOption
            ? `Merged "${option.label}" into "${targetOption.label}" across ${mergedRecords} record(s) and deleted option.`
            : `Deleted option "${option.label}" from category "${option.category}"`,
          metadata: {
            category: option.category,
            deletedKey: option.key,
            deletedLabel: option.label,
            targetMergeId: targetOption?.id,
            targetMergeLabel: targetOption?.label,
            mergedRecords,
          },
        },
      });

      return {
        success: true,
        deletedId: id,
        mergedCount: mergedRecords,
      };
    });
  }

  async reorder(category: string, orderedIds: string[], actorAccountId: string) {
    const normalizedCategory = category.trim().toUpperCase();

    const existingOptions = await this.prisma.customFieldOption.findMany({
      where: {
        id: { in: orderedIds },
        category: normalizedCategory,
      },
      select: { id: true },
    });

    if (existingOptions.length !== orderedIds.length) {
      throw new BadRequestException(
        'One or more choice IDs are invalid or do not belong to the specified category.',
      );
    }

    await this.prisma.$transaction(
      orderedIds.map((id, index) =>
        this.prisma.customFieldOption.update({
          where: { id },
          data: { sortOrder: index + 1 },
        }),
      ),
    );

    await this.prisma.auditLog.create({
      data: {
        actorAccountId,
        action: 'CUSTOM_OPTION_REORDERED',
        targetType: 'CustomFieldOption',
        targetId: normalizedCategory,
        outcome: 'SUCCESS',
        summary: `Reordered ${orderedIds.length} choices in category "${normalizedCategory}"`,
        metadata: { category: normalizedCategory, orderedIds },
      },
    });

    return { success: true };
  }
}
