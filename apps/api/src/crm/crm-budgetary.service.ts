import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { existsSync, promises as fsPromises } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import { PrismaService } from '../prisma/prisma.service.js';
import { CrmFilesService } from './crm-files.service.js';
import { LeadActivityType, Prisma } from '../generated/prisma/client.js';
import { CreateBudgetaryDto } from './dto/budgetary.dto.js';

export interface BudgetaryCalculationItem {
  type?: string;
  service: string;
  description?: string;
  height: number;
  width: number;
  area: number;
  pixelPitch?: string;
  days: number;
  rate: number;
  qtyUnit: string;
  durationUnit: string;
  rateUnit: string;
  amount: number;
}

export interface BudgetaryCalculation {
  id: string;
  date: string;
  serviceTo: string;
  category: string;
  items: BudgetaryCalculationItem[];
  height: number;
  width: number;
  area: number;
  days: number;
  baseRate: number;
  installationAmount: number;
  serviceDays: number;
  serviceRatePercent: number;
  dailyServiceRate: number;
  serviceChargesAmount: number;
  pixelPitch: string;
  runningHours: string;
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  transportation: number;
  taxableAmount: number;
  taxAmount: number;
  totalAmount: number;
  scopeOfWork?: string;
  termsAndConditions: string[];
}

