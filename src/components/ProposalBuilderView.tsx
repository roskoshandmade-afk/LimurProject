import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileText,
  FolderKanban,
  Loader2,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import {
  CommercialProposal,
  CommercialProposalStatus,
  CommercialProposalTemplateChoice,
} from '../types';
import { formatCurrency, formatDate } from '../utils/calculations';
import { exportProposalPdf } from '../utils/exportProposalPdf';
import { LimurLogo } from './LimurLogo';

interface ProposalBuilderViewProps {
  proposals: CommercialProposal[];
  projects: any[];
  activeProposalId: string | null;
  onSelectProposal: (id: string) => void;
  onCreateProposal: () => void;
  onUpdateProposal: (updated: CommercialProposal) => void;
  onRequestDeleteProposal: (proposal: CommercialProposal) => void;
  onConvertToProject: (proposal: CommercialProposal) => void;
  onOpenConvertedProject: (projectId: string) => void;
  onNotify?: (msg: string, type?: 'default' | 'error') => void;
}

export interface StudioKpTemplateDefinition {
  id: CommercialProposalTemplateChoice;
  title: string;
  shortTitle: string;
  defaultRate: number;
  durationLabel: string;
  summary: string;
  deliverables: string[];
  outsideProjectNotes: string;
  whatYouGetInHand: string;
  bonusNotes?: string;
}

export const STUDIO_KP_TEMPLATES: Record<CommercialProposalTemplateChoice, StudioKpTemplateDefinition> = {
  template_3_stages: {
    id: 'template_3_stages',
    title: 'КП на 3 этапа (средний метраж, до 100 м² · 2 500 ₽/м²)',
    shortTitle: 'КП на 3 этапа',
    defaultRate: 2500,
    durationLabel: '1 месяц (полное исполнение: от 30 до 50 дней)',
    summary: 'Классический полный дизайн-проект с разбивкой на 3 этапа (30% / 50% / 20%). Выезд для замеров 10 000 ₽.',
    deliverables: [
      'Концептуальное предложение на базе аналогов по каждой зоне',
      'Комплект дизайн-проекта (план обмерный, схема планировочных решений при наличии зонирующих простенков, расстановка мебельного оборудования, привязка сантехнического оборудования)',
      'Выезд по салонам (подбор плитки, сантехники, отделочного материала) и 3D-визуализация санузлов и зоны кухни для закупки основного материала и понимания общего стилистического вектора',
      'Отрисовка всех помещений в 3D-формате + правки и корректировки в рамках оговоренной концепции',
      'Комплект дизайн-проекта в полном объёме и ведомость использованного оборудования и материалов',
    ],
    outsideProjectNotes: 'выезд на объект для консультации и замеров; выезд по салонам и подбор позиций в процессе работы над проектом; выезд на объект после утверждения проекта (для обсуждения реализации со строительной бригадой).',
    whatYouGetInHand: 'Печать проектного альбома в двух экземплярах. Альбом дизайн-проекта включает графические и текстовые материалы, отражающие концепцию, планировочные и стилистические решения, а также схемы размещения оборудования и элементов интерьера, ведомость использованного оборудования и материалов и 3D-визуализации всех помещений.',
  },
  template_2_stages: {
    id: 'template_2_stages',
    title: 'КП на 2 этапа (новое · 50% / 50%)',
    shortTitle: 'КП на 2 этапа',
    defaultRate: 2500,
    durationLabel: '1 месяц (30 дней)',
    summary: 'Ускоренный формат работы с оплатой 50% / 50% и полной проектной частью.',
    deliverables: [
      'Концептуальное предложение на базе аналогов по каждой зоне',
      'Комплект дизайн-проекта (план обмерный, схема планировочных рекомендаций / монтаж новых простенков для зонирования, расстановка мебельного оборудования, привязка сантехнического оборудования)',
      'Выезд по салонам для подбора отделочных материалов (удалённый формат обсуждения при необходимости)',
      'Коллажи (mood board: стиль + реальные материалы и позиции — свет, мебель, декор) и печать черновой части',
      'Подготовка всей рабочей документации, отрисовка всех помещений в 3D-формате и ведомость материалов',
    ],
    outsideProjectNotes: 'выезд на объект для консультации и замеров; выезд по салонам и подбор позиций в процессе работы над проектом; выезд на объект после утверждения проекта (для обсуждения реализации со строительной бригадой).',
    whatYouGetInHand: 'Печать проектного альбома в двух экземплярах. Альбом дизайн-проекта включает графические и текстовые материалы, отражающие концепцию, планировочные и стилистические решения, а также схемы размещения оборудования и элементов интерьера, ведомость использованного оборудования и материалов и 3D-визуализации всех помещений.',
    bonusNotes: 'Консультация и выезд компетентных специалистов, с которыми мы уже не раз сотрудничали (двери, современное освещение + потолки, декоративщики и т. д.).',
  },
};

const STATUS_META: Record<
  CommercialProposalStatus,
  { label: string; textClass: string; borderClass: string; bgClass: string }
> = {
  draft: {
    label: 'Черновик',
    textClass: 'text-[#525252]',
    borderClass: 'border-[#D4D4D4]',
    bgClass: 'bg-[#F8F9FA]',
  },
  sent: {
    label: 'Отправлено',
    textClass: 'text-[#B45309]',
    borderClass: 'border-[#F59E0B]',
    bgClass: 'bg-[#FFFBEB]',
  },
  approved: {
    label: 'Согласовано',
    textClass: 'text-[#15803D]',
    borderClass: 'border-[#15803D]',
    bgClass: 'bg-[#F0FDF4]',
  },
};

export interface CalculatedPaymentRow {
  key: string;
  label: string;
  percentLabel: string;
  workingDays: string;
  amount: number;
  isAdvance?: boolean;
}

