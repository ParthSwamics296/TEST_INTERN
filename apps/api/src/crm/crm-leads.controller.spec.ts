import { describe, expect, it, vi } from 'vitest';
import { CrmLeadsController } from './crm-leads.controller.js';
import type { CreateLeadDto } from './dto/lead.dto.js';

describe('CrmLeadsController Dual Auth & Lead Creation', () => {
  const SYSTEM_ACCOUNT_ID = '00000000-0000-0000-0000-000000000000';

  const mockLeadsService = {
    create: vi.fn().mockImplementation((dto, actorId) =>
      Promise.resolve({
        id: 'new-lead-id',
        name: dto.name,
        createdByAccountId: actorId,
        provider: dto.provider,
        rawPayload: dto.rawPayload,
      }),
    ),
    list: vi.fn(),
  };

  const controller = new CrmLeadsController(
    mockLeadsService as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  );

  it('creates lead with RCX00000 actor account when called via API key', async () => {
    const dto: CreateLeadDto = {
      name: 'Acme Inbound Lead',
      phone: '+919876543210',
      email: 'acme@example.com',
      city: 'Mumbai',
    };

    const request: any = {
      isApiKeyAuth: true,
      authUser: {
        accountId: SYSTEM_ACCOUNT_ID,
        loginCode: 'RCX00000',
        displayName: 'System Administrator',
        isSystemAccount: true,
      },
    };

    const result = await controller.create(dto, request);

    expect(mockLeadsService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Acme Inbound Lead',
        provider: 'API_KEY',
        rawPayload: expect.objectContaining({
          name: 'Acme Inbound Lead',
          phone: '+919876543210',
        }),
      }),
      SYSTEM_ACCOUNT_ID,
    );

    expect(result.createdByAccountId).toBe(SYSTEM_ACCOUNT_ID);
    expect(result.provider).toBe('API_KEY');
  });

  it('creates lead with employee actor account when called via user session', async () => {
    const EMPLOYEE_ACCOUNT_ID = '11111111-1111-1111-1111-111111111111';

    const dto: CreateLeadDto = {
      name: 'Internal Lead Entry',
      phone: '+919876543211',
      email: 'internal@example.com',
    };

    const request: any = {
      isApiKeyAuth: false,
      authUser: {
        accountId: EMPLOYEE_ACCOUNT_ID,
        loginCode: 'RCX00001',
        displayName: 'Sales Rep',
        isSystemAccount: false,
      },
    };

    const result = await controller.create(dto, request);

    expect(mockLeadsService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Internal Lead Entry',
      }),
      EMPLOYEE_ACCOUNT_ID,
    );

    expect(result.createdByAccountId).toBe(EMPLOYEE_ACCOUNT_ID);
    expect(result.provider).toBeUndefined();
  });
});
