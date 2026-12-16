import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  FolderKanban,
  Loader2,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  CommercialProposal,
  CommercialProposalStatus,
  CommercialProposalTemplateChoice,
  Project,
  StageDurationConfig,
  StageDurationUnit,
} from '../types';
import {
  calculateProposalDiscountRecommendation,
  formatCurrency,
  formatDate,
  getCostLineEffectiveBudget,
} from '../utils/calculations';
import { exportProposalPdf } from '../utils/exportProposalPdf';
import {
  calculateProjectDurationSummary,
  formatStageDurationText,
  isManualProjectDurationActive,
  ParsedDuration,
  parseStageDurationText,
  ProjectDurationSummary,
  resolveProjectDurationText,
  resolveStageDuration,
  sanitizeDurationValue,
  STAGE_DURATION_PRESETS,
  STAGE_DURATION_UNITS,
} from '../utils/proposalDuration';
import { FotThresholdExplainer } from './FotThresholdExplainer';
import { LimurLogo } from './LimurLogo';
import {
  STUDIO_KP_TEMPLATES,
  StudioKpTemplateDefinition,
} from '../data/proposalTemplates';

export { STUDIO_KP_TEMPLATES };
export type { StudioKpTemplateDefinition };

interface MobileSafeNumberInputProps {
  value: number;
  resetKey: string;
  min?: number;
  max?: number;
  minOnBlur?: number;
  allowDecimal?: boolean;
  emptyWhenZero?: boolean;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
  onValueChange: (val: number) => void;
}

const MobileSafeNumberInput: React.FC<MobileSafeNumberInputProps> = ({
  value,
  resetKey,
  min = 0,
  max = 999999999,
  minOnBlur,
  allowDecimal = false,
  emptyWhenZero = false,
  placeholder,
  className,
  ariaLabel,
  onValueChange,
}) => {
  const formatPropValue = (v: number): string => {
    const safe = Number.isFinite(v) ? v : 0;
    if (emptyWhenZero && safe === 0) return '';
    return String(safe);
  };

  const [draft, setDraft] = useState<string>(() => formatPropValue(value));
  const isFocusedRef = useRef(false);
  const lastResetKeyRef = useRef(resetKey);

  useEffect(() => {
    if (lastResetKeyRef.current !== resetKey) {
      lastResetKeyRef.current = resetKey;
      isFocusedRef.current = false;
      setDraft(formatPropValue(value));
      return;
    }
    if (!isFocusedRef.current) {
      setDraft(formatPropValue(value));
    }
  }, [value, resetKey, emptyWhenZero]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const cleaned = allowDecimal
      ? raw.replace(/,/g, '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1')
      : raw.replace(/[^0-9]/g, '');

    setDraft(cleaned);

    if (cleaned === '' || cleaned === '.') {
      onValueChange(Math.max(0, min));
      return;
    }

    const parsed = allowDecimal ? parseFloat(cleaned) : parseInt(cleaned, 10);
    if (!Number.isFinite(parsed)) {
      onValueChange(Math.max(0, min));
      return;
    }

    const clamped = Math.min(max, Math.max(min, parsed));
    onValueChange(clamped);
  };

  const handleBlur = () => {
    isFocusedRef.current = false;
    const trimmed = draft.trim();
    const parsed =
      trimmed === '' || trimmed === '.'
        ? NaN
        : allowDecimal
        ? parseFloat(trimmed)
        : parseInt(trimmed, 10);

    const floorVal = minOnBlur !== undefined ? minOnBlur : min;
    const finalVal = Number.isFinite(parsed)
      ? Math.min(max, Math.max(floorVal, parsed))
      : Math.max(0, floorVal);

    if (finalVal !== value) {
      onValueChange(finalVal);
    }
    setDraft(formatPropValue(finalVal));
  };

  return (
    <input
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      value={draft}
      aria-label={ariaLabel}
      placeholder={placeholder}
      onFocus={() => {
        isFocusedRef.current = true;
      }}
      onChange={handleChange}
      onBlur={handleBlur}
      className={className}
    />
  );
};

interface StageDurationControlProps {
  proposalId: string;
  stageKey: string;
  config: StageDurationConfig;
  displayText: string;
  onChange: (nextConfig: StageDurationConfig, nextDisplayText: string) => void;
}

