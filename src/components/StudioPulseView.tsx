import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  Plus,
} from 'lucide-react';
import { AppData, Project, ProjectStatus, StudioExpense } from '../types';
import {
  calculateStudioCashAndMonthlyLedger,
  calculateStudioPulse,
  calculateTeamWorkloadSummary,
  formatCurrency,
  formatMonthLabel,
  getCurrentMonthIso,
  shiftMonthIso,
} from '../utils/calculations';
import { ArchitecturalDonutChart, DonutSlice } from './ArchitecturalDonutChart';
import { FotThresholdExplainer } from './FotThresholdExplainer';
import { StudioCashLedgerSection } from './StudioCashLedgerSection';

interface StudioPulseViewProps {
  data: AppData;
  onSelectProject: (projectId: string) => void;
  onSelectTeamMember?: (memberId: string) => void;
  onOpenNewProject: () => void;
  onEditProject: (project: Project) => void;
  onDeleteProject: (project: Project) => void;
  onDeleteAllDemo: () => void;
  onCopyClientLink: (project: Project) => void;
  onUpdateProjectStatus: (projectId: string, status: ProjectStatus) => void;
  onOpenBackup: () => void;
  onUpdateInitialCashBalance: (amount: number) => void;
  onAddStudioExpense: (expense: StudioExpense) => void;
  onUpdateStudioExpense: (expense: StudioExpense) => void;
  onDeleteStudioExpense: (id: string) => void;
}

const STATUS_FILTERS: Array<'Все' | ProjectStatus> = [
  'Все',
  'В работе',
  'На паузе',
  'Заморожен',
  'Сдан',
];

const STUDIO_DONUT_COLORS = [
  '#0A0A0A',
  '#3B3B3B',
  '#6B6B6B',
  '#9A9A9A',
  '#C4C4C4',
  '#DEDEDE',
];

function getTrafficSignal(level: 'ok' | 'warning' | 'critical'): {
  shortLabel: string;
  label: string;
  textClass: string;
  badgeClass: string;
  borderClass: string;
} {
  if (level === 'critical') {
    return {
      shortLabel: 'Риск',
      label: 'Зона риска',
      textClass: 'text-[#DC2626]',
      badgeClass: 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]',
      borderClass: 'border-[#DC2626]',
    };
  }
  if (level === 'warning') {
    return {
      shortLabel: 'Внимание',
      label: 'Внимание',
      textClass: 'text-[#B45309]',
      badgeClass: 'border-[#D97706] bg-[#FFFBEB] text-[#B45309]',
      borderClass: 'border-[#D97706]',
    };
  }
  return {
    shortLabel: 'Норма',
    label: 'В графике',
    textClass: 'text-[#15803D]',
    badgeClass: 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]',
    borderClass: 'border-[#15803D]',
  };
}