function formatINR(val: number): string {
  return (
    'Rs. ' +
    val.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

function formatNumber(val: number): string {
  return val.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

@Injectable()
export class CrmBudgetaryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly filesService: CrmFilesService,
  ) { }

  /**
   * Generates next sequential Budgetary ID.
   * Format: RCXBG + 2-digit Year + 4-digit sequential integer starting from 0060 (e.g. RCXBG260060).
   */
  async getNextBudgetaryId(): Promise<string> {
    const yy = new Date().getFullYear().toString().slice(-2);
    const prefix = `RCXBG${yy}`;
    const pattern = new RegExp(`^RCXBG${yy}(\\d{4})`);

    // Minimum sequence number is 59 so the next one will be at least 60 (RCXBG260060)
    let maxSeq = 59;

    const files = await this.prisma.leadFile.findMany({
      where: {
        originalName: {
          startsWith: prefix,
        },
      },
      select: { originalName: true },
    });

    for (const f of files) {
      const match = f.originalName.match(pattern);
      if (match && match[1]) {
        const seq = parseInt(match[1], 10);
        if (!isNaN(seq) && seq > maxSeq) {
          maxSeq = seq;
        }
      }
    }

    const activities = await this.prisma.leadActivity.findMany({
      where: {
        note: {
          contains: prefix,
        },
      },
      select: { note: true },
    });

    for (const a of activities) {
      if (a.note) {
        const match = a.note.match(new RegExp(`RCXBG${yy}(\\d{4})`));
        if (match && match[1]) {
          const seq = parseInt(match[1], 10);
          if (!isNaN(seq) && seq > maxSeq) {
            maxSeq = seq;
          }
        }
      }
    }

    const nextSeq = maxSeq + 1;
    return `${prefix}${nextSeq.toString().padStart(4, '0')}`;
  }

  /**
   * Performs the exact formula calculations from Projects - Budget.csv
   */
  calculateBudgetary(dto: CreateBudgetaryDto, id: string): BudgetaryCalculation {
    const today = new Date();
    const defaultDate = `${today.getDate().toString().padStart(2, '0')}-${(today.getMonth() + 1).toString().padStart(2, '0')}-${today.getFullYear()}`;
    const date = dto.budgetaryDate || defaultDate;

    const discountPercent = dto.discountPercent !== undefined ? Number(dto.discountPercent) : 0;
    const transportation = dto.transportation !== undefined ? Number(dto.transportation) : 0;
    const pixelPitch = dto.pixelPitch || '6.5 x 6 inches';
    const runningHours = dto.runningHours || '7:00 PM to 5:00 AM';

    let items: BudgetaryCalculationItem[] = [];

    if (dto.items && Array.isArray(dto.items) && dto.items.length > 0) {
      items = dto.items.map((item) => {
        const isPixel =
          item.type === 'pixel' ||
          (item.height !== undefined &&
            item.width !== undefined &&
            Number(item.height) > 0 &&
            Number(item.width) > 0);
        const h = Number(item.height) || 0;
        const w = Number(item.width) || 0;
        const area = isPixel
          ? h * w
          : Number(item.qty) || Number(item.amount) || h * w || 0;
        const days = Math.max(1, Number(item.days) || 1);
        const rate = Number(item.rate) || 0;
        const qtyUnit = item.qtyUnit || 'sq. ft.';
        const durationUnit = item.durationUnit || (days === 1 ? 'day' : 'days');
        const rateUnit = item.rateUnit || (days === 1 ? 'per sq. ft.' : 'per sq. ft. per day');
        const amount =
          item.amount !== undefined && item.amount > 0
            ? Number(item.amount)
            : (area > 0 ? area : 1) * days * rate;

        const finalDesc = isPixel
          ? `(Height: ${h} Feet × Width: ${w} Feet, Pixel Pitch: ${item.pixelPitch || pixelPitch})`
          : item.description?.trim() || undefined;

        return {
          type: isPixel ? 'pixel' : 'simple',
          service: item.service,
          description: finalDesc,
          height: h,
          width: w,
          area,
          pixelPitch: isPixel ? (item.pixelPitch || pixelPitch) : undefined,
          days,
          rate,
          qtyUnit,
          durationUnit,
          rateUnit,
          amount,
        };
      });
    } else {
      // Legacy fallback
      const height = Number(dto.height) || 0;
      const width = Number(dto.width) || 0;
      const area = height * width;
      const days = Math.max(1, Number(dto.days) || 1);
      const baseRate = dto.baseRate !== undefined ? Number(dto.baseRate) : 20;
      const serviceRatePercent =
        dto.serviceRatePercent !== undefined ? Number(dto.serviceRatePercent) : 10;
      const installationAmount = area * baseRate;
      const serviceDays = Math.max(0, days - 1);
      const dailyServiceRate = baseRate * (serviceRatePercent / 100);
      const serviceChargesAmount = area * dailyServiceRate * serviceDays;

      items = [
        {
          type: 'pixel',
          service: 'Pixel LED Installation with One Day Service',
          description: `(Height: ${height} Feet × Width: ${width} Feet, Pixel Pitch: ${pixelPitch})`,
          height,
          width,
          area,
          pixelPitch,
          days: 1,
          rate: baseRate,
          qtyUnit: 'sq. ft.',
          durationUnit: 'day',
          rateUnit: 'per sq. ft.',
          amount: installationAmount,
        },
        {
          type: 'simple',
          service: 'Rent, Program Update, Service and Maintenance',
          description: `(Daily Running Duration: ${runningHours})`,
          height,
          width,
          area,
          pixelPitch,
          days: serviceDays,
          rate: dailyServiceRate,
          qtyUnit: 'sq. ft.',
          durationUnit: serviceDays === 1 ? 'day' : 'days',
          rateUnit: 'per sq. ft. per day',
          amount: serviceChargesAmount,
        },
      ];
    }

    const subtotal = items.reduce((acc, it) => acc + it.amount, 0);
    const discountAmount = subtotal * (discountPercent / 100);
    const taxableAmount = subtotal - discountAmount + transportation;
    const taxAmount = taxableAmount * 0.18;
    const totalAmount = taxableAmount + taxAmount;

    // Aggregate values for compatibility
    const firstItem = items[0] || { height: 0, width: 0, area: 0, rate: 20, days: 1, amount: 0 };
    const secondItem = items[1] || { days: 0, rate: 2, amount: 0 };
    const height = firstItem.height;
    const width = firstItem.width;
    const area = firstItem.area;
    const days = Math.max(1, ...items.map((i) => i.days));
    const baseRate = firstItem.rate;
    const installationAmount = firstItem.amount;
    const serviceDays = secondItem.days;
    const dailyServiceRate = secondItem.rate;
    const serviceChargesAmount = secondItem.amount;
    const serviceRatePercent = baseRate > 0 ? (dailyServiceRate / baseRate) * 100 : 10;

    const defaultScope = [
      '1. One-Time Pixel LED Installation & Setup',
      '• Installation, Wiring, Programming & Testing Included',
      '',
      '2. Rent, Program Update, Service and Maintenance',
      '• Daily Monitoring & Technical Maintenance',
    ].join('\n');

    const defaultTerms = [
      '1. This is only an estimate for the project. Final Quotation will be issued afterwards.',
      '2. If you wish to extend the service, as per rate will be charged per day.',
      '3. RCX Light is not responsible for delays or issues caused by extreme weather or external conditions.',
      '4. All materials remain the property of RCX Light; any damage, theft, or loss will be chargeable.',
      '5. This budgetary is valid for 1 week only.',
    ];

    return {
      id,
      date,
      serviceTo: dto.serviceTo,
      category: dto.category,
      items,
      height,
      width,
      area,
      days,
      baseRate,
      installationAmount,
      serviceDays,
      serviceRatePercent,
      dailyServiceRate,
      serviceChargesAmount,
      pixelPitch,
      runningHours,
      subtotal,
      discountPercent,
      discountAmount,
      transportation,
      taxableAmount,
      taxAmount,
      totalAmount,
      scopeOfWork: dto.scopeOfWork || defaultScope,
      termsAndConditions:
        dto.termsAndConditions && dto.termsAndConditions.length > 0
          ? dto.termsAndConditions
          : defaultTerms,
    };
  }

  private logoBufferCache: Buffer | null = null;

  async getLogoBuffer(): Promise<Buffer | null> {
    if (this.logoBufferCache) {
      return this.logoBufferCache;
    }

    const candidatePaths = [
      resolve(process.cwd(), '../web/public/rcx_logo.png'),
      resolve(process.cwd(), 'apps/web/public/rcx_logo.png'),
      resolve('/app/apps/web/public/rcx_logo.png'),
      fileURLToPath(new URL('../../../web/public/rcx_logo.png', import.meta.url)),
      fileURLToPath(new URL('../../../../web/public/rcx_logo.png', import.meta.url)),
      fileURLToPath(new URL('../../../apps/web/public/rcx_logo.png', import.meta.url)),
      resolve(process.cwd(), '../../apps/web/public/rcx_logo.png'),
    ];

    for (const p of candidatePaths) {
      if (existsSync(p)) {
        try {
          const buf = await fsPromises.readFile(p);
          if (buf && buf.length > 0) {
            this.logoBufferCache = buf;
            return buf;
          }
        } catch {
          // continue
        }
      }
    }

    // Network fallback for containerized environments
    const origins = [
      'http://rcxos-web:3000',
      'http://127.0.0.1:3000',
      process.env.CORS_ORIGIN,
      process.env.AUTH_ALLOWED_ORIGINS?.split(',')[0],
      'https://ops.rcxlight.com',
      'https://cps.rcxlight.com',
    ].filter(Boolean) as string[];

    for (const origin of origins) {
      const cleanOrigin = origin.trim().replace(/\/+$/, '');
      const url = `${cleanOrigin}/rcx_logo.png`;
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
        if (res.ok) {
          const arrayBuf = await res.arrayBuffer();
          const buf = Buffer.from(arrayBuf);
          if (buf && buf.length > 0) {
            this.logoBufferCache = buf;
            return buf;
          }
        }
      } catch {
        // try next candidate
      }
    }

    return null;
  }

  /**
   * Generates the PDF document buffer replicating BudgetTemplate - Template.pdf
   */
  async generatePdfBuffer(calc: BudgetaryCalculation): Promise<Buffer> {
    const logoBuf = await this.getLogoBuffer();

    return new Promise((resolvePromise, rejectPromise) => {
      try {
        const doc = new PDFDocument({
          size: 'A4',
          margins: {
            top: 32,
            bottom: 12,
            left: 36,
            right: 36,
          },
          info: {
            Title: `Budgetary ${calc.id} - ${calc.serviceTo.replace(/\s+/g, ' ')}`,
            Author: 'RCX Light Private Limited',
            Subject: `Illumination Budget for ${calc.category}`,
          },
        });

        const buffers: Buffer[] = [];
        doc.on('data', (chunk) => buffers.push(chunk));
        doc.on('end', () => resolvePromise(Buffer.concat(buffers)));
        doc.on('error', (err) => rejectPromise(err));

        const pageWidth = 595.28;
        const pageHeight = 841.89;
        const leftMargin = 36;
        const rightMargin = 36;
        const contentWidth = pageWidth - leftMargin - rightMargin; // 523.28

        // 1. HEADER: RCX Light Logo & Branding
        let currentY = 32;

        if (logoBuf) {
          const logoWidth = 56;
          const logoX = (pageWidth - logoWidth) / 2;
          doc.image(logoBuf, logoX, currentY, { width: logoWidth });
          currentY += 60;
        }

        doc
          .font('Helvetica-Bold')
          .fontSize(12)
          .fillColor('#0f172a')
          .text('RCX LIGHT', leftMargin, currentY, {
            width: contentWidth,
            align: 'center',
            characterSpacing: 1.2,
          });

        currentY += 20;

        // 2. Budgetary ID and Date (Clean, guaranteed single-line without wrapping)
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a');
        const idLabelW = doc.widthOfString('Budgetary ID: ');
        doc.text('Budgetary ID: ', leftMargin, currentY, { lineBreak: false });
        doc.font('Helvetica').fontSize(9).fillColor('#334155');
        doc.text(calc.id, leftMargin + idLabelW, currentY, { lineBreak: false });

        doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a');
        const dateLabel = 'Budgetary Date: ';
        const dateLabelW = doc.widthOfString(dateLabel);
        doc.font('Helvetica').fontSize(9);
        const dateValW = doc.widthOfString(calc.date);
        const totalDateW = dateLabelW + dateValW;
        const dateStartX = leftMargin + contentWidth - totalDateW - 2;

        doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a').text(dateLabel, dateStartX, currentY, { lineBreak: false });
        doc.font('Helvetica').fontSize(9).fillColor('#334155').text(calc.date, dateStartX + dateLabelW, currentY, { lineBreak: false });

        currentY += 18;

        // 3. Document Title "Budgetary" (reduced text size as requested)
        doc
          .font('Helvetica-Bold')
          .fontSize(12.5)
          .fillColor('#0f172a')
          .text('Budgetary', leftMargin, currentY, {
            width: contentWidth,
            align: 'center',
            characterSpacing: 0.3,
          });

        currentY += 16;

        // 4. "To:" and "Subject:"
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a');
        const toLabelW = doc.widthOfString('To: ');
        doc.text('To: ', leftMargin, currentY, { lineBreak: false });

        doc.font('Helvetica').fontSize(9).fillColor('#334155');
        const toLines = (calc.serviceTo || '')
          .split('\n')
          .map((l: string) => l.trim())
          .filter(Boolean);

        if (toLines.length === 0) {
          doc.text('—', leftMargin + toLabelW, currentY, { lineBreak: false });
          currentY += 14;
        } else {
          toLines.forEach((line: string, idx: number) => {
            doc.text(line, leftMargin + toLabelW, currentY + idx * 12, { lineBreak: false });
          });
          currentY += toLines.length * 12 + 3;
        }

        doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a');
        const subjText = `Illumination Budget for ${calc.category}`;
        const subjLabelW = doc.widthOfString('Subject: ');
        doc.text('Subject: ', leftMargin, currentY, { lineBreak: false });
        doc.font('Helvetica').fontSize(9).fillColor('#334155');
        doc.text(subjText, leftMargin + subjLabelW, currentY, { lineBreak: false });

        currentY += 16;

        // 5. TABLE OF ITEMS
        const colDescW = 218;
        const colQtyW = 65;
        const colDurW = 50;
        const colRateW = 85;
        const colAmtW = contentWidth - (colDescW + colQtyW + colDurW + colRateW); // 105.28

        const col1X = leftMargin;
        const col2X = col1X + colDescW;
        const col3X = col2X + colQtyW;
        const col4X = col3X + colDurW;
        const col5X = col4X + colRateW;

        const headerHeight = 22;
        const textPaddingX = 6;
        const descTextW = colDescW - textPaddingX * 2; // 206 pt

        // Compute row heights and text metrics to guarantee zero overlapping
        const rowHeights: number[] = [];
        const rowMetrics: Array<{
          serviceH: number;
          descH: number;
          contentH: number;
          rowH: number;
        }> = [];

        for (const item of calc.items) {
          const hasDesc = Boolean(item.description && item.description.trim());
          doc.font('Helvetica-Bold').fontSize(8.5);
          const serviceH = doc.heightOfString(item.service, { width: descTextW });
          let descH = 0;
          if (hasDesc) {
            doc.font('Helvetica').fontSize(7.5);
            descH = doc.heightOfString(item.description!, { width: descTextW });
          }
          const contentH = hasDesc ? serviceH + descH + 2 : serviceH;
          const rowH = Math.max(34, contentH + 12);
          rowHeights.push(rowH);
          rowMetrics.push({ serviceH, descH, contentH, rowH });
        }

        const totalTableH = headerHeight + rowHeights.reduce((sum, h) => sum + h, 0);

        // Rounded table border & header fill
        doc.save();
        doc.roundedRect(leftMargin, currentY, contentWidth, totalTableH, 6).clip();
        doc.rect(leftMargin, currentY, contentWidth, headerHeight).fill('#64748b');
        doc.restore();

        // Draw outer rounded border
        doc
          .roundedRect(leftMargin, currentY, contentWidth, totalTableH, 6)
          .strokeColor('#cbd5e1')
          .lineWidth(0.5)
          .stroke();

        // Header Text
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#ffffff');
        doc.text('Description', col1X + 8, currentY + 6.5, { width: colDescW - 14 });
        doc.text('Qty', col2X, currentY + 6.5, { width: colQtyW, align: 'center' });
        doc.text('Duration', col3X, currentY + 6.5, { width: colDurW, align: 'center' });
        doc.text('Rate', col4X, currentY + 6.5, { width: colRateW, align: 'center' });
        doc.text('Amount', col5X, currentY + 6.5, { width: colAmtW - 8, align: 'right' });

        // Header dividers
        doc
          .moveTo(leftMargin, currentY + headerHeight)
          .lineTo(leftMargin + contentWidth, currentY + headerHeight)
          .strokeColor('#cbd5e1')
          .lineWidth(0.5)
          .stroke();
        doc.moveTo(col2X, currentY).lineTo(col2X, currentY + headerHeight).strokeColor('#788899').lineWidth(0.5).stroke();
        doc.moveTo(col3X, currentY).lineTo(col3X, currentY + headerHeight).strokeColor('#788899').lineWidth(0.5).stroke();
        doc.moveTo(col4X, currentY).lineTo(col4X, currentY + headerHeight).strokeColor('#788899').lineWidth(0.5).stroke();
        doc.moveTo(col5X, currentY).lineTo(col5X, currentY + headerHeight).strokeColor('#788899').lineWidth(0.5).stroke();

        currentY += headerHeight;

        for (let i = 0; i < calc.items.length; i++) {
          const item = calc.items[i];
          const hasDesc = Boolean(item.description && item.description.trim());
          const { serviceH, contentH, rowH } = rowMetrics[i];
          const rowHeight = rowH;

          // Vertical column dividers
          doc.moveTo(col2X, currentY).lineTo(col2X, currentY + rowHeight).strokeColor('#cbd5e1').lineWidth(0.5).stroke();
          doc.moveTo(col3X, currentY).lineTo(col3X, currentY + rowHeight).strokeColor('#cbd5e1').lineWidth(0.5).stroke();
          doc.moveTo(col4X, currentY).lineTo(col4X, currentY + rowHeight).strokeColor('#cbd5e1').lineWidth(0.5).stroke();
          doc.moveTo(col5X, currentY).lineTo(col5X, currentY + rowHeight).strokeColor('#cbd5e1').lineWidth(0.5).stroke();

          // Horizontal row divider (except after last row)
          if (i < calc.items.length - 1) {
            doc
              .moveTo(leftMargin, currentY + rowHeight)
              .lineTo(leftMargin + contentWidth, currentY + rowHeight)
              .strokeColor('#cbd5e1')
              .lineWidth(0.5)
              .stroke();
          }

          // Description & Sub-description (vertically centered, NEVER overlapping)
          const descY = currentY + (rowHeight - contentH) / 2;
          doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0f172a');
          doc.text(item.service, col1X + textPaddingX, descY, { width: descTextW });
          if (hasDesc) {
            doc.font('Helvetica').fontSize(7.5).fillColor('#64748b');
            doc.text(item.description!, col1X + textPaddingX, descY + serviceH + 2, {
              width: descTextW,
            });
          }

          // Qty (vertically centered)
          const qtyY = currentY + (rowHeight - 19) / 2;
          doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0f172a');
          doc.text(formatNumber(item.area), col2X, qtyY, { width: colQtyW, align: 'center', lineBreak: false });
          doc.font('Helvetica').fontSize(7.5).fillColor('#64748b');
          doc.text(item.qtyUnit || 'sq. ft.', col2X, qtyY + 10.5, {
            width: colQtyW,
            align: 'center',
            lineBreak: false,
          });

          // Duration (vertically centered)
          const durY = currentY + (rowHeight - 19) / 2;
          doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0f172a');
          doc.text(item.days.toString(), col3X, durY, { width: colDurW, align: 'center', lineBreak: false });
          doc.font('Helvetica').fontSize(7.5).fillColor('#64748b');
          doc.text(
            item.durationUnit || (item.days === 1 ? 'day' : 'days'),
            col3X,
            durY + 10.5,
            { width: colDurW, align: 'center', lineBreak: false },
          );

          // Rate (vertically centered)
          const rateY = currentY + (rowHeight - 19) / 2;
          doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0f172a');
          doc.text(formatINR(item.rate), col4X, rateY, { width: colRateW, align: 'center', lineBreak: false });
          doc.font('Helvetica').fontSize(7.5).fillColor('#64748b');
          doc.text(item.rateUnit || 'per sq. ft.', col4X, rateY + 10.5, {
            width: colRateW,
            align: 'center',
            lineBreak: false,
          });

          // Amount (Single line, bold, right-aligned, NO wrapping)
          const amtY = currentY + (rowHeight - 9.5) / 2;
          doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0f172a');
          doc.text(formatINR(item.amount), col5X, amtY, {
            width: colAmtW - 8,
            align: 'right',
            lineBreak: false,
          });

          currentY += rowHeight;
        }

        currentY += 15;

        // 6. SCOPE OF WORK & TOTALS SECTION
        const scopeW = colDescW + colQtyW - 40; // ~240
        const totalsW = contentWidth - scopeW; // ~283.28
        const totalsX = leftMargin + scopeW;

        const compactRowH = 20; // 5 compact rows of equal height
        const totalRowH = 27; // Total Amount row with slightly more height
        const totalBoxH = 5 * compactRowH + totalRowH; // 127 pt
        const totalsHeaderHeight = 20;

        // Clip rounded box for unified card styling
        doc.save();
        doc.roundedRect(leftMargin, currentY, contentWidth, totalBoxH, 6).clip();
        doc.rect(leftMargin, currentY, scopeW, totalsHeaderHeight).fill('#64748b');
        doc.rect(totalsX, currentY + 5 * compactRowH, totalsW, totalRowH).fill('#f1f5f9');
        doc.restore();

        // Outer rounded outline
        doc
          .roundedRect(leftMargin, currentY, contentWidth, totalBoxH, 6)
          .strokeColor('#cbd5e1')
          .lineWidth(0.5)
          .stroke();

        // Vertical divider between Scope of Work and Totals
        doc
          .moveTo(totalsX, currentY)
          .lineTo(totalsX, currentY + totalBoxH)
          .strokeColor('#cbd5e1')
          .lineWidth(0.5)
          .stroke();

        // Scope Box Header Text
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#ffffff');
        doc.text('Scope of Work', leftMargin + 8, currentY + 5.5);

        // Divider below Scope of Work header
        doc
          .moveTo(leftMargin, currentY + totalsHeaderHeight)
          .lineTo(leftMargin + scopeW, currentY + totalsHeaderHeight)
          .strokeColor('#cbd5e1')
          .lineWidth(0.5)
          .stroke();

        // Scope of Work Content
        let sY = currentY + totalsHeaderHeight + 7;
        const scopeLines = (calc.scopeOfWork || '').split('\n');
        for (const rawLine of scopeLines) {
          const line = rawLine.trimEnd();
          if (!line) {
            sY += 3;
            continue;
          }
          if (/^\d+\./.test(line)) {
            doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0f172a');
            doc.text(line, leftMargin + 8, sY, { width: scopeW - 16 });
            sY += 12;
          } else if (line.startsWith('•') || line.startsWith('-')) {
            doc.font('Helvetica').fontSize(8).fillColor('#334155');
            doc.text(line, leftMargin + 14, sY, { width: scopeW - 22 });
            sY += 10.5;
          } else {
            doc.font('Helvetica').fontSize(8).fillColor('#334155');
            doc.text(line, leftMargin + 18, sY, { width: scopeW - 26 });
            sY += 10.5;
          }
        }

        // Totals Rows (Right Column) - Clean horizontal rows without vertical divider cutting Subtotal
        let tY = currentY;

        const drawCompactRow = (label: string, val: string) => {
          doc
            .moveTo(totalsX, tY + compactRowH)
            .lineTo(totalsX + totalsW, tY + compactRowH)
            .strokeColor('#cbd5e1')
            .lineWidth(0.5)
            .stroke();

          const textY = tY + (compactRowH - 8.5) / 2;
          doc.font('Helvetica').fontSize(8.5).fillColor('#475569');
          doc.text(label, totalsX + 8, textY, { lineBreak: false });
          doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0f172a');
          doc.text(val, totalsX + 8, textY, {
            width: totalsW - 16,
            align: 'right',
            lineBreak: false,
          });

          tY += compactRowH;
        };

        // 5 Equal compact rows
        drawCompactRow('Subtotal', formatINR(calc.subtotal));
        drawCompactRow(
          `Discount(${calc.discountPercent}%)`,
          calc.discountAmount > 0 ? `-${formatINR(calc.discountAmount)}` : formatINR(0),
        );
        drawCompactRow('Transportation', formatINR(calc.transportation));
        drawCompactRow('Taxable Amount', formatINR(calc.taxableAmount));
        drawCompactRow('IGST(18%)', formatINR(calc.taxAmount));

        // Total Amount (INR) with slightly more height and subtle light gray background
        const totalTextY = tY + (totalRowH - 9.5) / 2;
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a');
        doc.text('Total Amount (INR)', totalsX + 8, totalTextY, { lineBreak: false });
        doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#0f172a');
        doc.text(formatINR(calc.totalAmount), totalsX + 8, totalTextY, {
          width: totalsW - 16,
          align: 'right',
          lineBreak: false,
        });
        tY += totalRowH;

        currentY = Math.max(currentY + totalBoxH, tY) + 16;

        // 7. TERMS AND CONDITIONS
        doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#111827');
        doc.text('Terms and Conditions:', leftMargin, currentY);
        currentY += 14;

        doc.font('Helvetica').fontSize(8).fillColor('#374151');
        for (const term of calc.termsAndConditions || []) {
          doc.text(term, leftMargin, currentY, { width: contentWidth });
          currentY += 12;
        }

        // 8. LEGAL FOOTER AT BOTTOM
        const footerY = pageHeight - 44;
        doc
          .moveTo(leftMargin, footerY)
          .lineTo(pageWidth - rightMargin, footerY)
          .strokeColor('#c5cbd1')
          .stroke();

        doc
          .font('Helvetica')
          .fontSize(6.5)
          .fillColor('#64748b')
          .text(
            'Company:  RCX Light Private Limited,  Address: Mauna Muhalla,  Chapra, Bihar, 841301, India,  GSTIN: 10AALCR0047E1ZY,   PAN: AALCR0047E,\n' +
            'CIN: U52190BR2021PTC052042,      Website:  rcxlight.com,      E-mail :   contact@rcxlight.com,     Contact:    +91 8292 3717 84,  +91 8877 5542 66',
            leftMargin,
            footerY + 5,
            {
              width: contentWidth,
              align: 'center',
              lineGap: 1.5,
            },
          );

        doc.end();
      } catch (err) {
        rejectPromise(err);
      }
    });
  }

  /**
   * Main entrypoint: generates budgetary calculation, creates PDF, uploads or replaces Lead File, saves LeadBudgetary record, logs activity
   */
  async createAndAttachBudgetary(
    leadId: string,
    dto: CreateBudgetaryDto,
    actorAccountId: string,
  ) {
    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      select: { id: true, name: true, deletedAt: true },
    });

    if (!lead || lead.deletedAt !== null) {
      throw new NotFoundException('Active lead not found.');
    }

    const isReplace = dto.mode === 'replace' && Boolean(dto.budgetaryId);
    const budgetaryId = isReplace ? dto.budgetaryId! : await this.getNextBudgetaryId();

    // 2. Perform exact calculations
    const calc = this.calculateBudgetary(dto, budgetaryId);

    // 3. Generate PDF Buffer
    const pdfBuffer = await this.generatePdfBuffer(calc);

    // 4. File details
    const sanitizedTo = dto.serviceTo.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 30);
    const filename = `${budgetaryId}_${sanitizedTo}.pdf`;

    const fileUpload = {
      fieldname: 'file',
      encoding: '7bit',
      buffer: pdfBuffer,
      size: pdfBuffer.length,
      originalname: filename,
      mimetype: 'application/pdf',
    };

    let leadFile: any = null;
    let targetFileId = dto.targetFileId;

    // Standard formData payload to preserve the exact UI form fields
    const formData = {
      serviceTo: dto.serviceTo,
      category: dto.category,
      budgetaryDate: calc.date,
      discountPercent: dto.discountPercent ?? 0,
      transportation: dto.transportation ?? 0,
      runningHours: dto.runningHours || '7:00 PM to 5:00 AM',
      scopeOfWork: calc.scopeOfWork,
      termsAndConditions: calc.termsAndConditions,
      items:
        dto.items && dto.items.length > 0
          ? dto.items
          : calc.items.map((it) => ({
            type: it.type || (it.service.toLowerCase().includes('pixel') ? 'pixel' : 'simple'),
            service: it.service,
            description: it.description || '',
            qty: it.area || (it.height * it.width),
            height: it.height,
            width: it.width,
            pixelPitch: it.pixelPitch || '6.5 x 6 inches',
            days: it.days,
            rate: it.rate,
            qtyUnit: it.qtyUnit,
            durationUnit: it.durationUnit,
            rateUnit: it.rateUnit,
            amount: it.amount,
          })),
    };

    if (isReplace) {
      // Find existing active record for this budgetary ID
      const existing = await this.prisma.leadBudgetary.findFirst({
        where: { leadId, budgetaryId, status: 'ACTIVE' },
        orderBy: { version: 'desc' },
      });

      if (!targetFileId && existing?.fileId) {
        targetFileId = existing.fileId;
      }

      if (!targetFileId) {
        const found = await this.prisma.leadFile.findFirst({
          where: { leadId, originalName: { startsWith: budgetaryId }, deletedAt: null },
        });
        if (found) targetFileId = found.id;
      }

      if (targetFileId) {
        try {
          leadFile = await this.filesService.replaceFile(
            leadId,
            targetFileId,
            fileUpload,
            actorAccountId,
          );
        } catch {
          leadFile = await this.filesService.uploadFile(
            leadId,
            fileUpload,
            'QUOTATION',
            actorAccountId,
          );
        }
      } else {
        leadFile = await this.filesService.uploadFile(
          leadId,
          fileUpload,
          'QUOTATION',
          actorAccountId,
        );
      }

      const nextVersion = (existing?.version || 1) + 1;

      // Mark previous active version as SUPERSEDED (history preserved, never deleted)
      if (existing) {
        await this.prisma.leadBudgetary.update({
          where: { id: existing.id },
          data: { status: 'SUPERSEDED' },
        });
      }

      // Create new version record
      const budgetaryRecord = await this.prisma.leadBudgetary.create({
        data: {
          leadId,
          budgetaryId,
          serviceTo: dto.serviceTo,
          category: dto.category,
          budgetaryDate: calc.date,
          fileId: leadFile?.id || null,
          version: nextVersion,
          status: 'ACTIVE',
          formData: formData as unknown as Prisma.InputJsonValue,
          calculation: JSON.parse(JSON.stringify(calc)),
          totalAmount: new Prisma.Decimal(calc.totalAmount),
          createdByAccountId: actorAccountId,
        },
      });

      // Activity log
      await this.prisma.leadActivity.create({
        data: {
          leadId,
          type: LeadActivityType.FILE_UPLOADED,
          note: `Updated Budgetary ${budgetaryId} (v${nextVersion}) for ${dto.serviceTo.replace(/\s+/g, ' ')} (${formatINR(calc.totalAmount)})`,
          metadata: {
            budgetaryId,
            budgetaryRecordId: budgetaryRecord.id,
            version: nextVersion,
            calculation: JSON.parse(JSON.stringify(calc)),
            fileId: leadFile?.id,
            isReplace: true,
          } as Prisma.InputJsonObject,
          createdByAccountId: actorAccountId,
        },
      });

      return {
        success: true,
        budgetaryId,
        budgetaryRecord: {
          ...budgetaryRecord,
          totalAmount: Number(budgetaryRecord.totalAmount),
        },
        file: leadFile,
        calculation: calc,
        pdfBase64: pdfBuffer.toString('base64'),
      };
    } else {
      // NEW BUDGETARY
      leadFile = await this.filesService.uploadFile(
        leadId,
        fileUpload,
        'QUOTATION',
        actorAccountId,
      );

      const budgetaryRecord = await this.prisma.leadBudgetary.create({
        data: {
          leadId,
          budgetaryId,
          serviceTo: dto.serviceTo,
          category: dto.category,
          budgetaryDate: calc.date,
          fileId: leadFile.id,
          version: 1,
          status: 'ACTIVE',
          formData: formData as unknown as Prisma.InputJsonValue,
          calculation: JSON.parse(JSON.stringify(calc)),
          totalAmount: new Prisma.Decimal(calc.totalAmount),
          createdByAccountId: actorAccountId,
        },
      });

      await this.prisma.leadActivity.create({
        data: {
          leadId,
          type: LeadActivityType.FILE_UPLOADED,
          note: `Generated Budgetary ${budgetaryId} for ${dto.serviceTo.replace(/\s+/g, ' ')} (${formatINR(calc.totalAmount)})`,
          metadata: {
            budgetaryId,
            budgetaryRecordId: budgetaryRecord.id,
            calculation: JSON.parse(JSON.stringify(calc)),
            fileId: leadFile.id,
          } as Prisma.InputJsonObject,
          createdByAccountId: actorAccountId,
        },
      });

      return {
        success: true,
        budgetaryId,
        budgetaryRecord: {
          ...budgetaryRecord,
          totalAmount: Number(budgetaryRecord.totalAmount),
        },
        file: leadFile,
        calculation: calc,
        pdfBase64: pdfBuffer.toString('base64'),
      };
    }
  }

  /**
   * Lists all budgetary records for a lead
   */
  async listBudgetaries(leadId: string) {
    const records = await this.prisma.leadBudgetary.findMany({
      where: { leadId },
      include: {
        file: {
          select: {
            id: true,
            originalName: true,
            sizeBytes: true,
            createdAt: true,
            deletedAt: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            loginCode: true,
            displayName: true,
          },
        },
      },
      orderBy: [{ budgetaryId: 'desc' }, { version: 'desc' }],
    });

    return records.map((r) => ({
      ...r,
      totalAmount: Number(r.totalAmount),
      file: r.file
        ? {
          ...r.file,
          sizeBytes: Number(r.file.sizeBytes),
        }
        : null,
    }));
  }

  /**
   * Fetches the latest active budgetary record (for pre-filling new budgetary)
   */
  async getLastBudgetary(leadId: string) {
    // 1. Try to find the most recent active budgetary for this lead
    let record = await this.prisma.leadBudgetary.findFirst({
      where: { leadId, status: 'ACTIVE' },
      include: {
        file: {
          select: {
            id: true,
            originalName: true,
            sizeBytes: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // 2. If no record for this lead, get the latest active budgetary system-wide as template
    if (!record) {
      record = await this.prisma.leadBudgetary.findFirst({
        where: { status: 'ACTIVE' },
        include: {
          file: {
            select: {
              id: true,
              originalName: true,
              sizeBytes: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
    }

    if (!record) return null;

    return {
      ...record,
      totalAmount: Number(record.totalAmount),
      file: record.file
        ? {
          ...record.file,
          sizeBytes: Number(record.file.sizeBytes),
        }
        : null,
    };
  }
}
