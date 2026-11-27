import { Injectable, NotFoundException } from '@nestjs/common';

import { EmployeeFileCategory, Prisma } from '../generated/prisma/client.js';

import { PrismaService } from '../prisma/prisma.service.js';

import { CreateEmployeeDto } from './dto/create-employee.dto.js';

import { UpdateEmployeeDto } from './dto/update-employee.dto.js';

import { ListEmployeesDto } from './dto/list-employees.dto.js';

const employeeSelect = {
  id: true,

  employeeNumber: true,

  name: true,

  role: true,

  personalNumber: true,

  photo: true,

  currentAddress: true,

  permanentAddress: true,

  jobType: true,

  status: true,

  insuranceStatus: true,

  employeeRating: true,

  documents: true,

  accountNumber: true,

  ifscCode: true,

  aadhaarNumber: true,

  joiningDate: true,

  idExpiryDate: true,

  dateOfBirth: true,

  bloodGroup: true,

  personalEmail: true,

  officialEmail: true,

  officialContact: true,

  emergencyContact: true,

  leavingDate: true,

  createdAt: true,

  updatedAt: true,

  deletedAt: true,
} satisfies Prisma.EmployeeSelect;

const sensitiveFields = [
  'personalNumber',

  'photo',

  'currentAddress',

  'permanentAddress',

  'documents',

  'accountNumber',

  'ifscCode',

  'aadhaarNumber',

  'joiningDate',

  'idExpiryDate',

  'dateOfBirth',

  'bloodGroup',

  'personalEmail',

  'officialContact',

  'emergencyContact',

  'leavingDate',
] as const;

type SensitiveField = (typeof sensitiveFields)[number];

function toEmployeeCreateData(
  input: CreateEmployeeDto,
): Prisma.EmployeeUncheckedCreateInput {
  return Object.assign({}, input, {
    joiningDate: input.joiningDate ? new Date(input.joiningDate) : undefined,

    idExpiryDate: input.idExpiryDate ? new Date(input.idExpiryDate) : undefined,

    dateOfBirth: input.dateOfBirth ? new Date(input.dateOfBirth) : undefined,

    leavingDate: input.leavingDate ? new Date(input.leavingDate) : undefined,
  });
}

function toEmployeeUpdateData(
  input: UpdateEmployeeDto,
): Prisma.EmployeeUncheckedUpdateInput {
  const data: Record<string, unknown> = { ...input };

  const dateFields = [
    'joiningDate',
    'idExpiryDate',
    'dateOfBirth',
    'leavingDate',
  ] as const;
  for (const field of dateFields) {
    if (field in input) {
      const val = input[field];
      data[field] = val ? new Date(val as string) : null;
    }
  }

  const textFields = [
    'role',
    'personalNumber',
    'personalEmail',
    'officialEmail',
    'officialContact',
    'emergencyContact',
    'jobType',
    'insuranceStatus',
    'bloodGroup',
    'currentAddress',
    'permanentAddress',
    'accountNumber',
    'ifscCode',
    'aadhaarNumber',
  ] as const;
  for (const field of textFields) {
    if (field in input) {
      const val = input[field as keyof UpdateEmployeeDto];
      data[field] =
        val === '' || val === null
          ? null
          : typeof val === 'string'
            ? val.trim()
            : val;
    }
  }

  if ('employeeRating' in input) {
    const r = input.employeeRating as unknown;
    data.employeeRating =
      r === '' || r === null || r === undefined ? null : Number(r);
  }

  return data as Prisma.EmployeeUncheckedUpdateInput;
}

function employeeCode(employeeNumber: number) {
  return `RCX${String(employeeNumber).padStart(5, '0')}`;
}

