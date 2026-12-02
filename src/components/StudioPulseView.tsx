import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  ExternalLink,
  FileText,
  FolderOpen,
  LayoutGrid,
  Link2,
  Pencil,
  Plus,
  Ruler,
  Search,
  Table2,
  Trash2,
  Users,
  Wallet,
  Calendar,
} from 'lucide-react';
import { AppData, Project, ProjectStatus, StudioExpense } from '../types';
import {
  calculateStudioPulse,
  calculateStudioCashAndMonthlyLedger,
  formatCurrency,
  formatDate,
  formatMonthLabel,
  getCurrentMonthIso,
  getProjectProgress,
  shiftMonthIso,
} from '../utils/calculations';
import { ArchitecturalDonutChart, DonutSlice } from './ArchitecturalDonutChart';
import { StudioCashLedgerSection } from './StudioCashLedgerSection';

interface StudioPulseViewProps {
  data: AppData;
  onSelectProject: (projectId: string) => void;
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

const PROJECT_STATUSES: ProjectStatus[] = [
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

function normalizeUrl(url: string): string {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `https://${url}`;
}

function getStatusColorClass(status: ProjectStatus): string {
  switch (status) {
    case 'В работе':
      return 'text-[#0A0A0A] font-semibold';
    case 'Сдан':
      return 'text-[#15803D] font-semibold';
    case 'На паузе':
      return 'text-[#D97706] font-semibold';
    case 'Заморожен':
      return 'text-[#737373] font-medium';
  }
}

function getTrafficSignal(level: 'ok' | 'warning' | 'critical'): {
  label: string;
  textClass: string;
  barClass: string;
  borderClass: string;
  dotBg: string;
} {
  if (level === 'critical') {
    return {
      label: 'Зона риска / Просрочка',
      textClass: 'text-[#DC2626]',
      barClass: 'bg-[#DC2626]',
      borderClass: 'border-[#DC2626]',
      dotBg: 'bg-[#DC2626]',
    };
  }
  if (level === 'warning') {
    return {
      label: 'Внимание / Ожидание',
      textClass: 'text-[#D97706]',
      barClass: 'bg-[#D97706]',
      borderClass: 'border-[#D97706]',
      dotBg: 'bg-[#D97706]',
    };
  }
  return {
    label: 'В графике (Норма)',
    textClass: 'text-[#15803D]',
    barClass: 'bg-[#15803D]',
    borderClass: 'border-[#15803D]',
    dotBg: 'bg-[#15803D]',
  };
}

export const StudioPulseView: React.FC<StudioPulseViewProps> = ({
  data,
  onSelectProject,
  onOpenNewProject,
  onEditProject,
  onDeleteProject,
  onDeleteAllDemo,
  onCopyClientLink,
  onUpdateProjectStatus,
  onOpenBackup,
  onUpdateInitialCashBalance,
  onAddStudioExpense,
  onUpdateStudioExpense,
  onDeleteStudioExpense,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Все' | ProjectStatus>('Все');
  const [onlyRisk, setOnlyRisk] = useState(false);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [forecastMonth, setForecastMonth] = useState<string>(getCurrentMonthIso());

  const pulse = useMemo(() => calculateStudioPulse(data), [data]);
  const monthlyLedger = useMemo(
    () => calculateStudioCashAndMonthlyLedger(data, forecastMonth),
    [data, forecastMonth]
  );

  const demoProjects = useMemo(
    () => data.projects.filter((p) => p.isDemo || p.name.includes('[ДЕМО]')),
    [data.projects]
  );

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.projects.filter((p) => {
      if (onlyRisk && !pulse.projectAtRisk[p.id]) return false;
      if (statusFilter !== 'Все' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q) ||
        p.clientContact.toLowerCase().includes(q)
      );
    });
  }, [data.projects, search, statusFilter, onlyRisk, pulse.projectAtRisk]);

  // Max financial value across all projects for normalized comparative chart
  const maxProjectChartValue = useMemo(() => {
    let maxVal = 1;
    for (const p of data.projects) {
      const f = pulse.projectFinances[p.id];
      if (!f) continue;
      maxVal = Math.max(maxVal, f.contractTotal, f.paidTotal, f.totalCosts);
    }
    return maxVal;
  }, [data.projects, pulse.projectFinances]);