export function calculateProposalSchedule(proposal: CommercialProposal): {
  safeArea: number;
  baseTotal: number;
  finalTotal: number;
  discountAmount: number;
  discountPercent: number;
  effectiveAdvance: number;
  advanceExceedsStage1: boolean;
  totalWorkingDays: number;
  rows: CalculatedPaymentRow[];
} {
  const safeArea = Math.max(1, Number(proposal.areaSqm) || 0);
  const safeRate = Math.max(0, Number(proposal.ratePerSqm) || 0);
  const baseTotal = Math.round(safeArea * safeRate);
  const finalTotal = Math.max(0, Math.round(Number(proposal.finalContractTotal) || 0));
  const discountAmount = Math.max(0, baseTotal - finalTotal);
  const discountPercent =
    baseTotal > 0 && discountAmount > 0 ? Math.round((discountAmount / baseTotal) * 1000) / 10 : 0;

  const rawAdvance = proposal.hasMeasurementAdvance
    ? Math.max(0, Math.round(Number(proposal.measurementAdvanceAmount) || 0))
    : 0;
  const effectiveAdvance = Math.min(finalTotal, rawAdvance);

  const is2Stages = proposal.templateChoice === 'template_2_stages';
  const totalWorkingDays = is2Stages ? 30 : 35;

  const rows: CalculatedPaymentRow[] = [];
  let advanceExceedsStage1 = false;

  if (proposal.hasMeasurementAdvance && effectiveAdvance > 0) {
    rows.push({
      key: 'advance',
      label: 'Выезд для замеров и составления КП (в дальнейшем эта сумма входит в часть аванса)',
      percentLabel: 'Замеры',
      workingDays: '1–3 р.д.',
      amount: effectiveAdvance,
      isAdvance: true,
    });
  }

  if (is2Stages) {
    const rawStage1 = Math.round(finalTotal * 0.5);
    const rawStage2 = Math.max(0, finalTotal - rawStage1);

    if (effectiveAdvance > rawStage1) {
      advanceExceedsStage1 = true;
    }

    const stage1 = Math.max(0, rawStage1 - effectiveAdvance);
    const stage2 = Math.max(0, finalTotal - effectiveAdvance - stage1);

    rows.push(
      {
        key: 'stage1',
        label:
          effectiveAdvance > 0
            ? 'Этап I: аванс 50% (15 дней) — концепция, планировка, обмерный план, расстановка мебели, сантехника, выезд по салонам и 3D (за вычетом замеров)'
            : 'Этап I: аванс 50% (15 дней) — концепция, планировка, обмерный план, расстановка мебели, сантехника, выезд по салонам и 3D',
        percentLabel: '50%',
        workingDays: '15 р.д.',
        amount: stage1,
      },
      {
        key: 'stage2',
        label: 'Этап II: аванс 50% (15 дней) — вся рабочая документация, 3D-визуализации всех помещений, схема привязки освещения, утверждение и альбом в 2 экз.',
        percentLabel: '50%',
        workingDays: '15 р.д.',
        amount: stage2,
      }
    );
  } else {
    // 3 stages
    const rawStage1 = Math.round(finalTotal * 0.3);
    const rawStage2 = Math.round(finalTotal * 0.5);
    const rawStage3 = Math.max(0, finalTotal - rawStage1 - rawStage2);

    if (effectiveAdvance > rawStage1) {
      advanceExceedsStage1 = true;
    }

    const stage1 = Math.max(0, rawStage1 - effectiveAdvance);
    const excessAfter1 = Math.max(0, effectiveAdvance - rawStage1);
    const stage2 = Math.max(0, rawStage2 - excessAfter1);
    const stage3 = Math.max(0, finalTotal - effectiveAdvance - stage1 - stage2);

    rows.push(
      {
        key: 'stage1',
        label:
          effectiveAdvance > 0
            ? 'Этап I: аванс 30% (~10 дней) − 10 000 ₽ (концепция, планировка, мебель, сантехника, выезд по салонам, 3D санузлов и кухни)'
            : 'Этап I: аванс 30% (~10 дней) — концепция, планировка, мебель, сантехника, выезд по салонам, 3D санузлов и кухни',
        percentLabel: '30%',
        workingDays: '10 р.д.',
        amount: stage1,
      },
      {
        key: 'stage2',
        label: 'Этап II: аванс 50% (~10 дней) — отрисовка всех помещений в 3D-формате, правки и утверждение 3D, контрольный выезд в салоны',
        percentLabel: '50%',
        workingDays: '10 р.д.',
        amount: stage2,
      },
      {
        key: 'stage3',
        label: 'Этап III: аванс 20% остаток (~10 дней) — комплект дизайн-проекта в полном объёме, ведомость оборудования, печать альбома в 2 экз.',
        percentLabel: '20%',
        workingDays: '10 р.д.',
        amount: stage3,
      }
    );
  }

  return {
    safeArea,
    baseTotal,
    finalTotal,
    discountAmount,
    discountPercent,
    effectiveAdvance,
    advanceExceedsStage1,
    totalWorkingDays,
    rows,
  };
}

