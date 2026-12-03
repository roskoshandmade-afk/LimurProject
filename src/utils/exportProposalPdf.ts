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
}: ExportProposalPdfParams): Promise<string> {
  const fonts = await loadFonts();

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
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

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 15;
  const contentW = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 20;

  const createdFormatted = formatDate(proposal.createdAt);
  const activeTemplate = STUDIO_KP_TEMPLATES[proposal.templateChoice || 'template_3_stages'] || STUDIO_KP_TEMPLATES.template_3_stages;
  const packageTitle = activeTemplate.title;

  let y = 14;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 18;
      doc.setDrawColor(229, 231, 235);
      doc.setLineWidth(0.25);
      doc.line(marginX, 12, marginX + contentW, 12);
    }
  };

  // 1. MASTHEAD
  doc.setDrawColor(10, 10, 10);
  doc.setLineWidth(0.8);
  doc.line(marginX, y, marginX + contentW, y);
  y += 4;

  const mastheadLogo = await drawLimurLogoPdf(doc, marginX, y, 36);

  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(82, 82, 82);
  doc.text(
    'Студия архитектуры и дизайна интерьера  ·  limurproject.ru',
    marginX,
    y + mastheadLogo.heightMm + 3.4
  );

  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(82, 82, 82);
  doc.text('КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ', marginX + contentW, y + 5.5, { align: 'right' });

  doc.setFont('ArchMono', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(10, 10, 10);
  doc.text(proposal.number, marginX + contentW, y + 11.2, { align: 'right' });

  doc.setFont('ArchMono', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(82, 82, 82);
  doc.text(`от ${createdFormatted}`, marginX + contentW, y + 16, { align: 'right' });

  y += mastheadLogo.heightMm + 6.4;
  doc.setDrawColor(10, 10, 10);
  doc.setLineWidth(0.6);
  doc.line(marginX, y, marginX + contentW, y);
  y += 6;

  // 2. PASSPORT GRID
  const halfW = contentW / 2;
  const padX = 3.5;

  const clientNameText = (proposal.clientName || '').trim();
  const clientPhoneText = (proposal.clientPhone || '').trim();
  const objectTitleText = (proposal.objectTitle || '').trim();
  const objectMetaText = [
    (proposal.city || '').trim(),
    proposal.objectType === 'commercial' ? 'Коммерческое помещение' : 'Жилой интерьер',
  ]
    .filter(Boolean)
    .join(' · ');

  const cleanPkgTitle = activeTemplate.shortTitle.replace(/КП на \d+ этапа/, '').trim() || 'Индивидуальный дизайн-проект';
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

  // 3. SECTION 02: COST ESTIMATE & PAYMENT SCHEDULE
  ensureSpace(46);
  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(10, 10, 10);
  doc.text('02. РАСЧЁТ СТОИМОСТИ И ГРАФИК ПЛАТЕЖЕЙ', marginX, y);

  y += 2.2;
  doc.setDrawColor(17, 24, 39);
  doc.setLineWidth(0.45);
  doc.line(marginX, y, marginX + contentW, y);
  y += 0.5;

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

  // Optional Discount Banner
  if (calc.discountAmount > 0) {
    ensureSpace(7);
    doc.setFillColor(248, 249, 250);
    doc.setDrawColor(209, 213, 219);
    doc.setLineWidth(0.3);
    doc.rect(marginX, y, contentW, 6.5, 'FD');

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(21, 128, 61);
    doc.text(`СКИДКА ДЛЯ КЛИЕНТА: −${formatCurrency(calc.discountAmount)} (−${calc.discountPercent}%)`, payCols.stage, y + 4.3);

    doc.setFont('ArchMono', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(82, 82, 82);
    doc.text(`Сумма до скидки: ${formatCurrency(calc.baseTotal)}`, payCols.amountRight, y + 4.3, { align: 'right' });
    y += 7.5;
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
    const boxH = Math.max(14, 6 + bodyLines.length * 4.2 + 3);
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
    doc.setFontSize(8);
    doc.setTextColor(isBonus ? 21 : 10, isBonus ? 128 : 10, isBonus ? 61 : 10);
    doc.text(title, marginX + 3, y + 4.5);

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(7.8);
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
    const footerY = pageHeight - 10;
    doc.setDrawColor(229, 231, 235);
    doc.setLineWidth(0.25);
    doc.line(marginX, footerY - 4, marginX + contentW, footerY - 4);

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(115, 115, 115);
    doc.text(
      `LI.MUR PROJECT  ·  limurproject.ru  ·  Коммерческое предложение ${proposal.number}`,
      marginX,
      footerY
    );

    doc.setFont('ArchMono', 'normal');
    doc.setFontSize(7.4);
    doc.text(`Стр. ${p} / ${totalPages}`, marginX + contentW, footerY, { align: 'right' });
  }

  const safeNum = sanitizeFileSegment(proposal.number || '', 'КП');
  const safeObj = sanitizeFileSegment((proposal.objectTitle || '').trim(), 'Объект');
  const fileName = `${safeNum}_${safeObj}_LIMUR_PROJECT.pdf`;

  const pdfBlob = doc.output('blob');
  triggerBlobDownload(pdfBlob, fileName);

  return fileName;
}
