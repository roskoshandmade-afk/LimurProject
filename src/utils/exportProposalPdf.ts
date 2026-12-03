import { jsPDF } from 'jspdf';
import liberationRegularUrl from '../assets/fonts/LiberationSans-Regular.ttf';
import liberationBoldUrl from '../assets/fonts/LiberationSans-Bold.ttf';
import monoRegularUrl from '../assets/fonts/JetBrainsMono-Regular.ttf';
import monoBoldUrl from '../assets/fonts/JetBrainsMono-Bold.ttf';
import { CommercialProposal } from '../types';
import { formatCurrency, formatDate } from './calculations';
import { drawLimurLogoPdf } from './drawLimurLogoPdf';
import { STUDIO_KP_TEMPLATES } from '../data/proposalTemplates';

export interface ProposalPdfPaymentRow {
  key: string;
  label: string;
  percentLabel: string;
  workingDays: string;
  amount: number;
  isAdvance?: boolean;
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
  const pageHeight = isMobile ? 360 : 297;
  const marginX = isMobile ? 8 : 15;
  const contentW = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - (isMobile ? 12 : 20);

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

  let y = isMobile ? 10 : 14;

  const ensureSpace = (neededMm: number) => {
    if (!isMobile && y + neededMm > bottomLimit) {
      doc.addPage();
      y = 18;
      doc.setDrawColor(229, 231, 235);
      doc.setLineWidth(0.25);
      doc.line(marginX, 12, marginX + contentW, 12);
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
  const padX = isMobile ? 2.5 : 3.5;

  const clientNameText = (proposal.clientName || '').trim();
  const clientPhoneText = (proposal.clientPhone || '').trim();
  const objectTitleText = (proposal.objectTitle || '').trim();
  const objectCityText = (proposal.city || '').trim();
  const objectTypeText =
    proposal.objectType === 'commercial' ? 'Коммерческое помещение' : 'Жилой интерьер';
  const objectMetaText = [objectCityText, objectTypeText].filter(Boolean).join(' · ');

  const cleanPkgTitle =
    activeTemplate.shortTitle.replace(/КП на \d+ этапа/, '').trim() || 'Индивидуальный дизайн-проект';

  if (isMobile) {
    // Mobile compact stack
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(229, 231, 235);
    doc.setLineWidth(0.3);

    let boxH = 6;
    if (clientNameText || clientPhoneText) boxH += 10;
    if (objectTitleText || objectMetaText) boxH += 10;
    boxH += 10; // Area & Duration

    doc.rect(marginX, y, contentW, boxH, 'FD');
    let innerY = y + 4.5;

    if (clientNameText || clientPhoneText) {
      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(82, 82, 82);
      doc.text('Заказчик', marginX + padX, innerY);
      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(10, 10, 10);
      doc.text([clientNameText, clientPhoneText].filter(Boolean).join(' · '), marginX + padX + 22, innerY);
      innerY += 8;
    }

    if (objectTitleText || objectMetaText) {
      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(82, 82, 82);
      doc.text('Объект', marginX + padX, innerY);
      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(10, 10, 10);
      doc.text([objectTitleText, objectMetaText].filter(Boolean).join(' · '), marginX + padX + 22, innerY);
      innerY += 8;
    }

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(82, 82, 82);
    doc.text('Площадь / Срок', marginX + padX, innerY);
    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(10, 10, 10);
    doc.text(`${calc.safeArea} м²  ·  ${cleanPkgTitle} (${activeTemplate.durationLabel})`, marginX + padX + 22, innerY);

    y += boxH + 5;
  } else {
    // A4 2x2 Grid
    const clientNameLines = doc.splitTextToSize(clientNameText, halfW - padX * 2) as string[];
    const objectTitleLines = doc.splitTextToSize(objectTitleText, halfW - padX * 2) as string[];
    const row1H = Math.max(18, 9 + Math.max(clientNameLines.length, objectTitleLines.length) * 4.4 + 4.5);

    const pkgTitleLines = doc.splitTextToSize(cleanPkgTitle, halfW - padX * 2) as string[];
    const row2H = Math.max(17, 9 + pkgTitleLines.length * 4.4 + 4.5);
    const gridH = row1H + row2H;

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(229, 231, 235);
    doc.setLineWidth(0.3);
    doc.rect(marginX, y, contentW, gridH, 'FD');

    doc.line(marginX + halfW, y, marginX + halfW, y + gridH);
    doc.line(marginX, y + row1H, marginX + contentW, y + row1H);

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(82, 82, 82);
    doc.text('Заказчик', marginX + padX, y + 4.8);

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(10, 10, 10);
    doc.text(clientNameLines, marginX + padX, y + 9.8);

    if (clientPhoneText) {
      doc.setFont('ArchMono', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(82, 82, 82);
      doc.text(clientPhoneText, marginX + padX, y + 9.8 + clientNameLines.length * 4.3 + 0.5);
    }

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(82, 82, 82);
    doc.text('Объект проектирования', marginX + halfW + padX, y + 4.8);

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(10, 10, 10);
    doc.text(objectTitleLines, marginX + halfW + padX, y + 9.8);

    if (objectMetaText) {
      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(82, 82, 82);
      doc.text(objectMetaText, marginX + halfW + padX, y + 9.8 + objectTitleLines.length * 4.3 + 0.5);
    }

    const row2Y = y + row1H;
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(82, 82, 82);
    doc.text('Площадь по обмерному плану', marginX + padX, row2Y + 4.8);

    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(10, 10, 10);
    doc.text(`${calc.safeArea} м²`, marginX + padX, row2Y + 11.2);

    if ((proposal.measurementPlanUrl || '').trim()) {
      const planHref = normalizeUrl((proposal.measurementPlanUrl || '').trim());
      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(17, 24, 39);
      doc.textWithLink('Обмерный план ↗', marginX + halfW - padX, row2Y + 11.2, {
        url: planHref,
        align: 'right',
      });
    }

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(82, 82, 82);
    doc.text('Срок выполнения проекта', marginX + halfW + padX, row2Y + 4.8);

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(10, 10, 10);
    doc.text(pkgTitleLines, marginX + halfW + padX, row2Y + 9.8);

    doc.setFont('ArchMono', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(82, 82, 82);
    doc.text(activeTemplate.durationLabel, marginX + halfW + padX, row2Y + 9.8 + pkgTitleLines.length * 4.3 + 0.5);

    y += gridH + 7;
  }

  // 3. SECTION 02: COST ESTIMATE & PAYMENT SCHEDULE
  ensureSpace(46);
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
    // Mobile card stack layout for stages
    calc.rows.forEach((row: any) => {
      const labelLines = doc.splitTextToSize(row.label, contentW - 6) as string[];
      const cardH = Math.max(18, labelLines.length * 4.2 + 13);

      doc.setFillColor(
        row.isAlreadyPaid ? 240 : row.isAdvance ? 248 : 250,
        row.isAlreadyPaid ? 253 : row.isAdvance ? 249 : 250,
        row.isAlreadyPaid ? 244 : row.isAdvance ? 250 : 250
      );
      doc.setDrawColor(row.isAlreadyPaid ? 21 : 209, row.isAlreadyPaid ? 128 : 213, row.isAlreadyPaid ? 61 : 219);
      doc.setLineWidth(0.3);
      doc.rect(marginX, y, contentW, cardH, 'FD');

      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(row.isAlreadyPaid ? 21 : 10, row.isAlreadyPaid ? 128 : 10, row.isAlreadyPaid ? 61 : 10);
      doc.text(labelLines, marginX + 3, y + 4.8);

      doc.setFont('ArchMono', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(row.isAlreadyPaid ? 21 : 10, row.isAlreadyPaid ? 128 : 10, row.isAlreadyPaid ? 61 : 10);
      doc.text(formatCurrency(row.amount), marginX + contentW - 3, y + 4.8, { align: 'right' });

      doc.setFont('ArchMono', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(82, 82, 82);
      doc.text(`${row.percentLabel}  ·  Срок: ${row.workingDays}`, marginX + 3, y + cardH - 3.5);

      y += cardH + 3;
    });

    // Discount banner for mobile
    if (calc.discountAmount > 0) {
      doc.setFillColor(240, 253, 244);
      doc.setDrawColor(21, 128, 61);
      doc.setLineWidth(0.35);
      doc.rect(marginX, y, contentW, 9.5, 'FD');

      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(21, 128, 61);
      doc.text(`СКИДКА ДЛЯ КЛИЕНТА: −${formatCurrency(calc.discountAmount)} (${calc.discountPercent}%)`, marginX + 3, y + 4.2);

      doc.setFont('ArchMono', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(21, 128, 61);
      doc.text(`До скидки: ${formatCurrency(calc.baseTotal)} → Итог: ${formatCurrency(calc.finalTotal)}`, marginX + 3, y + 8.2);
      y += 11.5;
    }

    // Total bar for mobile
    doc.setFillColor(17, 24, 39);
    doc.rect(marginX, y, contentW, 10, 'F');

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text(
      calc.discountAmount > 0 ? 'ИТОГО СО СКИДКОЙ' : 'ИТОГО ПО ДОГОВОРУ',
      marginX + 3,
      y + 6
    );

    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    doc.text(formatCurrency(calc.finalTotal), marginX + contentW - 3, y + 6, { align: 'right' });
    y += 15;

  } else {
    // A4 Table layout
    const payCols = {
      stage: marginX + 2.5,
      daysRight: marginX + 124,
      pctRight: marginX + 144,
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

    calc.rows.forEach((row: any) => {
      const labelLines = doc.splitTextToSize(row.label, 102) as string[];
      const rowH = Math.max(7.6, labelLines.length * 4 + 3.6);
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
      doc.setTextColor(row.isAlreadyPaid ? 21 : 10, row.isAlreadyPaid ? 128 : 10, row.isAlreadyPaid ? 61 : 10);
      doc.text(labelLines, payCols.stage, textY);

      doc.setFont('ArchMono', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(row.isAlreadyPaid ? 21 : 82, row.isAlreadyPaid ? 128 : 82, row.isAlreadyPaid ? 61 : 82);
      doc.text(row.workingDays, payCols.daysRight, textY, { align: 'right' });
      doc.text(row.percentLabel, payCols.pctRight, textY, { align: 'right' });

      doc.setFont('ArchMono', 'bold');
      doc.setFontSize(8.3);
      doc.setTextColor(row.isAlreadyPaid ? 21 : 10, row.isAlreadyPaid ? 128 : 10, row.isAlreadyPaid ? 61 : 10);
      doc.text(formatCurrency(row.amount), payCols.amountRight, textY, { align: 'right' });

      y += rowH;
      doc.setDrawColor(229, 231, 235);
      doc.setLineWidth(0.2);
      doc.line(marginX, y, marginX + contentW, y);
    });

    // Optional Discount Banner with soft green fill and prominent green text
    if (calc.discountAmount > 0) {
      ensureSpace(8);
      doc.setFillColor(240, 253, 244);
      doc.setDrawColor(21, 128, 61);
      doc.setLineWidth(0.35);
      doc.rect(marginX, y, contentW, 7.5, 'FD');

      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(21, 128, 61);
      doc.text(`СКИДКА ДЛЯ КЛИЕНТА: −${formatCurrency(calc.discountAmount)} (−${calc.discountPercent}%)`, payCols.stage, y + 4.8);

      doc.setFont('ArchMono', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(21, 128, 61);
      doc.text(`До скидки: ${formatCurrency(calc.baseTotal)} → Итог: ${formatCurrency(calc.finalTotal)}`, payCols.amountRight, y + 4.8, { align: 'right' });
      y += 8.5;
    }

    // Total summary bar
    ensureSpace(9);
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
        ? `ИТОГО СО СКИДКОЙ (${calc.safeArea} м² × ${formatCurrency(proposal.ratePerSqm)}/м²)`
        : `ИТОГО ПО ДОГОВОРУ (${calc.safeArea} м² × ${formatCurrency(proposal.ratePerSqm)}/м²)`,
      payCols.stage,
      y + 5.5
    );

    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(9.5);
    doc.text(formatCurrency(calc.finalTotal), payCols.amountRight, y + 5.5, { align: 'right' });

    y += 15;
  }

  // 4. OUTSIDE PROJECT, WHAT YOU GET IN HAND, BONUS
  ensureSpace(35);
  const sectionsToPrint = [
    { title: 'Вне проекта:', text: proposal.outsideProjectNotes || activeTemplate.outsideProjectNotes, isBonus: false },
    { title: 'Что вы получаете на руки:', text: proposal.whatYouGetInHand || activeTemplate.whatYouGetInHand, isBonus: false },
  ];
  if (proposal.bonusNotes) {
    sectionsToPrint.push({ title: 'БОНУС:', text: proposal.bonusNotes, isBonus: true });
  }

  sectionsToPrint.forEach(({ title, text, isBonus }) => {
    if (!text) return;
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

  // 6. SIGNATURE BLOCK (Optional)
  if (proposal.showSignatureBlock) {
    ensureSpace(48);
    doc.setDrawColor(10, 10, 10);
    doc.setLineWidth(0.6);
    doc.line(marginX, y, marginX + contentW, y);
    y += 5;

    const sigColW = (contentW - 14) / 2;
    const rightColX = marginX + sigColW + 14;

    const footerLogo = await drawLimurLogoPdf(doc, marginX, y, 24);

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(82, 82, 82);
    doc.text('Архитектурное проектирование и дизайн интерьеров', marginX, y + footerLogo.heightMm + 3.2);

    doc.setFont('ArchMono', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(10, 10, 10);
    doc.textWithLink('https://limurproject.ru', marginX, y + footerLogo.heightMm + 7.4, {
      url: 'https://limurproject.ru',
    });

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(10, 10, 10);
    doc.text('Согласование заказчика', rightColX, y + 3.2);

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(8);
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

  // 7. FOOTER ON EVERY PAGE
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
    doc.text(isMobile ? 'Mobile' : `Стр. ${p} / ${totalPages}`, marginX + contentW, footerY, { align: 'right' });
  }

  const safeNum = sanitizeFileSegment(proposal.number || '', 'КП');
  const safeObj = sanitizeFileSegment((proposal.objectTitle || '').trim(), 'Объект');
  const suffix = isMobile ? 'mobile' : 'A4';
  const fileName = `${safeNum}_${safeObj}_LIMUR_PROJECT_${suffix}.pdf`;

  const pdfBlob = doc.output('blob');
  triggerBlobDownload(pdfBlob, fileName);

  return fileName;
}