export const ProposalBuilderView: React.FC<ProposalBuilderViewProps> = ({
  proposals,
  projects,
  activeProposalId,
  onSelectProposal,
  onCreateProposal,
  onUpdateProposal,
  onRequestDeleteProposal,
  onConvertToProject,
  onOpenConvertedProject,
  onNotify,
}) => {
  const [mobilePane, setMobilePane] = useState<'editor' | 'preview'>('editor');
  const [newDeliverableText, setNewDeliverableText] = useState('');
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [isBudgetSectionOpen, setIsBudgetSectionOpen] = useState(true);

  const activeProposal = useMemo(() => {
    if (!proposals.length) return null;
    if (activeProposalId) {
      const found = proposals.find((p) => p.id === activeProposalId);
      if (found) return found;
    }
    return proposals[0];
  }, [proposals, activeProposalId]);

  const calc = useMemo(() => {
    if (!activeProposal) return null;
    return calculateProposalSchedule(activeProposal);
  }, [activeProposal]);

  const linkedProject = useMemo(() => {
    if (!activeProposal?.convertedProjectId) return null;
    return projects.find((p) => p.id === activeProposal.convertedProjectId) || null;
  }, [activeProposal, projects]);

  const handlePatch = (patch: Partial<CommercialProposal>) => {
    if (!activeProposal) return;
    onUpdateProposal({ ...activeProposal, ...patch });
  };

  const handleAreaOrRateChange = (nextAreaRaw: number, nextRateRaw: number) => {
    if (!activeProposal) return;
    const nextArea = Math.max(0, nextAreaRaw);
    const nextRate = Math.max(0, nextRateRaw);
    const effectiveArea = Math.max(1, nextArea);
    const nextBase = Math.round(effectiveArea * nextRate);
    const preservedDiscount = Math.min(nextBase, Math.max(0, activeProposal.discountAmount || 0));
    const nextFinal = Math.max(0, nextBase - preservedDiscount);

    onUpdateProposal({
      ...activeProposal,
      areaSqm: nextArea,
      ratePerSqm: nextRate,
      discountAmount: preservedDiscount,
      finalContractTotal: nextFinal,
    });
  };

  const handleTemplateSelect = (choice: CommercialProposalTemplateChoice) => {
    if (!activeProposal) return;
    const def = STUDIO_KP_TEMPLATES[choice];
    const effectiveArea = Math.max(1, Number(activeProposal.areaSqm) || 0);
    const nextTotal = Math.round(effectiveArea * def.defaultRate);

    onUpdateProposal({
      ...activeProposal,
      templateChoice: choice,
      ratePerSqm: def.defaultRate,
      customDeliverables: [...def.deliverables],
      outsideProjectNotes: def.outsideProjectNotes,
      whatYouGetInHand: def.whatYouGetInHand,
      bonusNotes: def.bonusNotes,
      discountAmount: 0,
      finalContractTotal: nextTotal,
    });
  };

  const handleFinalContractChange = (rawFinal: number) => {
    if (!activeProposal) return;
    const effectiveArea = Math.max(1, Number(activeProposal.areaSqm) || 0);
    const baseTotal = Math.round(effectiveArea * Math.max(0, activeProposal.ratePerSqm || 0));
    const nextFinal = Math.max(0, Math.round(rawFinal || 0));
    const nextDiscount = Math.max(0, baseTotal - nextFinal);

    onUpdateProposal({
      ...activeProposal,
      finalContractTotal: nextFinal,
      discountAmount: nextDiscount,
    });
  };

  const handleAddDeliverable = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProposal) return;
    const trimmed = newDeliverableText.trim();
    if (!trimmed) return;
    onUpdateProposal({
      ...activeProposal,
      customDeliverables: [...activeProposal.customDeliverables, trimmed],
    });
    setNewDeliverableText('');
  };

  const handleUpdateDeliverable = (index: number, value: string) => {
    if (!activeProposal) return;
    const next = [...activeProposal.customDeliverables];
    next[index] = value;
    onUpdateProposal({ ...activeProposal, customDeliverables: next });
  };

  const handleRemoveDeliverable = (index: number) => {
    if (!activeProposal) return;
    onUpdateProposal({
      ...activeProposal,
      customDeliverables: activeProposal.customDeliverables.filter((_, idx) => idx !== index),
    });
  };

  const handleDownloadPdf = async () => {
    if (!activeProposal || !calc || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const activeTemplate = STUDIO_KP_TEMPLATES[activeProposal.templateChoice || 'template_3_stages'];
      await exportProposalPdf({
        proposal: activeProposal,
        packageTitle: activeTemplate?.title || 'КП студии',
        calc,
      });
      onNotify?.('PDF-файл КП скачан');
    } catch (err) {
      onNotify?.(
        err instanceof Error
          ? `Не удалось сформировать PDF: ${err.message}`
          : 'Не удалось сформировать PDF-файл КП',
        'error'
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handlePrintPdf = () => {
    if (!activeProposal) return;
    const previousTitle = document.title;
    const safeObj = activeProposal.objectTitle.trim() || 'Дизайн-проект';
    document.title = `LIMUR PROJECT — ${activeProposal.number} — ${safeObj}`;
    try {
      window.print();
    } catch {
      onNotify?.('Печать ограничена в окне предпросмотра — используйте кнопку «Скачать PDF»', 'error');
    }
    window.setTimeout(() => {
      document.title = previousTitle;
    }, 300);
  };

  if (!activeProposal || !calc) {
    return (
      <div className="border border-[#E5E7EB] bg-[#F8F9FA] px-6 py-16 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center border border-[#111827] bg-white text-[#0A0A0A]">
          <FileText className="h-5 w-5" />
        </div>
        <h2 className="mt-4 text-lg font-semibold tracking-tight text-[#0A0A0A]">
          Коммерческие предложения пока не созданы
        </h2>
        <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[#525252]">
          Сформируйте первое архитектурное КП в фирменном стиле LI.MUR PROJECT.
        </p>
        <button
          type="button"
          onClick={onCreateProposal}
          className="mt-6 inline-flex h-10 items-center gap-2 bg-[#0A0A0A] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#262626]"
        >
          <Plus className="h-4 w-4" />
          Создать первое КП
        </button>
      </div>
    );
  }

  const activeTemplate = STUDIO_KP_TEMPLATES[activeProposal.templateChoice || 'template_3_stages'] || STUDIO_KP_TEMPLATES.template_3_stages;
  const areaInvalid = !activeProposal.areaSqm || activeProposal.areaSqm <= 0;

  return (
    <div className="kp-print-root space-y-6">
      {/* TOP TOOLBAR */}
      <section className="no-print border border-[#E5E7EB] bg-[#F8F9FA] p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[#0A0A0A]">
              Конструктор коммерческих предложений LI.MUR PROJECT
            </h1>
            <p className="mt-0.5 text-xs text-[#525252]">
              Выбор эталонного шаблона КП, расчёт сметы и экспортируемый PDF формата А4
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onCreateProposal}
              className="flex h-9 items-center gap-1.5 border border-[#111827] bg-white px-3.5 text-xs font-semibold text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Новое КП
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloadingPdf || areaInvalid}
              className="flex h-9 items-center gap-1.5 border border-[#111827] bg-[#111827] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#262626] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {downloadingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              {downloadingPdf ? 'Генерация PDF...' : 'Скачать PDF'}
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="flex h-9 items-center gap-1.5 border border-[#111827] bg-white px-3 text-xs font-medium text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              Печать
            </button>

            {linkedProject ? (
              <button
                type="button"
                onClick={() => onOpenConvertedProject(linkedProject.id)}
                className="flex h-9 items-center gap-1.5 border border-[#15803D] bg-[#15803D] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#166534] whitespace-nowrap shrink-0"
              >
                <FolderKanban className="h-3.5 w-3.5" />
                Открыть проект в студии
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onConvertToProject(activeProposal)}
                disabled={areaInvalid}
                className="flex h-9 items-center gap-1.5 bg-[#0A0A0A] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#262626] disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <span>Согласовано → Создать объект в студии</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Proposals Selector Strip */}
        <div className="mt-4 flex flex-col gap-3 border-t border-[#E5E7EB] pt-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
            {proposals.map((item) => {
              const isSelected = item.id === activeProposal.id;
              const statusInfo = STATUS_META[item.status];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectProposal(item.id)}
                  className={`flex min-h-[42px] shrink-0 items-center gap-3 border px-3 py-1.5 text-left transition-colors ${
                    isSelected
                      ? 'border-[#111827] bg-[#111827] text-white'
                      : 'border-[#E5E7EB] bg-white text-[#0A0A0A] hover:border-[#111827]'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <span className="font-mono tabular-nums">{item.number}</span>
                      <span
                        className={`text-[11px] font-medium ${
                          isSelected
                            ? item.status === 'approved'
                              ? 'text-[#86EFAC]'
                              : item.status === 'sent'
                              ? 'text-[#FCD34D]'
                              : 'text-[#D4D4D4]'
                            : statusInfo.textClass
                        }`}
                      >
                        · {statusInfo.label}
                      </span>
                    </div>
                    <div
                      className={`max-w-[190px] truncate text-[11px] ${
                        isSelected ? 'text-[#D4D4D4]' : 'text-[#525252]'
                      }`}
                    >
                      {item.objectTitle.trim() || 'Новый объект'} ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatCurrency(item.finalContractTotal)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              className="flex items-center border border-[#E5E7EB] bg-white p-0.5"
              role="group"
              aria-label="Статус КП"
            >
              {(['draft', 'sent', 'approved'] as CommercialProposalStatus[]).map((st) => {
                const isActive = activeProposal.status === st;
                const activeStyle =
                  st === 'approved'
                    ? 'bg-[#15803D] text-white'
                    : st === 'sent'
                    ? 'bg-[#D97706] text-white'
                    : 'bg-[#111827] text-white';
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => handlePatch({ status: st })}
                    className={`px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      isActive ? activeStyle : 'text-[#525252] hover:text-[#0A0A0A]'
                    }`}
                  >
                    {STATUS_META[st].label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onRequestDeleteProposal(activeProposal)}
              className="flex h-9 items-center gap-1.5 border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#525252] transition-colors hover:border-[#DC2626] hover:text-[#DC2626] whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Удалить КП
            </button>
          </div>
        </div>
      </section>

      {/* Mobile Pane Toggle (< lg) */}
      <div className="no-print flex border border-[#111827] bg-[#F8F9FA] p-0.5 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePane('editor')}
          className={`flex-1 py-2.5 text-xs font-semibold transition-colors ${
            mobilePane === 'editor' ? 'bg-[#111827] text-white' : 'text-[#525252]'
          }`}
        >
          Редактор КП
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('preview')}
          className={`flex-1 py-2.5 text-xs font-semibold transition-colors ${
            mobilePane === 'preview' ? 'bg-[#111827] text-white' : 'text-[#525252]'
          }`}
        >
          Предпросмотр листа А4
        </button>
      </div>

      {/* MAIN TWO-COLUMN WORKSPACE */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN: Builder Form (No Print) */}
        <div
          className={`no-print space-y-6 lg:col-span-5 ${
            mobilePane === 'preview' ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* 1. Object Passport & Client */}
          <div className="border border-[#E5E7EB] bg-white p-5">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h2 className="text-sm font-semibold text-[#0A0A0A]">
                01. Паспорт объекта и заказчик
              </h2>
              <span className="font-mono text-xs tabular-nums text-[#525252]">
                {activeProposal.number}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#111827]">
                  ФИО клиента
                </label>
                <input
                  type="text"
                  value={activeProposal.clientName}
                  onChange={(e) => handlePatch({ clientName: e.target.value })}
                  placeholder="Иван Петров"
                  className="h-10 w-full border border-[#E5E7EB] bg-white px-3 text-xs text-[#0A0A0A] focus:border-[#111827] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#111827]">
                  Телефон / мессенджер
                </label>
                <input
                  type="text"
                  value={activeProposal.clientPhone}
                  onChange={(e) => handlePatch({ clientPhone: e.target.value })}
                  placeholder="+7 (999) 000-00-00"
                  className="h-10 w-full border border-[#E5E7EB] bg-white px-3 text-xs text-[#0A0A0A] focus:border-[#111827] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#111827]">
                  Город
                </label>
                <input
                  type="text"
                  value={activeProposal.city}
                  onChange={(e) => handlePatch({ city: e.target.value })}
                  placeholder="Москва"
                  className="h-10 w-full border border-[#E5E7EB] bg-white px-3 text-xs text-[#0A0A0A] focus:border-[#111827] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#111827]">
                  Название ЖК / объекта
                </label>
                <input
                  type="text"
                  value={activeProposal.objectTitle}
                  onChange={(e) => handlePatch({ objectTitle: e.target.value })}
                  placeholder="ЖК Лазурный берег, кв. 42"
                  className="h-10 w-full border border-[#E5E7EB] bg-white px-3 text-xs text-[#0A0A0A] focus:border-[#111827] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-[#111827]">
                  Тип объекта
                </label>
                <div className="grid grid-cols-2 border border-[#111827] bg-[#F8F9FA] p-0.5">
                  <button
                    type="button"
                    onClick={() => handlePatch({ objectType: 'residential' })}
                    className={`py-2 text-xs font-medium transition-colors ${
                      activeProposal.objectType === 'residential'
                        ? 'bg-[#111827] text-white'
                        : 'text-[#525252] hover:text-[#0A0A0A]'
                    }`}
                  >
                    Жилой интерьер
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePatch({ objectType: 'commercial' })}
                    className={`py-2 text-xs font-medium transition-colors ${
                      activeProposal.objectType === 'commercial'
                        ? 'bg-[#111827] text-white'
                        : 'text-[#525252] hover:text-[#0A0A0A]'
                    }`}
                  >
                    Коммерческое помещение
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#111827]">
                  Площадь по обмерному плану, м²
                </label>
                <input
                  type="number"
                  min={1}
                  step="0.1"
                  value={activeProposal.areaSqm || ''}
                  onChange={(e) =>
                    handleAreaOrRateChange(
                      Math.max(0, parseFloat(e.target.value) || 0),
                      activeProposal.ratePerSqm
                    )
                  }
                  className={`h-10 w-full border px-3 font-mono text-xs tabular-nums focus:outline-none ${
                    areaInvalid
                      ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]'
                      : 'border-[#E5E7EB] bg-white text-[#0A0A0A] focus:border-[#111827]'
                  }`}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#111827]">
                  Дата КП
                </label>
                <input
                  type="date"
                  value={activeProposal.createdAt}
                  onChange={(e) => handlePatch({ createdAt: e.target.value })}
                  className="h-10 w-full border border-[#E5E7EB] bg-white px-3 font-mono text-xs tabular-nums text-[#0A0A0A] focus:border-[#111827] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-[#111827]">
                  Ссылка на обмерный план (PDF / Облако)
                </label>
                <input
                  type="text"
                  value={activeProposal.measurementPlanUrl}
                  onChange={(e) => handlePatch({ measurementPlanUrl: e.target.value })}
                  placeholder="https://disk.yandex.ru/..."
                  className="h-10 w-full border border-[#E5E7EB] bg-white px-3 text-xs text-[#0A0A0A] focus:border-[#111827] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* 2. Selection of the Two Studio Reference Templates */}
          <div className="border border-[#E5E7EB] bg-white p-5">
            <div className="border-b border-[#E5E7EB] pb-3">
              <h2 className="text-sm font-semibold text-[#0A0A0A]">
                02. Выбор эталонного шаблона КП
              </h2>
            </div>

            <div className="mt-4 space-y-3">
              {(['template_3_stages', 'template_2_stages'] as CommercialProposalTemplateChoice[]).map((choice) => {
                const def = STUDIO_KP_TEMPLATES[choice];
                const isSelected = (activeProposal.templateChoice || 'template_3_stages') === choice;
                return (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => handleTemplateSelect(choice)}
                    className={`w-full border p-3.5 text-left transition-colors ${
                      isSelected
                        ? 'border-[#111827] bg-[#111827] text-white'
                        : 'border-[#E5E7EB] bg-white text-[#0A0A0A] hover:border-[#111827]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">{def.title}</span>
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          isSelected ? 'text-white' : 'text-[#0A0A0A]'
                        }`}
                      >
                        {formatCurrency(def.defaultRate)}/м²
                      </span>
                    </div>
                    <p
                      className={`mt-1 text-[11px] leading-relaxed ${
                        isSelected ? 'text-[#D4D4D4]' : 'text-[#525252]'
                      }`}
                    >
                      {def.summary}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Rate & Contract Total */}
            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[#E5E7EB] pt-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#111827]">
                  Ставка, ₽/м²
                </label>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={activeProposal.ratePerSqm}
                  onChange={(e) =>
                    handleAreaOrRateChange(
                      activeProposal.areaSqm,
                      Math.max(0, parseFloat(e.target.value) || 0)
                    )
                  }
                  className="h-10 w-full border border-[#E5E7EB] bg-white px-3 font-mono text-xs tabular-nums text-[#0A0A0A] focus:border-[#111827] focus:outline-none"
                />
                <div className="mt-1 font-mono text-[11px] tabular-nums text-[#525252]">
                  База: {calc.safeArea} м² × {formatCurrency(activeProposal.ratePerSqm)} ={' '}
                  <span className="font-semibold text-[#0A0A0A]">
                    {formatCurrency(calc.baseTotal)}
                  </span>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#111827]">
                  Итоговая сумма по договору, ₽
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={activeProposal.finalContractTotal}
                  onChange={(e) =>
                    handleFinalContractChange(Math.max(0, parseFloat(e.target.value) || 0))
                  }
                  className="h-10 w-full border border-[#111827] bg-white px-3 font-mono text-xs font-semibold tabular-nums text-[#0A0A0A] focus:outline-none"
                />
                <div className="mt-1 flex items-center justify-between text-[11px]">
                  {calc.discountAmount > 0 ? (
                    <span className="font-mono tabular-nums text-[#15803D]">
                      Скидка: −{formatCurrency(calc.discountAmount)} (−{calc.discountPercent}%)
                    </span>
                  ) : (
                    <span className="text-[#525252]">Без скидки</span>
                  )}
                </div>
              </div>
            </div>

            {/* Deliverables items */}
            <div className="mt-5 border-t border-[#E5E7EB] pt-4">
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-semibold text-[#111827]">
                  Состав работ / В проект войдёт ({activeProposal.customDeliverables.length})
                </label>
              </div>
              <div className="space-y-2">
                {activeProposal.customDeliverables.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-5 shrink-0 font-mono text-[11px] tabular-nums text-[#737373]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <input
                      type="text"
                      value={item}
                      onChange={(e) => handleUpdateDeliverable(idx, e.target.value)}
                      className="h-9 flex-1 border border-[#E5E7EB] bg-white px-2.5 text-xs text-[#0A0A0A] focus:border-[#111827] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveDeliverable(idx)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#E5E7EB] text-[#737373] transition-colors hover:border-[#DC2626] hover:text-[#DC2626]"
                      aria-label="Удалить пункт"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddDeliverable} className="mt-2.5 flex gap-2">
                <input
                  type="text"
                  value={newDeliverableText}
                  onChange={(e) => setNewDeliverableText(e.target.value)}
                  placeholder="Добавить пункт в проект..."
                  className="h-9 flex-1 border border-[#E5E7EB] bg-[#F8F9FA] px-3 text-xs text-[#0A0A0A] focus:border-[#111827] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="flex h-9 items-center gap-1 border border-[#111827] bg-white px-3 text-xs font-medium text-[#0A0A0A] transition-colors hover:bg-[#111827] hover:text-white whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Добавить
                </button>
              </form>
            </div>

            {/* Additional Sections: «Вне проекта» & «Что вы получаете на руки» */}
            <div className="mt-5 space-y-4 border-t border-[#E5E7EB] pt-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                  Раздел «Вне проекта» / «Что ещё»
                </label>
                <textarea
                  rows={2}
                  value={activeProposal.outsideProjectNotes || ''}
                  onChange={(e) => handlePatch({ outsideProjectNotes: e.target.value })}
                  className="w-full border border-[#E5E7EB] bg-white p-2.5 text-xs text-[#0A0A0A] focus:border-[#111827] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                  Раздел «Что вы получаете на руки»
                </label>
                <textarea
                  rows={3}
                  value={activeProposal.whatYouGetInHand || ''}
                  onChange={(e) => handlePatch({ whatYouGetInHand: e.target.value })}
                  className="w-full border border-[#E5E7EB] bg-white p-2.5 text-xs text-[#0A0A0A] focus:border-[#111827] focus:outline-none"
                />
              </div>

              {activeProposal.templateChoice === 'template_2_stages' && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                    Раздел «БОНУС» (для 2-этапного КП)
                  </label>
                  <textarea
                    rows={2}
                    value={activeProposal.bonusNotes || ''}
                    onChange={(e) => handlePatch({ bonusNotes: e.target.value })}
                    className="w-full border border-[#E5E7EB] bg-white p-2.5 text-xs text-[#0A0A0A] focus:border-[#111827] focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Options */}
            <div className="mt-5 border-t border-[#E5E7EB] pt-4">
              <div className="mb-2.5 text-xs font-semibold text-[#111827]">
                Дополнительные опции
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-2.5 border border-[#E5E7EB] bg-[#F8F9FA] p-3 transition-colors hover:border-[#111827]">
                  <input
                    type="checkbox"
                    checked={activeProposal.options.supervision}
                    onChange={(e) =>
                      handlePatch({
                        options: { ...activeProposal.options, supervision: e.target.checked },
                      })
                    }
                    className="mt-0.5 h-4 w-4 accent-[#0A0A0A]"
                  />
                  <div>
                    <div className="text-xs font-semibold text-[#0A0A0A]">Авторский надзор</div>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 border border-[#E5E7EB] bg-[#F8F9FA] p-3 transition-colors hover:border-[#111827]">
                  <input
                    type="checkbox"
                    checked={activeProposal.options.sourcing}
                    onChange={(e) =>
                      handlePatch({
                        options: { ...activeProposal.options, sourcing: e.target.checked },
                      })
                    }
                    className="mt-0.5 h-4 w-4 accent-[#0A0A0A]"
                  />
                  <div>
                    <div className="text-xs font-semibold text-[#0A0A0A]">Комплектация</div>
                  </div>
                </label>
              </div>
            </div>
          </div>

          {/* 3. Measurement Advance & Payment Schedule (Collapsible Бюджет КП) */}
          <div className="border border-[#E5E7EB] bg-white p-5">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h2 className="text-sm font-semibold text-[#0A0A0A]">
                03. Бюджет КП и график этапов
              </h2>
              <button
                type="button"
                onClick={() => setIsBudgetSectionOpen((v) => !v)}
                className="flex items-center gap-1.5 text-xs font-semibold text-[#525252] hover:text-[#0A0A0A]"
              >
                <span>{isBudgetSectionOpen ? 'Свернуть' : 'Развернуть'}</span>
                {isBudgetSectionOpen ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
            </div>

            {isBudgetSectionOpen && (
              <div className="mt-4 space-y-3">
                <div className="border border-[#E5E7EB] bg-[#F8F9FA] p-3.5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <label className="flex cursor-pointer items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={activeProposal.hasMeasurementAdvance}
                        onChange={(e) =>
                          handlePatch({ hasMeasurementAdvance: e.target.checked })
                        }
                        className="h-4 w-4 accent-[#0A0A0A]"
                      />
                      <span className="text-xs font-semibold text-[#0A0A0A]">
                        Учесть аванс за замеры (10 000 ₽)
                      </span>
                    </label>

                    {activeProposal.hasMeasurementAdvance && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          value={activeProposal.measurementAdvanceAmount}
                          onChange={(e) =>
                            handlePatch({
                              measurementAdvanceAmount: Math.max(0, parseFloat(e.target.value) || 0),
                            })
                          }
                          className="h-9 w-28 border border-[#111827] bg-white px-2.5 text-right font-mono text-xs font-semibold tabular-nums text-[#0A0A0A] focus:outline-none"
                        />
                        <span className="text-xs text-[#525252]">₽</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] text-xs">
                  {calc.rows.map((row) => (
                    <div key={row.key} className="flex items-center justify-between gap-3 px-3 py-2">
                      <div className="min-w-0">
                        <div className="truncate font-medium text-[#0A0A0A]">{row.label}</div>
                        <div className="font-mono text-[11px] text-[#525252]">
                          {row.percentLabel} · {row.workingDays}
                        </div>
                      </div>
                      <div className="shrink-0 font-mono font-semibold tabular-nums text-[#0A0A0A]">
                        {formatCurrency(row.amount)}
                      </div>
                    </div>
                  ))}
                  <div className="flex items-center justify-between bg-[#F8F9FA] px-3 py-2 font-semibold">
                    <span>Итого по графику</span>
                    <span className="font-mono tabular-nums text-[#0A0A0A]">
                      {formatCurrency(calc.finalTotal)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Architectural A4 Printable Document Sheet */}
        <div
          className={`lg:col-span-7 ${
            mobilePane === 'editor' ? 'hidden lg:block' : 'block'
          }`}
        >
          <article className="kp-print-sheet mx-auto w-full max-w-[820px] border border-[#111827] bg-white p-6 sm:p-10 text-[#0A0A0A]">
            {/* A4 Masthead */}
            <header className="kp-print-avoid-break border-b-2 border-[#0A0A0A] pb-5">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <LimurLogo className="h-16 w-auto shrink-0 sm:h-20" />
                  <div className="mt-2 text-xs text-[#525252]">
                    Студия архитектуры и дизайна интерьера · limurproject.ru
                  </div>
                </div>

                <div className="sm:text-right">
                  <div className="text-[11px] font-semibold tracking-[0.14em] text-[#525252]">
                    КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ
                  </div>
                  <div className="mt-1 font-mono text-base font-bold tabular-nums text-[#0A0A0A]">
                    {activeProposal.number}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#525252]">
                    от {formatDate(activeProposal.createdAt)}
                  </div>
                </div>
              </div>
            </header>

            {/* Object & Client Passport Grid */}
            <section className="kp-print-avoid-break mt-6 grid grid-cols-1 border border-[#E5E7EB] sm:grid-cols-2">
              <div className="border-b border-[#E5E7EB] p-4 sm:border-r">
                <div className="text-[11px] font-medium text-[#525252]">Заказчик</div>
                <div className="mt-1 text-sm font-semibold text-[#0A0A0A]">
                  {activeProposal.clientName.trim() || 'Не указан'}
                </div>
                {activeProposal.clientPhone.trim() && (
                  <div className="mt-0.5 font-mono text-xs tabular-nums text-[#525252]">
                    {activeProposal.clientPhone.trim()}
                  </div>
                )}
              </div>

              <div className="border-b border-[#E5E7EB] p-4">
                <div className="text-[11px] font-medium text-[#525252]">Объект проектирования</div>
                <div className="mt-1 text-sm font-semibold text-[#0A0A0A]">
                  {activeProposal.objectTitle.trim() || 'Объект не указан'}
                </div>
                <div className="mt-0.5 text-xs text-[#525252]">
                  {[
                    activeProposal.city.trim(),
                    activeProposal.objectType === 'commercial'
                      ? 'Коммерческое помещение'
                      : 'Жилой интерьер',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>

              <div className="border-b border-[#E5E7EB] p-4 sm:border-b-0 sm:border-r">
                <div className="text-[11px] font-medium text-[#525252]">
                  Площадь по обмерному плану
                </div>
                <div className="mt-1 font-mono text-base font-bold tabular-nums text-[#0A0A0A]">
                  {calc.safeArea} м²
                </div>
              </div>

              <div className="p-4">
                <div className="text-[11px] font-medium text-[#525252]">
                  Выбранный шаблон КП и срок разработки
                </div>
                <div className="mt-1 text-sm font-semibold text-[#0A0A0A]">
                  {activeTemplate.title}
                </div>
                <div className="mt-0.5 font-mono text-xs tabular-nums text-[#525252]">
                  {activeTemplate.durationLabel}
                </div>
              </div>
            </section>

            {/* Section 01: Scope of Work */}
            <section className="mt-7">
              <div className="mb-2.5 flex items-baseline justify-between border-b border-[#111827] pb-1.5">
                <h3 className="text-xs font-bold tracking-[0.06em] text-[#0A0A0A]">
                  01. СОСТАВ ПРОЕКТНЫХ РАБОТ
                </h3>
              </div>

              <table className="w-full border-collapse text-left text-xs">
                <tbody>
                  {activeProposal.customDeliverables.map((item, index) => (
                    <tr key={index} className="kp-print-avoid-break border-b border-[#E5E7EB]">
                      <td className="w-10 py-2.5 pr-3 align-top font-mono text-[11px] tabular-nums text-[#525252]">
                        {String(index + 1).padStart(2, '0')}
                      </td>
                      <td className="py-2.5 text-[#0A0A0A]">{item || '—'}</td>
                      <td className="w-20 py-2.5 pl-3 text-right font-mono text-[11px] text-[#15803D]">
                        Включено
                      </td>
                    </tr>
                  ))}
                  {activeProposal.options.supervision && (
                    <tr className="kp-print-avoid-break border-b border-[#E5E7EB] bg-[#F8F9FA]">
                      <td className="w-10 py-2.5 pr-3 font-mono text-[11px] text-[#0A0A0A]">+</td>
                      <td className="py-2.5 font-medium text-[#0A0A0A]">Авторский надзор</td>
                      <td className="w-24 py-2.5 pl-3 text-right font-mono text-[11px]">Доп. опция</td>
                    </tr>
                  )}
                  {activeProposal.options.sourcing && (
                    <tr className="kp-print-avoid-break border-b border-[#E5E7EB] bg-[#F8F9FA]">
                      <td className="w-10 py-2.5 pr-3 font-mono text-[11px] text-[#0A0A0A]">+</td>
                      <td className="py-2.5 font-medium text-[#0A0A0A]">Комплектация объекта</td>
                      <td className="w-24 py-2.5 pl-3 text-right font-mono text-[11px]">Доп. опция</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </section>

            {/* Section 02: Cost Estimate & Payment Schedule */}
            <section className="kp-print-avoid-break mt-7">
              <div className="mb-2.5 flex items-baseline justify-between border-b border-[#111827] pb-1.5">
                <h3 className="text-xs font-bold tracking-[0.06em] text-[#0A0A0A]">
                  02. РАСЧЁТ СТОИМОСТИ И ГРАФИК ПЛАТЕЖЕЙ
                </h3>
              </div>

              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F8F9FA] text-[11px] text-[#525252]">
                    <th className="px-3 py-2 text-left font-medium">Этап / Наименование</th>
                    <th className="px-3 py-2 text-right font-medium">Срок / Доля</th>
                    <th className="px-3 py-2 text-right font-medium">Сумма</th>
                  </tr>
                </thead>
                <tbody>
                  {calc.rows.map((row) => (
                    <tr
                      key={row.key}
                      className={`kp-print-avoid-break border-b border-[#E5E7EB] ${
                        row.isAdvance ? 'bg-[#F8F9FA]' : ''
                      }`}
                    >
                      <td className="px-3 py-3 text-[#0A0A0A]">{row.label}</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-[#525252] whitespace-nowrap">
                        {row.percentLabel} · {row.workingDays}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-[#0A0A0A] whitespace-nowrap">
                        {formatCurrency(row.amount)}
                      </td>
                    </tr>
                  ))}
                  <tr className="kp-print-avoid-break border-t-2 border-[#111827] bg-[#111827] text-white">
                    <td className="px-3 py-3 text-xs font-bold tracking-[0.04em]" colSpan={2}>
                      ИТОГО ПО ДОГОВОРУ ({calc.safeArea} м² × {formatCurrency(activeProposal.ratePerSqm)}/м²)
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-base font-bold tabular-nums">
                      {formatCurrency(calc.finalTotal)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>

            {/* Section 03: Outside project notes, What you get in hand, Bonus */}
            <section className="kp-print-avoid-break mt-7 space-y-4 text-xs">
              {activeProposal.outsideProjectNotes && (
                <div className="border border-[#E5E7EB] p-4 bg-[#F8F9FA]">
                  <div className="font-bold text-[#0A0A0A] mb-1">Вне проекта:</div>
                  <p className="text-[#525252] leading-relaxed">{activeProposal.outsideProjectNotes}</p>
                </div>
              )}

              {activeProposal.whatYouGetInHand && (
                <div className="border border-[#E5E7EB] p-4">
                  <div className="font-bold text-[#0A0A0A] mb-1">Что вы получаете на руки:</div>
                  <p className="text-[#525252] leading-relaxed">{activeProposal.whatYouGetInHand}</p>
                </div>
              )}

              {activeProposal.bonusNotes && (
                <div className="border border-[#15803D] bg-[#F0FDF4] p-4">
                  <div className="font-bold text-[#15803D] mb-1">БОНУС:</div>
                  <p className="text-[#0A0A0A] leading-relaxed">{activeProposal.bonusNotes}</p>
                </div>
              )}
            </section>

            {/* Footer & Signature Block */}
            <footer className="kp-print-avoid-break mt-9 border-t-2 border-[#0A0A0A] pt-5">
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <div>
                  <LimurLogo className="h-12 w-auto shrink-0" />
                  <div className="mt-2 text-[11px] text-[#525252]">
                    Архитектурное проектирование и дизайн интерьеров · limurproject.ru
                  </div>
                  <div className="mt-6 flex items-end justify-between border-b border-[#111827] pb-1 text-[11px] text-[#525252]">
                    <span>Руководитель студии</span>
                    <span>Подпись / дата</span>
                  </div>
                </div>

                <div className="flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-semibold text-[#0A0A0A]">
                      Согласование заказчика
                    </div>
                    <div className="mt-1 text-[11px] text-[#525252]">
                      {activeProposal.clientName.trim() || 'Заказчик'}
                      {activeProposal.status === 'approved' && (
                        <span className="ml-2 inline-flex items-center gap-1 font-semibold text-[#15803D]">
                          <Check className="h-3 w-3" />
                          Согласовано
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-6 flex items-end justify-between border-b border-[#111827] pb-1 text-[11px] text-[#525252]">
                    <span>Заказчик</span>
                    <span>Подпись / дата</span>
                  </div>
                </div>
              </div>
            </footer>
          </article>
        </div>
      </div>
    </div>
  );
};
