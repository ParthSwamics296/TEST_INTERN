import { Injectable, Logger } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';

export interface EmployeeIdCardData {
  employeeNumber: number;
  name: string;
  role?: string | null;
  personalNumber?: string | null;
  dateOfBirth?: Date | string | null;
  bloodGroup?: string | null;
  joiningDate?: Date | string | null;
  photoAbsolutePath?: string | null;
}

function formatCode(employeeNumber: number): string {
  return `RCX${String(employeeNumber).padStart(5, '0')}`;
}

function formatCardDate(dateInput?: Date | string | null): string {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '—';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day} - ${month} - ${year}`;
}

function formatExpiryDate(joinDateInput?: Date | string | null): string {
  if (!joinDateInput) {
    const currentYear = new Date().getFullYear();
    return `15 - 05 - ${currentYear + 10}`;
  }
  const d = new Date(joinDateInput);
  if (isNaN(d.getTime())) {
    const currentYear = new Date().getFullYear();
    return `15 - 05 - ${currentYear + 10}`;
  }
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear() + 10;
  return `${day} - ${month} - ${year}`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'RX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

@Injectable()
export class EmployeeIdCardService {
  private readonly logger = new Logger(EmployeeIdCardService.name);
  private readonly assetBufferCache = new Map<string, Buffer>();

  public getAssetsDir(): string {
    const currentFileDir = fileURLToPath(new URL('.', import.meta.url));
    const candidates = [
      process.env.ID_CARD_ASSETS_DIR,
      resolve(process.cwd(), '../web/public/id-card'),
      resolve(process.cwd(), 'apps/web/public/id-card'),
      resolve(process.cwd(), 'web/public/id-card'),
      '/app/apps/web/public/id-card',
      '/app/web/public/id-card',
      resolve(currentFileDir, '../../../../apps/web/public/id-card'),
      resolve(currentFileDir, '../../../../web/public/id-card'),
      resolve(currentFileDir, '../../../web/public/id-card'),
    ].filter(Boolean) as string[];

    for (const candidate of candidates) {
      if (existsSync(candidate)) {
        return candidate;
      }
    }

    this.logger.warn(
      `Could not find id-card assets in candidates: ${candidates.join(', ')}`,
    );
    return candidates[0] || resolve(process.cwd(), '../web/public/id-card');
  }

  async getAssetBuffer(filename: string): Promise<Buffer | null> {
    if (this.assetBufferCache.has(filename)) {
      return this.assetBufferCache.get(filename)!;
    }

    const assetsDir = this.getAssetsDir();
    const diskPath = resolve(assetsDir, filename);

    if (existsSync(diskPath)) {
      try {
        const buf = await readFile(diskPath);
        this.assetBufferCache.set(filename, buf);
        return buf;
      } catch (err) {
        this.logger.warn(`Failed reading asset from disk: ${diskPath} (${err})`);
      }
    }

    // Network fallback for containerized environments
    const origins = [
      'http://rcxos-web:3000',
      'http://127.0.0.1:3000',
      process.env.CORS_ORIGIN,
      process.env.AUTH_ALLOWED_ORIGINS?.split(',')[0],
      'https://cps.rcxlight.com',
      'https://ops.rcxlight.com',
    ].filter(Boolean) as string[];

    for (const origin of origins) {
      const cleanOrigin = origin.trim().replace(/\/+$/, '');
      const url = `${cleanOrigin}/id-card/${filename}`;
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
        if (res.ok) {
          const arrayBuf = await res.arrayBuffer();
          const buf = Buffer.from(arrayBuf);
          this.assetBufferCache.set(filename, buf);
          this.logger.log(`Asset ${filename} fetched successfully from ${url}`);
          return buf;
        }
      } catch {
        // try next candidate
      }
    }

    this.logger.warn(`Could not locate asset ${filename} on disk or via network fallback.`);
    return null;
  }

  async generatePdf(data: EmployeeIdCardData): Promise<Buffer> {
    const [bgBuf, logoBuf, sigBuf, stampBuf] = await Promise.all([
      this.getAssetBuffer('background.jpg'),
      this.getAssetBuffer('logo_emblem.png'),
      this.getAssetBuffer('ceo_signature.png'),
      this.getAssetBuffer('approved_stamp.png'),
    ]);

    const cardWidth = 153.07;
    const cardHeight = 242.64;

    const doc = new PDFDocument({
      size: [cardWidth, cardHeight],
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      autoFirstPage: false,
      info: {
        Title: `RCX Employee ID - ${formatCode(data.employeeNumber)}`,
        Author: 'RCX Light Pvt. Ltd.',
        Subject: `Employee ID Card for ${data.name}`,
        Creator: 'RCXOS Identity System',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));

    const completionPromise = new Promise<Buffer>((resolvePromise, rejectPromise) => {
      doc.on('end', () => resolvePromise(Buffer.concat(chunks)));
      doc.on('error', (err) => rejectPromise(err));
    });

    // ==========================================
    // PAGE 1: FRONT
    // ==========================================
    doc.addPage({
      size: [cardWidth, cardHeight],
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
    });

    // 1. Background
    if (bgBuf) {
      doc.image(bgBuf, 0, 0, { width: cardWidth, height: cardHeight });
    } else {
      doc.rect(0, 0, cardWidth, cardHeight).fill('#F8FAFC');
    }

    // 2. Top Banner Steel Blue Accent Bar (#345E7D)
    doc.save();
    doc.rect(0, 0, cardWidth, 14.06).fill('#345E7D');
    doc.restore();

    // Top Header Dark Navy Trapezoid (#2B4257)
    doc.save();
    doc.moveTo(16.87, 0);
    doc.lineTo(cardWidth - 16.87, 0);
    doc.lineTo(119.79, 29.84);
    doc.lineTo(33.95, 29.84);
    doc.closePath();
    doc.fill('#2B4257');
    doc.restore();

    // 3. Logo Emblem & Header Text
    if (logoBuf) {
      doc.image(logoBuf, 36, 7, { width: 16, height: 16 });
    }
    doc.font('Helvetica-Bold')
      .fontSize(6.8)
      .fillColor('#E2E8F0')
      .text('RCX Light Pvt. Ltd.', 52, 12.8, { lineBreak: false });

    // 4. Employee Photo
    const photoCenterX = cardWidth / 2;
    const photoCenterY = 76.31;
    const photoRadius = 35.59;

    // Steel blue border ring (matching sample drawing #5: stroke color #345E7D, center 76.5, 76.31, r: 35.59)
    doc.circle(photoCenterX, photoCenterY, photoRadius + 1)
      .lineWidth(1.8)
      .strokeColor('#345E7D')
      .stroke();

    let drawnPhoto = false;
    if (data.photoAbsolutePath && existsSync(data.photoAbsolutePath)) {
      try {
        const img = (doc as any).openImage(data.photoAbsolutePath);
        const diameter = photoRadius * 2;
        const scale = Math.max(diameter / img.width, diameter / img.height);
        const renderWidth = img.width * scale;
        const renderHeight = img.height * scale;
        const renderX = photoCenterX - renderWidth / 2;
        const photoOffsetY = 4;
        const renderY = photoCenterY - renderHeight / 2 + photoOffsetY;

        doc.save();
        doc.circle(photoCenterX, photoCenterY, photoRadius).clip();
        doc.image(data.photoAbsolutePath, renderX, renderY, {
          width: renderWidth,
          height: renderHeight,
        });
        doc.restore();
        drawnPhoto = true;
      } catch (err) {
        this.logger.warn(`Failed to render photo on ID card: ${err}`);
        drawnPhoto = false;
      }
    }

    if (!drawnPhoto) {
      doc.save();
      doc.circle(photoCenterX, photoCenterY, photoRadius).fill('#E2E8F0');
      doc.font('Helvetica-Bold')
        .fontSize(18)
        .fillColor('#475569')
        .text(getInitials(data.name), photoCenterX - photoRadius, photoCenterY - 9, {
          width: photoRadius * 2,
          align: 'center',
        });
      doc.restore();
    }

    // 5. Employee Name & Role
    const empName = (data.name || 'EMPLOYEE').toUpperCase();
    doc.font('Helvetica-Bold')
      .fontSize(8.7)
      .fillColor('#2B4257')
      .text(empName, 6, 125, { width: cardWidth - 12, align: 'center' });

    const empRole = data.role || 'Team Member';
    doc.font('Helvetica')
      .fontSize(6.6)
      .fillColor('#475569')
      .text(empRole, 6, 137, { width: cardWidth - 12, align: 'center' });

    // 6. Printed Details (Clean balanced layout, NO QR)
    const detailsTop = 155;
    const detailsLineHeight = 11.5;
    const details = [
      { label: 'Employee ID', value: formatCode(data.employeeNumber) },
      { label: 'Contact', value: data.personalNumber || '—' },
      { label: 'DOB', value: formatCardDate(data.dateOfBirth) },
      { label: 'Blood Group', value: data.bloodGroup || '—' },
    ];

    for (let i = 0; i < details.length; i++) {
      const item = details[i];
      const y = detailsTop + i * detailsLineHeight;

      doc.font('Helvetica-Bold')
        .fontSize(5.5)
        .fillColor('#2B4257')
        .text(item.label, 37, y, { width: 44, align: 'left' });

      doc.font('Helvetica-Bold')
        .fontSize(5.5)
        .fillColor('#2B4257')
        .text(':', 71, y, { width: 4, align: 'center' });

      doc.font('Helvetica-Bold')
        .fontSize(5.5)
        .fillColor('#2B4257')
        .text(item.value, 77, y, { width: 55, align: 'left' });
    }

    // 7. Bottom Banner Steel Blue Accent Bar (#345E7D)
    doc.save();
    doc.rect(0, 228.75, cardWidth, cardHeight - 228.75).fill('#345E7D');
    doc.restore();

    // Bottom Footer Dark Navy Trapezoid (#2B4257)
    doc.save();
    doc.moveTo(17.08, cardHeight);
    doc.lineTo(34.11, 212.98);
    doc.lineTo(cardWidth - 34.11, 212.98);
    doc.lineTo(cardWidth - 17.08, cardHeight);
    doc.closePath();
    doc.fill('#2B4257');
    doc.restore();

    const joinDateStr = formatCardDate(data.joiningDate);
    const expiryDateStr = formatExpiryDate(data.joiningDate);

    doc.font('Helvetica-Bold')
      .fontSize(5.5)
      .fillColor('#E2E8F0')
      .text('Join Date', 40, 218.5, { width: 34, align: 'left' });

    doc.font('Helvetica-Bold')
      .fontSize(5.5)
      .fillColor('#E2E8F0')
      .text(':', 70, 218.5, { width: 4, align: 'center' });

    doc.font('Helvetica-Bold')
      .fontSize(5.5)
      .fillColor('#E2E8F0')
      .text(joinDateStr, 78, 218.5, { lineBreak: false });

    doc.font('Helvetica-Bold')
      .fontSize(5.5)
      .fillColor('#E2E8F0')
      .text('Expiry Date', 40, 226.5, { width: 34, align: 'left' });

    doc.font('Helvetica-Bold')
      .fontSize(5.5)
      .fillColor('#E2E8F0')
      .text(':', 70, 226.5, { width: 4, align: 'center' });

    doc.font('Helvetica-Bold')
      .fontSize(5.5)
      .fillColor('#E2E8F0')
      .text(expiryDateStr, 78, 226.5, { lineBreak: false });

    // ==========================================
    // PAGE 2: BACK
    // ==========================================
    doc.addPage({
      size: [cardWidth, cardHeight],
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
    });

    // 1. Background
    if (bgBuf) {
      doc.image(bgBuf, 0, 0, { width: cardWidth, height: cardHeight });
    } else {
      doc.rect(0, 0, cardWidth, cardHeight).fill('#F8FAFC');
    }

    // 2. Top Banner Steel Blue Accent Bar (#345E7D)
    doc.save();
    doc.rect(0, 0, cardWidth, 14.06).fill('#345E7D');
    doc.restore();

    // Top Header Dark Navy Trapezoid (#2B4257)
    doc.save();
    doc.moveTo(16.87, 0);
    doc.lineTo(cardWidth - 16.87, 0);
    doc.lineTo(119.79, 29.84);
    doc.lineTo(33.95, 29.84);
    doc.closePath();
    doc.fill('#2B4257');
    doc.restore();

    if (logoBuf) {
      doc.image(logoBuf, 36, 7, { width: 16, height: 16 });
    }
    doc.font('Helvetica-Bold')
      .fontSize(6.8)
      .fillColor('#E2E8F0')
      .text('RCX Light Pvt. Ltd.', 52, 12.8, { lineBreak: false });

    // 3. Terms & Conditions Title
    doc.font('Helvetica-Bold')
      .fontSize(6.5)
      .fillColor('#2B4257')
      .text('TERMS & CONDITIONS', 10, 42, { width: cardWidth - 20, align: 'center' });

    // 4. Bullet Points
    const terms = [
      'The employee is responsible for the security of the ID card and must report any loss or theft of the card immediately to the company.',
      'Any misuse or unauthorized use of the employee ID card may result in disciplinary action, including termination of employment.',
      'The employee must return the ID card to the company upon request or when no longer required.',
    ];

    let termY = 53;
    for (const t of terms) {
      const textWithBullet = '•  ' + t;
      doc.font('Helvetica')
        .fontSize(4.8)
        .fillColor('#2B4257')
        .text(textWithBullet, 18, termY, {
          width: cardWidth - 36,
          lineGap: 1.5,
        });
      termY += doc.heightOfString(textWithBullet, { width: cardWidth - 36, lineGap: 1.5 }) + 3.5;
    }

    // 5. CEO Signature
    if (sigBuf) {
      doc.image(sigBuf, (cardWidth - 88) / 2, 112, { width: 86 });
    }

    // 6. CEO Name & Designation
    doc.font('Helvetica-Bold')
      .fontSize(6.5)
      .fillColor('#2B4257')
      .text('RAVI CHAND SHARMA', 10, 143, { width: cardWidth - 20, align: 'center' });

    doc.font('Helvetica')
      .fontSize(5.5)
      .fillColor('#475569')
      .text('CEO OF RCX Light Pvt. Ltd.', 10, 151, { width: cardWidth - 20, align: 'center' });

    // 7. Approved Stamp
    if (stampBuf) {
      doc.image(stampBuf, (cardWidth - 52) / 2, 158, { width: 52, height: 52 });
    }

    // 8. Bottom Footer Banner
    doc.save();
    doc.rect(0, 228.75, cardWidth, cardHeight - 228.75).fill('#345E7D');
    doc.restore();

    doc.save();
    doc.moveTo(17.08, cardHeight);
    doc.lineTo(34.11, 212.98);
    doc.lineTo(cardWidth - 34.11, 212.98);
    doc.lineTo(cardWidth - 17.08, cardHeight);
    doc.closePath();
    doc.fill('#2B4257');
    doc.restore();

    doc.font('Helvetica-Bold')
      .fontSize(5.5)
      .fillColor('#E2E8F0')
      .text('rcxlight.com', 10, 218.6, { width: cardWidth - 20, align: 'center' });

    doc.font('Helvetica')
      .fontSize(5)
      .fillColor('#E2E8F0')
      .text('Chapra, Bihar, India', 10, 226.5, { width: cardWidth - 20, align: 'center' });

    // End Document
    doc.end();

    return completionPromise;
  }
}
