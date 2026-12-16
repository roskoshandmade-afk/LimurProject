import { jsPDF } from 'jspdf';
import liberationRegularUrl from '../assets/fonts/LiberationSans-Regular.ttf';
import liberationBoldUrl from '../assets/fonts/LiberationSans-Bold.ttf';
import monoRegularUrl from '../assets/fonts/JetBrainsMono-Regular.ttf';
import monoBoldUrl from '../assets/fonts/JetBrainsMono-Bold.ttf';
import { CommercialProposal } from '../types';
import { formatCurrency, formatDate } from './calculations';
import { drawLimurLogoPdf } from './drawLimurLogoPdf';
import { STUDIO_KP_TEMPLATES } from '../data/proposalTemplates';
import {
  calculateProjectDurationSummary,
  ParsedDuration,
  resolveProjectDurationText,
} from './proposalDuration';

export interface ProposalPdfPaymentRow {
  key: string;
  label: string;
  percentLabel: string;
  workingDays: string;
  amount: number;
  isAdvance?: boolean;
  isAlreadyPaid?: boolean;
  parsedDuration?: ParsedDuration;
}

export interface ProposalPdfCalculation {
  safeArea: number;
  baseTotal: number;
  finalTotal: number;
  discountAmount: number;
  discountPercent: number;
  effectiveAdvance: number;
  advanceExceedsStage1: boolean;
  totalWorkingDays: number;
  autoProjectDurationLabel?: string;
  effectiveProjectDurationLabel?: string;
  rows: ProposalPdfPaymentRow[];
}

export interface ExportProposalPdfParams {
  proposal: CommercialProposal;
  packageTitle: string;
  calc: ProposalPdfCalculation;
  format?: 'a4' | 'mobile';
}

interface LoadedFonts {
  sansRegular: string;
  sansBold: string;
  monoRegular: string;
  monoBold: string;
}

let cachedFonts: LoadedFonts | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function fetchFontBase64(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Не удалось загрузить локальный шрифт (${res.status})`);
  }
  const buf = await res.arrayBuffer();
  return arrayBufferToBase64(buf);
}

async function loadFonts(): Promise<LoadedFonts> {
  if (cachedFonts) return cachedFonts;
  const [sansRegular, sansBold, monoRegular, monoBold] = await Promise.all([
    fetchFontBase64(liberationRegularUrl),
    fetchFontBase64(liberationBoldUrl),
    fetchFontBase64(monoRegularUrl),
    fetchFontBase64(monoBoldUrl),
  ]);
  cachedFonts = { sansRegular, sansBold, monoRegular, monoBold };
  return cachedFonts;
}

function normalizeUrl(url: string): string {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `https://${url}`;
}

function sanitizeFileSegment(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/[/\\]+/g, '-')
    .replace(/[<>:"|?*]+/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[-_]+|[-_]+$/g, '')
    .trim();
  return cleaned.slice(0, 50) || fallback;
}

function formatPdfCurrency(value: number): string {
  return formatCurrency(value).replace(/\s+/g, '\u00A0');
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fileName;
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 60000);
}

