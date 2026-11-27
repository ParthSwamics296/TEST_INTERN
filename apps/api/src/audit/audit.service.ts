import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type AuditOutcome = 'SUCCESS' | 'FAILURE';

export type RecordAuditEvent = {
  actorAccountId?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  outcome?: AuditOutcome;
  summary: string;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
};

export type AuditQuery = {
  page?: number;
  pageSize?: number;
  actorAccountId?: string;
  action?: string;
  targetType?: string;
  targetId?: string;
  outcome?: AuditOutcome;
  from?: string;
  to?: string;
  importantOnly?: boolean | string;
};

const SENSITIVE_KEY =
  /password|token|secret|cookie|authorization|aadhaar|accountnumber|ifsc|bank|phone|contact|address|email|document|credential|hash|otp/i;

function sanitizeValue(
  value: unknown,
  depth = 0,
): Prisma.InputJsonValue | undefined {
  if (depth > 5 || value === null || value === undefined) {
    return undefined;
  }

  if (typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined;
  }

  if (Array.isArray(value)) {
    const result: Prisma.InputJsonValue[] = [];

    for (const item of value) {
      const sanitized = sanitizeValue(item, depth + 1);
      if (sanitized !== undefined) result.push(sanitized);
    }

    return result;
  }

  if (typeof value === 'object') {
    const result: Record<string, Prisma.InputJsonValue> = {};

    for (const [key, item] of Object.entries(value)) {
      if (SENSITIVE_KEY.test(key)) continue;

      const sanitized = sanitizeValue(item, depth + 1);
      if (sanitized !== undefined) result[key] = sanitized;
    }

    return result;
  }

  return undefined;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(event: RecordAuditEvent) {
    const sanitizedMetadata = event.metadata
      ? sanitizeValue(event.metadata)
      : undefined;

    return this.prisma.auditLog.create({
      data: {
        actorAccountId: event.actorAccountId ?? null,
        action: event.action,
        targetType: event.targetType ?? null,
        targetId: event.targetId ?? null,
        outcome: event.outcome ?? 'SUCCESS',
        summary: event.summary,
        ...(sanitizedMetadata !== undefined
          ? { metadata: sanitizedMetadata }
          : {}),
        ipAddress: event.ipAddress ?? null,
        userAgent: event.userAgent?.slice(0, 500) ?? null,
      },
      select: {
        id: true,
        action: true,
        targetType: true,
        targetId: true,
        outcome: true,
        summary: true,
        createdAt: true,
      },
    });
  }

  async list(query: AuditQuery) {
    const page = Math.max(1, Math.trunc(query.page ?? 1));
    const pageSize = Math.min(
      100,
      Math.max(1, Math.trunc(query.pageSize ?? 25)),
    );
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;

    const TRIVIAL_ACTIONS = [
      'EMPLOYEE_FILE_ACCESSED',
      'EMPLOYEE_FILE_VIEWED',
      'EMPLOYEE_ACCESSED',
      'EMPLOYEE_READ',
      'EMPLOYEE_LISTED',
      'EMPLOYEE_FILES_LISTED',
      'PROJECT_FILE_DOWNLOADED',
      'LEAD_FILE_DOWNLOADED',
    ];

    const isImportantOnly =
      query.importantOnly !== false && query.importantOnly !== 'false';

    const where: Prisma.AuditLogWhereInput = {
      ...(query.actorAccountId ? { actorAccountId: query.actorAccountId } : {}),
      ...(query.action
        ? { action: { contains: query.action.trim(), mode: 'insensitive' } }
        : isImportantOnly
        ? {
            action: { notIn: TRIVIAL_ACTIONS },
            summary: { not: { contains: 'photo requested' } },
          }
        : {}),
      ...(query.targetType
        ? {
            targetType: {
              contains: query.targetType.trim(),
              mode: 'insensitive',
            },
          }
        : {}),
      ...(query.targetId
        ? { targetId: { contains: query.targetId.trim(), mode: 'insensitive' } }
        : {}),
      ...(query.outcome ? { outcome: query.outcome } : {}),
      ...(from || to
        ? {
            createdAt: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
    };

    const [total, items] = await this.prisma.$transaction([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          actorAccountId: true,
          actor: {
            select: {
              loginCode: true,
              displayName: true,
            },
          },
          action: true,
          targetType: true,
          targetId: true,
          outcome: true,
          summary: true,
          metadata: true,
          ipAddress: true,
          userAgent: true,
          createdAt: true,
        },
      }),
    ]);

    return {
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async getStats(query: AuditQuery) {
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;

    const baseWhere: Prisma.AuditLogWhereInput = {
      ...(from || to
        ? {
            createdAt: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
    };

    const [
      total,
      successCount,
      failureCount,
      loginSuccessCount,
      loginFailureCount,
      dataMutationsCount,
      aiSuccessCount,
      aiFailedAttemptsCount,
      aiRejectedCount,
      ai503Count,
      ai429Count,
      aiTimeoutCount,
    ] = await Promise.all([
      this.prisma.auditLog.count({ where: baseWhere }),
      this.prisma.auditLog.count({ where: { ...baseWhere, outcome: 'SUCCESS' } }),
      this.prisma.auditLog.count({ where: { ...baseWhere, outcome: 'FAILURE' } }),
      this.prisma.auditLog.count({ where: { ...baseWhere, action: 'LOGIN_SUCCEEDED' } }),
      this.prisma.auditLog.count({
        where: {
          ...baseWhere,
          action: { in: ['LOGIN_FAILED', 'LOGIN_LOCKED', 'LOGIN_BLOCKED'] },
        },
      }),
      this.prisma.auditLog.count({
        where: {
          ...baseWhere,
          OR: [
            { action: { contains: 'CREATE' } },
            { action: { contains: 'UPDATE' } },
            { action: { contains: 'DELETE' } },
            { action: { contains: 'ARCHIVE' } },
            { action: { contains: 'RESTORE' } },
            { action: { contains: 'APPROV' } },
            { action: { contains: 'REJECT' } },
            { action: { in: ['SUBMITTED', 'RESUBMITTED', 'VOIDED'] } },
          ],
        },
      }),
      this.prisma.auditLog.count({ where: { ...baseWhere, action: 'GEMINI_SCAN_SUCCEEDED' } }),
      this.prisma.auditLog.count({ where: { ...baseWhere, action: 'GEMINI_SCAN_FAILED' } }),
      this.prisma.auditLog.count({ where: { ...baseWhere, action: 'GEMINI_SCAN_REJECTED' } }),
      this.prisma.auditLog.count({
        where: {
          ...baseWhere,
          action: 'GEMINI_SCAN_FAILED',
          summary: { contains: '503' },
        },
      }),
      this.prisma.auditLog.count({
        where: {
          ...baseWhere,
          action: 'GEMINI_SCAN_FAILED',
          summary: { contains: '429' },
        },
      }),
      this.prisma.auditLog.count({
        where: {
          ...baseWhere,
          action: 'GEMINI_SCAN_FAILED',
          summary: { contains: 'timed out', mode: 'insensitive' },
        },
      }),
    ]);

    return {
      total,
      successCount,
      failureCount,
      logins: {
        success: loginSuccessCount,
        failed: loginFailureCount,
        total: loginSuccessCount + loginFailureCount,
      },
      dataMutations: dataMutationsCount,
      ai: {
        totalScans: aiSuccessCount + aiRejectedCount,
        success: aiSuccessCount,
        rejected: aiRejectedCount,
        failedAttempts: aiFailedAttemptsCount,
        breakdown: {
          highDemand503: ai503Count,
          quota429: ai429Count,
          timeout: aiTimeoutCount,
          other: Math.max(0, aiFailedAttemptsCount - (ai503Count + ai429Count + aiTimeoutCount)),
        },
      },
    };
  }

}