const StageDurationControl: React.FC<StageDurationControlProps> = ({
  proposalId,
  stageKey,
  config,
  displayText,
  onChange,
}) => {
  const safeVal = sanitizeDurationValue(config.value, 0);
  const currentUnit: StageDurationUnit = config.unit;
  const resetKey = `${proposalId}_${stageKey}`;

  const [textDraft, setTextDraft] = useState<string>(displayText);
  const isTextFocusedRef = useRef(false);
  const lastResetRef = useRef(resetKey);

  useEffect(() => {
    if (lastResetRef.current !== resetKey) {
      lastResetRef.current = resetKey;
      isTextFocusedRef.current = false;
      setTextDraft(displayText);
      return;
    }
    if (!isTextFocusedRef.current) {
      setTextDraft(displayText);
    }
  }, [displayText, resetKey]);

  const applyStructured = (nextValRaw: number, nextUnit: StageDurationUnit) => {
    const nextVal = sanitizeDurationValue(nextValRaw, 0);
    const formatted = formatStageDurationText(nextVal, nextUnit);
    setTextDraft(formatted);
    onChange({ value: nextVal, unit: nextUnit }, formatted);
  };

  const handleTextChange = (rawText: string) => {
    setTextDraft(rawText);
    const parsed = parseStageDurationText(rawText, { value: safeVal, unit: currentUnit });
    onChange(
      {
        value: parsed.value,
        unit: parsed.unit,
        customText: rawText,
      },
      rawText
    );
  };

  const autoFormatted = formatStageDurationText(safeVal, currentUnit);
  const hasCustomTextOverride =
    typeof config.customText === 'string' &&
    config.customText.trim() !== '' &&
    config.customText.trim() !== autoFormatted.trim();

  return (
    <div className="space-y-2 border-b border-[#E5E7EB] pb-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-[#525252]">Срок выполнения этапа:</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Numeric stepper + direct input */}
          <div className="flex items-center border border-[#111827] bg-white">
            <button
              type="button"
              onClick={() => applyStructured(Math.max(0, safeVal - 1), currentUnit)}
              disabled={safeVal <= 0}
              aria-label="Уменьшить срок"
              className="flex h-8 w-8 items-center justify-center border-r border-[#E5E7EB] text-[#0A0A0A] transition-colors hover:bg-[#F3F4F6] disabled:opacity-35"
            >
              <Minus className="h-3 w-3" />
            </button>
            <MobileSafeNumberInput
              value={safeVal}
              resetKey={`${resetKey}_${currentUnit}`}
              min={0}
              max={365}
              minOnBlur={0}
              ariaLabel="Количество единиц срока"
              onValueChange={(nextNum) => applyStructured(nextNum, currentUnit)}
              className="h-8 w-14 bg-white px-1.5 text-center font-mono text-xs font-semibold tabular-nums text-[#0A0A0A] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => applyStructured(Math.min(365, safeVal + 1), currentUnit)}
              aria-label="Увеличить срок"
              className="flex h-8 w-8 items-center justify-center border-l border-[#E5E7EB] text-[#0A0A0A] transition-colors hover:bg-[#F3F4F6]"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          {/* Unit switcher */}
          <div
            className="flex items-center border border-[#111827] bg-[#F8F9FA] p-0.5"
            role="group"
            aria-label="Единица срока этапа"
          >
            {STAGE_DURATION_UNITS.map((u) => {
              const isSelected = currentUnit === u.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => applyStructured(safeVal, u.id)}
                  className={`h-7 px-2 text-[11px] font-medium transition-colors ${
                    isSelected
                      ? 'bg-[#111827] text-white'
                      : 'text-[#525252] hover:text-[#0A0A0A]'
                  }`}
                >
                  {u.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Quick presets */}
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-[10px] text-[#737373]">Быстро:</span>
        {STAGE_DURATION_PRESETS.map((preset) => {
          const isMatch =
            !hasCustomTextOverride && safeVal === preset.value && currentUnit === preset.unit;
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() => applyStructured(preset.value, preset.unit)}
              className={`border px-1.5 py-1 text-[10px] transition-colors ${
                isMatch
                  ? 'border-[#111827] bg-[#111827] font-semibold text-white'
                  : 'border-[#D4D4D4] bg-white text-[#525252] hover:border-[#111827] hover:text-[#0A0A0A]'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Direct editable text label for KP */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="text-[10px] text-[#737373]">Текст срока в КП:</span>
        <div className="flex flex-1 items-center justify-end gap-1.5 min-w-[160px]">
          <input
            type="text"
            value={textDraft}
            onFocus={() => {
              isTextFocusedRef.current = true;
            }}
            onChange={(e) => handleTextChange(e.target.value)}
            onBlur={() => {
              isTextFocusedRef.current = false;
              if (!textDraft.trim()) {
                applyStructured(safeVal, currentUnit);
              }
            }}
            placeholder="Например: 21 день (3 нед.)"
            className="h-7 w-full max-w-[210px] border border-[#D4D4D4] bg-white px-2 font-mono text-[11px] text-[#0A0A0A] focus:border-[#111827] focus:outline-none"
          />
          {hasCustomTextOverride && (
            <button
              type="button"
              onClick={() => applyStructured(safeVal, currentUnit)}
              className="shrink-0 border border-[#D4D4D4] bg-white px-1.5 py-1 text-[10px] font-medium text-[#525252] hover:border-[#111827] hover:text-[#0A0A0A]"
              title="Вернуть автоматический текст по числу и единице"
            >
              Авто
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

interface ProposalBuilderViewProps {
  proposals: CommercialProposal[];
  projects: Project[];
  activeProposalId: string | null;
  defaultFotLimitPercent?: number;
  onSelectProposal: (id: string) => void;
  onCreateProposal: () => void;
  onUpdateProposal: (updated: CommercialProposal) => void;
  onRequestDeleteProposal: (proposal: CommercialProposal) => void;
  onConvertToProject: (proposal: CommercialProposal) => void;
  onOpenConvertedProject: (projectId: string) => void;
  onNotify?: (msg: string, type?: 'default' | 'error') => void;
}

interface KpForecastConfig {
  fotMode: 'percent' | 'amount' | 'linked';
  fotPercent: number;
  customFotAmount: number;
  overheadPercent: number;
  safeMarginTarget: number;
}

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
  isAlreadyPaid?: boolean;
  durationConfig?: StageDurationConfig;
  parsedDuration?: ParsedDuration;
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
  durationSummary: ProjectDurationSummary;
  autoProjectDurationLabel: string;
  effectiveProjectDurationLabel: string;
  isProjectDurationManual: boolean;
  scheduleSum: number;
  scheduleDelta: number;
  rows: CalculatedPaymentRow[];
} {
  const safeArea = Math.max(1, Number(proposal.areaSqm) || 0);
  const safeRate = Math.max(0, Number(proposal.ratePerSqm) || 0);
  const baseTotal = Math.round(safeArea * safeRate);
  const finalTotal = Math.max(0, Math.round(Number(proposal.finalContractTotal) || 0));
  const discountAmount = Math.max(0, baseTotal - finalTotal);
  const discountPercent =
    baseTotal > 0 && discountAmount > 0 ? Math.round((discountAmount / baseTotal) * 1000) / 10 : 0;

  const measurementMode = proposal.measurementMode || (proposal.hasMeasurementAdvance ? 'deduct_stage1' : 'remove');
  const rawAdvance = Math.max(0, Math.round(Number(proposal.measurementAdvanceAmount) || 0));
  const effectiveAdvance = Math.min(finalTotal, rawAdvance);

  const is2Stages = proposal.templateChoice === 'template_2_stages';

  const rows: CalculatedPaymentRow[] = [];
  const advanceExceedsStage1 = false;
  const customMap = proposal.customStageAmounts || {};
  const customLabels = proposal.customStageLabels || {};

  const measurementDaysText =
    (proposal.customMeasurementWorkingDays || '').trim() || '1-3 р.д.';

  if (measurementMode === 'already_paid' && effectiveAdvance > 0) {
    rows.push({
      key: 'advance',
      label: 'Выезд для замеров и составления КП (уже оплачено, входит в 1-й этап)',
      percentLabel: 'Замеры',
      workingDays: measurementDaysText,
      amount: effectiveAdvance,
      isAdvance: true,
      isAlreadyPaid: true,
    });
  } else if (measurementMode === 'deduct_stage1' && effectiveAdvance > 0) {
    rows.push({
      key: 'advance',
      label: 'Выезд для замеров и составления КП (входит в аванс и срок 1-го этапа)',
      percentLabel: 'Замеры',
      workingDays: measurementDaysText,
      amount: effectiveAdvance,
      isAdvance: true,
    });
  }

  const deductForStage1 = measurementMode === 'deduct_stage1' ? effectiveAdvance : 0;

  let rawStage1 = 0;
  let rawStage2 = 0;
  let rawStage3 = 0;

  if (is2Stages) {
    const defaultRaw1 = Math.round(finalTotal * 0.5);
    const hasCustom1 = typeof customMap.stage1 === 'number' && Number.isFinite(customMap.stage1);
    const hasCustom2 = typeof customMap.stage2 === 'number' && Number.isFinite(customMap.stage2);

    rawStage1 = hasCustom1
      ? Math.max(0, Math.round(customMap.stage1))
      : Math.max(0, defaultRaw1 - deductForStage1);

    rawStage2 = hasCustom2
      ? Math.max(0, Math.round(customMap.stage2))
      : Math.max(0, finalTotal - deductForStage1 - rawStage1);
  } else {
    const defaultRaw1 = Math.round(finalTotal * 0.3);
    const defaultRaw2 = Math.round(finalTotal * 0.5);

    const hasCustom1 = typeof customMap.stage1 === 'number' && Number.isFinite(customMap.stage1);
    const hasCustom2 = typeof customMap.stage2 === 'number' && Number.isFinite(customMap.stage2);
    const hasCustom3 = typeof customMap.stage3 === 'number' && Number.isFinite(customMap.stage3);

    rawStage1 = hasCustom1
      ? Math.max(0, Math.round(customMap.stage1))
      : Math.max(0, defaultRaw1 - deductForStage1);

    rawStage2 = hasCustom2
      ? Math.max(0, Math.round(customMap.stage2))
      : Math.max(0, defaultRaw2);

    rawStage3 = hasCustom3
      ? Math.max(0, Math.round(customMap.stage3))
      : Math.max(0, finalTotal - deductForStage1 - rawStage1 - rawStage2);
  }

  // Dynamic percentage recalculation (with division-by-zero protection and 100% total)
  let pct1 = 0;
  let pct2 = 0;
  let pct3 = 0;

  const stage1Gross = rawStage1 + deductForStage1;
  const stagesGrossSum = is2Stages
    ? stage1Gross + rawStage2
    : stage1Gross + rawStage2 + rawStage3;
  const pctDenominator = finalTotal > 0 ? finalTotal : stagesGrossSum;

  if (pctDenominator > 0) {
    if (is2Stages) {
      pct1 = Math.min(100, Math.max(0, Math.round((stage1Gross / pctDenominator) * 100)));
      pct2 = Math.max(0, 100 - pct1);
    } else {
      pct1 = Math.min(100, Math.max(0, Math.round((stage1Gross / pctDenominator) * 100)));
      pct2 = Math.min(100 - pct1, Math.max(0, Math.round((rawStage2 / pctDenominator) * 100)));
      pct3 = Math.max(0, 100 - pct1 - pct2);
    }
  }

  const formatStageLabel = (stageKey: string, defaultText: string, calculatedPct: number) => {
    const userLabel = customLabels[stageKey];
    const rawText = userLabel !== undefined ? userLabel : defaultText;
    return rawText.replace(/аванс\s+\d+%/gi, `аванс ${calculatedPct}%`);
  };

  const stage1Dur = resolveStageDuration(proposal, 'stage1');
  const stage2Dur = resolveStageDuration(proposal, 'stage2');
  const stage3Dur = resolveStageDuration(proposal, 'stage3');

  if (is2Stages) {
    const defaultLabel1 =
      deductForStage1 > 0
        ? `Этап I: аванс ${pct1}% (${stage1Dur.displayText}), концепция, планировка, обмерный план, расстановка мебели, сантехника, выезд по салонам и 3D (за вычетом замеров)`
        : `Этап I: аванс ${pct1}% (${stage1Dur.displayText}), концепция, планировка, обмерный план, расстановка мебели, сантехника, выезд по салонам и 3D`;
    const defaultLabel2 = `Этап II: аванс ${pct2}% (${stage2Dur.displayText}), вся рабочая документация, 3D-визуализации всех помещений, схема привязки освещения, утверждение и альбом в 2 экз.`;

    rows.push(
      {
        key: 'stage1',
        label: formatStageLabel('stage1', defaultLabel1, pct1),
        percentLabel: `${pct1}%`,
        workingDays: stage1Dur.displayText,
        amount: rawStage1,
        durationConfig: stage1Dur.config,
        parsedDuration: stage1Dur.parsed,
      },
      {
        key: 'stage2',
        label: formatStageLabel('stage2', defaultLabel2, pct2),
        percentLabel: `${pct2}%`,
        workingDays: stage2Dur.displayText,
        amount: rawStage2,
        durationConfig: stage2Dur.config,
        parsedDuration: stage2Dur.parsed,
      }
    );
  } else {
    const defaultLabel1 =
      deductForStage1 > 0
        ? `Этап I: аванс ${pct1}% (${stage1Dur.displayText}) - ${formatCurrency(deductForStage1)} (концепция, планировка, мебель, сантехника, выезд по салонам, 3D санузлов и кухни)`
        : `Этап I: аванс ${pct1}% (${stage1Dur.displayText}), концепция, планировка, мебель, сантехника, выезд по салонам, 3D санузлов и кухни`;
    const defaultLabel2 = `Этап II: аванс ${pct2}% (${stage2Dur.displayText}), отрисовка всех помещений в 3D, правки и утверждение 3D, контрольный выезд в салоны`;
    const defaultLabel3 = `Этап III: аванс ${pct3}% остаток (${stage3Dur.displayText}), комплект дизайн-проекта в полном объеме, ведомость оборудования, печать альбома в 2 экз.`;

    rows.push(
      {
        key: 'stage1',
        label: formatStageLabel('stage1', defaultLabel1, pct1),
        percentLabel: `${pct1}%`,
        workingDays: stage1Dur.displayText,
        amount: rawStage1,
        durationConfig: stage1Dur.config,
        parsedDuration: stage1Dur.parsed,
      },
      {
        key: 'stage2',
        label: formatStageLabel('stage2', defaultLabel2, pct2),
        percentLabel: `${pct2}%`,
        workingDays: stage2Dur.displayText,
        amount: rawStage2,
        durationConfig: stage2Dur.config,
        parsedDuration: stage2Dur.parsed,
      },
      {
        key: 'stage3',
        label: formatStageLabel('stage3', defaultLabel3, pct3),
        percentLabel: `${pct3}%`,
        workingDays: stage3Dur.displayText,
        amount: rawStage3,
        durationConfig: stage3Dur.config,
        parsedDuration: stage3Dur.parsed,
      }
    );
  }

  const durationSummary = calculateProjectDurationSummary(rows);
  const autoProjectDurationLabel = durationSummary.formattedTotal;
  const isManualDuration = isManualProjectDurationActive(proposal);
  const effectiveProjectDurationLabel = resolveProjectDurationText(
    proposal,
    autoProjectDurationLabel
  );
  const totalWorkingDays =
    durationSummary.totalCalendarDays > 0
      ? durationSummary.totalCalendarDays + Math.round((durationSummary.totalWorkingDays * 7) / 5)
      : durationSummary.totalWorkingDays;

  const scheduleSum = rows.reduce((acc, r) => acc + (r.isAlreadyPaid ? 0 : r.amount), 0);
  const scheduleDelta = scheduleSum - finalTotal;

  return {
    safeArea,
    baseTotal,
    finalTotal,
    discountAmount,
    discountPercent,
    effectiveAdvance,
    advanceExceedsStage1,
    totalWorkingDays,
    durationSummary,
    autoProjectDurationLabel,
    effectiveProjectDurationLabel,
    isProjectDurationManual: isManualDuration,
    scheduleSum,
    scheduleDelta,
    rows,
  };
}

export const ProposalBuilderView: React.FC<ProposalBuilderViewProps> = ({
  proposals,
  projects,
  activeProposalId,
  defaultFotLimitPercent = 45,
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
  const [downloadingPdfFormat, setDownloadingPdfFormat] = useState<'a4' | 'mobile' | null>(null);
  const [isBudgetSectionOpen, setIsBudgetSectionOpen] = useState(true);
  const [showForecastSettings, setShowForecastSettings] = useState(false);
  const [forecastByProposalId, setForecastByProposalId] = useState<
    Record<string, KpForecastConfig>
  >({});

  const safeProposals = Array.isArray(proposals) ? proposals : [];
  const safeProjects = Array.isArray(projects) ? projects : [];

  const activeProposal = useMemo(() => {
    if (!safeProposals.length) return null;
    if (activeProposalId) {
      const found = safeProposals.find((p) => p?.id === activeProposalId);
      if (found) return found;
    }
    return safeProposals[0];
  }, [safeProposals, activeProposalId]);

  const calc = useMemo(() => {
    if (!activeProposal) return null;
    return calculateProposalSchedule(activeProposal);
  }, [activeProposal]);

  const linkedProject = useMemo(() => {
    if (!activeProposal?.convertedProjectId) return null;
    return safeProjects.find((p) => p?.id === activeProposal.convertedProjectId) || null;
  }, [activeProposal, safeProjects]);

  const linkedProjectCosts = useMemo(() => {
    if (!linkedProject || !Array.isArray(linkedProject.costLines)) {
      return { hasCosts: false, fotAmount: 0, overheadAmount: 0 };
    }
    let fotAmount = 0;
    let overheadAmount = 0;
    for (const line of linkedProject.costLines) {
      if (!line) continue;
      const eff = getCostLineEffectiveBudget(line, safeProjects, linkedProject.id);
      if (line.payMode === 'overhead' || line.role === 'Бензин и печать альбомов') {
        overheadAmount += eff;
      } else {
        fotAmount += eff;
      }
    }
    return {
      hasCosts: fotAmount > 0 || overheadAmount > 0,
      fotAmount: Math.round(fotAmount),
      overheadAmount: Math.round(overheadAmount),
    };
  }, [linkedProject, safeProjects]);

  const effectiveFotLimit =
    Number(linkedProject?.fotLimitPercent) || Number(defaultFotLimitPercent) || 45;

  const activeForecastConfig: KpForecastConfig = useMemo(() => {
    const id = activeProposal?.id || '';
    const saved = id ? forecastByProposalId[id] : undefined;
    if (saved) return saved;
    return {
      fotMode: linkedProjectCosts.hasCosts ? 'linked' : 'percent',
      fotPercent: 35,
      customFotAmount: calc ? Math.round(calc.baseTotal * 0.35) : 0,
      overheadPercent: 5,
      safeMarginTarget: 35,
    };
  }, [activeProposal?.id, forecastByProposalId, linkedProjectCosts.hasCosts, calc]);

  const updateForecastConfig = (patch: Partial<KpForecastConfig>) => {
    if (!activeProposal) return;
    setForecastByProposalId((prev) => ({
      ...prev,
      [activeProposal.id]: {
        ...activeForecastConfig,
        ...patch,
      },
    }));
  };

  const discountRec = useMemo(() => {
    if (!calc) return null;
    let forecastFotAmount = 0;
    let forecastOverheadAmount = 0;

    if (activeForecastConfig.fotMode === 'linked' && linkedProjectCosts.hasCosts) {
      forecastFotAmount = linkedProjectCosts.fotAmount;
      forecastOverheadAmount = linkedProjectCosts.overheadAmount;
    } else if (activeForecastConfig.fotMode === 'amount') {
      forecastFotAmount = Math.max(0, Math.round(activeForecastConfig.customFotAmount || 0));
      forecastOverheadAmount = Math.round(
        calc.baseTotal * (Math.max(0, activeForecastConfig.overheadPercent) / 100)
      );
    } else {
      forecastFotAmount = Math.round(
        calc.baseTotal * (Math.max(0, activeForecastConfig.fotPercent) / 100)
      );
      forecastOverheadAmount = Math.round(
        calc.baseTotal * (Math.max(0, activeForecastConfig.overheadPercent) / 100)
      );
    }

    return calculateProposalDiscountRecommendation({
      baseTotal: calc.baseTotal,
      currentFinalTotal: calc.finalTotal,
      forecastFotAmount,
      forecastOverheadAmount,
      fotLimitPercent: effectiveFotLimit,
      safeMarginTargetPercent: activeForecastConfig.safeMarginTarget,
    });
  }, [calc, activeForecastConfig, linkedProjectCosts, effectiveFotLimit]);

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

    const nextProposal: CommercialProposal = {
      ...activeProposal,
      templateChoice: choice,
      ratePerSqm: def.defaultRate,
      customDeliverables: [...def.deliverables],
      outsideProjectNotes: def.outsideProjectNotes,
      whatYouGetInHand: def.whatYouGetInHand,
      bonusNotes: def.bonusNotes,
      discountAmount: 0,
      finalContractTotal: nextTotal,
      customProjectDuration: '',
      isProjectDurationManual: false,
    };
    delete nextProposal.customStageAmounts;
    delete nextProposal.customStageLabels;
    delete nextProposal.customStageWorkingDays;
    delete nextProposal.customStageDurations;

    onUpdateProposal(nextProposal);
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
    const currentDeliverables = Array.isArray(activeProposal.customDeliverables)
      ? activeProposal.customDeliverables
      : [];
    onUpdateProposal({
      ...activeProposal,
      customDeliverables: [...currentDeliverables, trimmed],
    });
    setNewDeliverableText('');
  };

  const handleUpdateDeliverable = (index: number, value: string) => {
    if (!activeProposal) return;
    const next = Array.isArray(activeProposal.customDeliverables)
      ? [...activeProposal.customDeliverables]
      : [];
    next[index] = value;
    onUpdateProposal({ ...activeProposal, customDeliverables: next });
  };

  const handleRemoveDeliverable = (index: number) => {
    if (!activeProposal) return;
    const currentDeliverables = Array.isArray(activeProposal.customDeliverables)
      ? activeProposal.customDeliverables
      : [];
    onUpdateProposal({
      ...activeProposal,
      customDeliverables: currentDeliverables.filter((_, idx) => idx !== index),
    });
  };

  const handleDownloadPdf = async (format: 'a4' | 'mobile') => {
    if (!activeProposal || !calc || downloadingPdfFormat) return;
    setDownloadingPdfFormat(format);
    try {
      const activeTemplate =
        STUDIO_KP_TEMPLATES[activeProposal.templateChoice || 'template_3_stages'] ||
        STUDIO_KP_TEMPLATES.template_3_stages;
      await exportProposalPdf({
        proposal: activeProposal,
        packageTitle: activeTemplate.title,
        calc,
        format,
      });
      onNotify?.(format === 'mobile' ? 'PDF для телефона скачан' : 'PDF А4 для печати скачан');
    } catch (err) {
      onNotify?.(
        err instanceof Error
          ? `Не удалось сформировать PDF: ${err.message}`
          : 'Не удалось сформировать PDF-файл КП',
        'error'
      );
    } finally {
      setDownloadingPdfFormat(null);
    }
  };

  const handlePrintPdf = () => {
    if (!activeProposal) return;
    const previousTitle = document.title;
    const safeObj = (activeProposal.objectTitle || '').trim() || 'Дизайн-проект';
    document.title = `LIMUR PROJECT - ${activeProposal.number || 'КП'} - ${safeObj}`;
    try {
      window.print();
    } catch {
      onNotify?.('Печать ограничена в окне предпросмотра, используйте кнопку «Скачать PDF»', 'error');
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

  const activeTemplate =
    STUDIO_KP_TEMPLATES[activeProposal.templateChoice || 'template_3_stages'] ||
    STUDIO_KP_TEMPLATES.template_3_stages;
  const activeDeliverables = Array.isArray(activeProposal.customDeliverables)
    ? activeProposal.customDeliverables
    : activeTemplate.deliverables;
  const activeOptions = activeProposal.options || { supervision: false, sourcing: false };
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
              Настройка состава работ, сроков, расчёт сметы и экспорт PDF для телефона и А4
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onCreateProposal}
              className="flex h-9 items-center gap-1.5 border border-[#111827] bg-white px-3.5 text-xs font-semibold text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Создать КП
            </button>

            <button
              type="button"
              onClick={() => handleDownloadPdf('mobile')}
              disabled={downloadingPdfFormat !== null || areaInvalid}
              className="flex h-9 items-center gap-1.5 border border-[#111827] bg-[#111827] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#262626] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {downloadingPdfFormat === 'mobile' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              {downloadingPdfFormat === 'mobile' ? 'Генерация...' : 'Скачать PDF (для телефона)'}
            </button>

            <button
              type="button"
              onClick={() => handleDownloadPdf('a4')}
              disabled={downloadingPdfFormat !== null || areaInvalid}
              className="flex h-9 items-center gap-1.5 border border-[#111827] bg-white px-3.5 text-xs font-semibold text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {downloadingPdfFormat === 'a4' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              {downloadingPdfFormat === 'a4' ? 'Генерация...' : 'PDF А4 (для печати)'}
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
            {safeProposals.map((item) => {
              const isSelected = item.id === activeProposal.id;
              const statusInfo = STATUS_META[item.status] || STATUS_META.draft;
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
                      <span className="font-mono tabular-nums">{item.number || 'КП'}</span>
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
                      {(item.objectTitle || '').trim() || 'Без названия'} ·{' '}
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
                <MobileSafeNumberInput
                  value={activeProposal.areaSqm || 0}
                  resetKey={`${activeProposal.id}_area`}
                  min={0}
                  max={100000}
                  minOnBlur={1}
                  allowDecimal
                  emptyWhenZero
                  placeholder="80"
                  onValueChange={(nextArea) =>
                    handleAreaOrRateChange(nextArea, activeProposal.ratePerSqm)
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
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[#111827]">
                    Срок выполнения проекта
                  </label>
                  <div className="flex items-center gap-2">
                    {calc.isProjectDurationManual ? (
                      <>
                        <span className="border border-[#F59E0B] bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-medium text-[#B45309]">
                          Задан вручную
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handlePatch({
                              customProjectDuration: '',
                              isProjectDurationManual: false,
                            })
                          }
                          className="text-[11px] font-medium text-[#2563EB] hover:underline"
                        >
                          Вернуть авторасчёт
                        </button>
                      </>
                    ) : (
                      <span className="border border-[#15803D] bg-[#F0FDF4] px-1.5 py-0.5 text-[10px] font-medium text-[#15803D]">
                        Авто по этапам
                      </span>
                    )}
                  </div>
                </div>
                <input
                  type="text"
                  value={calc.effectiveProjectDurationLabel}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (!nextVal.trim()) {
                      handlePatch({
                        customProjectDuration: '',
                        isProjectDurationManual: false,
                      });
                    } else {
                      handlePatch({
                        customProjectDuration: nextVal,
                        isProjectDurationManual: true,
                      });
                    }
                  }}
                  placeholder={calc.autoProjectDurationLabel}
                  className="h-10 w-full border border-[#E5E7EB] bg-white px-3 text-xs text-[#0A0A0A] focus:border-[#111827] focus:outline-none"
                />
                <div className="mt-1 text-[11px] leading-snug text-[#525252]">
                  По этапам: <span className="font-mono text-[#0A0A0A]">{calc.durationSummary.formulaSummary}</span>{' '}
                  = <span className="font-mono font-semibold text-[#0A0A0A]">{calc.autoProjectDurationLabel}</span>
                  {' · '}замеры входят в 1-й этап.
                </div>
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

          {/* 2. Format & Stages Selection */}
          <div className="border border-[#E5E7EB] bg-white p-5">
            <div className="border-b border-[#E5E7EB] pb-3">
              <h2 className="text-sm font-semibold text-[#0A0A0A]">
                02. Формат и этапность КП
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
                <MobileSafeNumberInput
                  value={activeProposal.ratePerSqm || 0}
                  resetKey={`${activeProposal.id}_rate`}
                  min={0}
                  max={10000000}
                  minOnBlur={0}
                  onValueChange={(nextRate) =>
                    handleAreaOrRateChange(activeProposal.areaSqm, nextRate)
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
                <MobileSafeNumberInput
                  value={activeProposal.finalContractTotal || 0}
                  resetKey={`${activeProposal.id}_final`}
                  min={0}
                  max={999999999}
                  minOnBlur={0}
                  onValueChange={(nextFinal) => handleFinalContractChange(nextFinal)}
                  className="h-10 w-full border border-[#111827] bg-white px-3 font-mono text-xs font-semibold tabular-nums text-[#0A0A0A] focus:outline-none"
                />
                <div className="mt-1 flex items-center justify-between text-[11px]">
                  {calc.discountAmount > 0 ? (
                    <span
                      className={`font-mono tabular-nums ${
                        discountRec?.isCurrentDiscountOverSafe
                          ? 'font-semibold text-[#DC2626]'
                          : 'text-[#15803D]'
                      }`}
                    >
                      Скидка: −{formatCurrency(calc.discountAmount)} (−{calc.discountPercent}%)
                    </span>
                  ) : (
                    <span className="text-[#525252]">Без скидки</span>
                  )}
                </div>
              </div>
            </div>

            {/* Recommended Safe Discount Assistant (Strictly Inside KP Editor, Never Printed in PDF) */}
            {discountRec && (
              <div className="mt-4 min-w-0 border border-[#0A0A0A] bg-[#F8F9FA] p-3.5 sm:p-4">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#D4D4D4] pb-3">
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#525252]">
                      Защита маржи и порога ФОТ {discountRec.fotLimitPercent}% (не попадает в PDF)
                    </div>
                    <h4 className="mt-0.5 text-xs font-bold text-[#0A0A0A]">
                      Рекомендуемая скидка по прогнозу
                    </h4>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 border px-2.5 py-0.5 text-[11px] font-bold ${
                      discountRec.isCurrentDiscountOverSafe || discountRec.recommendedDiscountAmount <= 0
                        ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]'
                        : 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]'
                    }`}
                  >
                    {discountRec.isCurrentDiscountOverSafe ? (
                      <>
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                        <span>Выше безопасной</span>
                      </>
                    ) : discountRec.recommendedDiscountAmount <= 0 ? (
                      <>
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                        <span>Скидка рискованна</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-3 w-3 shrink-0" />
                        <span>Есть запас</span>
                      </>
                    )}
                  </span>
                </div>

                {/* Key Recommendation Figures */}
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="bg-[#0A0A0A] p-3.5 text-white">
                    <div className="flex items-center justify-between text-[11px] text-[#A3A3A3]">
                      <span>Рекомендуемая скидка и итоговая цена</span>
                      <span className="font-mono">{discountRec.recommendedDiscountPercent.toFixed(1)}%</span>
                    </div>
                    <div className="mt-1 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                      <div className="font-mono text-base font-bold text-[#4ADE80]">
                        Скидка {formatCurrency(discountRec.recommendedDiscountAmount)}
                      </div>
                      <div className="font-mono text-sm font-semibold text-white">
                        {discountRec.baseTotal !== discountRec.newContractAfterRecommended
                          ? `было ${formatCurrency(discountRec.baseTotal)} -> станет ${formatCurrency(discountRec.newContractAfterRecommended)}`
                          : `Итого со скидкой: ${formatCurrency(discountRec.newContractAfterRecommended)}`}
                      </div>
                    </div>
                  </div>

                  <div className="border border-[#D4D4D4] bg-white p-3">
                    <div className="text-[10px] text-[#525252]">
                      ФОТ при текущей сумме (≤ {discountRec.fotLimitPercent}%)
                    </div>
                    <div
                      className={`mt-0.5 font-mono text-base font-bold tabular-nums ${
                        discountRec.isCurrentOverFotLimit ? 'text-[#DC2626]' : 'text-[#0A0A0A]'
                      }`}
                    >
                      {discountRec.currentFotPercent.toFixed(1)}%
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] tabular-nums text-[#525252]">
                      ФОТ: {formatCurrency(discountRec.forecastFot)}
                    </div>
                  </div>

                  <div className="border border-[#D4D4D4] bg-white p-3">
                    <div className="text-[10px] text-[#525252]">
                      Прогноз маржи (цель ≥ {discountRec.safeMarginTargetPercent}%)
                    </div>
                    <div
                      className={`mt-0.5 font-mono text-base font-bold tabular-nums ${
                        discountRec.currentMarginAmount < 0 || discountRec.isCurrentBelowMarginTarget
                          ? 'text-[#DC2626]'
                          : 'text-[#15803D]'
                      }`}
                    >
                      {discountRec.currentMarginPercent.toFixed(1)}%
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] tabular-nums text-[#525252]">
                      Прибыль: {formatCurrency(discountRec.currentMarginAmount)}
                    </div>
                  </div>
                </div>

                {/* Status / Risk Explanation */}
                <div
                  className={`mt-3 flex items-start gap-2 border px-3 py-2 text-[11px] leading-relaxed ${
                    discountRec.isRisky
                      ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]'
                      : 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]'
                  }`}
                >
                  {discountRec.isRisky ? (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{discountRec.statusMessage}</span>
                </div>

                {/* Quick Apply / Reset Discount Actions */}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {(() => {
                    const safeRecAmount = Math.max(0, discountRec.recommendedDiscountAmount);
                    const isZeroOrNegative = safeRecAmount <= 0;
                    const isAlreadyApplied = calc.discountAmount === safeRecAmount;

                    return (
                      <button
                        type="button"
                        onClick={() => {
                          if (!isZeroOrNegative) {
                            const cleanRecTotal = Math.max(0, discountRec.newContractAfterRecommended);
                            const nextProposal = {
                              ...activeProposal,
                              finalContractTotal: cleanRecTotal,
                              discountAmount: safeRecAmount,
                            };
                            delete (nextProposal as any).customStageAmounts;
                            onUpdateProposal(nextProposal);
                            onNotify?.(`Применена рекомендуемая скидка −${formatCurrency(safeRecAmount)} (итог ${formatCurrency(cleanRecTotal)})`);
                          }
                        }}
                        disabled={isZeroOrNegative || isAlreadyApplied}
                        className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold transition-colors sm:flex-none ${
                          isZeroOrNegative
                            ? 'border border-[#D4D4D4] bg-[#F5F5F5] text-[#737373] cursor-not-allowed'
                            : isAlreadyApplied
                            ? 'border border-[#15803D] bg-[#F0FDF4] text-[#15803D]'
                            : 'bg-[#0A0A0A] text-white hover:bg-[#262626]'
                        }`}
                      >
                        {isZeroOrNegative ? (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#737373]" />
                        ) : (
                          <Check className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>
                          {isZeroOrNegative
                            ? 'Скидка не рекомендуется (0 ₽)'
                            : isAlreadyApplied
                            ? 'Рекомендуемая скидка применена'
                            : `Применить −${formatCurrency(safeRecAmount)}`}
                        </span>
                      </button>
                    );
                  })()}

                  {calc.discountAmount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        handleFinalContractChange(calc.baseTotal);
                        onNotify?.('Скидка сброшена до базовой стоимости КП');
                      }}
                      className="flex min-h-[38px] items-center justify-center gap-1.5 border border-[#0A0A0A] bg-white px-3 py-2 text-xs font-medium text-[#0A0A0A] transition-colors hover:bg-[#F4F4F4]"
                    >
                      <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                      <span>Без скидки</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowForecastSettings((v) => !v)}
                    aria-expanded={showForecastSettings}
                    className="ml-auto flex min-h-[38px] items-center gap-1.5 border border-[#D4D4D4] bg-white px-3 py-2 text-[11px] font-medium text-[#525252] transition-colors hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                    <span>{showForecastSettings ? 'Скрыть прогноз' : 'Прогноз затрат'}</span>
                  </button>
                </div>

                {/* Compact Collapsible Forecast Assumptions Panel */}
                {showForecastSettings && (
                  <div className="mt-3 space-y-3 border-t border-[#D4D4D4] pt-3 text-xs">
                    {linkedProjectCosts.hasCosts && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border border-[#D4D4D4] bg-white px-3 py-2">
                        <span className="text-[11px] text-[#525252]">
                          Затраты из связанного проекта (ФОТ{' '}
                          {formatCurrency(linkedProjectCosts.fotAmount)})
                        </span>
                        <button
                          type="button"
                          onClick={() => updateForecastConfig({ fotMode: 'linked' })}
                          className={`px-2.5 py-1 text-[11px] font-semibold ${
                            activeForecastConfig.fotMode === 'linked'
                              ? 'bg-[#0A0A0A] text-white'
                              : 'border border-[#D4D4D4] bg-[#F8F9FA] text-[#0A0A0A]'
                          }`}
                        >
                          Использовать из объекта
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <div className="mb-1.5 text-[11px] font-medium text-[#525252]">
                          Прогноз ФОТ команды от базы КП
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {[30, 35, 40, 45].map((pct) => {
                            const isActive =
                              activeForecastConfig.fotMode === 'percent' &&
                              activeForecastConfig.fotPercent === pct;
                            return (
                              <button
                                key={pct}
                                type="button"
                                onClick={() =>
                                  updateForecastConfig({
                                    fotMode: 'percent',
                                    fotPercent: pct,
                                    customFotAmount: Math.round(calc.baseTotal * (pct / 100)),
                                  })
                                }
                                className={`min-h-[32px] px-2.5 py-1 font-mono text-[11px] font-bold transition-colors ${
                                  isActive
                                    ? 'bg-[#0A0A0A] text-white'
                                    : 'border border-[#D4D4D4] bg-white text-[#525252] hover:border-[#0A0A0A]'
                                }`}
                              >
                                {pct}%
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-[11px] font-medium text-[#525252]">
                          Или свой прогноз ФОТ, ₽
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={
                            activeForecastConfig.fotMode === 'amount'
                              ? activeForecastConfig.customFotAmount
                              : discountRec.forecastFot
                          }
                          onChange={(e) =>
                            updateForecastConfig({
                              fotMode: 'amount',
                              customFotAmount: Math.max(0, parseFloat(e.target.value) || 0),
                            })
                          }
                          className="h-9 w-full border border-[#D4D4D4] bg-white px-2.5 font-mono text-xs tabular-nums text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <div className="mb-1.5 text-[11px] font-medium text-[#525252]">
                          Целевая минимальная маржа
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {[25, 30, 35, 40].map((target) => (
                            <button
                              key={target}
                              type="button"
                              onClick={() => updateForecastConfig({ safeMarginTarget: target })}
                              className={`min-h-[32px] px-2.5 py-1 font-mono text-[11px] font-bold transition-colors ${
                                activeForecastConfig.safeMarginTarget === target
                                  ? 'bg-[#0A0A0A] text-white'
                                  : 'border border-[#D4D4D4] bg-white text-[#525252] hover:border-[#0A0A0A]'
                              }`}
                            >
                              {target}%
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="mb-1.5 text-[11px] font-medium text-[#525252]">
                          Прямые расходы (печать/логистика)
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {[0, 5, 10].map((ov) => (
                            <button
                              key={ov}
                              type="button"
                              onClick={() => updateForecastConfig({ overheadPercent: ov })}
                              className={`min-h-[32px] px-2.5 py-1 font-mono text-[11px] font-bold transition-colors ${
                                activeForecastConfig.overheadPercent === ov
                                  ? 'bg-[#0A0A0A] text-white'
                                  : 'border border-[#D4D4D4] bg-white text-[#525252] hover:border-[#0A0A0A]'
                              }`}
                            >
                              {ov}%
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5 border-t border-[#E5E7EB] pt-2.5 text-[11px] text-[#525252] sm:grid-cols-2">
                      <div className="flex items-center justify-between bg-white px-2.5 py-1.5 border border-[#E5E7EB]">
                        <span>Потолок по ФОТ ≤ {discountRec.fotLimitPercent}%:</span>
                        <span className="font-mono font-bold text-[#0A0A0A]">
                          {formatCurrency(discountRec.maxDiscountByFot)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between bg-white px-2.5 py-1.5 border border-[#E5E7EB]">
                        <span>Потолок по марже ≥ {discountRec.safeMarginTargetPercent}%:</span>
                        <span className="font-mono font-bold text-[#15803D]">
                          {formatCurrency(discountRec.maxDiscountByMargin)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Collapsible 45% FOT Threshold Explainer */}
                <FotThresholdExplainer
                  fotLimitPercent={discountRec.fotLimitPercent}
                  compact={true}
                  className="mt-3"
                />
              </div>
            )}

            {/* Deliverables items */}
            <div className="mt-5 border-t border-[#E5E7EB] pt-4">
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-semibold text-[#111827]">
                  Состав работ / В проект войдёт ({activeDeliverables.length})
                </label>
              </div>
              <div className="space-y-2">
                {activeDeliverables.map((item, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <span className="mt-2 w-5 shrink-0 font-mono text-[11px] tabular-nums text-[#737373]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <textarea
                      rows={2}
                      value={item}
                      onChange={(e) => handleUpdateDeliverable(idx, e.target.value)}
                      className="min-h-[44px] flex-1 border border-[#E5E7EB] bg-white p-2 text-xs text-[#0A0A0A] focus:border-[#111827] focus:outline-none resize-y"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveDeliverable(idx)}
                      className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center border border-[#E5E7EB] text-[#737373] transition-colors hover:border-[#DC2626] hover:text-[#DC2626]"
                      aria-label="Удалить пункт"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddDeliverable} className="mt-2.5 flex items-start gap-2">
                <textarea
                  rows={2}
                  value={newDeliverableText}
                  onChange={(e) => setNewDeliverableText(e.target.value)}
                  placeholder="Добавить пункт в проект..."
                  className="min-h-[44px] flex-1 border border-[#E5E7EB] bg-[#F8F9FA] p-2 text-xs text-[#0A0A0A] focus:border-[#111827] focus:bg-white focus:outline-none resize-y"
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
                    checked={Boolean(activeOptions.supervision)}
                    onChange={(e) =>
                      handlePatch({
                        options: { ...activeOptions, supervision: e.target.checked },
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
                    checked={Boolean(activeOptions.sourcing)}
                    onChange={(e) =>
                      handlePatch({
                        options: { ...activeOptions, sourcing: e.target.checked },
                      })
                    }
                    className="mt-0.5 h-4 w-4 accent-[#0A0A0A]"
                  />
                  <div>
                    <div className="text-xs font-semibold text-[#0A0A0A]">Комплектация</div>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 border border-[#E5E7EB] bg-[#F8F9FA] p-3 transition-colors hover:border-[#111827] sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={Boolean(activeProposal.showSignatureBlock)}
                    onChange={(e) =>
                      handlePatch({ showSignatureBlock: e.target.checked })
                    }
                    className="mt-0.5 h-4 w-4 accent-[#0A0A0A]"
                  />
                  <div>
                    <div className="text-xs font-semibold text-[#0A0A0A]">Добавить блок подписи внизу КП</div>
                  </div>
                </label>
              </div>
            </div>
          </div>

          {/* 3. Measurement Advance & Payment Schedule (Collapsible Бюджет КП) */}
          <div className="border border-[#E5E7EB] bg-white p-5">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <div>
                <h2 className="text-sm font-semibold text-[#0A0A0A]">
                  03. Бюджет КП и график этапов
                </h2>
                <div className="mt-0.5 text-[11px] text-[#525252]">
                  Свободное редактирование замеров, сумм оплат и описания каждого этапа
                </div>
              </div>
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
              <div className="mt-4 space-y-4">
                <div className="border border-[#E5E7EB] bg-[#F8F9FA] p-3.5 space-y-3">
                  <div className="text-xs font-semibold text-[#0A0A0A]">Выезд для замеров (10 000 ₽)</div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {[
                      { id: 'deduct_stage1', label: 'Учесть как аванс (вычесть из 1 этапа)' },
                      { id: 'already_paid', label: 'Уже оплачено (зелёная строка)' },
                      { id: 'remove', label: 'Убрать из КП' },
                    ].map((mode) => {
                      const currentMode = activeProposal.measurementMode || (activeProposal.hasMeasurementAdvance ? 'deduct_stage1' : 'remove');
                      const isSelected = currentMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => handlePatch({ measurementMode: mode.id as any, hasMeasurementAdvance: mode.id !== 'remove' })}
                          className={`border p-2 text-left text-xs font-medium transition-colors ${
                            isSelected
                              ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                              : 'border-[#D4D4D4] bg-white text-[#525252] hover:border-[#0A0A0A]'
                          }`}
                        >
                          {mode.label}
                        </button>
                      );
                    })}
                  </div>
                  {(activeProposal.measurementMode || (activeProposal.hasMeasurementAdvance ? 'deduct_stage1' : 'remove')) !== 'remove' && (
                    <div className="space-y-2 pt-2 border-t border-[#E5E7EB]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-[#525252]">Сумма замеров:</span>
                        <div className="flex items-center gap-1.5">
                          <MobileSafeNumberInput
                            value={activeProposal.measurementAdvanceAmount || 0}
                            resetKey={`${activeProposal.id}_measurement_amount`}
                            min={0}
                            max={99999999}
                            minOnBlur={0}
                            emptyWhenZero
                            placeholder="10000"
                            onValueChange={(val) =>
                              handlePatch({ measurementAdvanceAmount: val })
                            }
                            className="h-8 w-28 border border-[#111827] bg-white px-2.5 text-right font-mono text-xs font-semibold tabular-nums text-[#0A0A0A] focus:outline-none"
                          />
                          <span className="text-xs text-[#525252]">₽</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-[#525252]">Срок выезда на замеры:</span>
                        <input
                          type="text"
                          value={activeProposal.customMeasurementWorkingDays ?? '1-3 р.д.'}
                          onChange={(e) =>
                            handlePatch({ customMeasurementWorkingDays: e.target.value })
                          }
                          placeholder="1-3 р.д."
                          className="h-8 w-32 border border-[#111827] bg-white px-2.5 text-center font-mono text-xs text-[#0A0A0A] focus:outline-none"
                        />
                      </div>
                      <div className="text-[10px] leading-snug text-[#737373]">
                        Замеры входят в срок 1-го этапа и не суммируются отдельно с общим сроком проекта.
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-4">
                  {calc.rows.map((row) => {
                    const isAdv = Boolean(row.isAdvance);
                    const stageKey = row.key;
                    const currentCustomVal =
                      activeProposal.customStageAmounts?.[stageKey] ?? row.amount;
                    const currentLabelText =
                      activeProposal.customStageLabels?.[stageKey] !== undefined
                        ? activeProposal.customStageLabels[stageKey]
                        : row.label;

                    return (
                      <div
                        key={row.key}
                        className="border border-[#E5E7EB] bg-[#FAFAFA] p-3.5 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-bold text-[#0A0A0A]">
                            {isAdv ? 'Выезд для замеров' : `Плата за ${row.label.split(':')[0] || row.percentLabel}`}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-[#525252]">
                              {row.percentLabel} · {row.workingDays}
                            </span>
                            {!isAdv && (
                              <div className="flex items-center gap-1.5">
                                <MobileSafeNumberInput
                                  value={currentCustomVal}
                                  resetKey={`${activeProposal.id}_stage_amt_${stageKey}`}
                                  min={0}
                                  max={999999999}
                                  minOnBlur={0}
                                  emptyWhenZero
                                  placeholder="0"
                                  onValueChange={(val) => {
                                    const nextCustomMap = {
                                      ...(activeProposal.customStageAmounts || {}),
                                      [stageKey]: val,
                                    };
                                    handlePatch({ customStageAmounts: nextCustomMap });
                                  }}
                                  className="h-8 w-28 border border-[#111827] bg-white px-2 text-right font-mono text-xs font-semibold tabular-nums text-[#0A0A0A] focus:outline-none"
                                />
                                <span className="text-xs text-[#525252]">₽</span>
                              </div>
                            )}
                            {isAdv && (
                              <div className="font-mono text-xs font-bold tabular-nums text-[#0A0A0A]">
                                {formatCurrency(row.amount)}
                              </div>
                            )}
                          </div>
                        </div>

                        {!isAdv && row.durationConfig && (
                          <div className="space-y-2.5">
                            <StageDurationControl
                              proposalId={activeProposal.id}
                              stageKey={stageKey}
                              config={row.durationConfig}
                              displayText={row.workingDays}
                              onChange={(nextConfig, nextDisplayText) => {
                                const nextDurations = {
                                  ...(activeProposal.customStageDurations || {}),
                                  [stageKey]: nextConfig,
                                };
                                const nextWorkingDays = {
                                  ...(activeProposal.customStageWorkingDays || {}),
                                  [stageKey]: nextDisplayText,
                                };
                                const patch: Partial<CommercialProposal> = {
                                  customStageDurations: nextDurations,
                                  customStageWorkingDays: nextWorkingDays,
                                };
                                // Automatically keep top total duration synced unless user explicitly keeps manual override
                                if (!calc.isProjectDurationManual) {
                                  patch.customProjectDuration = '';
                                  patch.isProjectDurationManual = false;
                                }
                                handlePatch(patch);
                              }}
                            />

                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <label className="font-medium text-[#525252]">
                                  Состав работ / описание этапа (доступно для правок):
                                </label>
                                {activeProposal.customStageLabels?.[stageKey] !== undefined && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextLabels = {
                                        ...(activeProposal.customStageLabels || {}),
                                      };
                                      delete nextLabels[stageKey];
                                      handlePatch({ customStageLabels: nextLabels });
                                      onNotify?.('Текст этапа сброшен к исходному');
                                    }}
                                    className="text-[10px] text-[#2563EB] hover:underline"
                                  >
                                    Сбросить к исходному
                                  </button>
                                )}
                              </div>
                              <textarea
                                rows={2}
                                value={currentLabelText}
                                onChange={(e) => {
                                  const nextLabels = {
                                    ...(activeProposal.customStageLabels || {}),
                                    [stageKey]: e.target.value,
                                  };
                                  handlePatch({ customStageLabels: nextLabels });
                                }}
                                className="w-full border border-[#D4D4D4] bg-white p-2 text-xs text-[#0A0A0A] focus:border-[#111827] focus:outline-none"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <div className="border border-[#E5E7EB] bg-[#F8F9FA] px-4 py-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#0A0A0A]">Итого по графику оплат:</span>
                      <span className="font-mono text-sm font-bold tabular-nums text-[#0A0A0A]">
                        {formatCurrency(calc.scheduleSum)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-2 text-[11px]">
                      <span className="text-[#525252]">Общий срок по этапам:</span>
                      <span className="font-mono font-semibold text-[#0A0A0A]">
                        {calc.autoProjectDurationLabel}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#737373]">
                      {calc.durationSummary.formulaSummary} · замеры входят в 1-й этап
                    </div>

                    {calc.isProjectDurationManual &&
                      calc.effectiveProjectDurationLabel.trim() !==
                        calc.autoProjectDurationLabel.trim() && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border border-[#F59E0B] bg-[#FFFBEB] px-2.5 py-1.5 text-[11px] text-[#B45309]">
                          <span>
                            Вверху КП задан ручной срок: «{calc.effectiveProjectDurationLabel}»
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handlePatch({
                                customProjectDuration: '',
                                isProjectDurationManual: false,
                              })
                            }
                            className="font-semibold underline hover:text-[#92400E]"
                          >
                            Синхронизировать с этапами
                          </button>
                        </div>
                      )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-2 text-[11px]">
                      <span className="text-[#525252]">
                        Сумма по договору КП: {formatCurrency(calc.finalTotal)}
                      </span>
                      {calc.scheduleDelta === 0 ? (
                        <span className="font-semibold text-[#15803D]">
                          ✓ График полностью сошёлся с суммой КП
                        </span>
                      ) : calc.scheduleDelta > 0 ? (
                        <span className="font-semibold text-[#DC2626]">
                          Превышение графика на +{formatCurrency(calc.scheduleDelta)}
                        </span>
                      ) : (
                        <span className="font-semibold text-[#D97706]">
                          Остаток до суммы КП: {formatCurrency(Math.abs(calc.scheduleDelta))}
                        </span>
                      )}
                    </div>

                    {calc.scheduleDelta !== 0 && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            const nextProposal = { ...activeProposal };
                            delete nextProposal.customStageAmounts;
                            onUpdateProposal(nextProposal);
                            onNotify?.('График оплат сброшен к пропорциональному автораспределению');
                          }}
                          className="text-[11px] font-medium text-[#2563EB] hover:underline"
                        >
                          Сбросить ручные правки сумм (автораспределение по долям)
                        </button>
                      </div>
                    )}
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
              {Boolean((activeProposal.clientName || '').trim() || (activeProposal.clientPhone || '').trim()) && (
                <div className="border-b border-[#E5E7EB] p-4 sm:border-r">
                  <div className="text-[11px] font-medium text-[#525252]">Заказчик</div>
                  {(activeProposal.clientName || '').trim() && (
                    <div className="mt-1 text-sm font-semibold text-[#0A0A0A]">
                      {activeProposal.clientName.trim()}
                    </div>
                  )}
                  {(activeProposal.clientPhone || '').trim() && (
                    <div className="mt-0.5 font-mono text-xs tabular-nums text-[#525252]">
                      {activeProposal.clientPhone.trim()}
                    </div>
                  )}
                </div>
              )}

              {Boolean((activeProposal.objectTitle || '').trim() || (activeProposal.city || '').trim()) && (
                <div className="border-b border-[#E5E7EB] p-4 sm:border-r">
                  <div className="text-[11px] font-medium text-[#525252]">Объект проектирования</div>
                  {(activeProposal.objectTitle || '').trim() && (
                    <div className="mt-1 text-sm font-semibold text-[#0A0A0A]">
                      {activeProposal.objectTitle.trim()}
                    </div>
                  )}
                  {Boolean((activeProposal.city || '').trim() || activeProposal.objectType) && (
                    <div className="mt-0.5 text-xs text-[#525252]">
                      {[
                        (activeProposal.city || '').trim(),
                        activeProposal.objectType === 'commercial'
                          ? 'Коммерческое помещение'
                          : 'Жилой интерьер',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  )}
                </div>
              )}

              <div className="border-b border-[#E5E7EB] p-4 sm:border-b-0 sm:border-r">
                <div className="text-[11px] font-medium text-[#525252]">
                  Площадь по обмерному плану
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="font-mono text-base font-bold tabular-nums text-[#0A0A0A]">
                    {calc.safeArea} м²
                  </span>
                  {(activeProposal.measurementPlanUrl || '').trim() && (
                    <a
                      href={(() => {
                        const u = activeProposal.measurementPlanUrl.trim();
                        return /^https?:\/\//i.test(u) ? u : `https://${u}`;
                      })()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-[#111827] hover:underline"
                    >
                      Обмерный план ↗
                    </a>
                  )}
                </div>
              </div>

              <div className="p-4">
                <div className="text-[11px] font-medium text-[#525252]">
                  Срок выполнения проекта
                </div>
                <div className="mt-1 text-sm font-semibold text-[#0A0A0A]">
                  {activeTemplate.shortTitle.replace(/КП на \d+ этапа/, '').trim() || 'Индивидуальный дизайн-проект'}
                </div>
                <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-[#0A0A0A]">
                  {calc.effectiveProjectDurationLabel}
                </div>
              </div>
            </section>

            {/* Section 02: Cost Estimate & Payment Schedule */}
            <section className="kp-print-avoid-break mt-7">
              <div className="mb-2.5 flex items-baseline justify-between border-b border-[#111827] pb-1.5">
                <h3 className="text-xs font-bold tracking-[0.06em] text-[#0A0A0A]">
                  02. РАСЧЁТ СТОИМОСТИ И ГРАФИК ПЛАТЕЖЕЙ
                </h3>
              </div>

              <div className="space-y-2">
                {calc.rows.map((row: any) => (
                  <div
                    key={row.key}
                    className={`kp-print-avoid-break border p-3.5 ${
                      row.isAlreadyPaid
                        ? 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]'
                        : row.isAdvance
                        ? 'border-[#E5E7EB] bg-[#F8F9FA]'
                        : 'border-[#E5E7EB] bg-[#FAFAFA]'
                    }`}
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className={`text-xs font-bold ${row.isAlreadyPaid ? 'text-[#15803D]' : 'text-[#0A0A0A]'}`}>
                        {row.label}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className={`font-mono text-xs ${row.isAlreadyPaid ? 'text-[#15803D]' : 'text-[#525252]'} whitespace-nowrap`}>
                          {row.percentLabel} · {row.workingDays}
                        </span>
                        <span className={`font-mono text-sm font-bold tabular-nums ${row.isAlreadyPaid ? 'text-[#15803D]' : 'text-[#0A0A0A]'} whitespace-nowrap`}>
                          {formatCurrency(row.amount)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}

                {calc.discountAmount > 0 && (
                  <div className="kp-print-avoid-break flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between border border-[#15803D] bg-[#F0FDF4] p-3.5 text-[#15803D]">
                    <div className="text-xs font-bold">
                      СКИДКА ДЛЯ КЛИЕНТА: −{formatCurrency(calc.discountAmount)} (−{calc.discountPercent}%)
                    </div>
                    <div className="font-mono text-xs font-semibold tabular-nums">
                      До скидки: {formatCurrency(calc.baseTotal)} → Итог: {formatCurrency(calc.finalTotal)}
                    </div>
                  </div>
                )}

                <div className="kp-print-avoid-break flex items-center justify-between border-t-2 border-[#111827] bg-[#111827] p-3.5 text-white">
                  <div className="text-xs font-bold tracking-[0.04em]">
                    {calc.discountAmount > 0 ? 'ИТОГО СО СКИДКОЙ' : 'ИТОГО ПО ДОГОВОРУ'}
                    <span className="hidden sm:inline font-normal opacity-80">
                      {' '}
                      ({calc.safeArea} м² × {formatCurrency(activeProposal.ratePerSqm)}/м²)
                    </span>
                  </div>
                  <div className="font-mono text-base font-bold tabular-nums whitespace-nowrap">
                    {formatCurrency(calc.finalTotal)}
                  </div>
                </div>
              </div>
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

            {/* Footer / Signature Block (Optional) */}
            <footer className="kp-print-avoid-break mt-9 border-t border-[#0A0A0A] pt-4 text-xs text-[#525252]">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <LimurLogo className="h-10 w-auto shrink-0" />
                  <div className="mt-1 text-[11px] text-[#525252]">
                    Архитектурное проектирование и дизайн интерьеров
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-[#111827]">
                    https://limurproject.ru
                  </div>
                </div>

                {activeProposal.showSignatureBlock && (
                  <div className="grid grid-cols-2 gap-6 text-right">
                    <div>
                      <div className="text-[11px] font-semibold text-[#0A0A0A]">Руководитель студии</div>
                      <div className="mt-6 border-b border-[#111827]"></div>
                      <div className="mt-1 text-[10px] text-[#737373]">подпись / дата</div>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-[#0A0A0A]">
                        {(activeProposal.clientName || '').trim() || 'Заказчик'}
                      </div>
                      <div className="mt-6 border-b border-[#111827]"></div>
                      <div className="mt-1 text-[10px] text-[#737373]">подпись / дата</div>
                    </div>
                  </div>
                )}
              </div>
            </footer>
          </article>
        </div>
      </div>
    </div>
  );
};
