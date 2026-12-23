// Sync mark: plan-fact PDF & active KP button (2026-12-23)
import { jsPDF } from 'jspdf';
import liberationRegularUrl from '../assets/fonts/LiberationSans-Regular.ttf';
import liberationBoldUrl from '../assets/fonts/LiberationSans-Bold.ttf';
import monoRegularUrl from '../assets/fonts/JetBrainsMono-Regular.ttf';
import monoBoldUrl from '../assets/fonts/JetBrainsMono-Bold.ttf';
import { Project } from '../types';
import { ClientSnapshot } from './storage';
import {
  formatCurrency,
  formatDate,
  formatTaskPlanActualDates,
  getTodayIso,
} from './calculations';
import { drawLimurLogoPdf } from './drawLimurLogoPdf';

type ExportableProject = Project | ClientSnapshot;

export interface ExportProjectPdfOptions {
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

function sanitizeFileName(name: string): string {
  const cleaned = name
    .replace(/\[ДЕМО\]/gi, 'DEMO')
    .replace(/[<>:"/\\|?*]+/g, '')
    .replace(/\s+/g, '_')
    .trim();
  return cleaned.slice(0, 60) || 'project';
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

function getClientTaskStatus(task: { progress: number; delayReason: string }): {
  label: string;
  textColor: [number, number, number];
  fillColor: [number, number, number];
} {
  const progress = Math.min(100, Math.max(0, Number(task.progress) || 0));
  if (progress === 100) {
    return {
      label: 'Выполнено',
      textColor: [21, 128, 61],
      fillColor: [21, 128, 61],
    };
  }
  if (task.delayReason === 'client') {
    return {
      label: 'Ждём ОС',
      textColor: [180, 83, 9],
      fillColor: [180, 83, 9],
    };
  }
  if (progress > 0) {
    return {
      label: 'В работе',
      textColor: [82, 82, 82],
      fillColor: [15, 15, 15],
    };
  }
  return {
    label: 'Ожидает старта',
    textColor: [82, 82, 82],
    fillColor: [15, 15, 15],
  };
}

export async function exportProjectFinancialPdf(
  project: ExportableProject,
  options: ExportProjectPdfOptions = {}
): Promise<void> {
  const fonts = await loadFonts();
  const isMobile = options.format === 'mobile';

  const pageWidth = isMobile ? 110 : 210;
  const pageHeight = isMobile ? 360 : 297;
  const marginX = isMobile ? 8 : 16;
  const contentW = pageWidth - marginX * 2; // 94mm mobile, 178mm A4
  const bottomLimit = pageHeight - (isMobile ? 16 : 20);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: isMobile ? [pageWidth, pageHeight] : 'a4',
    compress: true,
  });

  // Register embedded local Cyrillic fonts (100% offline, zero external CDN)
  doc.addFileToVFS('ArchSans-Regular.ttf', fonts.sansRegular);
  doc.addFont('ArchSans-Regular.ttf', 'ArchSans', 'normal');
  doc.addFileToVFS('ArchSans-Bold.ttf', fonts.sansBold);
  doc.addFont('ArchSans-Bold.ttf', 'ArchSans', 'bold');
  doc.addFileToVFS('ArchMono-Regular.ttf', fonts.monoRegular);
  doc.addFont('ArchMono-Regular.ttf', 'ArchMono', 'normal');
  doc.addFileToVFS('ArchMono-Bold.ttf', fonts.monoBold);
  doc.addFont('ArchMono-Bold.ttf', 'ArchMono', 'bold');

  const todayIso = getTodayIso();
  const todayFormatted = formatDate(todayIso);

  const safePaymentStages = Array.isArray(project.paymentStages) ? project.paymentStages : [];
  const safeWorkStages = Array.isArray(project.workStages) ? project.workStages : [];

  const contractTotal = safePaymentStages.reduce((acc, s) => acc + (Number(s.amount) || 0), 0);
  const paidTotal = safePaymentStages
    .filter((s) => s.isPaid)
    .reduce((acc, s) => acc + (Number(s.amount) || 0), 0);
  const remainingTotal = Math.max(0, contractTotal - paidTotal);
  const paidPct = contractTotal > 0 ? Math.round((paidTotal / contractTotal) * 100) : 0;
  const paidCount = safePaymentStages.filter((s) => s.isPaid).length;

  const overallProgress = safeWorkStages.length
    ? Math.round(
        safeWorkStages.reduce(
          (acc, ws) => acc + Math.min(100, Math.max(0, Number(ws?.progress) || 0)),
          0
        ) / safeWorkStages.length
      )
    : 0;
  const completedTasksCount = safeWorkStages.filter(
    (ws) => Math.min(100, Math.max(0, Number(ws?.progress) || 0)) >= 100
  ).length;

  let y = isMobile ? 10 : 16;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage(isMobile ? [pageWidth, pageHeight] : 'a4', 'portrait');
      y = isMobile ? 12 : 18;
      // Subtle continuation top rule
      doc.setDrawColor(229, 229, 229);
      doc.setLineWidth(0.25);
      doc.line(marginX, isMobile ? 8 : 12, marginX + contentW, isMobile ? 8 : 12);
    }
  };