@Injectable()
export class EmployeesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    dto: CreateEmployeeDto,

    canReadSensitive = false,

    actorAccountId: string,
  ) {
    const data = toEmployeeCreateData(dto);

    if (!canReadSensitive) {
      this.removeSensitiveInput(data);
    }

    const changedFields = Object.keys(data);

    const employee = await this.prisma.$transaction(async (tx) => {
      const created = await tx.employee.create({
        data,

        select: employeeSelect,
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,

          action: 'EMPLOYEE_CREATED',

          targetType: 'Employee',

          targetId: created.id,

          outcome: 'SUCCESS',

          summary: `Employee ${employeeCode(created.employeeNumber)} created`,

          metadata: {
            employeeCode: employeeCode(created.employeeNumber),

            changedFields,
          },
        },
      });

      return created;
    });

    return this.present(employee, canReadSensitive);
  }

  async findAll(query: ListEmployeesDto, canReadSensitive = false) {
    const {
      search,
      status,
      jobType,
      role,
      hasPhoto,
      joiningDateFrom,
      joiningDateTo,
      insuranceStatus,
      bloodGroup,
      page: requestedPage,
      limit: requestedLimit,
      sortBy: requestedSortBy,
      sortOrder: requestedSortOrder,
    } = query;

    const page = requestedPage ?? 1;
    const limit = requestedLimit ?? 25;
    const sortBy = requestedSortBy ?? 'employeeNumber';
    const sortOrder = requestedSortOrder ?? 'asc';

    const where: Prisma.EmployeeWhereInput = {
      deletedAt: null,
      status,
      jobType,
      insuranceStatus,
      bloodGroup,
    };

    if (role?.trim()) {
      where.role = { equals: role.trim(), mode: 'insensitive' };
    }

    if (hasPhoto === true || hasPhoto === 'true') {
      where.files = {
        some: {
          category: 'PHOTO',
          isCurrent: true,
          deletedAt: null,
        },
      };
    } else if (hasPhoto === false || hasPhoto === 'false') {
      where.files = {
        none: {
          category: 'PHOTO',
          isCurrent: true,
          deletedAt: null,
        },
      };
    }

    if (joiningDateFrom || joiningDateTo) {
      where.joiningDate = {
        gte: joiningDateFrom ? new Date(joiningDateFrom) : undefined,
        lte: joiningDateTo ? new Date(joiningDateTo) : undefined,
      };
    }

    if (search) {
      const searchText = search.trim();

      if (searchText) {
        const numericSearch = /^\d+$/.test(searchText)
          ? Number(searchText)
          : null;

        const searchConditions: Prisma.EmployeeWhereInput[] = [
          { name: { contains: searchText, mode: 'insensitive' } },

          { role: { contains: searchText, mode: 'insensitive' } },

          { officialEmail: { contains: searchText, mode: 'insensitive' } },
        ];

        if (canReadSensitive) {
          searchConditions.push(
            { personalNumber: { contains: searchText } },

            { personalEmail: { contains: searchText, mode: 'insensitive' } },

            { officialContact: { contains: searchText } },

            { emergencyContact: { contains: searchText } },
          );
        }

        if (numericSearch !== null && Number.isSafeInteger(numericSearch)) {
          searchConditions.push({ employeeNumber: numericSearch });
        }

        where.OR = searchConditions;
      }
    }

    const orderBy = {
      [sortBy]: sortOrder,
    } as Prisma.EmployeeOrderByWithRelationInput;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.employee.findMany({
        where,

        select: employeeSelect,

        orderBy: [orderBy, { id: 'asc' }],

        skip: (page - 1) * limit,

        take: limit,
      }),

      this.prisma.employee.count({ where }),
    ]);

    return {
      data: items.map((item) => this.present(item, canReadSensitive)),

      pagination: {
        page,

        limit,

        total,

        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string, canReadSensitive = false) {
    const employee = await this.prisma.employee.findFirst({
      where: { id, deletedAt: null },

      select: employeeSelect,
    });

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    return this.present(employee, canReadSensitive);
  }

  async update(
    id: string,

    dto: UpdateEmployeeDto,

    canReadSensitive = false,

    actorAccountId: string,
  ) {
    const data = toEmployeeUpdateData(dto);

    if (!canReadSensitive) {
      this.removeSensitiveInput(data);
    }

    const changedFields = Object.keys(data);

    const employee = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.employee.findFirst({
        where: { id, deletedAt: null },

        select: {
          id: true,
          employeeNumber: true,
          name: true,
          role: true,
          personalNumber: true,
          dateOfBirth: true,
          bloodGroup: true,
          joiningDate: true,
          idExpiryDate: true,
          photo: true,
        },
      });

      if (!existing) {
        throw new NotFoundException('Employee not found');
      }

      const updated = await tx.employee.update({
        where: { id },

        data,

        select: employeeSelect,
      });

      const normalizeText = (val: unknown): string | null => {
        if (val === null || val === undefined) return null;
        const s = String(val).trim();
        return s === '' ? null : s;
      };

      const normalizeDate = (val: unknown): string | null => {
        if (val === null || val === undefined) return null;
        const d = val instanceof Date ? val : new Date(val as string);
        if (isNaN(d.getTime())) return null;
        return d.toISOString().slice(0, 10);
      };

      const hasPrintedFieldChanged =
        (data.name !== undefined &&
          normalizeText(data.name) !== normalizeText(existing.name)) ||
        (data.role !== undefined &&
          normalizeText(data.role) !== normalizeText(existing.role)) ||
        (data.personalNumber !== undefined &&
          normalizeText(data.personalNumber) !==
            normalizeText(existing.personalNumber)) ||
        (data.bloodGroup !== undefined &&
          normalizeText(data.bloodGroup) !==
            normalizeText(existing.bloodGroup)) ||
        ('dateOfBirth' in data &&
          normalizeDate(data.dateOfBirth) !==
            normalizeDate(existing.dateOfBirth)) ||
        ('joiningDate' in data &&
          normalizeDate(data.joiningDate) !==
            normalizeDate(existing.joiningDate)) ||
        ('idExpiryDate' in data &&
          normalizeDate(data.idExpiryDate) !==
            normalizeDate(existing.idExpiryDate)) ||
        ('photo' in data &&
          JSON.stringify(data.photo ?? null) !==
            JSON.stringify(existing.photo ?? null));

      if (hasPrintedFieldChanged) {
        await (tx as any).employeeFile?.updateMany?.({
          where: {
            employeeId: id,
            category: EmployeeFileCategory.ID_CARD,
            isCurrent: true,
            deletedAt: null,
          },
          data: {
            isCurrent: false,
            deletedAt: new Date(),
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorAccountId,

          action: 'EMPLOYEE_UPDATED',

          targetType: 'Employee',

          targetId: id,

          outcome: 'SUCCESS',

          summary: `Employee ${employeeCode(existing.employeeNumber)} updated`,

          metadata: {
            employeeCode: employeeCode(existing.employeeNumber),

            changedFields,
          },
        },
      });

      return updated;
    });

    return this.present(employee, canReadSensitive);
  }

  async softDelete(id: string, actorAccountId: string) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.employee.findFirst({
        where: { id, deletedAt: null },

        select: {
          id: true,

          employeeNumber: true,
        },
      });

      if (!existing) {
        throw new NotFoundException('Employee not found');
      }

      const deletedAt = new Date();

      const employee = await tx.employee.update({
        where: { id },

        data: { deletedAt },

        select: {
          id: true,

          employeeNumber: true,

          name: true,

          deletedAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,

          action: 'EMPLOYEE_ARCHIVED',

          targetType: 'Employee',

          targetId: id,

          outcome: 'SUCCESS',

          summary: `Employee ${employeeCode(existing.employeeNumber)} archived`,

          metadata: {
            employeeCode: employeeCode(existing.employeeNumber),
          },
        },
      });

      return employee;
    });
  }

  async restore(id: string, canReadSensitive = false, actorAccountId: string) {
    const restored = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.employee.findFirst({
        where: { id, deletedAt: { not: null } },

        select: {
          id: true,

          employeeNumber: true,
        },
      });

      if (!existing) {
        throw new NotFoundException('Deleted employee not found');
      }

      const employee = await tx.employee.update({
        where: { id },

        data: { deletedAt: null },

        select: employeeSelect,
      });

      await tx.auditLog.create({
        data: {
          actorAccountId,

          action: 'EMPLOYEE_RESTORED',

          targetType: 'Employee',

          targetId: id,

          outcome: 'SUCCESS',

          summary: `Employee ${employeeCode(existing.employeeNumber)} restored`,

          metadata: {
            employeeCode: employeeCode(existing.employeeNumber),
          },
        },
      });

      return employee;
    });

    return this.present(restored, canReadSensitive);
  }

  async findDeleted(query: ListEmployeesDto, canReadSensitive = false) {
    const page = query.page ?? 1;

    const limit = query.limit ?? 25;

    const where: Prisma.EmployeeWhereInput = {
      deletedAt: { not: null },
    };

    if (query.search?.trim()) {
      const searchText = query.search.trim();

      where.OR = [
        { name: { contains: searchText, mode: 'insensitive' } },

        { role: { contains: searchText, mode: 'insensitive' } },
      ];

      if (canReadSensitive) {
        where.OR.push(
          { personalNumber: { contains: searchText } },

          { personalEmail: { contains: searchText, mode: 'insensitive' } },
        );
      }
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.employee.findMany({
        where,

        select: employeeSelect,

        orderBy: { deletedAt: 'desc' },

        skip: (page - 1) * limit,

        take: limit,
      }),

      this.prisma.employee.count({ where }),
    ]);

    return {
      data: items.map((item) => this.present(item, canReadSensitive)),

      pagination: {
        page,

        limit,

        total,

        totalPages: Math.ceil(total / limit),
      },
    };
  }

  private removeSensitiveInput(
    data:
      Prisma.EmployeeUncheckedCreateInput | Prisma.EmployeeUncheckedUpdateInput,
  ) {
    for (const field of sensitiveFields) {
      delete (data as Record<string, unknown>)[field];
    }
  }

  async getAutocompleteList(search?: string) {
    const searchText = search?.trim();
    const where: Prisma.EmployeeWhereInput = {
      deletedAt: null,
      status: { not: 'Blacklisted' },
    };

    if (searchText) {
      const numericSearch = /^\d+$/.test(searchText)
        ? Number(searchText)
        : null;

      const searchConditions: Prisma.EmployeeWhereInput[] = [
        { name: { contains: searchText, mode: 'insensitive' } },
        { role: { contains: searchText, mode: 'insensitive' } },
        { officialEmail: { contains: searchText, mode: 'insensitive' } },
      ];

      if (numericSearch !== null && Number.isSafeInteger(numericSearch)) {
        searchConditions.push({ employeeNumber: numericSearch });
      }

      where.OR = searchConditions;
    }

    const employees = await this.prisma.employee.findMany({
      where,
      select: {
        id: true,
        employeeNumber: true,
        name: true,
        role: true,
        status: true,
        personalNumber: true,
        officialContact: true,
      },
      orderBy: [
        { name: 'asc' },
        { employeeNumber: 'asc' },
      ],
      take: 250,
    });

    return employees.map((emp) => ({
      id: emp.id,
      employeeNumber: emp.employeeNumber,
      employeeCode: employeeCode(emp.employeeNumber),
      name: emp.name,
      role: emp.role,
      status: emp.status,
      phone: emp.personalNumber || emp.officialContact || null,
    }));
  }

  private present<T extends { employeeNumber: number }>(
    employee: T,

    canReadSensitive: boolean,
  ) {
    const result = {
      ...employee,

      employeeCode: employeeCode(employee.employeeNumber),
    };

    if (canReadSensitive) {
      return result;
    }

    const safeResult: Record<string, unknown> = { ...result };

    for (const field of sensitiveFields) {
      if (field in safeResult) {
        safeResult[field as SensitiveField] = null;
      }
    }

    return safeResult;
  }
}