export async function exportProposalPdf({
  proposal,
  calc,
  format = 'a4',
}: ExportProposalPdfParams): Promise<string> {
  const fonts = await loadFonts();
  const isMobile = format === 'mobile';

  const pageWidth = isMobile ? 110 : 210;
  const pageHeight = isMobile ? 380 : 297;
  const marginX = isMobile ? 8 : 15;
  const contentW = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - (isMobile ? 14 : 20);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: isMobile ? [pageWidth, pageHeight] : 'a4',
    compress: true,
  });

  doc.addFileToVFS('ArchSans-Regular.ttf', fonts.sansRegular);
  doc.addFont('ArchSans-Regular.ttf', 'ArchSans', 'normal');
  doc.addFileToVFS('ArchSans-Bold.ttf', fonts.sansBold);
  doc.addFont('ArchSans-Bold.ttf', 'ArchSans', 'bold');
  doc.addFileToVFS('ArchMono-Regular.ttf', fonts.monoRegular);
  doc.addFont('ArchMono-Regular.ttf', 'ArchMono', 'normal');
  doc.addFileToVFS('ArchMono-Bold.ttf', fonts.monoBold);
  doc.addFont('ArchMono-Bold.ttf', 'ArchMono', 'bold');

  const createdFormatted = formatDate(proposal.createdAt);
  const activeTemplate =
    STUDIO_KP_TEMPLATES[proposal.templateChoice || 'template_3_stages'] ||
    STUDIO_KP_TEMPLATES.template_3_stages;

  const durationSummary = calculateProjectDurationSummary(calc.rows);
  const autoDuration = calc.autoProjectDurationLabel || durationSummary.formattedTotal;
  const projectDurationText =
    calc.effectiveProjectDurationLabel || resolveProjectDurationText(proposal, autoDuration);

  let y = isMobile ? 10 : 14;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      if (isMobile) {
        doc.addPage([pageWidth, pageHeight], 'portrait');
        y = 12;
      } else {
        doc.addPage();
        y = 18;
        doc.setDrawColor(229, 231, 235);
        doc.setLineWidth(0.25);
        doc.line(marginX, 12, marginX + contentW, 12);
      }
    }
  };

  // 1. MASTHEAD
  doc.setDrawColor(10, 10, 10);
  doc.setLineWidth(isMobile ? 0.6 : 0.8);
  doc.line(marginX, y, marginX + contentW, y);
  y += isMobile ? 3 : 4;

  const mastheadLogo = await drawLimurLogoPdf(doc, marginX, y, isMobile ? 28 : 36);

  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(isMobile ? 7 : 7.8);
  doc.setTextColor(82, 82, 82);
  doc.text(
    'Студия архитектуры и дизайна интерьера  ·  limurproject.ru',
    marginX,
    y + mastheadLogo.heightMm + (isMobile ? 2.5 : 3.4)
  );

  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(isMobile ? 7 : 7.5);
  doc.setTextColor(82, 82, 82);
  doc.text('КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ', marginX + contentW, y + (isMobile ? 4.5 : 5.5), {
    align: 'right',
  });

  doc.setFont('ArchMono', 'bold');
  doc.setFontSize(isMobile ? 9.5 : 11);
  doc.setTextColor(10, 10, 10);
  doc.text(proposal.number, marginX + contentW, y + (isMobile ? 9.5 : 11.2), { align: 'right' });

  doc.setFont('ArchMono', 'normal');
  doc.setFontSize(isMobile ? 6.8 : 7.5);
  doc.setTextColor(82, 82, 82);
  doc.text(`от ${createdFormatted}`, marginX + contentW, y + (isMobile ? 13.5 : 16), {
    align: 'right',
  });

  y += mastheadLogo.heightMm + (isMobile ? 5 : 6.4);
  doc.setDrawColor(10, 10, 10);
  doc.setLineWidth(isMobile ? 0.4 : 0.6);
  doc.line(marginX, y, marginX + contentW, y);
  y += isMobile ? 4 : 6;

  // 2. PASSPORT GRID (Only non-empty fields)
  const halfW = contentW / 2;
  const padX = isMobile ? 3 : 3.5;

  const clientNameText = (proposal.clientName || '').trim();
  const clientPhoneText = (proposal.clientPhone || '').trim();
  const objectTitleText = (proposal.objectTitle || '').trim();
  const objectCityText = (proposal.city || '').trim();
  const objectTypeText =
    proposal.objectType === 'commercial' ? 'Коммерческое помещение' : 'Жилой интерьер';
  const objectMetaText = [objectCityText, objectTypeText].filter(Boolean).join(' · ');
  const measurementPlanUrl = (proposal.measurementPlanUrl || '').trim();

  const cleanPkgTitle =
    activeTemplate.shortTitle.replace(/КП на \d+ этапа/, '').trim() || 'Индивидуальный дизайн-проект';

  if (isMobile) {
    interface MobilePassportItem {
      label: string;
      lines: string[];
      subLines?: string[];
      isMono?: boolean;
      linkUrl?: string;
    }

    const mobileItems: MobilePassportItem[] = [];
    const innerTextW = contentW - padX * 2;

    if (clientNameText || clientPhoneText) {
      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(8.4);
      const valText = [clientNameText, clientPhoneText].filter(Boolean).join(' · ');
      mobileItems.push({
        label: 'Заказчик',
        lines: doc.splitTextToSize(valText, innerTextW) as string[],
      });
    }

    if (objectTitleText || objectCityText) {
      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(8.4);
      const valText = [objectTitleText, objectMetaText].filter(Boolean).join(' · ');
      mobileItems.push({
        label: 'Объект проектирования',
        lines: doc.splitTextToSize(valText, innerTextW) as string[],
      });
    }

    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(8.8);
    mobileItems.push({
      label: 'Площадь по обмерному плану',
      lines: [`${calc.safeArea} м²`],
      isMono: true,
      linkUrl: measurementPlanUrl || undefined,
    });

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(8.4);
    const pkgLines = doc.splitTextToSize(cleanPkgTitle, innerTextW) as string[];
    doc.setFont('ArchMono', 'normal');
    doc.setFontSize(7.8);
    const durLines = doc.splitTextToSize(projectDurationText, innerTextW) as string[];
    mobileItems.push({
      label: 'Срок выполнения проекта',
      lines: pkgLines,
      subLines: durLines,
    });

    const itemHeights = mobileItems.map((item) => {
      const mainH = item.lines.length * 4;
      const subH = item.subLines ? item.subLines.length * 3.8 + 1 : 0;
      return 4.2 + mainH + subH + 3.2;
    });
    const totalBoxH = itemHeights.reduce((sum, h) => sum + h, 0);

    ensureSpace(totalBoxH + 5);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(229, 231, 235);
    doc.setLineWidth(0.3);
    doc.rect(marginX, y, contentW, totalBoxH, 'FD');

    let curY = y;
    mobileItems.forEach((item, idx) => {
      if (idx > 0) {
        doc.setDrawColor(229, 231, 235);
        doc.setLineWidth(0.2);
        doc.line(marginX, curY, marginX + contentW, curY);
      }

      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(82, 82, 82);
      doc.text(item.label, marginX + padX, curY + 3.8);

      doc.setFont(item.isMono ? 'ArchMono' : 'ArchSans', 'bold');
      doc.setFontSize(item.isMono ? 9 : 8.4);
      doc.setTextColor(10, 10, 10);
      doc.text(item.lines, marginX + padX, curY + 7.8);

      if (item.linkUrl) {
        doc.setFont('ArchSans', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(17, 24, 39);
        doc.textWithLink('Обмерный план ↗', marginX + contentW - padX, curY + 7.8, {
          url: normalizeUrl(item.linkUrl),
          align: 'right',
        });
      }

      if (item.subLines && item.subLines.length > 0) {
        doc.setFont('ArchMono', 'normal');
        doc.setFontSize(7.8);
        doc.setTextColor(10, 10, 10);
        doc.text(item.subLines, marginX + padX, curY + 7.8 + item.lines.length * 4 + 0.6);
      }

      curY += itemHeights[idx];
    });

    y += totalBoxH + 5;
  } else {
    interface A4PassportCard {
      label: string;
      titleLines: string[];
      subLines: string[];
      isMonoTitle?: boolean;
      linkUrl?: string;
    }

    const cards: A4PassportCard[] = [];
    const colTextW = halfW - padX * 2;

    if (clientNameText || clientPhoneText) {
      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(9.5);
      const titleLines = clientNameText ? (doc.splitTextToSize(clientNameText, colTextW) as string[]) : [];
      doc.setFont('ArchMono', 'normal');
      doc.setFontSize(7.8);
      const subLines = clientPhoneText ? (doc.splitTextToSize(clientPhoneText, colTextW) as string[]) : [];
      cards.push({ label: 'Заказчик', titleLines, subLines });
    }

    if (objectTitleText || objectCityText) {
      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(9.5);
      const titleLines = objectTitleText ? (doc.splitTextToSize(objectTitleText, colTextW) as string[]) : [];
      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(7.8);
      const subLines = objectMetaText ? (doc.splitTextToSize(objectMetaText, colTextW) as string[]) : [];
      cards.push({ label: 'Объект проектирования', titleLines, subLines });
    }

    cards.push({
      label: 'Площадь по обмерному плану',
      titleLines: [`${calc.safeArea} м²`],
      subLines: [],
      isMonoTitle: true,
      linkUrl: measurementPlanUrl || undefined,
    });

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(9.5);
    const pkgTitleLines = doc.splitTextToSize(cleanPkgTitle, colTextW) as string[];
    doc.setFont('ArchMono', 'normal');
    doc.setFontSize(7.8);
    const durLines = doc.splitTextToSize(projectDurationText, colTextW) as string[];
    cards.push({
      label: 'Срок выполнения проекта',
      titleLines: pkgTitleLines,
      subLines: durLines,
    });

    const cardRows: A4PassportCard[][] = [];
    for (let i = 0; i < cards.length; i += 2) {
      cardRows.push(cards.slice(i, i + 2));
    }

    const rowHeights = cardRows.map((pair) => {
      let maxH = 16.5;
      pair.forEach((card) => {
        const tH = card.titleLines.length * 4.4;
        const sH = card.subLines.length > 0 ? card.subLines.length * 4 + 1 : 0;
        const h = 8.8 + tH + sH + 3.2;
        if (h > maxH) maxH = h;
      });
      return maxH;
    });

    const totalGridH = rowHeights.reduce((sum, h) => sum + h, 0);
    ensureSpace(totalGridH + 7);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(229, 231, 235);
    doc.setLineWidth(0.3);
    doc.rect(marginX, y, contentW, totalGridH, 'FD');

    let curRowY = y;
    cardRows.forEach((pair, rowIdx) => {
      const rH = rowHeights[rowIdx];
      if (rowIdx > 0) {
        doc.setDrawColor(229, 231, 235);
        doc.setLineWidth(0.25);
        doc.line(marginX, curRowY, marginX + contentW, curRowY);
      }

      if (pair.length === 2) {
        doc.setDrawColor(229, 231, 235);
        doc.setLineWidth(0.25);
        doc.line(marginX + halfW, curRowY, marginX + halfW, curRowY + rH);
      }

      pair.forEach((card, colIdx) => {
        const cellX = marginX + colIdx * halfW;
        const cellW = pair.length === 1 ? contentW : halfW;

        doc.setFont('ArchSans', 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(82, 82, 82);
        doc.text(card.label, cellX + padX, curRowY + 4.8);

        let nextTextY = curRowY + 9.8;
        if (card.titleLines.length > 0) {
          doc.setFont(card.isMonoTitle ? 'ArchMono' : 'ArchSans', 'bold');
          doc.setFontSize(card.isMonoTitle ? 11.5 : 9.5);
          doc.setTextColor(10, 10, 10);
          doc.text(card.titleLines, cellX + padX, card.isMonoTitle ? curRowY + 11.2 : nextTextY);
          nextTextY += card.titleLines.length * 4.3 + 0.6;
        }

        if (card.linkUrl) {
          doc.setFont('ArchSans', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(17, 24, 39);
          doc.textWithLink('Обмерный план ↗', cellX + cellW - padX, curRowY + 11.2, {
            url: normalizeUrl(card.linkUrl),
            align: 'right',
          });
        }

        if (card.subLines.length > 0) {
          doc.setFont(card.label === 'Срок выполнения проекта' ? 'ArchMono' : 'ArchSans', 'normal');
          doc.setFontSize(7.8);
          doc.setTextColor(
            card.label === 'Срок выполнения проекта' ? 10 : 82,
            card.label === 'Срок выполнения проекта' ? 10 : 82,
            card.label === 'Срок выполнения проекта' ? 10 : 82
          );
          doc.text(card.subLines, cellX + padX, nextTextY);
        }
      });

      curRowY += rH;
    });

    y += totalGridH + 7;
  }

  // 2.5. SECTION 01: СОСТАВ РАБОТ (Compact numbered list, hidden when empty)
  const deliverables = Array.isArray(proposal.customDeliverables)
    ? proposal.customDeliverables.map((d) => (d || '').trim()).filter(Boolean)
    : [];

  if (deliverables.length > 0) {
    ensureSpace(22);
    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(isMobile ? 9.5 : 9);
    doc.setTextColor(10, 10, 10);
    doc.text('01. СОСТАВ РАБОТ', marginX, y);

    y += 2.2;
    doc.setDrawColor(17, 24, 39);
    doc.setLineWidth(0.45);
    doc.line(marginX, y, marginX + contentW, y);
    y += 3.2;

    deliverables.forEach((item, idx) => {
      const numStr = `${String(idx + 1).padStart(2, '0')}.`;
      doc.setFont('ArchMono', 'bold');
      doc.setFontSize(isMobile ? 7.3 : 7.8);
      const numWidth = doc.getTextWidth(numStr) + 2;

      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(isMobile ? 7.4 : 8);
      const itemLines = doc.splitTextToSize(item, contentW - numWidth - 1.5) as string[];

      const lineH = isMobile ? 3.7 : 4.0;
      const itemBlockH = itemLines.length * lineH + 1.4;
      ensureSpace(itemBlockH + 1);

      doc.setFont('ArchMono', 'bold');
      doc.setFontSize(isMobile ? 7.3 : 7.8);
      doc.setTextColor(82, 82, 82);
      doc.text(numStr, marginX, y + 3.1);

      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(isMobile ? 7.4 : 8);
      doc.setTextColor(10, 10, 10);
      doc.text(itemLines, marginX + numWidth, y + 3.1);

      y += itemBlockH + 1.1;
    });

    y += 4.5;
  }

  // 3. SECTION 02: COST ESTIMATE & PAYMENT SCHEDULE
  ensureSpace(42);
  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(isMobile ? 9.5 : 9);
  doc.setTextColor(10, 10, 10);
  doc.text('02. РАСЧЁТ СТОИМОСТИ И ГРАФИК ПЛАТЕЖЕЙ', marginX, y);

  y += 2.2;
  doc.setDrawColor(17, 24, 39);
  doc.setLineWidth(0.45);
  doc.line(marginX, y, marginX + contentW, y);
  y += 0.5;

  if (isMobile) {
    calc.rows.forEach((row) => {
      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(8.2);
      const labelLines = doc.splitTextToSize(row.label, contentW - 6) as string[];

      const metaText = `Срок: ${row.workingDays}  ·  Доля: ${row.percentLabel}`;
      const amountText = formatPdfCurrency(row.amount);

      doc.setFont('ArchMono', 'normal');
      doc.setFontSize(7.4);
      const metaWidth = doc.getTextWidth(metaText);
      const metaLines = doc.splitTextToSize(metaText, contentW - 6) as string[];

      doc.setFont('ArchMono', 'bold');
      doc.setFontSize(9.4);
      const amountWidth = doc.getTextWidth(amountText);

      const fitsSingleBottomRow =
        metaLines.length === 1 && metaWidth + amountWidth + 5 <= contentW - 6;

      const labelBlockH = labelLines.length * 4.1;
      const cardH = fitsSingleBottomRow
        ? Math.max(21, 5.2 + labelBlockH + 8.5)
        : Math.max(25, 5.2 + labelBlockH + metaLines.length * 3.8 + 9.2);

      ensureSpace(cardH + 4);

      doc.setFillColor(
        row.isAlreadyPaid ? 240 : row.isAdvance ? 248 : 250,
        row.isAlreadyPaid ? 253 : row.isAdvance ? 249 : 250,
        row.isAlreadyPaid ? 244 : row.isAdvance ? 250 : 250
      );
      doc.setDrawColor(
        row.isAlreadyPaid ? 21 : 209,
        row.isAlreadyPaid ? 128 : 213,
        row.isAlreadyPaid ? 61 : 219
      );
      doc.setLineWidth(0.3);
      doc.rect(marginX, y, contentW, cardH, 'FD');

      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(
        row.isAlreadyPaid ? 21 : 10,
        row.isAlreadyPaid ? 128 : 10,
        row.isAlreadyPaid ? 61 : 10
      );
      doc.text(labelLines, marginX + 3, y + 4.8);

      if (fitsSingleBottomRow) {
        const bottomRowY = y + cardH - 3.8;
        doc.setFont('ArchMono', 'normal');
        doc.setFontSize(7.4);
        doc.setTextColor(82, 82, 82);
        doc.text(metaText, marginX + 3, bottomRowY);

        doc.setFont('ArchMono', 'bold');
        doc.setFontSize(9.4);
        doc.setTextColor(
          row.isAlreadyPaid ? 21 : 10,
          row.isAlreadyPaid ? 128 : 10,
          row.isAlreadyPaid ? 61 : 10
        );
        doc.text(amountText, marginX + contentW - 3, bottomRowY, { align: 'right' });
      } else {
        const metaY = y + 5.2 + labelBlockH + 2.2;
        doc.setFont('ArchMono', 'normal');
        doc.setFontSize(7.4);
        doc.setTextColor(82, 82, 82);
        doc.text(metaLines, marginX + 3, metaY);

        const amountY = y + cardH - 3.6;
        doc.setFont('ArchMono', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(
          row.isAlreadyPaid ? 21 : 10,
          row.isAlreadyPaid ? 128 : 10,
          row.isAlreadyPaid ? 61 : 10
        );
        doc.text(amountText, marginX + contentW - 3, amountY, { align: 'right' });
      }

      y += cardH + 3.5;
    });

    if (calc.discountAmount > 0) {
      ensureSpace(13);
      doc.setFillColor(240, 253, 244);
      doc.setDrawColor(21, 128, 61);
      doc.setLineWidth(0.35);
      doc.rect(marginX, y, contentW, 10.5, 'FD');

      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(21, 128, 61);
      doc.text(
        `СКИДКА ДЛЯ КЛИЕНТА: −${formatPdfCurrency(calc.discountAmount)} (−${calc.discountPercent}%)`,
        marginX + 3,
        y + 4.3
      );

      doc.setFont('ArchMono', 'bold');
      doc.setFontSize(7.3);
      doc.setTextColor(21, 128, 61);
      doc.text(
        `До скидки: ${formatPdfCurrency(calc.baseTotal)} → Итог: ${formatPdfCurrency(calc.finalTotal)}`,
        marginX + 3,
        y + 8.6
      );
      y += 12.5;
    }

    ensureSpace(14);
    doc.setFillColor(17, 24, 39);
    doc.rect(marginX, y, contentW, 10.5, 'F');

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(255, 255, 255);
    doc.text(
      calc.discountAmount > 0 ? 'ИТОГО СО СКИДКОЙ' : 'ИТОГО ПО ДОГОВОРУ',
      marginX + 3,
      y + 6.3
    );

    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(255, 255, 255);
    doc.text(formatPdfCurrency(calc.finalTotal), marginX + contentW - 3, y + 6.3, { align: 'right' });
    y += 15;
  } else {
    const payCols = {
      stage: marginX + 2.5,
      daysRight: marginX + 128,
      pctRight: marginX + 146,
      amountRight: marginX + contentW - 2.5,
    };

    doc.setFillColor(248, 249, 250);
    doc.rect(marginX, y, contentW, 6.5, 'F');
    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(82, 82, 82);
    doc.text('Этап оплаты / Назначение', payCols.stage, y + 4.3);
    doc.text('Срок', payCols.daysRight, y + 4.3, { align: 'right' });
    doc.text('Доля', payCols.pctRight, y + 4.3, { align: 'right' });
    doc.text('Сумма', payCols.amountRight, y + 4.3, { align: 'right' });
    y += 6.5;

    doc.setDrawColor(229, 231, 235);
    doc.setLineWidth(0.2);
    doc.line(marginX, y, marginX + contentW, y);

    calc.rows.forEach((row) => {
      doc.setFont('ArchSans', row.isAdvance ? 'bold' : 'normal');
      doc.setFontSize(8.1);
      const labelLines = doc.splitTextToSize(row.label, 90) as string[];

      doc.setFont('ArchMono', 'normal');
      doc.setFontSize(7.5);
      const daysLines = doc.splitTextToSize(row.workingDays, 33) as string[];

      const lineCount = Math.max(labelLines.length, daysLines.length);
      const rowH = Math.max(7.6, lineCount * 4 + 3.6);
      ensureSpace(rowH + 2);

      if (row.isAlreadyPaid) {
        doc.setFillColor(240, 253, 244);
        doc.rect(marginX, y, contentW, rowH, 'F');
      } else if (row.isAdvance) {
        doc.setFillColor(248, 249, 250);
        doc.rect(marginX, y, contentW, rowH, 'F');
      }

      const textY = y + 4.6;

      doc.setFont('ArchSans', row.isAdvance ? 'bold' : 'normal');
      doc.setFontSize(8.1);
      doc.setTextColor(
        row.isAlreadyPaid ? 21 : 10,
        row.isAlreadyPaid ? 128 : 10,
        row.isAlreadyPaid ? 61 : 10
      );
      doc.text(labelLines, payCols.stage, textY);

      doc.setFont('ArchMono', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(
        row.isAlreadyPaid ? 21 : 82,
        row.isAlreadyPaid ? 128 : 82,
        row.isAlreadyPaid ? 61 : 82
      );
      daysLines.forEach((dl, idx) => {
        doc.text(dl, payCols.daysRight, textY + idx * 3.8, { align: 'right' });
      });
      doc.text(row.percentLabel, payCols.pctRight, textY, { align: 'right' });

      doc.setFont('ArchMono', 'bold');
      doc.setFontSize(8.3);
      doc.setTextColor(
        row.isAlreadyPaid ? 21 : 10,
        row.isAlreadyPaid ? 128 : 10,
        row.isAlreadyPaid ? 61 : 10
      );
      doc.text(formatPdfCurrency(row.amount), payCols.amountRight, textY, { align: 'right' });

      y += rowH;
      doc.setDrawColor(229, 231, 235);
      doc.setLineWidth(0.2);
      doc.line(marginX, y, marginX + contentW, y);
    });

    if (calc.discountAmount > 0) {
      ensureSpace(9);
      doc.setFillColor(240, 253, 244);
      doc.setDrawColor(21, 128, 61);
      doc.setLineWidth(0.35);
      doc.rect(marginX, y, contentW, 7.5, 'FD');

      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(21, 128, 61);
      doc.text(
        `СКИДКА ДЛЯ КЛИЕНТА: −${formatPdfCurrency(calc.discountAmount)} (−${calc.discountPercent}%)`,
        payCols.stage,
        y + 4.8
      );

      doc.setFont('ArchMono', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(21, 128, 61);
      doc.text(
        `До скидки: ${formatPdfCurrency(calc.baseTotal)} → Итог: ${formatPdfCurrency(calc.finalTotal)}`,
        payCols.amountRight,
        y + 4.8,
        { align: 'right' }
      );
      y += 8.5;
    }

    ensureSpace(10);
    doc.setDrawColor(17, 24, 39);
    doc.setLineWidth(0.35);
    doc.line(marginX, y, marginX + contentW, y);

    doc.setFillColor(17, 24, 39);
    doc.rect(marginX, y + 0.2, contentW, 8.5, 'F');

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(255, 255, 255);
    doc.text(
      calc.discountAmount > 0
        ? `ИТОГО СО СКИДКОЙ (${calc.safeArea} м² × ${formatPdfCurrency(proposal.ratePerSqm)}/м²)`
        : `ИТОГО ПО ДОГОВОРУ (${calc.safeArea} м² × ${formatPdfCurrency(proposal.ratePerSqm)}/м²)`,
      payCols.stage,
      y + 5.5
    );

    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(9.5);
    doc.text(formatPdfCurrency(calc.finalTotal), payCols.amountRight, y + 5.5, { align: 'right' });

    y += 15;
  }

  // 4. OUTSIDE PROJECT, WHAT YOU GET IN HAND, BONUS
  ensureSpace(32);
  const sectionsToPrint = [
    {
      title: 'Вне проекта:',
      text: (proposal.outsideProjectNotes || '').trim(),
      isBonus: false,
    },
    {
      title: 'Что вы получаете на руки:',
      text: (proposal.whatYouGetInHand || '').trim(),
      isBonus: false,
    },
  ];
  if ((proposal.bonusNotes || '').trim()) {
    sectionsToPrint.push({
      title: 'БОНУС:',
      text: (proposal.bonusNotes || '').trim(),
      isBonus: true,
    });
  }

  sectionsToPrint.forEach(({ title, text, isBonus }) => {
    if (!text) return;
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(isMobile ? 7.2 : 7.8);
    const bodyLines = doc.splitTextToSize(text, contentW - 6) as string[];
    const boxH = Math.max(14, 6 + bodyLines.length * (isMobile ? 3.8 : 4.2) + 3);
    ensureSpace(boxH + 3);

    if (isBonus) {
      doc.setFillColor(240, 253, 244);
      doc.setDrawColor(21, 128, 61);
    } else {
      doc.setFillColor(248, 249, 250);
      doc.setDrawColor(229, 231, 235);
    }
    doc.rect(marginX, y, contentW, boxH, 'FD');

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(isMobile ? 7.5 : 8);
    doc.setTextColor(isBonus ? 21 : 10, isBonus ? 128 : 10, isBonus ? 61 : 10);
    doc.text(title, marginX + 3, y + 4.5);

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(isMobile ? 7.2 : 7.8);
    doc.setTextColor(isBonus ? 10 : 82, isBonus ? 10 : 82, isBonus ? 10 : 82);
    doc.text(bodyLines, marginX + 3, y + 9);

    y += boxH + 4;
  });

  y += 4;

  // 5. SIGNATURE BLOCK (Optional, off by default)
  if (proposal.showSignatureBlock) {
    ensureSpace(48);
    doc.setDrawColor(10, 10, 10);
    doc.setLineWidth(0.6);
    doc.line(marginX, y, marginX + contentW, y);
    y += 5;

    const sigColW = (contentW - 14) / 2;
    const rightColX = marginX + sigColW + 14;

    const footerLogo = await drawLimurLogoPdf(doc, marginX, y, isMobile ? 20 : 24);

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(isMobile ? 7 : 7.8);
    doc.setTextColor(82, 82, 82);
    doc.text('Архитектурное проектирование и дизайн интерьеров', marginX, y + footerLogo.heightMm + 3.2);

    doc.setFont('ArchMono', 'normal');
    doc.setFontSize(isMobile ? 7 : 7.8);
    doc.setTextColor(10, 10, 10);
    doc.textWithLink('https://limurproject.ru', marginX, y + footerLogo.heightMm + 7.4, {
      url: 'https://limurproject.ru',
    });

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(isMobile ? 8 : 9);
    doc.setTextColor(10, 10, 10);
    doc.text('Согласование заказчика', rightColX, y + 3.2);

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(isMobile ? 7.4 : 8);
    doc.setTextColor(82, 82, 82);
    doc.text((proposal.clientName || '').trim() || 'Заказчик', rightColX, y + 7.8);

    if (proposal.status === 'approved') {
      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(21, 128, 61);
      doc.text('Статус: Согласовано', rightColX, y + 12.2);
    }

    const sigLineY = y + footerLogo.heightMm + 16;
    doc.setDrawColor(17, 24, 39);
    doc.setLineWidth(0.3);
    doc.line(marginX, sigLineY, marginX + sigColW, sigLineY);
    doc.line(rightColX, sigLineY, rightColX + sigColW, sigLineY);

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(115, 115, 115);
    doc.text('Руководитель студии', marginX, sigLineY + 3.8);
    doc.text('Подпись / дата', marginX + sigColW, sigLineY + 3.8, { align: 'right' });

    doc.text('Заказчик', rightColX, sigLineY + 3.8);
    doc.text('Подпись / дата', rightColX + sigColW, sigLineY + 3.8, { align: 'right' });
  } else {
    ensureSpace(22);
    doc.setDrawColor(10, 10, 10);
    doc.setLineWidth(0.4);
    doc.line(marginX, y, marginX + contentW, y);
    y += 4;
    const footerLogo = await drawLimurLogoPdf(doc, marginX, y, 20);
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(82, 82, 82);
    doc.text('Архитектурное проектирование и дизайн интерьеров', marginX, y + footerLogo.heightMm + 2.8);
    doc.setFont('ArchMono', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(10, 10, 10);
    doc.textWithLink('https://limurproject.ru', marginX, y + footerLogo.heightMm + 6.8, {
      url: 'https://limurproject.ru',
    });
  }

  // 6. FOOTER ON EVERY PAGE
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const footerY = (isMobile ? pageHeight : 297) - 8;
    doc.setDrawColor(229, 231, 235);
    doc.setLineWidth(0.25);
    doc.line(marginX, footerY - 3.5, marginX + contentW, footerY - 3.5);

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(isMobile ? 6.5 : 7.4);
    doc.setTextColor(115, 115, 115);
    doc.text(
      `LI.MUR PROJECT  ·  limurproject.ru  ·  КП ${proposal.number}`,
      marginX,
      footerY
    );

    doc.setFont('ArchMono', 'normal');
    doc.setFontSize(isMobile ? 6.5 : 7.4);
    doc.text(isMobile ? 'Mobile' : `Стр. ${p} / ${totalPages}`, marginX + contentW, footerY, {
      align: 'right',
    });
  }

  const safeNum = sanitizeFileSegment(proposal.number || '', 'КП');
  const safeObj = sanitizeFileSegment((proposal.objectTitle || '').trim(), 'Объект');
  const suffix = isMobile ? 'mobile' : 'A4';
  const fileName = `${safeNum}_${safeObj}_LIMUR_PROJECT_${suffix}.pdf`;

  const pdfBlob = doc.output('blob');
  triggerBlobDownload(pdfBlob, fileName);

  return fileName;
}