  // =========================================================================
  // 1. ARCHITECTURAL MASTHEAD (LI.MUR PROJECT RECTANGULAR BRAND MARK)
  // =========================================================================
  doc.setDrawColor(15, 15, 15);
  doc.setLineWidth(0.8);
  doc.line(marginX, y, marginX + contentW, y);
  y += 3.5;

  const mastheadLogo = await drawLimurLogoPdf(doc, marginX, y, isMobile ? 22 : 30);

  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(isMobile ? 6.6 : 7.8);
  doc.setTextColor(15, 15, 15);
  doc.text('ФИНАНСОВАЯ СВОДКА ПРОЕКТА', marginX + contentW, y + (isMobile ? 4.8 : 7.5), {
    align: 'right',
  });

  doc.setFont('ArchMono', 'normal');
  doc.setFontSize(isMobile ? 6.4 : 8);
  doc.setTextColor(82, 82, 82);
  doc.text(
    `от ${todayFormatted}  ·  limurproject.ru`,
    marginX + contentW,
    y + (isMobile ? 9.0 : 12.8),
    {
      align: 'right',
    }
  );

  y += mastheadLogo.heightMm + (isMobile ? 3 : 3.8);
  doc.setDrawColor(229, 229, 229);
  doc.setLineWidth(0.25);
  doc.line(marginX, y, marginX + contentW, y);
  y += isMobile ? 6 : 8.5;

  // =========================================================================
  // 2. PROJECT PASSPORT
  // =========================================================================
  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(isMobile ? 13 : 17);
  doc.setTextColor(15, 15, 15);
  const titleLines = doc.splitTextToSize(project.name, contentW) as string[];
  doc.text(titleLines, marginX, y);
  y += titleLines.length * (isMobile ? 5.2 : 6.8) + 1.5;

  const metaParts: string[] = [`Статус: ${project.status}`, `Площадь: ${project.areaSqm} м²`];
  if (project.address) {
    metaParts.push(project.address);
  }
  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(isMobile ? 7.4 : 8.5);
  doc.setTextColor(82, 82, 82);
  const metaLines = doc.splitTextToSize(metaParts.join('  ·  '), contentW) as string[];
  doc.text(metaLines, marginX, y);
  y += metaLines.length * (isMobile ? 3.8 : 4.5) + 4;

  // Overall actual readiness bar
  const readinessLabel =
    safeWorkStages.length > 0
      ? isMobile
        ? `ФАКТ. ГОТОВНОСТЬ (${completedTasksCount} ИЗ ${safeWorkStages.length})`
        : `ФАКТИЧЕСКАЯ ГОТОВНОСТЬ ДИЗАЙН-ПРОЕКТА (ВЫПОЛНЕНО ЗАДАЧ: ${completedTasksCount} ИЗ ${safeWorkStages.length})`
      : 'ФАКТИЧЕСКАЯ ГОТОВНОСТЬ ДИЗАЙН-ПРОЕКТА';