export const StudioPulseView: React.FC<StudioPulseViewProps> = ({
  data,
  onSelectProject,
  onSelectTeamMember,
  onOpenNewProject,
  onDeleteAllDemo,
  onOpenBackup,
  onUpdateInitialCashBalance,
  onAddStudioExpense,
  onUpdateStudioExpense,
  onDeleteStudioExpense,
}) => {
  const [statusFilter, setStatusFilter] = useState<'Все' | ProjectStatus>('Все');
  const [onlyRisk, setOnlyRisk] = useState(false);
  const [forecastMonth, setForecastMonth] = useState<string>(getCurrentMonthIso());
  const [risksSectionOpen, setRisksSectionOpen] = useState(true);
  const [allProjectsBudgetCostOpen, setAllProjectsBudgetCostOpen] = useState(true);
  const [teamSectionOpen, setTeamSectionOpen] = useState(true);
  const [expandedMemberIds, setExpandedMemberIds] = useState<Record<string, boolean>>({});

  const projects = Array.isArray(data?.projects) ? data.projects : [];

  const pulse = useMemo(() => calculateStudioPulse(data), [data]);
  const monthlyLedger = useMemo(
    () => calculateStudioCashAndMonthlyLedger(data, forecastMonth),
    [data, forecastMonth]
  );

  const demoProjects = useMemo(
    () => projects.filter((p) => Boolean(p?.isDemo) || (p?.name || '').includes('[ДЕМО]')),
    [projects]
  );

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (!p) return false;
      if (onlyRisk && !pulse.projectAtRisk[p.id]) return false;
      if (statusFilter !== 'Все' && p.status !== statusFilter) return false;
      return true;
    });
  }, [projects, statusFilter, onlyRisk, pulse.projectAtRisk]);

  // Max financial value across all projects for normalized comparative chart
  const maxProjectChartValue = useMemo(() => {
    let maxVal = 1;
    for (const p of projects) {
      const f = pulse.projectFinances[p.id];
      if (!f) continue;
      maxVal = Math.max(maxVal, f.contractTotal, f.paidTotal, f.totalCosts);
    }
    return maxVal;
  }, [projects, pulse.projectFinances]);

  const studioCostSlices: DonutSlice[] = useMemo(
    () =>
      (pulse.studioCostBreakdown ?? []).map((item, idx) => ({
        id: item.group,
        label: item.group,
        value: item.amount,
        percent: item.percent,
        color: STUDIO_DONUT_COLORS[idx % STUDIO_DONUT_COLORS.length],
      })),
    [pulse.studioCostBreakdown]
  );

  const paidOverallPct =
    pulse.totalContract > 0
      ? Math.round((pulse.totalPaid / pulse.totalContract) * 100)
      : 0;

  const fotOverallPct =
    pulse.totalContract > 0
      ? Math.round((pulse.totalFot / pulse.totalContract) * 100)
      : 0;

  // Team Member Summary calculations («Сотрудники и объёмы»)
  // Strictly isolates each project's budget while summing specialists across 2+ objects
  const teamMemberSummaries = useMemo(
    () => calculateTeamWorkloadSummary(data, forecastMonth),
    [data, forecastMonth]
  );

  const toggleMemberProjects = (id: string) => {
    setExpandedMemberIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const teamTotals = useMemo(() => {
    return teamMemberSummaries.reduce(
      (acc, item) => ({
        assignedBudget: acc.assignedBudget + item.totalAssignedBudget,
        remainingPayout: acc.remainingPayout + item.remainingPayout,
      }),
      { assignedBudget: 0, remainingPayout: 0 }
    );
  }, [teamMemberSummaries]);

  return (
    <div className="min-w-0 space-y-7 sm:space-y-9">
      {/* Editorial Hero Header */}
      <div className="flex flex-col justify-between gap-4 border-b-2 border-[#0A0A0A] pb-5 sm:gap-5 sm:pb-6 md:flex-row md:items-end">
        <div className="min-w-0">
          <div className="text-xs text-[#525252]">
            Сводный аналитический дашборд · {projects.length}{' '}
            {projects.length === 1 ? 'объект' : 'объектов'} ·{' '}
            <span className="font-mono font-semibold tabular-nums text-[#0A0A0A]">
              {pulse.totalAreaSqm} м²
            </span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#0A0A0A] sm:mt-2 sm:text-4xl">
            Пульс студии
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => setOnlyRisk((v) => !v)}
            aria-pressed={onlyRisk}
            className={`flex min-h-[40px] items-center gap-1.5 border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:gap-2 sm:px-4 ${
              onlyRisk
                ? 'border-[#DC2626] bg-[#DC2626] text-white'
                : pulse.riskProjectsCount > 0
                ? 'border-[#DC2626] bg-white text-[#DC2626] hover:bg-[#DC2626] hover:text-white'
                : 'border-[#0A0A0A] bg-white text-[#0A0A0A] hover:bg-[#F4F4F4]'
            }`}
            title="Показать только объекты с просрочкой или риском"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>В зоне риска</span>
            <span className="font-mono tabular-nums">({pulse.riskProjectsCount})</span>
          </button>

          <button
            type="button"
            onClick={onOpenBackup}
            className="min-h-[40px] border border-[#0A0A0A] bg-white px-3 py-2 text-xs font-medium text-[#0A0A0A] transition-colors hover:bg-[#F4F4F4] whitespace-nowrap shrink-0 sm:px-4"
          >
            Резервная копия JSON
          </button>

          <button
            type="button"
            onClick={onOpenNewProject}
            className="flex min-h-[40px] items-center gap-1.5 bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#262626] whitespace-nowrap shrink-0 sm:px-5"
          >
            <Plus className="h-3.5 w-3.5" />
            Новый проект
          </button>
        </div>
      </div>

      {/* Demo Template Notice */}
      {demoProjects.length > 0 && (
        <div className="flex flex-col items-start justify-between gap-3 border border-[#0A0A0A] bg-[#F4F4F4] px-4 py-3.5 sm:flex-row sm:items-center sm:px-5 sm:py-4">
          <p className="text-xs leading-relaxed text-[#525252]">
            <span className="font-semibold text-[#0A0A0A]">
              Активен демонстрационный портфель ({demoProjects.length}{' '}
              {demoProjects.length === 1 ? 'проект' : 'проекта'}).
            </span>{' '}
            Показаны примеры объектов со схемами 30/50/20 и 50/50. Вы можете удалить их одной кнопкой.
          </p>
          <button
            type="button"
            onClick={onDeleteAllDemo}
            className="min-h-[40px] w-full border border-[#0A0A0A] bg-white px-3.5 py-2 text-xs font-semibold text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white sm:w-auto sm:whitespace-nowrap sm:shrink-0"
          >
            Удалить демо-данные и начать с нуля
          </button>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          1. TOP: COMPACT PROJECT CARDS IN TWO COLUMNS (ZERO OVERLAP)
          ───────────────────────────────────────────────────────────── */}
      <section aria-label="Ячейки проектов студии" className="min-w-0 space-y-4">
        <div className="flex flex-col justify-between gap-3 border-b border-[#0A0A0A] pb-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 min-w-0">
            <LayoutGrid className="h-4 w-4 shrink-0 text-[#0A0A0A]" />
            <h2 className="text-base font-bold tracking-tight text-[#0A0A0A]">
              Объекты студии (Пульс и светофор)
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#525252]">
            <span className="sr-only sm:not-sr-only">Фильтр:</span>
            <div className="flex flex-wrap gap-1">
              {STATUS_FILTERS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[34px] px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    statusFilter === st
                      ? 'bg-[#0A0A0A] text-white'
                      : 'border border-[#D4D4D4] bg-white text-[#525252] hover:text-[#0A0A0A]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredProjects.length === 0 ? (
          <div className="border border-[#0A0A0A] bg-white px-6 py-12 text-center">
            <p className="text-sm font-semibold text-[#0A0A0A]">
              {projects.length === 0
                ? 'Список проектов пуст'
                : onlyRisk
                ? 'Проблемных объектов в зоне риска нет'
                : 'По вашему запросу проекты не найдены'}
            </p>
            <button
              type="button"
              onClick={onOpenNewProject}
              className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#262626]"
            >
              <Plus className="h-3.5 w-3.5" />
              Создать новый проект
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
            {filteredProjects.map((project) => {
              const riskLevel = pulse.projectRiskLevel[project.id] || 'ok';
              const riskReasons = pulse.projectRiskReasons[project.id] || [];
              const signal = getTrafficSignal(riskLevel);

              return (
                <article
                  key={project.id}
                  className={`flex min-w-0 flex-col justify-between gap-2.5 overflow-hidden border-2 bg-white p-2.5 shadow-sm transition-shadow hover:shadow-md sm:gap-3 sm:p-4 ${signal.borderClass}`}
                >
                  <div className="min-w-0">
                    {/* Compact Status Tag (Green / Gold / Red) */}
                    <div className="flex items-center justify-between gap-1.5 min-w-0">
                      <span
                        className={`inline-flex max-w-full items-center truncate border px-1.5 py-0.5 text-[10px] font-bold leading-tight sm:px-2 sm:text-[11px] ${signal.badgeClass}`}
                      >
                        <span className="sm:hidden">{signal.shortLabel}</span>
                        <span className="hidden sm:inline">{signal.label}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#525252] sm:text-[11px]">
                        {project.areaSqm} м²
                      </span>
                    </div>

                    {/* Clean Title & Address without overlap */}
                    <button
                      type="button"
                      onClick={() => onSelectProject(project.id)}
                      className="mt-2 block w-full min-w-0 text-left focus:outline-none"
                    >
                      <h3 className="line-clamp-2 break-words text-[13px] font-bold leading-snug tracking-tight text-[#0A0A0A] underline-offset-4 hover:underline sm:text-base">
                        {project.name}
                      </h3>
                      {project.address && (
                        <p className="mt-1 truncate text-[11px] text-[#525252] sm:text-xs">
                          {project.address}
                        </p>
                      )}
                    </button>

                    {riskReasons.length > 0 && (
                      <p
                        className={`mt-1.5 truncate text-[10px] font-medium leading-tight sm:text-[11px] ${signal.textClass}`}
                        title={riskReasons.join(' · ')}
                      >
                        {riskReasons[0]}
                      </p>
                    )}
                  </div>

                  {/* Bottom CTA Button — never collides with title */}
                  <button
                    type="button"
                    onClick={() => onSelectProject(project.id)}
                    className="flex min-h-[38px] w-full items-center justify-center gap-1 bg-[#0A0A0A] px-2.5 py-2 text-[11px] font-semibold text-white transition-colors hover:bg-[#262626] sm:min-h-[40px] sm:text-xs"
                  >
                    <span>Перейти</span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* ─────────────────────────────────────────────────────────────
          2. RIGHT BELOW PROJECTS:
             - «Общее финансовое положение студии» (4 key KPI cards)
             - Общие финансовые графики (Бюджет/Оплаты/Затраты + Структура затрат)
          ───────────────────────────────────────────────────────────── */}
      <section aria-label="Общее финансовое положение и графики студии" className="min-w-0 space-y-5">
        {/* Overall Financial Position Strip */}
        <div className="min-w-0 overflow-hidden border border-[#0A0A0A] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0A0A0A] bg-[#F4F4F4] px-4 py-2.5 sm:px-5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#0A0A0A]">
              Общее финансовое положение студии
            </h2>
            <span className="font-mono text-[11px] tabular-nums text-[#525252]">
              В работе: {pulse.activeProjectsCount} · Пауза: {pulse.pausedProjectsCount}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-px bg-[#D4D4D4] lg:grid-cols-4">
            {/* 1. Cash on Hand Today (Dark Focal Card) */}
            <div className="min-w-0 bg-[#0A0A0A] p-3.5 text-white sm:p-4">
              <div className="text-[11px] text-[#A3A3A3]">Касса на сегодня</div>
              <div
                className={`mt-1.5 truncate font-mono text-base font-bold tabular-nums sm:text-xl ${
                  pulse.cashOnHandToday < 0 ? 'text-[#F87171]' : 'text-[#4ADE80]'
                }`}
              >
                {pulse.cashOnHandToday >= 0 ? '' : '−'}
                {formatCurrency(Math.abs(pulse.cashOnHandToday))}
              </div>
              <div className="mt-1 truncate text-[10px] text-[#A3A3A3] sm:text-[11px]">
                Нач. остаток: {formatCurrency(pulse.initialCashBalance)}
              </div>
            </div>

            {/* 2. Contract Portfolio & Paid */}
            <div className="min-w-0 bg-white p-3.5 sm:p-4">
              <div className="text-[11px] text-[#525252]">Портфель КП</div>
              <div className="mt-1.5 truncate font-mono text-base font-bold tabular-nums text-[#0A0A0A] sm:text-xl">
                {formatCurrency(pulse.totalContract)}
              </div>
              <div className="mt-1 truncate font-mono text-[10px] font-semibold tabular-nums text-[#15803D] sm:text-[11px]">
                Получено {paidOverallPct}% · {formatCurrency(pulse.totalPaid)}
              </div>
            </div>

            {/* 3. Total Costs & FOT */}
            <div className="min-w-0 bg-white p-3.5 sm:p-4">
              <div className="text-[11px] text-[#525252]">Затраты и ФОТ</div>
              <div className="mt-1.5 truncate font-mono text-base font-bold tabular-nums text-[#0A0A0A] sm:text-xl">
                {formatCurrency(pulse.totalCosts)}
              </div>
              <div className="mt-1 truncate font-mono text-[10px] tabular-nums text-[#525252] sm:text-[11px]">
                ФОТ {fotOverallPct}% · Дебит: {formatCurrency(pulse.totalReceivables)}
              </div>
            </div>

            {/* 4. Projected Studio Margin */}
            <div className="min-w-0 bg-white p-3.5 sm:p-4">
              <div className="text-[11px] text-[#525252]">Прогноз прибыли</div>
              <div
                className={`mt-1.5 truncate font-mono text-base font-bold tabular-nums sm:text-xl ${
                  pulse.totalMargin < 0 ? 'text-[#DC2626]' : 'text-[#15803D]'
                }`}
              >
                {pulse.totalMargin >= 0 ? '+' : '−'}
                {formatCurrency(Math.abs(pulse.totalMargin))}
              </div>
              <div className="mt-1 truncate font-mono text-[10px] font-semibold tabular-nums text-[#525252] sm:text-[11px]">
                Ср. маржа: {pulse.averageMarginPercent.toFixed(1)}%
              </div>
            </div>
          </div>
        </div>

        {/* Studio-Wide Summary Charts (Comparison Across Projects + Cost Structure Donut) */}
        {projects.length > 0 && (
          <div className="grid grid-cols-1 gap-5 sm:gap-6 xl:grid-cols-12">
            {/* Chart A: Collapsible Horizontal 3-Bar Comparison Across All Projects */}
            <div className="min-w-0 overflow-hidden border border-[#0A0A0A] bg-white p-4 sm:p-6 xl:col-span-7">
              <div className="flex items-start justify-between gap-3 border-b border-[#0A0A0A] pb-3.5">
                <div className="min-w-0">
                  <div className="text-[11px] text-[#525252]">
                    Сравнительный срез · {projects.length}{' '}
                    {projects.length === 1 ? 'объект' : 'объектов'}
                  </div>
                  <h2 className="mt-0.5 text-sm font-bold leading-snug tracking-tight text-[#0A0A0A] sm:text-base">
                    Бюджет КП vs Получено vs Затраты по объектам
                  </h2>
                </div>

                {/* Clear Collapse / Expand Toggle Button with Chevron */}
                <button
                  type="button"
                  onClick={() => setAllProjectsBudgetCostOpen((v) => !v)}
                  aria-expanded={allProjectsBudgetCostOpen}
                  aria-label={
                    allProjectsBudgetCostOpen
                      ? 'Свернуть бюджет и затраты по объектам'
                      : 'Развернуть бюджет и затраты по объектам'
                  }
                  className="flex min-h-[40px] shrink-0 items-center gap-1.5 border border-[#0A0A0A] bg-white px-3 py-1.5 text-xs font-semibold text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white whitespace-nowrap"
                >
                  <span>{allProjectsBudgetCostOpen ? 'Свернуть' : 'Развернуть'}</span>
                  {allProjectsBudgetCostOpen ? (
                    <ChevronUp className="h-4 w-4 shrink-0" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0" />
                  )}
                </button>
              </div>

              {/* Always-visible Compact Portfolio Totals Summary */}
              <div className="mt-3.5 grid grid-cols-3 gap-2 border border-[#D4D4D4] bg-[#F4F4F4] p-2.5 sm:p-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[10px] text-[#525252] sm:text-[11px]">
                    <span className="inline-block h-2 w-2.5 shrink-0 border border-[#0A0A0A] bg-[#E5E5E5]" />
                    <span className="truncate">Бюджет КП</span>
                  </div>
                  <div className="mt-1 truncate font-mono text-xs font-bold tabular-nums text-[#0A0A0A] sm:text-sm">
                    {formatCurrency(pulse.totalContract)}
                  </div>
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[10px] text-[#525252] sm:text-[11px]">
                    <span className="inline-block h-2 w-2.5 shrink-0 bg-[#15803D]" />
                    <span className="truncate">Получено ({paidOverallPct}%)</span>
                  </div>
                  <div className="mt-1 truncate font-mono text-xs font-bold tabular-nums text-[#15803D] sm:text-sm">
                    {formatCurrency(pulse.totalPaid)}
                  </div>
                </div>

                <div className="min-w-0 text-right">
                  <div className="flex items-center justify-end gap-1 text-[10px] text-[#525252] sm:text-[11px]">
                    <span className="inline-block h-2 w-2.5 shrink-0 bg-[#0A0A0A]" />
                    <span className="truncate">Затраты</span>
                  </div>
                  <div className="mt-1 truncate font-mono text-xs font-bold tabular-nums text-[#0A0A0A] sm:text-sm">
                    {formatCurrency(pulse.totalCosts)}
                  </div>
                </div>
              </div>

              {allProjectsBudgetCostOpen && (
                <div className="mt-4 divide-y divide-[#D4D4D4]">
                  {projects.map((project) => {
                    const fin = pulse.projectFinances[project.id];
                    if (!fin) return null;
                    const kpW = (fin.contractTotal / maxProjectChartValue) * 100;
                    const paidW = (fin.paidTotal / maxProjectChartValue) * 100;
                    const costW = (fin.totalCosts / maxProjectChartValue) * 100;
                    const isDanger =
                      fin.isOverFotLimit || fin.isNegativeMargin || fin.isCashNegative;

                    return (
                      <div key={project.id} className="py-3.5 first:pt-1 last:pb-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                          <button
                            type="button"
                            onClick={() => onSelectProject(project.id)}
                            className="text-left text-xs font-bold text-[#0A0A0A] underline-offset-4 hover:underline"
                          >
                            {project.name}
                          </button>
                          <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
                            <span className="text-[#525252]">
                              ФОТ {fin.fotPercentOfContract.toFixed(0)}%/{fin.fotLimitPercent}%
                            </span>
                            <span className="text-[#D4D4D4]">·</span>
                            <span
                              className={
                                fin.isNegativeMargin
                                  ? 'font-bold text-[#DC2626]'
                                  : fin.isCashNegative
                                  ? 'font-bold text-[#D97706]'
                                  : 'font-bold text-[#15803D]'
                              }
                            >
                              Маржа {fin.projectedMarginPercent.toFixed(1)}%
                            </span>
                          </div>
                        </div>

                        {/* 3 Stacked Horizontal Bars */}
                        <div className="mt-2.5 space-y-1.5">
                          <div className="grid grid-cols-[58px_1fr_auto] items-center gap-2">
                            <span className="text-[11px] font-medium text-[#525252]">КП</span>
                            <div className="h-2.5 bg-[#F4F4F4]">
                              <div
                                className="h-full border border-[#0A0A0A] bg-[#E5E5E5]"
                                style={{ width: `${Math.max(kpW > 0 ? 1.5 : 0, kpW)}%` }}
                              />
                            </div>
                            <span className="text-right font-mono text-[11px] tabular-nums text-[#0A0A0A] whitespace-nowrap">
                              {formatCurrency(fin.contractTotal)}
                            </span>
                          </div>

                          <div className="grid grid-cols-[58px_1fr_auto] items-center gap-2">
                            <span className="text-[11px] font-medium text-[#525252]">
                              Оплачено
                            </span>
                            <div className="h-2.5 bg-[#F4F4F4]">
                              <div
                                className="h-full bg-[#15803D]"
                                style={{ width: `${Math.max(paidW > 0 ? 1.5 : 0, paidW)}%` }}
                              />
                            </div>
                            <span className="text-right font-mono text-[11px] font-semibold tabular-nums text-[#15803D] whitespace-nowrap">
                              {formatCurrency(fin.paidTotal)}
                            </span>
                          </div>

                          <div className="grid grid-cols-[58px_1fr_auto] items-center gap-2">
                            <span className="text-[11px] font-medium text-[#525252]">Затраты</span>
                            <div className="h-2.5 bg-[#F4F4F4]">
                              <div
                                className={`h-full ${isDanger ? 'bg-[#DC2626]' : 'bg-[#0A0A0A]'}`}
                                style={{ width: `${Math.max(costW > 0 ? 1.5 : 0, costW)}%` }}
                              />
                            </div>
                            <span
                              className={`text-right font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap ${
                                isDanger ? 'text-[#DC2626]' : 'text-[#0A0A0A]'
                              }`}
                            >
                              {formatCurrency(fin.totalCosts)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Chart B: Studio Cost Structure Donut Chart */}
            <div className="min-w-0 overflow-hidden border border-[#0A0A0A] bg-white p-4 sm:p-6 xl:col-span-5">
              <div className="border-b border-[#0A0A0A] pb-3.5 sm:pb-4">
                <div className="text-[11px] text-[#525252]">Распределение себестоимости</div>
                <h2 className="mt-0.5 text-sm font-bold tracking-tight text-[#0A0A0A] sm:text-base">
                  Структура затрат студии
                </h2>
              </div>

              <div className="mt-5 sm:mt-6">
                <ArchitecturalDonutChart
                  slices={studioCostSlices}
                  centerLabel="Всего затрат"
                  centerValue={formatCurrency(pulse.totalCosts)}
                  centerSublabel="100% по объектам"
                  emptyText="Затраты появятся после внесения выработки команды"
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ─────────────────────────────────────────────────────────────
          3. MONTHLY FORECAST + COLLAPSIBLE «СОТРУДНИКИ И ОБЪЁМЫ»
          ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-6 sm:gap-8 xl:grid-cols-12">
        {/* Block A: Financial Forecast & Net Balance for Selected Month */}
        <section
          aria-label="Финансовый прогноз за месяц"
          className="min-w-0 overflow-hidden border border-[#0A0A0A] bg-white p-4 space-y-5 sm:p-6 xl:col-span-6"
        >
          <div className="flex flex-col justify-between gap-3 border-b border-[#0A0A0A] pb-4 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <div className="text-[11px] text-[#525252]">Прогноз cash-flow и прибыли</div>
              <h2 className="text-base font-bold tracking-tight text-[#0A0A0A]">
                Финансовый прогноз и чистый остаток за месяц
              </h2>
            </div>
            {/* Month Switcher */}
            <div className="flex w-full items-center justify-between border border-[#0A0A0A] bg-[#F4F4F4] sm:w-auto sm:shrink-0">
              <button
                type="button"
                onClick={() => setForecastMonth((m) => shiftMonthIso(m, -1))}
                className="flex h-10 w-10 items-center justify-center border-r border-[#D4D4D4] text-sm font-bold hover:bg-[#0A0A0A] hover:text-white sm:h-9 sm:w-8"
                title="Предыдущий месяц"
                aria-label="Предыдущий месяц"
              >
                ‹
              </button>
              <div className="flex min-w-0 flex-1 items-center justify-center px-2">
                <Calendar className="mr-1.5 h-3.5 w-3.5 shrink-0 text-[#525252]" />
                <input
                  type="month"
                  aria-label="Месяц прогноза"
                  value={forecastMonth}
                  onChange={(e) => {
                    if (e.target.value) setForecastMonth(e.target.value);
                  }}
                  className="min-w-0 bg-transparent font-mono text-xs font-semibold text-[#0A0A0A] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setForecastMonth((m) => shiftMonthIso(m, 1))}
                className="flex h-10 w-10 items-center justify-center border-l border-[#D4D4D4] text-sm font-bold hover:bg-[#0A0A0A] hover:text-white sm:h-9 sm:w-8"
                title="Следующий месяц"
                aria-label="Следующий месяц"
              >
                ›
              </button>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-start justify-between gap-3 border-b border-[#D4D4D4] pb-2">
              <span className="text-[#525252]">Остаток в кассе на сегодня:</span>
              <span className="shrink-0 font-mono font-bold tabular-nums text-[#0A0A0A]">
                {formatCurrency(pulse.cashOnHandToday)}
              </span>
            </div>
            <div className="flex items-start justify-between gap-3 border-b border-[#D4D4D4] pb-2">
              <span className="font-medium text-[#15803D]">
                + Ожидаемые/поступившие оплаты клиентов за месяц:
              </span>
              <span className="shrink-0 font-mono font-bold tabular-nums text-[#15803D]">
                +{formatCurrency(monthlyLedger.monthDebit)}
              </span>
            </div>
            <div className="flex items-start justify-between gap-3 border-b border-[#D4D4D4] pb-2">
              <span className="font-medium text-[#0A0A0A]">
                − Выплаты команде и чеки по объектам за месяц:
              </span>
              <span className="shrink-0 font-mono font-bold tabular-nums text-[#0A0A0A]">
                −{formatCurrency(monthlyLedger.monthCreditProjects)}
              </span>
            </div>
            <div className="flex items-start justify-between gap-3 border-b border-[#D4D4D4] pb-2">
              <span className="font-medium text-[#DC2626]">
                − Прочие расходы студии (ЗП, налоги, офис):
              </span>
              <span className="shrink-0 font-mono font-bold tabular-nums text-[#DC2626]">
                −{formatCurrency(monthlyLedger.monthCreditStudio)}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t-2 border-[#0A0A0A] bg-[#0A0A0A] p-4 text-white sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="text-[11px] text-[#A3A3A3]">
                Чистая прибыль / Сальдо за {formatMonthLabel(forecastMonth)}
              </div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
                {monthlyLedger.monthNet >= 0 ? '+' : '−'}
                {formatCurrency(Math.abs(monthlyLedger.monthNet))}
              </div>
            </div>
            <div className="font-mono text-xs text-[#A3A3A3] sm:text-right">
              Касса на конец мес.:{' '}
              <strong className="text-white tabular-nums">
                {formatCurrency(monthlyLedger.closingBalanceMonth)}
              </strong>
            </div>
          </div>
        </section>

        {/* Block B: Collapsible Team Member Summary («Сотрудники и объёмы») */}
        <section
          aria-label="Сотрудники и объёмы"
          className="min-w-0 overflow-hidden border border-[#0A0A0A] bg-white p-4 space-y-4 sm:p-6 xl:col-span-6"
        >
          <div className="flex items-start justify-between gap-3 border-b border-[#0A0A0A] pb-3.5">
            <div className="min-w-0">
              <div className="text-[11px] text-[#525252]">
                Нагрузка и выплаты · {formatMonthLabel(forecastMonth)}
              </div>
              <h2 className="mt-0.5 text-base font-bold tracking-tight text-[#0A0A0A]">
                Сотрудники и объёмы
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setTeamSectionOpen((v) => !v)}
              aria-expanded={teamSectionOpen}
              aria-label={
                teamSectionOpen
                  ? 'Свернуть блок «Сотрудники и объёмы»'
                  : 'Развернуть блок «Сотрудники и объёмы»'
              }
              className="flex min-h-[40px] shrink-0 items-center gap-1.5 border border-[#0A0A0A] bg-white px-3 py-1.5 text-xs font-semibold text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white whitespace-nowrap"
            >
              <span>{teamSectionOpen ? 'Свернуть' : 'Развернуть'}</span>
              {teamSectionOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0" />
              )}
            </button>
          </div>

          {/* Compact Always-Visible Summary Strip */}
          <div className="grid grid-cols-3 gap-2 border border-[#D4D4D4] bg-[#F4F4F4] p-2.5 sm:p-3">
            <div className="min-w-0">
              <div className="text-[10px] text-[#525252] sm:text-[11px]">Сотрудников</div>
              <div className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-[#0A0A0A] sm:text-sm">
                {teamMemberSummaries.length}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] text-[#525252] sm:text-[11px]">Начислено</div>
              <div className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-[#0A0A0A] sm:text-sm">
                {formatCurrency(teamTotals.assignedBudget)}
              </div>
            </div>
            <div className="min-w-0 text-right">
              <div className="text-[10px] text-[#525252] sm:text-[11px]">К выплате</div>
              <div className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-[#15803D] sm:text-sm">
                {formatCurrency(teamTotals.remainingPayout)}
              </div>
            </div>
          </div>

          {teamSectionOpen && (
            <>
              <FotThresholdExplainer
                fotLimitPercent={data.settings?.defaultFotLimitPercent ?? 45}
                compact={true}
              />

              {teamMemberSummaries.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#525252]">
                  Сотрудники ещё не добавлены в раздел «Команда».
                </div>
              ) : (
                <div className="divide-y divide-[#D4D4D4]">
                  {teamMemberSummaries.map((item) => {
                    const isMultiProject = item.assignedProjects.length >= 2;
                    const isProjectsExpanded = Boolean(expandedMemberIds[item.id]);

                    return (
                      <div key={item.id} className="py-3 first:pt-0 last:pb-0">
                        {/* Top Line: Name/Role + Separate Go-To Button */}
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="shrink-0 border border-[#0A0A0A] bg-[#F4F4F4] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0A0A0A]">
                                {item.code}
                              </span>
                              <span className="truncate text-sm font-bold text-[#0A0A0A]">
                                {item.roleTitle}
                              </span>
                              {isMultiProject && (
                                <span className="shrink-0 border border-[#2563EB] bg-[#EFF6FF] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#1D4ED8]">
                                  {item.assignedProjects.length} об.
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-[#525252]">
                              {item.costGroup} · {item.paymentTypeLabel}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              if (item.isDirectoryMember && item.memberId) {
                                onSelectTeamMember?.(item.memberId);
                              } else if (item.assignedProjects[0]) {
                                onSelectProject(item.assignedProjects[0].projectId);
                              }
                            }}
                            className="inline-flex min-h-[38px] shrink-0 items-center gap-1 bg-[#0A0A0A] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#262626] whitespace-nowrap"
                            aria-label={`Перейти к сотруднику ${item.roleTitle}`}
                          >
                            <span>Перейти</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {/* Concise Key Metrics Strip (Zero Horizontal Scroll) */}
                        <div className="mt-2.5 grid grid-cols-3 gap-2 border border-[#E5E5E5] bg-[#F4F4F4] px-2.5 py-2">
                          <div className="min-w-0">
                            <div className="text-[10px] text-[#525252]">Нагрузка</div>
                            <div className="mt-0.5 truncate font-mono text-[11px] font-semibold tabular-nums text-[#0A0A0A] sm:text-xs">
                              {item.assignedProjects.length} об. · {item.totalWorkloadSqm} м²
                            </div>
                          </div>

                          <div className="min-w-0">
                            <div className="text-[10px] text-[#525252]">Начислено</div>
                            <div className="mt-0.5 truncate font-mono text-[11px] font-semibold tabular-nums text-[#0A0A0A] sm:text-xs">
                              {formatCurrency(item.totalAssignedBudget)}
                            </div>
                          </div>

                          <div className="min-w-0 text-right">
                            <div className="text-[10px] text-[#525252]">К выплате</div>
                            <div className="mt-0.5 truncate font-mono text-[11px] font-bold tabular-nums text-[#15803D] sm:text-xs">
                              {formatCurrency(item.remainingPayout)}
                            </div>
                          </div>
                        </div>

                        {/* Optional Compact Per-Project Breakdown (Collapsed by default on mobile) */}
                        {item.assignedProjects.length > 0 && (
                          <div className="mt-1.5">
                            <button
                              type="button"
                              onClick={() => toggleMemberProjects(item.id)}
                              aria-expanded={isProjectsExpanded}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#525252] transition-colors hover:text-[#0A0A0A]"
                            >
                              <span>
                                {isProjectsExpanded
                                  ? 'Скрыть разбивку по объектам'
                                  : `Разбивка по объектам (${item.assignedProjects.length})`}
                              </span>
                              {isProjectsExpanded ? (
                                <ChevronUp className="h-3 w-3" />
                              ) : (
                                <ChevronDown className="h-3 w-3" />
                              )}
                            </button>

                            {isProjectsExpanded && (
                              <div className="mt-1.5 divide-y divide-[#E5E5E5] border border-[#D4D4D4] bg-white px-2.5 py-1">
                                {item.assignedProjects.map((pw) => (
                                  <div
                                    key={pw.projectId}
                                    className="flex items-center justify-between gap-2 py-1.5 text-[11px]"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => onSelectProject(pw.projectId)}
                                      className="min-w-0 flex-1 truncate text-left font-medium text-[#0A0A0A] underline-offset-2 hover:underline"
                                    >
                                      {pw.projectName}{' '}
                                      <span className="font-mono text-[10px] text-[#737373]">
                                        ({pw.areaSqm} м²)
                                      </span>
                                    </button>
                                    <div className="shrink-0 text-right font-mono tabular-nums">
                                      <span className="font-semibold text-[#0A0A0A]">
                                        {formatCurrency(pw.plannedBudget)}
                                      </span>
                                      {pw.remainingAmount > 0 && (
                                        <span className="ml-1.5 text-[10px] text-[#15803D]">
                                          ост. {formatCurrency(pw.remainingAmount)}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          4. RISK ALERTS (COLLAPSIBLE) & DETAILED STUDIO CASH LEDGER
          ───────────────────────────────────────────────────────────── */}
      <div className="min-w-0 space-y-7 border-t-4 border-[#0A0A0A] pt-7 sm:space-y-9 sm:pt-9">
        {/* Risk Alerts Strip (Collapsible) */}
        {pulse.risks.length > 0 && (
          <section
            aria-label="Сигналы и риски"
            className="min-w-0 overflow-hidden border border-[#0A0A0A] bg-white"
          >
            <button
              type="button"
              onClick={() => setRisksSectionOpen((v) => !v)}
              aria-expanded={risksSectionOpen}
              className="flex min-h-[48px] w-full items-center justify-between gap-2 border-b border-[#0A0A0A] bg-[#F4F4F4] px-4 py-3 text-left transition-colors hover:bg-[#E5E5E5] sm:px-5"
            >
              <div className="flex min-w-0 items-center gap-2 text-xs font-bold text-[#0A0A0A]">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#DC2626]" />
                <span className="truncate">Контроль рисков и отклонений</span>
                <span className="shrink-0 border border-[#0A0A0A] bg-white px-2 py-0.5 font-mono text-[11px] tabular-nums">
                  {pulse.risks.length}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1 text-xs font-semibold text-[#525252]">
                <span className="hidden sm:inline">
                  {risksSectionOpen ? 'Свернуть' : 'Развернуть'}
                </span>
                {risksSectionOpen ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </div>
            </button>

            {risksSectionOpen && (
              <div className="divide-y divide-[#D4D4D4]">
                {pulse.risks.map((risk) => (
                  <div
                    key={risk.id}
                    className="flex flex-col justify-between gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={
                            risk.severity === 'critical'
                              ? 'font-bold text-[#DC2626]'
                              : 'font-bold text-[#B45309]'
                          }
                        >
                          {risk.severity === 'critical' ? 'Критично' : 'Внимание'}
                        </span>
                        <span className="text-[#D4D4D4]">·</span>
                        <span className="font-semibold text-[#0A0A0A] break-words">
                          {risk.title}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#525252] break-words">{risk.detail}</p>
                    </div>
                    {risk.projectId && (
                      <button
                        type="button"
                        onClick={() => onSelectProject(risk.projectId!)}
                        className="inline-flex min-h-[36px] items-center gap-1 self-start text-xs font-semibold text-[#0A0A0A] underline-offset-4 hover:underline sm:self-center whitespace-nowrap shrink-0"
                      >
                        К объекту
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        <div className="min-w-0">
          <div className="mb-3 text-xs font-bold uppercase tracking-wider text-[#0A0A0A]">
            Детализированный кассовый учёт студии и прочие расходы
          </div>
          <StudioCashLedgerSection
            data={data}
            onUpdateInitialCashBalance={onUpdateInitialCashBalance}
            onAddStudioExpense={onAddStudioExpense}
            onUpdateStudioExpense={onUpdateStudioExpense}
            onDeleteStudioExpense={onDeleteStudioExpense}
            onSelectProject={onSelectProject}
          />
        </div>
      </div>
    </div>
  );
};
