import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UnauthorizedException,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AnyFilesInterceptor, FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { createReadStream } from 'node:fs';
import { readFile, unlink } from 'node:fs/promises';
import { basename, extname, resolve } from 'node:path';
import { DualAuthGuard } from '../auth/dual-auth.guard.js';
import { MustChangePasswordGuard } from '../auth/must-change-password.guard.js';
import { AllowApiKey } from '../auth/allow-api-key.decorator.js';
import { PermissionsGuard } from '../auth/permissions.guard.js';
import { RequireAnyPermissions, RequirePermissions } from '../auth/permissions.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { ExpensesService } from './expenses.service.js';
import { CreateExpenseDto } from './dto/create-expense.dto.js';
import { UpdateExpenseDto } from './dto/update-expense.dto.js';
import { BulkReviewDto, ReviewAction, ReviewExpenseDto } from './dto/review-expense.dto.js';
import { ListExpensesQueryDto } from './dto/list-expenses-query.dto.js';
import type { UploadedFile as UploadFile } from '../employee-files/uploaded-file.type.js';

type AuthenticatedRequest = Request & {
  authUser: AuthenticatedUser;
};

function getAuthUser(req: AuthenticatedRequest) {
  if (!req.authUser) {
    throw new UnauthorizedException('Authentication required.');
  }
  return {
    accountId: req.authUser.accountId,
    loginCode: req.authUser.loginCode,
    displayName: req.authUser.displayName ?? req.authUser.loginCode,
    employeeId: req.authUser.employeeId,
    roles: req.authUser.roles ?? [],
    permissions: req.authUser.permissions ?? [],
  };
}