  doc.setFont('ArchSans', 'normal');
  doc.setFontSize(isMobile ? 6.8 : 7.5);
  doc.setTextColor(115, 115, 115);
  doc.text(readinessLabel, marginX, y);

  doc.setFont('ArchMono', 'bold');
  doc.setFontSize(isMobile ? 8.5 : 9);
  doc.setTextColor(15, 15, 15);
  doc.text(`${overallProgress}%`, marginX + contentW, y, { align: 'right' });

  y += 2.2;
  doc.setFillColor(236, 236, 233);
  doc.rect(marginX, y, contentW, 2, 'F');
  if (overallProgress > 0) {
    doc.setFillColor(overallProgress === 100 ? 21 : 15, overallProgress === 100 ? 128 : 15, overallProgress === 100 ? 61 : 15);
    doc.rect(marginX, y, (contentW * overallProgress) / 100, 2, 'F');
  }
  y += isMobile ? 6.5 : 9;

  // =========================================================================
  // 3. FINANCIAL KPI GRID (3 COLUMNS ON A4, STACKED ON MOBILE)
  // =========================================================================
  if (isMobile) {
    const kpiRows = [
      {
        label: 'СТОИМОСТЬ ПО КП',
        value: formatPdfCurrency(contractTotal),
        sub: `Этапов оплаты: ${safePaymentStages.length}`,
        color: [15, 15, 15] as [number, number, number],
      },
      {
        label: `ОПЛАЧЕНО (${paidPct}%)`,
        value: formatPdfCurrency(paidTotal),
        sub: `Закрыто этапов: ${paidCount} из ${safePaymentStages.length}`,
        color: [21, 128, 61] as [number, number, number],
      },
      {
        label: 'ОСТАТОК К ОПЛАТЕ',
        value: formatPdfCurrency(remainingTotal),
        sub:
          remainingTotal > 0
            ? `Факт. готовность проекта: ${overallProgress}%`
            : `Оплачен полностью · факт. готовность ${overallProgress}%`,
        color: (remainingTotal > 0 ? [185, 28, 28] : [21, 128, 61]) as [number, number, number],
      },
    ];

    const rowH = 14.5;
    const totalH = kpiRows.length * rowH;
    ensureSpace(totalH + 6);

    doc.setFillColor(247, 247, 246);
    doc.setDrawColor(229, 229, 229);
    doc.setLineWidth(0.25);
    doc.rect(marginX, y, contentW, totalH, 'FD');

    doc.setDrawColor(15, 15, 15);
    doc.setLineWidth(0.5);
    doc.line(marginX, y, marginX + contentW, y);

    kpiRows.forEach((item, idx) => {
      const ry = y + idx * rowH;
      if (idx > 0) {
        doc.setDrawColor(229, 229, 229);
        doc.setLineWidth(0.25);
        doc.line(marginX, ry, marginX + contentW, ry);
      }
      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(82, 82, 82);
      doc.text(item.label, marginX + 3, ry + 5);

      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(6.2);
      doc.setTextColor(115, 115, 115);
      doc.text(item.sub, marginX + 3, ry + 10.6);

      doc.setFont('ArchMono', 'bold');
      doc.setFontSize(10.2);
      doc.setTextColor(item.color[0], item.color[1], item.color[2]);
      doc.text(item.value, marginX + contentW - 3, ry + 8.6, { align: 'right' });
    });

    y += totalH + 1.8;
    doc.setFillColor(229, 229, 229);
    doc.rect(marginX, y, contentW, 1.4, 'F');
    if (paidPct > 0) {
      doc.setFillColor(21, 128, 61);
      doc.rect(marginX, y, (contentW * paidPct) / 100, 1.4, 'F');
    }
    y += 7;
  } else {
    const kpiH = 22;
    const colW = contentW / 3;

    doc.setFillColor(247, 247, 246);
    doc.setDrawColor(229, 229, 229);
    doc.setLineWidth(0.25);
    doc.rect(marginX, y, contentW, kpiH, 'FD');

    doc.line(marginX + colW, y, marginX + colW, y + kpiH);
    doc.line(marginX + colW * 2, y, marginX + colW * 2, y + kpiH);

    doc.setDrawColor(15, 15, 15);
    doc.setLineWidth(0.5);
    doc.line(marginX, y, marginX + contentW, y);

    // Col 1: Total KP
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(82, 82, 82);
    doc.text('СТОИМОСТЬ ПО КП', marginX + 4.5, y + 6.5);
    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(15, 15, 15);
    doc.text(formatPdfCurrency(contractTotal), marginX + 4.5, y + 14.5);
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(115, 115, 115);
    doc.text(`Этапов оплаты: ${safePaymentStages.length}`, marginX + 4.5, y + 19);

    // Col 2: Paid
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(82, 82, 82);
    doc.text(`ОПЛАЧЕНО (${paidPct}%)`, marginX + colW + 4.5, y + 6.5);
    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(21, 128, 61);
    doc.text(formatPdfCurrency(paidTotal), marginX + colW + 4.5, y + 14.5);
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(115, 115, 115);
    doc.text(`Закрыто этапов: ${paidCount} из ${safePaymentStages.length}`, marginX + colW + 4.5, y + 19);

    // Col 3: Remaining
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(82, 82, 82);
    doc.text('ОСТАТОК К ОПЛАТЕ', marginX + colW * 2 + 4.5, y + 6.5);
    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(12.5);
    if (remainingTotal > 0) {
      doc.setTextColor(185, 28, 28);
    } else {
      doc.setTextColor(21, 128, 61);
    }
    doc.text(formatPdfCurrency(remainingTotal), marginX + colW * 2 + 4.5, y + 14.5);
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(115, 115, 115);
    doc.text(
      remainingTotal > 0
        ? `Факт. готовность проекта: ${overallProgress}%`
        : `Оплачен полностью · факт. готовность ${overallProgress}%`,
      marginX + colW * 2 + 4.5,
      y + 19
    );

    y += kpiH + 2;

    doc.setFillColor(229, 229, 229);
    doc.rect(marginX, y, contentW, 1.4, 'F');
    if (paidPct > 0) {
      doc.setFillColor(21, 128, 61);
      doc.rect(marginX, y, (contentW * paidPct) / 100, 1.4, 'F');
    }
    y += 10;
  }