  const studioCostSlices: DonutSlice[] = useMemo(
    () =>
      pulse.studioCostBreakdown.map((item, idx) => ({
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

  // Team Member Summary calculations («Сотрудницы и объём работ»)
  const teamMemberSummaries = useMemo(() => {
    return data.team.map((member) => {
      const assignedProjects = data.projects.filter((p) => {
        const inCostLines = (p.costLines || []).some(
          (cl) => cl.memberId === member.id || cl.assigneeName.toLowerCase().includes(member.roleTitle.toLowerCase())
        );
        const inTeamIds = p.teamIds?.includes(member.id);
        return inCostLines || inTeamIds;
      });

      let totalWorkloadSqm = 0;
      let totalAssignedBudget = 0;
      let paidForMonth = 0;

      for (const p of assignedProjects) {
        totalWorkloadSqm += Number(p.areaSqm) || 0;
        const lines = (p.costLines || []).filter(
          (cl) => cl.memberId === member.id || cl.assigneeName.toLowerCase().includes(member.roleTitle.toLowerCase())
        );
        for (const l of lines) {
          const budget = l.budgetAmount || 0;
          totalAssignedBudget += budget;
          if ((l.paidDate || '').startsWith(forecastMonth) || (l.paidAmount || 0) > 0) {
            paidForMonth += l.paidAmount || 0;
          }
        }
      }

      // Also check worklogs for this member in forecastMonth
      const memberLogs = data.worklogs.filter(
        (w) => w.memberId === member.id && w.month === forecastMonth
      );
      const logPiecework = memberLogs.reduce((acc, w) => acc + (Number(w.pieceworkAmount) || 0), 0);
      totalAssignedBudget += logPiecework;
      paidForMonth += logPiecework;

      if (assignedProjects.length === 0 && member.paymentType === 'salary' && member.monthlySalary > 0) {
        totalAssignedBudget += member.monthlySalary;
      }

      const remainingPayout = Math.max(0, totalAssignedBudget - paidForMonth);

      return {
        member,
        assignedProjects,
        totalWorkloadSqm,
        totalAssignedBudget,
        paidForMonth,
        remainingPayout,
      };
    });
  }, [data, forecastMonth]);

  const renderQuickLinkButton = (
    project: Project,
    label: string,
    url: string,
    icon: React.ReactNode
  ) => {
    if (url && url.trim()) {
      return (
        <a
          href={normalizeUrl(url.trim())}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-7 flex-1 items-center justify-center gap-1 border border-[#0A0A0A] bg-[#F4F4F4] px-1.5 text-[10px] font-semibold text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white whitespace-nowrap"
          title={`Открыть: ${label}`}
        >
          {icon}
          <span>{label}</span>
          <ExternalLink className="h-2.5 w-2.5 opacity-60" />
        </a>
      );
    }
    return (
      <button
        type="button"
        onClick={() => onEditProject(project)}
        className="flex h-7 flex-1 items-center justify-center gap-1 border border-dashed border-[#D4D4D4] bg-white px-1.5 text-[10px] font-medium text-[#737373] transition-colors hover:border-[#0A0A0A] hover:text-[#0A0A0A] whitespace-nowrap"
        title={`Добавить ссылку: ${label}`}
      >
        {icon}
        <span>{label}</span>
      </button>
    );
  };

  return (
    <div className="space-y-10">
      {/* Editorial Hero Header */}
      <div className="flex flex-col justify-between gap-5 border-b-2 border-[#0A0A0A] pb-6 md:flex-row md:items-end">
        <div>
          <div className="text-xs text-[#525252]">
            Сводный аналитический дашборд · {data.projects.length}{' '}
            {data.projects.length === 1 ? 'объект' : 'объектов'} ·{' '}
            <span className="font-mono font-semibold tabular-nums text-[#0A0A0A]">
              {pulse.totalAreaSqm} м²
            </span>
          </div>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#0A0A0A] sm:text-4xl">
            Пульс студии
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setOnlyRisk((v) => !v)}
            aria-pressed={onlyRisk}
            className={`flex min-h-[40px] items-center gap-2 border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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
            className="min-h-[40px] border border-[#0A0A0A] bg-white px-4 py-2 text-xs font-medium text-[#0A0A0A] transition-colors hover:bg-[#F4F4F4] whitespace-nowrap shrink-0"
          >
            Резервная копия JSON
          </button>

          <button
            type="button"
            onClick={onOpenNewProject}
            className="flex min-h-[40px] items-center gap-1.5 bg-[#0A0A0A] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#262626] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Новый проект
          </button>
        </div>
      </div>

      {/* Demo Template Notice */}
      {demoProjects.length > 0 && (
        <div className="flex flex-col items-start justify-between gap-3 border border-[#0A0A0A] bg-[#F4F4F4] px-5 py-4 sm:flex-row sm:items-center">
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
            className="min-h-[36px] border border-[#0A0A0A] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white whitespace-nowrap shrink-0"
          >
            Удалить демо-данные и начать с нуля
          </button>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          1. TOP: GRID OF OBJECT CARDS (Strictly 2 cards per row: grid-cols-1 md:grid-cols-2)
             Traffic light coloring & "all info in one container"
         ───────────────────────────────────────────────────────────── */}
      <section aria-label="Ячейки объектов студии" className="space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center border-b border-[#0A0A0A] pb-3">
          <div className="flex items-center gap-2">
            <LayoutGrid className="h-4 w-4 text-[#0A0A0A]" />
            <h2 className="text-base font-bold tracking-tight text-[#0A0A0A]">
              Объекты студии (Пульс и светофор)
            </h2>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#525252]">
            <span>Фильтр:</span>
            <div className="flex flex-wrap gap-1">
              {STATUS_FILTERS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-[11px] font-semibold transition-colors ${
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
              {data.projects.length === 0
                ? 'Список проектов пуст'
                : onlyRisk
                ? 'Проблемных объектов в зоне риска нет'
                : 'По вашему запросу проекты не найдены'}
            </p>
            <button
              type="button"
              onClick={onOpenNewProject}
              className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#262626]"
            >
              <Plus className="h-3.5 w-3.5" />
              Создать новый проект
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {filteredProjects.map((project) => {
              const fin = pulse.projectFinances[project.id];
              const progress = getProjectProgress(project);
              const riskLevel = pulse.projectRiskLevel[project.id] || 'ok';
              const riskReasons = pulse.projectRiskReasons[project.id] || [];
              const signal = getTrafficSignal(riskLevel);

              // Team members assigned by name
              const costLines = Array.isArray(project.costLines) ? project.costLines : [];

              return (
                <article
                  key={project.id}
                  className={`flex flex-col justify-between border-2 bg-white shadow-sm transition-all hover:shadow-md ${signal.borderClass}`}
                >
                  {/* Traffic Light Header Banner */}
                  <div className={`flex items-center justify-between px-4 py-2.5 text-xs font-bold text-white ${signal.barClass}`}>
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-white animate-pulse" />
                      <span>{signal.label}</span>
                    </div>
                    <div className="font-mono text-[11px] tabular-nums">
                      Готовность: {progress}%
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
                    {/* Object Header Info */}
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <select
                            aria-label={`Статус объекта ${project.name}`}
                            value={project.status}
                            onChange={(e) =>
                              onUpdateProjectStatus(
                                project.id,
                                e.target.value as ProjectStatus
                              )
                            }
                            className={`h-7 cursor-pointer border border-[#D4D4D4] bg-[#F4F4F4] px-2 text-[11px] focus:border-[#0A0A0A] focus:outline-none ${getStatusColorClass(
                              project.status
                            )}`}
                          >
                            {PROJECT_STATUSES.map((st) => (
                              <option key={st} value={st} className="text-[#0A0A0A]">
                                {st}
                              </option>
                            ))}
                          </select>
                          <span className="font-mono text-xs font-semibold tabular-nums text-[#0A0A0A]">
                            {project.areaSqm} м²
                          </span>
                        </div>
                        {project.startDate && (
                          <span className="font-mono text-[11px] text-[#525252]">
                            Старт: {formatDate(project.startDate)}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectProject(project.id)}
                        className="mt-3 block w-full text-left"
                      >
                        <div className="flex items-center gap-2">
                          <h3 className="text-lg font-bold tracking-tight text-[#0A0A0A] underline-offset-4 hover:underline">
                            {project.name}
                          </h3>
                          {project.isDemo && (
                            <span className="border border-[#D4D4D4] bg-[#F4F4F4] px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-[#525252]">
                              ДЕМО
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-[#525252]">
                          {project.address || 'Адрес не указан'} {project.clientContact ? `· Заказчик: ${project.clientContact}` : ''}
                        </p>
                      </button>

                      {riskReasons.length > 0 && (
                        <div className="mt-2 text-[11px] font-semibold text-[#DC2626]">
                          Причины внимания: {riskReasons.join(' · ')}
                        </div>
                      )}
                    </div>

                    {/* Team on Project By Name (Поимённо) */}
                    <div className="border-t border-[#D4D4D4] pt-3">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-[#0A0A0A]">
                        <span className="flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-[#525252]" />
                          Команда на объекте (поимённо):
                        </span>
                        <span className="font-mono text-[10px] text-[#525252]">
                          {costLines.length} {costLines.length === 1 ? 'роль' : 'ролей'}
                        </span>
                      </div>
                      {costLines.length === 0 ? (
                        <p className="mt-1 text-[11px] text-[#737373]">
                          Состав команды и строки затрат не назначены. Нажмите «Редактировать».
                        </p>
                      ) : (
                        <div className="mt-2 space-y-1.5">
                          {costLines.map((line) => (
                            <div
                              key={line.id}
                              className="flex items-center justify-between bg-[#F4F4F4] px-2.5 py-1.5 text-xs"
                            >
                              <div className="min-w-0 pr-2">
                                <span className="font-semibold text-[#0A0A0A]">
                                  {line.assigneeName || line.role}
                                </span>
                                <span className="ml-1.5 text-[11px] text-[#525252]">
                                  ({line.role})
                                </span>
                              </div>
                              <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums shrink-0">
                                <span className="text-[#0A0A0A]">
                                  {formatCurrency(line.budgetAmount || 0)}
                                </span>
                                <span className="text-[#15803D]">
                                  вып. {formatCurrency(line.paidAmount || 0)}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Client Financials & Balances */}
                    <div className="grid grid-cols-3 gap-2 border-t border-[#D4D4D4] pt-3 text-xs">
                      <div>
                        <div className="text-[10px] text-[#525252]">КП / Оплачено</div>
                        <div className="mt-0.5 font-mono font-bold tabular-nums text-[#0A0A0A]">
                          {formatCurrency(fin.contractTotal)}
                        </div>
                        <div className="font-mono text-[10px] font-semibold tabular-nums text-[#15803D]">
                          {fin.paidPercent}% ({formatCurrency(fin.paidTotal)})
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#525252]">Остаток КП</div>
                        <div className="mt-0.5 font-mono font-bold tabular-nums text-[#0A0A0A]">
                          {formatCurrency(fin.remainingTotal)}
                        </div>
                        <div className="font-mono text-[10px] tabular-nums text-[#525252]">
                          ФОТ {fin.fotPercentOfContract.toFixed(0)}%
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] text-[#525252]">Сальдо / Маржа</div>
                        <div
                          className={`mt-0.5 font-mono font-bold tabular-nums ${
                            fin.isNegativeMargin ? 'text-[#DC2626]' : 'text-[#0A0A0A]'
                          }`}
                        >
                          {formatCurrency(fin.projectedMarginAmount)}
                        </div>
                        <div className="font-mono text-[10px] tabular-nums text-[#15803D]">
                          {fin.projectedMarginPercent.toFixed(1)}%
                        </div>
                      </div>
                    </div>

                    {/* Quick Access Links */}
                    <div className="flex items-center gap-1.5 border-t border-[#D4D4D4] pt-3">
                      {renderQuickLinkButton(
                        project,
                        'КП',
                        project.links.proposalUrl,
                        <FileText className="h-3 w-3 shrink-0" />
                      )}
                      {renderQuickLinkButton(
                        project,
                        'Обмер',
                        project.links.measurementUrl,
                        <Ruler className="h-3 w-3 shrink-0" />
                      )}
                      {renderQuickLinkButton(
                        project,
                        'Папка',
                        project.links.folderUrl,
                        <FolderOpen className="h-3 w-3 shrink-0" />
                      )}
                    </div>

                    {/* Card Actions Strip */}
                    <div className="flex items-center justify-between gap-1.5 border-t border-[#0A0A0A] pt-3">
                      <button
                        type="button"
                        onClick={() => onSelectProject(project.id)}
                        className="flex min-h-[36px] flex-1 items-center justify-center gap-1.5 bg-[#0A0A0A] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#262626]"
                      >
                        Открыть объект
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onCopyClientLink(project)}
                        className="flex h-[36px] w-[36px] items-center justify-center border border-[#0A0A0A] bg-white text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white"
                        title="Скопировать ссылку клиенту"
                        aria-label="Скопировать ссылку клиенту"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditProject(project)}
                        className="flex h-[36px] w-[36px] items-center justify-center border border-[#D4D4D4] bg-white text-[#0A0A0A] transition-colors hover:border-[#0A0A0A]"
                        title="Редактировать"
                        aria-label="Редактировать"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProject(project)}
                        className="flex h-[36px] w-[36px] items-center justify-center border border-[#D4D4D4] bg-white text-[#525252] transition-colors hover:border-[#DC2626] hover:text-[#DC2626]"
                        title="Удалить"
                        aria-label="Удалить"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* ─────────────────────────────────────────────────────────────
          2. BELOW OBJECTS:
             - «Финансовый прогноз и чистый остаток за месяц» block
             - «Сотрудницы и объём работ» block
         ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
        {/* Block A: Financial Forecast & Net Balance for Selected Month */}
        <section aria-label="Финансовый прогноз за месяц" className="border border-[#0A0A0A] bg-white p-6 xl:col-span-6 space-y-5">
          <div className="flex flex-col justify-between gap-3 border-b border-[#0A0A0A] pb-4 sm:flex-row sm:items-center">
            <div>
              <div className="text-[11px] text-[#525252]">Прогноз cash-flow и прибыли</div>
              <h2 className="text-base font-bold tracking-tight text-[#0A0A0A]">
                Финансовый прогноз и чистый остаток за месяц
              </h2>
            </div>
            {/* Month Switcher */}
            <div className="flex items-center border border-[#0A0A0A] bg-[#F4F4F4]">
              <button
                type="button"
                onClick={() => setForecastMonth((m) => shiftMonthIso(m, -1))}
                className="px-2 py-1 text-xs font-bold hover:bg-[#0A0A0A] hover:text-white"
                title="Предыдущий месяц"
              >
                ‹
              </button>
              <div className="flex items-center px-2">
                <Calendar className="mr-1 h-3.5 w-3.5 text-[#525252]" />
                <input
                  type="month"
                  value={forecastMonth}
                  onChange={(e) => {
                    if (e.target.value) setForecastMonth(e.target.value);
                  }}
                  className="bg-transparent font-mono text-xs font-semibold text-[#0A0A0A] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setForecastMonth((m) => shiftMonthIso(m, 1))}
                className="px-2 py-1 text-xs font-bold hover:bg-[#0A0A0A] hover:text-white"
                title="Следующий месяц"
              >
                ›
              </button>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-[#D4D4D4] pb-2">
              <span className="text-[#525252]">Остаток в кассе на сегодня:</span>
              <span className="font-mono font-bold tabular-nums text-[#0A0A0A]">
                {formatCurrency(pulse.cashOnHandToday)}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-[#D4D4D4] pb-2">
              <span className="text-[#15803D] font-medium">+ Ожидаемые/поступившие оплаты клиентов за месяц:</span>
              <span className="font-mono font-bold tabular-nums text-[#15803D]">
                +{formatCurrency(monthlyLedger.monthDebit)}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-[#D4D4D4] pb-2">
              <span className="text-[#0A0A0A] font-medium">− Выплаты команде и чеки по объектам за месяц:</span>
              <span className="font-mono font-bold tabular-nums text-[#0A0A0A]">
                −{formatCurrency(monthlyLedger.monthCreditProjects)}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-[#D4D4D4] pb-2">
              <span className="text-[#DC2626] font-medium">− Прочие расходы студии (ЗП, налоги, офис):</span>
              <span className="font-mono font-bold tabular-nums text-[#DC2626]">
                −{formatCurrency(monthlyLedger.monthCreditStudio)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between border-t-2 border-[#0A0A0A] bg-[#0A0A0A] p-4 text-white">
            <div>
              <div className="text-[11px] text-[#A3A3A3]">Чистая прибыль / Сальдо за {formatMonthLabel(forecastMonth)}</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
                {monthlyLedger.monthNet >= 0 ? '+' : '−'}
                {formatCurrency(Math.abs(monthlyLedger.monthNet))}
              </div>
            </div>
            <div className="text-right font-mono text-xs text-[#A3A3A3]">
              Касса на конец мес.: <strong className="text-white">{formatCurrency(monthlyLedger.closingBalanceMonth)}</strong>
            </div>
          </div>
        </section>

        {/* Block B: Team Member Summary («Сотрудницы и объём работ») */}
        <section aria-label="Сотрудницы и объём работ" className="border border-[#0A0A0A] bg-white p-6 xl:col-span-6 space-y-4">
          <div className="border-b border-[#0A0A0A] pb-4">
            <div className="text-[11px] text-[#525252]">Нагрузка и зарплаты по сотрудницам</div>
            <h2 className="text-base font-bold tracking-tight text-[#0A0A0A]">
              Сотрудницы и объём работ ({formatMonthLabel(forecastMonth)})
            </h2>
          </div>

          <div className="overflow-x-auto max-h-[320px] overflow-y-auto">
            <table className="w-full min-w-[500px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#0A0A0A] bg-[#F4F4F4] font-semibold text-[#0A0A0A]">
                  <th className="px-3 py-2.5">Сотрудница / Роль</th>
                  <th className="px-3 py-2.5 text-right">Объектов</th>
                  <th className="px-3 py-2.5 text-right">Объём (м²)</th>
                  <th className="px-3 py-2.5 text-right">Бюджет / Начислено</th>
                  <th className="px-3 py-2.5 text-right">Остаток к выплате</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D4D4D4]">
                {teamMemberSummaries.map(({ member, assignedProjects, totalWorkloadSqm, totalAssignedBudget, remainingPayout }) => (
                  <tr key={member.id} className="hover:bg-[#F4F4F4]">
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-[#0A0A0A]">{member.roleTitle}</div>
                      <div className="text-[10px] text-[#525252]">
                        {assignedProjects.length > 0 ? assignedProjects.map((p) => p.name).join(', ') : 'Без объектов в работе'}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#0A0A0A]">
                      {assignedProjects.length}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#0A0A0A]">
                      {totalWorkloadSqm} м²
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-[#0A0A0A]">
                      {formatCurrency(totalAssignedBudget)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-[#15803D]">
                      {formatCurrency(remainingPayout)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          3. AT THE VERY BOTTOM:
             - Studio Cash Ledger & Expense Accounting tables
             - Comparative charts & Risk Alerts
         ───────────────────────────────────────────────────────────── */}
      <div className="space-y-10 border-t-4 border-[#0A0A0A] pt-10">
        <div>
          <div className="text-xs font-bold text-[#0A0A0A] uppercase tracking-wider mb-3">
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

        {/* Studio-Wide Summary Charts (Comparison Across Projects + Cost Structure Donut) */}
        {data.projects.length > 0 && (
          <section
            aria-label="Сводная аналитика по всем проектам"
            className="grid grid-cols-1 gap-6 xl:grid-cols-12"
          >
            {/* Chart A: Horizontal 3-Bar Comparison Across All Projects */}
            <div className="border border-[#0A0A0A] bg-white p-6 xl:col-span-7">
              <div className="flex flex-col justify-between gap-3 border-b border-[#0A0A0A] pb-4 sm:flex-row sm:items-end">
                <div>
                  <div className="text-[11px] text-[#525252]">Сравнительный срез портфеля</div>
                  <h2 className="mt-0.5 text-base font-bold tracking-tight text-[#0A0A0A]">
                    Бюджет КП vs Получено vs Затраты по объектам
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-3.5 text-[11px] text-[#525252]">
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-3.5 border border-[#0A0A0A] bg-[#F4F4F4]" />
                    Бюджет КП
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-3.5 bg-[#15803D]" />
                    Получено
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-3.5 bg-[#0A0A0A]" />
                    Затраты
                  </span>
                </div>
              </div>

              <div className="mt-5 divide-y divide-[#D4D4D4]">
                {data.projects.map((project) => {
                  const fin = pulse.projectFinances[project.id];
                  const kpW = (fin.contractTotal / maxProjectChartValue) * 100;
                  const paidW = (fin.paidTotal / maxProjectChartValue) * 100;
                  const costW = (fin.totalCosts / maxProjectChartValue) * 100;
                  const isDanger = fin.isOverFotLimit || fin.isNegativeMargin || fin.isCashNegative;

                  return (
                    <div key={project.id} className="py-4 first:pt-1 last:pb-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectProject(project.id)}
                          className="text-left text-xs font-bold text-[#0A0A0A] underline-offset-4 hover:underline"
                        >
                          {project.name}
                        </button>
                        <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                          <span className="text-[#525252]">
                            ФОТ {fin.fotPercentOfContract.toFixed(0)}% / {fin.fotLimitPercent}%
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
                        <div className="grid grid-cols-12 items-center gap-2">
                          <span className="col-span-3 text-[11px] font-medium text-[#525252] sm:col-span-2">
                            КП
                          </span>
                          <div className="col-span-6 h-2.5 bg-[#F4F4F4] sm:col-span-7">
                            <div
                              className="h-full border border-[#0A0A0A] bg-[#E5E5E5]"
                              style={{ width: `${Math.max(kpW > 0 ? 1.5 : 0, kpW)}%` }}
                            />
                          </div>
                          <span className="col-span-3 text-right font-mono text-[11px] tabular-nums text-[#0A0A0A]">
                            {formatCurrency(fin.contractTotal)}
                          </span>
                        </div>

                        <div className="grid grid-cols-12 items-center gap-2">
                          <span className="col-span-3 text-[11px] font-medium text-[#525252] sm:col-span-2">
                            Оплачено
                          </span>
                          <div className="col-span-6 h-2.5 bg-[#F4F4F4] sm:col-span-7">
                            <div
                              className="h-full bg-[#15803D]"
                              style={{ width: `${Math.max(paidW > 0 ? 1.5 : 0, paidW)}%` }}
                            />
                          </div>
                          <span className="col-span-3 text-right font-mono text-[11px] font-semibold tabular-nums text-[#15803D]">
                            {formatCurrency(fin.paidTotal)}
                          </span>
                        </div>

                        <div className="grid grid-cols-12 items-center gap-2">
                          <span className="col-span-3 text-[11px] font-medium text-[#525252] sm:col-span-2">
                            Затраты
                          </span>
                          <div className="col-span-6 h-2.5 bg-[#F4F4F4] sm:col-span-7">
                            <div
                              className={`h-full ${isDanger ? 'bg-[#DC2626]' : 'bg-[#0A0A0A]'}`}
                              style={{ width: `${Math.max(costW > 0 ? 1.5 : 0, costW)}%` }}
                            />
                          </div>
                          <span
                            className={`col-span-3 text-right font-mono text-[11px] font-semibold tabular-nums ${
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
            </div>

            {/* Chart B: Studio Cost Structure Donut Chart */}
            <div className="border border-[#0A0A0A] bg-white p-6 xl:col-span-5">
              <div className="border-b border-[#0A0A0A] pb-4">
                <div className="text-[11px] text-[#525252]">Распределение себестоимости</div>
                <h2 className="mt-0.5 text-base font-bold tracking-tight text-[#0A0A0A]">
                  Структура затрат студии
                </h2>
              </div>

              <div className="mt-6">
                <ArchitecturalDonutChart
                  slices={studioCostSlices}
                  centerLabel="Всего затрат"
                  centerValue={formatCurrency(pulse.totalCosts)}
                  centerSublabel="100% по объектам"
                  emptyText="Затраты появятся после внесения выработки команды"
                />
              </div>
            </div>
          </section>
        )}

        {/* Risk Alerts Strip */}
        {pulse.risks.length > 0 && (
          <section aria-label="Сигналы и риски" className="border border-[#0A0A0A] bg-white">
            <div className="flex items-center justify-between border-b border-[#0A0A0A] bg-[#F4F4F4] px-5 py-3.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0A0A0A]">
                <AlertTriangle className="h-4 w-4 text-[#DC2626]" />
                Контроль рисков и отклонений
              </div>
              <span className="font-mono text-xs font-bold tabular-nums text-[#0A0A0A]">
                {pulse.risks.length}
              </span>
            </div>
            <div className="divide-y divide-[#D4D4D4]">
              {pulse.risks.map((risk) => (
                <div
                  key={risk.id}
                  className="flex flex-col justify-between gap-2 px-5 py-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={
                          risk.severity === 'critical'
                            ? 'font-bold text-[#DC2626]'
                            : 'font-bold text-[#D97706]'
                        }
                      >
                        {risk.severity === 'critical' ? 'Критично' : 'Внимание'}
                      </span>
                      <span className="text-[#D4D4D4]">·</span>
                      <span className="font-semibold text-[#0A0A0A]">{risk.title}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#525252]">{risk.detail}</p>
                  </div>
                  {risk.projectId && (
                    <button
                      type="button"
                      onClick={() => onSelectProject(risk.projectId!)}
                      className="inline-flex items-center gap-1 self-start text-xs font-semibold text-[#0A0A0A] underline-offset-4 hover:underline sm:self-center whitespace-nowrap shrink-0"
                    >
                      К объекту
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