@Controller('expenses')
@UseGuards(DualAuthGuard, MustChangePasswordGuard, PermissionsGuard)
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Get()
  @RequireAnyPermissions(
    'apps.expenses.self',
    'expenses.self',
    'expenses.read',
    'expenses.submit',
    'expenses.review',
    'expenses.approve',
    'expenses.admin',
  )
  async list(@Query() query: ListExpensesQueryDto, @Req() req: AuthenticatedRequest) {
    const user = getAuthUser(req);
    return this.expensesService.list(query, user);
  }

  @Get('balances')
  @RequireAnyPermissions(
    'apps.expenses.self',
    'expenses.self',
    'expenses.read',
    'expenses.submit',
    'expenses.review',
    'expenses.approve',
    'expenses.admin',
  )
  async getBalances(@Query('onlyMine') onlyMine: string, @Req() req: AuthenticatedRequest) {
    const user = getAuthUser(req);
    return this.expensesService.getBalances(user, onlyMine === 'true' || onlyMine === '1');
  }

  @Get('recipients-directory')
  @RequireAnyPermissions(
    'apps.expenses.self',
    'expenses.self',
    'expenses.read',
    'expenses.submit',
    'expenses.review',
    'expenses.approve',
    'expenses.admin',
  )
  async getRecipientsDirectory() {
    return this.expensesService.getRecipientsDirectory();
  }

  @Get(':id')
  @RequireAnyPermissions(
    'apps.expenses.self',
    'expenses.self',
    'expenses.read',
    'expenses.submit',
    'expenses.review',
    'expenses.approve',
    'expenses.admin',
  )
  async getById(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthenticatedRequest) {
    const user = getAuthUser(req);
    return this.expensesService.getById(id, user);
  }

  @Post()
  @RequireAnyPermissions('apps.expenses.self', 'expenses.self', 'expenses.submit', 'expenses.admin')
  async create(@Body() dto: CreateExpenseDto, @Req() req: AuthenticatedRequest) {
    const user = getAuthUser(req);
    return this.expensesService.create(dto, user);
  }

  @Patch(':id')
  @RequireAnyPermissions('apps.expenses.self', 'expenses.self', 'expenses.submit', 'expenses.admin')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateExpenseDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const user = getAuthUser(req);
    return this.expensesService.update(id, dto, user);
  }

  @Delete(':id')
  @RequireAnyPermissions('apps.expenses.self', 'expenses.self', 'expenses.admin')
  async delete(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthenticatedRequest) {
    const user = getAuthUser(req);
    return this.expensesService.delete(id, user);
  }

  @Post(':id/review')
  @RequirePermissions('expenses.review')
  async review(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewExpenseDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const user = getAuthUser(req);
    return this.expensesService.review(id, dto, user);
  }

  @Post(':id/approve')
  @RequirePermissions('expenses.approve')
  async approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('reason') reason: string | undefined,
    @Req() req: AuthenticatedRequest,
  ) {
    const user = getAuthUser(req);
    return this.expensesService.review(
      id,
      { action: ReviewAction.APPROVED, reason },
      user,
    );
  }

  @Post('bulk-review')
  @RequirePermissions('expenses.review')
  async bulkReview(@Body() dto: BulkReviewDto, @Req() req: AuthenticatedRequest) {
    const user = getAuthUser(req);
    return this.expensesService.bulkReview(dto, user);
  }

  @Post('upload-receipt')
  @AllowApiKey()
  @RequireAnyPermissions('apps.expenses.self', 'expenses.self', 'expenses.submit', 'expenses.admin')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 15 * 1024 * 1024, files: 1 }, // 15 MB max per receipt
    }),
  )
  async uploadReceipt(@UploadedFile() file: UploadFile) {
    if (!file) {
      throw new BadRequestException('Receipt file is required.');
    }
    const res = await this.expensesService.saveReceiptFile(
      file.buffer,
      file.originalname,
      file.mimetype,
    );
    return {
      storageKey: res.storageKey,
      filename: res.filename,
      url: `/api/expenses/receipt-file/${res.filename}`,
    };
  }

  @Post('scan-receipt')
  @RequireAnyPermissions(
    'apps.expenses.self',
    'expenses.self',
    'expenses.submit',
    'expenses.admin',
    'apps.accounts.self',
    'company_accounts.read',
    'company_accounts.create',
    'company_accounts.manage',
    'company_accounts.admin',
  )
  @UseInterceptors(
    AnyFilesInterceptor({
      limits: { fileSize: 15 * 1024 * 1024, files: 5 }, // 15 MB per file, up to 5 files
    }),
  )
  async scanReceipt(
    @Req() req: AuthenticatedRequest,
    @UploadedFiles() rawFiles?: UploadFile[],
    @UploadedFile() singleFile?: UploadFile,
    @Body('filename') filename?: string,
    @Body('filenames') filenamesStr?: string,
    @Body('noScan') noScan?: string | boolean,
    @Body('existingData') existingDataStr?: string,
    @Body('replaceOldFilenames') replaceOldFilenamesStr?: string,
  ) {
    const user = getAuthUser(req);
    const uploadedList: UploadFile[] = Array.isArray(rawFiles) && rawFiles.length > 0
      ? rawFiles
      : singleFile ? [singleFile] : [];

    const savedFiles: Array<{ storageKey: string; filename: string; url: string }> = [];
    const imagesToScan: Array<{ buffer: Buffer; mimeType: string }> = [];

    for (const f of uploadedList) {
      if (!f || !f.buffer) continue;
      const saved = await this.expensesService.saveReceiptFile(
        f.buffer,
        f.originalname,
        f.mimetype,
      );
      savedFiles.push({
        storageKey: saved.storageKey,
        filename: saved.filename,
        url: `/api/expenses/receipt-file/${saved.filename}`,
      });

      let mimeType = f.mimetype;
      if (!mimeType || mimeType === 'application/octet-stream' || !mimeType.startsWith('image/')) {
        const ext = extname(f.originalname || '').toLowerCase();
        if (['.jpg', '.jpeg'].includes(ext)) mimeType = 'image/jpeg';
        else if (ext === '.png') mimeType = 'image/png';
        else if (ext === '.webp') mimeType = 'image/webp';
        else if (ext === '.heic') mimeType = 'image/heic';
        else if (ext === '.pdf') mimeType = 'application/pdf';
        else mimeType = 'image/jpeg';
      }

      if (mimeType.startsWith('image/') || mimeType === 'application/pdf') {
        imagesToScan.push({ buffer: f.buffer, mimeType });
      }
    }

    // Clean up replaced temporary heavy files from disk if compressed replacements were uploaded
    if (replaceOldFilenamesStr && savedFiles.length > 0) {
      try {
        const toDelete: string[] = typeof replaceOldFilenamesStr === 'string'
          ? (replaceOldFilenamesStr.startsWith('[') ? JSON.parse(replaceOldFilenamesStr) : replaceOldFilenamesStr.split(','))
          : replaceOldFilenamesStr;
        for (const oldFn of toDelete) {
          const cleanOld = typeof oldFn === 'string' ? oldFn.trim() : '';
          if (cleanOld) {
            try {
              const oldPath = this.expensesService.getReceiptFilePath(cleanOld);
              await unlink(oldPath);
            } catch {
              // ignore if file already removed or missing
            }
          }
        }
      } catch {
        // ignore
      }
    }

    const requestedFilenames: string[] = [];
    if (filenamesStr) {
      try {
        const parsed = typeof filenamesStr === 'string' ? JSON.parse(filenamesStr) : filenamesStr;
        if (Array.isArray(parsed)) {
          requestedFilenames.push(...parsed.filter((x): x is string => typeof x === 'string'));
        } else if (typeof parsed === 'string') {
          requestedFilenames.push(parsed);
        }
      } catch {
        requestedFilenames.push(...filenamesStr.split(',').map((s) => s.trim()).filter(Boolean));
      }
    } else if (filename) {
      requestedFilenames.push(filename);
    }

    if (savedFiles.length === 0 && requestedFilenames.length > 0) {
      for (const fn of requestedFilenames) {
        try {
          const filePath = this.expensesService.getReceiptFilePath(fn);
          const fileBuffer = await readFile(filePath);
          const ext = extname(fn).toLowerCase();
          const mimeType = ext === '.pdf' ? 'application/pdf' : ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
          savedFiles.push({
            storageKey: `expenses/${fn}`,
            filename: fn,
            url: `/api/expenses/receipt-file/${fn}`,
          });
          imagesToScan.push({ buffer: fileBuffer, mimeType });
        } catch {
          // ignore missing file
        }
      }
    }

    if (savedFiles.length === 0) {
      throw new BadRequestException('A file or filename is required.');
    }

    const shouldSkipScan = noScan === true || noScan === 'true' || noScan === '1';

    let existingData: Record<string, any> | null = null;
    if (existingDataStr) {
      try {
        existingData = typeof existingDataStr === 'string' ? JSON.parse(existingDataStr) : existingDataStr;
      } catch {
        // ignore
      }
    }

    let scanResult = null;
    let scanError: string | null = null;
    if (!shouldSkipScan && imagesToScan.length > 0) {
      try {
        scanResult = await this.expensesService.scanReceiptWithGemini(imagesToScan, existingData, user?.accountId);
      } catch (err: any) {
        scanError = err?.message || 'Failed to scan receipt';
        console.warn('Gemini receipt scan warning:', err?.message || err);
      }
    }

    return {
      success: true,
      file: savedFiles[0] || null,
      files: savedFiles,
      data: scanResult,
      error: scanError,
    };
  }

  @Get(['receipt-file/:filename', 'receipt-photo/:filename', 'receipt-photo/expenses/:filename'])
  @RequireAnyPermissions(
    'apps.expenses.self',
    'expenses.self',
    'expenses.read',
    'expenses.submit',
    'expenses.review',
    'expenses.approve',
    'expenses.admin',
    'apps.accounts.self',
    'company_accounts.read',
    'company_accounts.create',
    'company_accounts.manage',
    'company_accounts.admin',
  )
  getReceiptFile(
    @Param('filename') filename: string,
    @Res() res: Response,
  ): void {
    const cleanKey = basename(filename);
    const filePath = this.expensesService.getReceiptFilePath(cleanKey);
    res.sendFile(resolve(filePath));
  }
}