  // =========================================================================
  // 4. SECTION 01: PAYMENT SCHEDULE BY KP
  // =========================================================================
  ensureSpace(26);
  doc.setFont('ArchSans', 'bold');
  doc.setFontSize(isMobile ? 8.6 : 9.5);
  doc.setTextColor(15, 15, 15);
  doc.text('01. ГРАФИК ПЛАТЕЖЕЙ ПО КП', marginX, y);
  y += 2.5;
  doc.setDrawColor(15, 15, 15);
  doc.setLineWidth(0.45);
  doc.line(marginX, y, marginX + contentW, y);
  y += isMobile ? 3.5 : 5;

  if (safePaymentStages.length === 0) {
    y += 4;
    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(isMobile ? 7.5 : 8.5);
    doc.setTextColor(115, 115, 115);
    doc.text('Этапы оплаты не заданы.', marginX + 2, y);
    y += 5;
  } else if (isMobile) {
    safePaymentStages.forEach((ps, idx) => {
      const titleText = `${String(idx + 1).padStart(2, '0')}. ${ps.title}`;
      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(7.6);
      const wrappedTitle = doc.splitTextToSize(titleText, contentW - 4) as string[];
      const cardH = Math.max(15, wrappedTitle.length * 3.8 + 9.5);
      ensureSpace(cardH + 3);

      doc.setFillColor(ps.isPaid ? 245 : 250, ps.isPaid ? 252 : 250, ps.isPaid ? 247 : 250);
      doc.setDrawColor(229, 229, 229);
      doc.setLineWidth(0.25);
      doc.rect(marginX, y, contentW, cardH, 'FD');

      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(15, 15, 15);
      doc.text(wrappedTitle, marginX + 2.5, y + 4.3);

      const bottomY = y + cardH - 3.2;
      const dateStr = ps.isPaid
        ? formatDate(ps.paidDate || ps.dueDate)
        : formatDate(ps.dueDate);

      doc.setFont('ArchMono', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(82, 82, 82);
      doc.text(dateStr, marginX + 2.5, bottomY);

      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(6.8);
      if (ps.isPaid) {
        doc.setTextColor(21, 128, 61);
        doc.text('Оплачено', marginX + 22, bottomY);
      } else {
        doc.setTextColor(185, 28, 28);
        doc.text('Ожидается', marginX + 22, bottomY);
      }

      doc.setFont('ArchMono', 'bold');
      doc.setFontSize(8.4);
      doc.setTextColor(15, 15, 15);
      doc.text(formatPdfCurrency(ps.amount), marginX + contentW - 2.5, bottomY, {
        align: 'right',
      });

      y += cardH + 2;
    });

    ensureSpace(9);
    doc.setDrawColor(15, 15, 15);
    doc.setLineWidth(0.35);
    doc.line(marginX, y, marginX + contentW, y);
    y += 5;

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 15, 15);
    doc.text('Итого по договору КП', marginX + 2, y);

    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(8.8);
    doc.text(formatPdfCurrency(contractTotal), marginX + contentW - 2, y, { align: 'right' });
    y += 4;
  } else {
    const colX = {
      num: marginX + 2,
      title: marginX + 11,
      date: marginX + 106,
      status: marginX + 134,
      amountRight: marginX + contentW - 2,
    };

    doc.setFillColor(247, 247, 246);
    doc.rect(marginX, y - 3.5, contentW, 6.5, 'F');
    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(82, 82, 82);
    doc.text('№', colX.num, y + 0.8);
    doc.text('Наименование этапа', colX.title, y + 0.8);
    doc.text('Срок / Оплата', colX.date, y + 0.8);
    doc.text('Статус', colX.status, y + 0.8);
    doc.text('Сумма', colX.amountRight, y + 0.8, { align: 'right' });

    y += 4;
    doc.setDrawColor(229, 229, 229);
    doc.setLineWidth(0.25);
    doc.line(marginX, y, marginX + contentW, y);

    safePaymentStages.forEach((ps, idx) => {
      const wrappedTitle = doc.splitTextToSize(ps.title, 90) as string[];
      const rowH = Math.max(8.5, wrappedTitle.length * 4.2 + 4);
      ensureSpace(rowH + 4);

      const textY = y + 5;

      doc.setFont('ArchMono', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(115, 115, 115);
      doc.text(String(idx + 1).padStart(2, '0'), colX.num, textY);

      doc.setFont('ArchSans', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 15, 15);
      doc.text(wrappedTitle, colX.title, textY);

      doc.setFont('ArchMono', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(82, 82, 82);
      const dateStr = ps.isPaid
        ? formatDate(ps.paidDate || ps.dueDate)
        : formatDate(ps.dueDate);
      doc.text(dateStr, colX.date, textY);

      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(8);
      if (ps.isPaid) {
        doc.setTextColor(21, 128, 61);
        doc.text('Оплачено', colX.status, textY);
      } else {
        doc.setTextColor(185, 28, 28);
        doc.text('Ожидается', colX.status, textY);
      }

      doc.setFont('ArchMono', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 15, 15);
      doc.text(formatPdfCurrency(ps.amount), colX.amountRight, textY, { align: 'right' });

      y += rowH;
      doc.setDrawColor(235, 235, 232);
      doc.setLineWidth(0.2);
      doc.line(marginX, y, marginX + contentW, y);
    });

    ensureSpace(10);
    doc.setDrawColor(15, 15, 15);
    doc.setLineWidth(0.35);
    doc.line(marginX, y, marginX + contentW, y);
    y += 5.5;

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 15, 15);
    doc.text('Итого по договору КП', colX.title, y);

    doc.setFont('ArchMono', 'bold');
    doc.setFontSize(9.5);
    doc.text(formatPdfCurrency(contractTotal), colX.amountRight, y, { align: 'right' });
    y += 4;
  }

  y += isMobile ? 7 : 9;

  // =========================================================================
  // 5. SECTION 02: WORK STAGES PROGRESS (PLAN & ACTUAL DATES, CLIENT-SAFE)
  // =========================================================================
  if (safeWorkStages.length > 0) {
    ensureSpace(26);
    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(isMobile ? 8.6 : 9.5);
    doc.setTextColor(15, 15, 15);
    doc.text('02. ТЕКУЩИЙ ПРОГРЕСС ПО ЭТАПАМ РАБОТ', marginX, y);
    y += 2.5;
    doc.setDrawColor(15, 15, 15);
    doc.setLineWidth(0.45);
    doc.line(marginX, y, marginX + contentW, y);
    y += isMobile ? 4 : 5;

    const groups = safePaymentStages.map((ps) => {
      const tasks = safeWorkStages.filter((ws) => ws.paymentStageId === ps.id);
      const avg = tasks.length
        ? Math.round(
            tasks.reduce((a, t) => a + Math.min(100, Math.max(0, Number(t.progress) || 0)), 0) /
              tasks.length
          )
        : 0;
      return { title: ps.title, tasks, avg };
    });

    const knownStageIds = new Set(safePaymentStages.map((p) => p.id));
    const extraTasks = safeWorkStages.filter((ws) => !knownStageIds.has(ws.paymentStageId));
    if (extraTasks.length > 0) {
      groups.push({
        title: 'Дополнительные этапы',
        tasks: extraTasks,
        avg: Math.round(
          extraTasks.reduce((a, t) => a + Math.min(100, Math.max(0, Number(t.progress) || 0)), 0) /
            extraTasks.length
        ),
      });
    }

    for (const grp of groups) {
      if (grp.tasks.length === 0) continue;
      ensureSpace(16);

      // Group header bar
      doc.setFillColor(247, 247, 246);
      doc.rect(marginX, y - 1, contentW, isMobile ? 6.5 : 6.8, 'F');
      doc.setFont('ArchSans', 'bold');
      doc.setFontSize(isMobile ? 7.3 : 8);
      doc.setTextColor(15, 15, 15);
      const grpTitle = doc.splitTextToSize(grp.title, contentW - 18) as string[];
      doc.text(grpTitle[0], marginX + 2.5, y + 3.5);

      doc.setFont('ArchMono', 'bold');
      doc.setFontSize(isMobile ? 7.4 : 8);
      doc.text(`${grp.avg}%`, marginX + contentW - 2.5, y + 3.5, { align: 'right' });

      y += isMobile ? 7 : 7.5;

      for (const task of grp.tasks) {
        const taskProgress = Math.min(100, Math.max(0, Number(task.progress) || 0));
        const dates = formatTaskPlanActualDates(task);
        const status = getClientTaskStatus({
          progress: taskProgress,
          delayReason: task.delayReason,
        });

        if (isMobile) {
          doc.setFont('ArchSans', 'normal');
          doc.setFontSize(7.4);
          const taskTitleLines = doc.splitTextToSize(task.title, contentW - 16) as string[];

          doc.setFont('ArchMono', 'normal');
          doc.setFontSize(6.3);
          const datesLines = doc.splitTextToSize(dates.combined, contentW - 4) as string[];

          const titleBlockH = taskTitleLines.length * 3.5;
          const datesBlockH = datesLines.length * 3.1;
          const rowH = Math.max(15, 3.2 + titleBlockH + 1.0 + datesBlockH + 6.6);
          ensureSpace(rowH + 2);

          // Top row: task title + percentage (never clipped)
          doc.setFont('ArchSans', 'normal');
          doc.setFontSize(7.4);
          doc.setTextColor(15, 15, 15);
          doc.text(taskTitleLines, marginX + 2, y + 3.6);

          doc.setFont('ArchMono', 'bold');
          doc.setFontSize(7.4);
          doc.setTextColor(15, 15, 15);
          doc.text(`${taskProgress}%`, marginX + contentW - 2, y + 3.6, { align: 'right' });

          // Second row: Plan & Actual dates (never copies plan into actual)
          const datesY = y + 3.6 + titleBlockH + 0.6;
          doc.setFont('ArchMono', 'normal');
          doc.setFontSize(6.3);
          doc.setTextColor(115, 115, 115);
          doc.text(datesLines, marginX + 2, datesY);

          // Bottom row: Status text + mini bar
          const statusY = datesY + datesBlockH + 1.2;
          doc.setFont('ArchSans', 'bold');
          doc.setFontSize(6.6);
          doc.setTextColor(status.textColor[0], status.textColor[1], status.textColor[2]);
          doc.text(status.label, marginX + 2, statusY);

          const barX = marginX + 31;
          const barW = contentW - 33;
          doc.setFillColor(236, 236, 233);
          doc.rect(barX, statusY - 2.0, barW, 1.8, 'F');
          if (taskProgress > 0) {
            doc.setFillColor(status.fillColor[0], status.fillColor[1], status.fillColor[2]);
            doc.rect(barX, statusY - 2.0, (barW * taskProgress) / 100, 1.8, 'F');
          }

          y += rowH;
          doc.setDrawColor(238, 238, 235);
          doc.setLineWidth(0.18);
          doc.line(marginX + 1, y, marginX + contentW, y);
        } else {
          // A4 two-line task row so title, Plan/Actual dates, status, bar, and % never collide or clip
          doc.setFont('ArchSans', 'normal');
          doc.setFontSize(8.1);
          const taskTitleLines = doc.splitTextToSize(task.title, 112) as string[];

          doc.setFont('ArchMono', 'normal');
          doc.setFontSize(6.9);
          const datesLines = doc.splitTextToSize(dates.combined, 112) as string[];

          const titleBlockH = taskTitleLines.length * 3.8;
          const datesBlockH = datesLines.length * 3.3;
          const rowH = Math.max(11.2, 3.8 + titleBlockH + 0.6 + datesBlockH + 2.0);
          ensureSpace(rowH + 2);

          const topTextY = y + 4.4;

          doc.setFont('ArchSans', 'normal');
          doc.setFontSize(8.1);
          doc.setTextColor(15, 15, 15);
          doc.text(taskTitleLines, marginX + 4, topTextY);

          // Line 2 under task title: Plan & Actual dates
          const datesY = topTextY + titleBlockH + 0.4;
          doc.setFont('ArchMono', 'normal');
          doc.setFontSize(6.9);
          doc.setTextColor(115, 115, 115);
          doc.text(datesLines, marginX + 4, datesY);

          // Right side: status label, progress bar, percentage (generous gutters)
          doc.setFont('ArchSans', 'bold');
          doc.setFontSize(7.3);
          doc.setTextColor(status.textColor[0], status.textColor[1], status.textColor[2]);
          doc.text(status.label, marginX + 144, topTextY, { align: 'right' });

          const barX = marginX + 147;
          const barW = 17;
          doc.setFillColor(236, 236, 233);
          doc.rect(barX, topTextY - 2.1, barW, 1.8, 'F');
          if (taskProgress > 0) {
            doc.setFillColor(status.fillColor[0], status.fillColor[1], status.fillColor[2]);
            doc.rect(barX, topTextY - 2.1, (barW * taskProgress) / 100, 1.8, 'F');
          }

          doc.setFont('ArchMono', 'bold');
          doc.setFontSize(7.6);
          doc.setTextColor(15, 15, 15);
          doc.text(`${taskProgress}%`, marginX + contentW - 2, topTextY, { align: 'right' });

          y += rowH;
          doc.setDrawColor(238, 238, 235);
          doc.setLineWidth(0.18);
          doc.line(marginX + 2, y, marginX + contentW, y);
        }
      }

      y += isMobile ? 2.5 : 3;
    }
  }

  // =========================================================================
  // 6. SECTION 03: PROJECT LINKS (CLICKABLE IN PDF)
  // =========================================================================
  const linksList = [
    { label: 'Коммерческое предложение (КП)', url: project.links.proposalUrl },
    { label: 'Обмерный план', url: project.links.measurementUrl },
    { label: 'Папка с материалами проекта', url: project.links.folderUrl },
  ].filter((item) => item.url && item.url.trim().length > 0);

  if (linksList.length > 0) {
    y += 5;
    ensureSpace(14 + linksList.length * (isMobile ? 9 : 6.5));

    doc.setFont('ArchSans', 'bold');
    doc.setFontSize(isMobile ? 8.6 : 9.5);
    doc.setTextColor(15, 15, 15);
    doc.text('03. ДОКУМЕНТЫ И МАТЕРИАЛЫ ПРОЕКТА', marginX, y);
    y += 2.5;
    doc.setDrawColor(15, 15, 15);
    doc.setLineWidth(0.45);
    doc.line(marginX, y, marginX + contentW, y);
    y += isMobile ? 4.5 : 5.5;

    for (const item of linksList) {
      const href = normalizeUrl(item.url.trim());
      if (isMobile) {
        ensureSpace(9.5);
        doc.setFont('ArchSans', 'bold');
        doc.setFontSize(7.4);
        doc.setTextColor(15, 15, 15);
        doc.text(item.label, marginX + 1, y);
        y += 3.6;

        doc.setFont('ArchMono', 'normal');
        doc.setFontSize(6.6);
        doc.setTextColor(82, 82, 82);
        const displayUrl = href.length > 50 ? `${href.slice(0, 47)}...` : href;
        doc.textWithLink(displayUrl, marginX + 1, y, { url: href });
        y += 4.8;
      } else {
        doc.setFont('ArchSans', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(15, 15, 15);
        doc.text(item.label, marginX + 2, y);

        doc.setFont('ArchMono', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(82, 82, 82);
        const displayUrl = href.length > 62 ? `${href.slice(0, 59)}...` : href;
        doc.textWithLink(displayUrl, marginX + 68, y, { url: href });
        y += 6;
      }
    }
  }

  // =========================================================================
  // 7. EDITORIAL FOOTER ON EVERY PAGE
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const footerY = pageHeight - (isMobile ? 8 : 11);
    doc.setDrawColor(229, 229, 229);
    doc.setLineWidth(0.25);
    doc.line(marginX, footerY - (isMobile ? 3.2 : 4), marginX + contentW, footerY - (isMobile ? 3.2 : 4));

    doc.setFont('ArchSans', 'normal');
    doc.setFontSize(isMobile ? 6.2 : 7.5);
    doc.setTextColor(115, 115, 115);
    doc.text(
      isMobile
        ? `LI.MUR PROJECT  ·  Отчёт от ${todayFormatted}`
        : `LI.MUR PROJECT  ·  limurproject.ru  ·  Отчёт для заказчика от ${todayFormatted}`,
      marginX,
      footerY
    );

    doc.setFont('ArchMono', 'normal');
    doc.setFontSize(isMobile ? 6.2 : 7.5);
    doc.text(isMobile ? 'Mobile' : `Стр. ${p} / ${totalPages}`, marginX + contentW, footerY, {
      align: 'right',
    });
  }

  const suffix = isMobile ? '_mobile' : '_A4';
  const fileName = `LIMUR_PROJECT_Отчет_${sanitizeFileName(project.name)}_${todayIso}${suffix}.pdf`;
  try {
    const pdfBlob = doc.output('blob');
    triggerBlobDownload(pdfBlob, fileName);
  } catch {
    doc.save(fileName);
  }
}
