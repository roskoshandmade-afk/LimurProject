import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, CheckCheck, Pencil, Plus, Trash2, Users, X } from 'lucide-react';
import { createId } from '../data/demoData';
import {
  CostLinePayMode,
  Project,
  ProjectCostLine,
  ProjectCostRole,
  ProjectFinanceSummary,
  SalaryAllocationUnit,
  TeamMember,
} from '../types';
import {
  formatCurrency,
  formatDate,
  formatMonthLabel,
  formatNumber,
  getCostLineEffectiveBudget,
  getCostLineEffectivePayableNow,
  getCurrentMonthIso,
  getProjectMeasurementFeeInfo,
  getSalariedLineActiveProjectsInfo,
  getSpecialistCrossProjectStats,
  getTodayIso,
} from '../utils/calculations';
import { FotThresholdExplainer } from './FotThresholdExplainer';

interface ProjectCostLinesSectionProps {
  project: Project;
  allProjects?: Project[];
  team: TeamMember[];
  finance: ProjectFinanceSummary;
  defaultFotLimitPercent?: number;
  onUpdateProject: (updated: Project) => void;
}

const COST_ROLES: ProjectCostRole[] = [
  'Дизайнер',
  'Визуализатор',
  'Чертёжник',
  'Замерщик',
  'Комплектатор',
  'Ассистент и ведомость',
  'Бензин и печать альбомов',
];

export const ProjectCostLinesSection: React.FC<ProjectCostLinesSectionProps> = ({
  project,
  allProjects,
  team,
  finance,
  defaultFotLimitPercent = 45,
  onUpdateProject,
}) => {
  const costLines = useMemo(
    () => (Array.isArray(project.costLines) ? project.costLines : []),
    [project.costLines]
  );

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [role, setRole] = useState<ProjectCostRole>('Дизайнер');
  const [assigneeName, setAssigneeName] = useState('');
  const [memberId, setMemberId] = useState('');
  const [payMode, setPayMode] = useState<CostLinePayMode>('piecework');
  const [budgetAmount, setBudgetAmount] = useState('40000');
  const [paidAmount, setPaidAmount] = useState('0');
  const [paidDate, setPaidDate] = useState('');
  const [payableNowAmount, setPayableNowAmount] = useState('');
  const [plannedPeriodLabel, setPlannedPeriodLabel] = useState('');
  const [monthlySalary, setMonthlySalary] = useState('95000');
  const [salaryUnit, setSalaryUnit] = useState<SalaryAllocationUnit>('active_projects');
  const [salaryMonth, setSalaryMonth] = useState<string>(getCurrentMonthIso());
  const [workedUnits, setWorkedUnits] = useState('5');
  const [monthlyCapacityUnits, setMonthlyCapacityUnits] = useState('22');
  const [note, setNote] = useState('');

  const effectiveAllProjects = useMemo(
    () => (allProjects && allProjects.length > 0 ? allProjects : [project]),
    [allProjects, project]
  );

  const salariedTeam = useMemo(
    () => team.filter((m) => m.paymentType === 'salary' && m.monthlySalary > 0),
    [team]
  );

  const crossProjectStats = useMemo(
    () => getSpecialistCrossProjectStats(effectiveAllProjects),
    [effectiveAllProjects]
  );

  const measurementFeeInfo = useMemo(
    () => getProjectMeasurementFeeInfo(project, editingId),
    [project, editingId]
  );

  // Detect совмещение ролей (specialists assigned to 2+ roles on this project)
  const assigneeCounts = useMemo(() => {
    const map = new Map<string, { displayName: string; count: number; totalBudget: number }>();
    for (const line of costLines) {
      if (line.payMode === 'overhead' || line.role === 'Бензин и печать альбомов') continue;
      const key = line.assigneeName.trim().toLowerCase();
      if (!key) continue;
      const eff = getCostLineEffectiveBudget(line, effectiveAllProjects, project.id);
      const curr = map.get(key);
      if (curr) {
        curr.count += 1;
        curr.totalBudget += eff;
      } else {
        map.set(key, {
          displayName: line.assigneeName.trim(),
          count: 1,
          totalBudget: eff,
        });
      }
    }
    return map;
  }, [costLines, effectiveAllProjects, project.id]);

  const multiRoleSpecialists = useMemo(
    () => Array.from(assigneeCounts.values()).filter((item) => item.count > 1),
    [assigneeCounts]
  );

  const existingAssignees = useMemo(() => {
    const set = new Set<string>();
    costLines.forEach((l) => {
      if (l.assigneeName.trim() && l.payMode !== 'overhead') set.add(l.assigneeName.trim());
    });
    return Array.from(set);
  }, [costLines]);

  // Totals for cost lines table
  const linesSummary = useMemo(() => {
    let totalBudget = 0;
    let totalPayableNow = 0;
    let totalPaid = 0;
    for (const line of costLines) {
      const eff = getCostLineEffectiveBudget(line, effectiveAllProjects, project.id);
      const payableNow = getCostLineEffectivePayableNow(
        line,
        finance.paidPercent,
        effectiveAllProjects,
        project.id
      );
      const paid = Math.min(eff, Math.max(0, Number(line.paidAmount) || 0));
      totalBudget += eff;
      totalPayableNow += payableNow;
      totalPaid += paid;
    }
    const totalPayableNowRemaining = Math.max(0, totalPayableNow - totalPaid);
    const totalFuturePlan = Math.max(0, totalBudget - totalPayableNow);
    const totalRemaining = Math.max(0, totalBudget - totalPaid);
    const paidPct = totalBudget > 0 ? Math.round((totalPaid / totalBudget) * 100) : 0;
    const remPct = totalBudget > 0 ? Math.max(0, 100 - paidPct) : 0;
    return {
      totalBudget,
      totalPayableNow,
      totalPayableNowRemaining,
      totalFuturePlan,
      totalPaid,
      totalRemaining,
      paidPct,
      remPct,
    };
  }, [costLines, finance.paidPercent, effectiveAllProjects, project.id]);

  // Traffic Light for Project Margin & FOT (Green if FOT <= 45% and positive margin; Red if negative / cash gap)
  const trafficLight = useMemo(() => {
    const limit = finance.fotLimitPercent || 45;
    if (finance.isNegativeMargin) {
      return {
        tone: 'red' as const,
        dotClass: 'bg-[#DC2626]',
        borderClass: 'border-[#DC2626]',
        textClass: 'text-[#DC2626]',
        label: 'Убыток по объекту',
        detail: `Плановые затраты превысили договор КП на ${formatCurrency(Math.abs(finance.projectedMarginAmount))} (скидка или перерасход команды).`,
      };
    }
    if (finance.isCashNegative) {
      return {
        tone: 'red' as const,
        dotClass: 'bg-[#DC2626]',
        borderClass: 'border-[#DC2626]',
        textClass: 'text-[#DC2626]',
        label: 'Кассовый разрыв',
        detail: `Текущие обязательства к оплате (${formatCurrency(finance.totalPayableNow)}) выше оплаченных клиентом этапов (${formatCurrency(finance.paidTotal)}).`,
      };
    }
    if (finance.fotPercentOfContract > limit) {
      return {
        tone: 'amber' as const,
        dotClass: 'bg-[#D97706]',
        borderClass: 'border-[#D97706]',
        textClass: 'text-[#D97706]',
        label: `ФОТ выше ${limit}% (${finance.fotPercentOfContract.toFixed(1)}%)`,
        detail: `Маржа положительная (${formatCurrency(finance.projectedMarginAmount)}), но плановая доля команды превышает целевой порог ${limit}%.`,
      };
    }
    return {
      tone: 'green' as const,
      dotClass: 'bg-[#15803D]',
      borderClass: 'border-[#15803D]',
      textClass: 'text-[#15803D]',
      label: `В норме · ФОТ ≤ ${limit}%`,
      detail: `План ФОТ — ${finance.fotPercentOfContract.toFixed(1)}% от договора, к оплате сейчас — ${formatCurrency(finance.totalPayableNow)} (оплачено клиентом ${formatCurrency(finance.paidTotal)}).`,
    };
  }, [finance]);

  const previewActiveProjectsInfo = useMemo(
    () =>
      getSalariedLineActiveProjectsInfo(
        {
          memberId: memberId || undefined,
          assigneeName,
          salaryMonth,
        },
        effectiveAllProjects,
        project.id
      ),
    [memberId, assigneeName, salaryMonth, effectiveAllProjects, project.id]
  );

  const previewSalaryBudget = useMemo(() => {
    const s = Math.max(0, Number(monthlySalary) || 0);
    if (salaryUnit === 'active_projects') {
      return Math.round(s / Math.max(1, previewActiveProjectsInfo.count));
    }
    const w = Math.max(0, Number(workedUnits) || 0);
    const c = Math.max(1, Number(monthlyCapacityUnits) || 22);
    return Math.round(s * (w / c));
  }, [monthlySalary, salaryUnit, previewActiveProjectsInfo.count, workedUnits, monthlyCapacityUnits]);

  const previewFormBudget = useMemo(() => {
    return payMode === 'salary'
      ? previewSalaryBudget
      : Math.max(0, Number(budgetAmount) || 0);
  }, [payMode, previewSalaryBudget, budgetAmount]);

  const previewAutoPayableNow = useMemo(() => {
    const clampedPct = Math.max(0, Math.min(100, finance.paidPercent));
    const paid = Math.min(previewFormBudget, Math.max(0, Number(paidAmount) || 0));
    const proportional = Math.round(previewFormBudget * (clampedPct / 100));
    return Math.max(paid, Math.min(previewFormBudget, proportional));
  }, [previewFormBudget, paidAmount, finance.paidPercent]);

  const openNewForm = (presetRole?: ProjectCostRole) => {
    const r = presetRole || 'Дизайнер';
    setEditingId(null);
    setRole(r);
    setAssigneeName(r === 'Бензин и печать альбомов' ? 'Накладные объекта' : '');
    setMemberId('');
    setPayMode(r === 'Бензин и печать альбомов' ? 'overhead' : 'piecework');
    setBudgetAmount(r === 'Бензин и печать альбомов' ? '10000' : '40000');
    setPaidAmount('0');
    setPaidDate('');
    setPayableNowAmount('');
    setPlannedPeriodLabel('');
    setMonthlySalary(String(salariedTeam[0]?.monthlySalary || 95000));
    setSalaryUnit('active_projects');
    setSalaryMonth(getCurrentMonthIso());
    setWorkedUnits('5');
    setMonthlyCapacityUnits('22');
    setNote('');
    setShowForm(true);
  };

  const startEdit = (line: ProjectCostLine) => {
    setEditingId(line.id);
    setRole(line.role);
    setAssigneeName(line.assigneeName);
    setMemberId(line.memberId || '');
    setPayMode(line.payMode);
    setBudgetAmount(String(line.budgetAmount || 0));
    setPaidAmount(String(line.paidAmount || 0));
    setPaidDate(line.paidDate || '');
    setPayableNowAmount(
      typeof line.payableNowAmount === 'number' && Number.isFinite(line.payableNowAmount)
        ? String(line.payableNowAmount)
        : ''
    );
    setPlannedPeriodLabel(line.plannedPeriodLabel || '');
    setMonthlySalary(String(line.monthlySalary || 95000));
    setSalaryUnit(line.salaryUnit || 'active_projects');
    setSalaryMonth(line.salaryMonth || getCurrentMonthIso());
    setWorkedUnits(String(line.workedUnits || 0));
    setMonthlyCapacityUnits(
      String(line.monthlyCapacityUnits || (line.salaryUnit === 'sqm' ? 150 : 22))
    );
    setNote(line.note || '');
    setShowForm(true);
  };

  const handleRoleChange = (nextRole: ProjectCostRole) => {
    setRole(nextRole);
    if (nextRole === 'Бензин и печать альбомов') {
      setPayMode('overhead');
      if (!assigneeName.trim()) setAssigneeName('Накладные объекта');
    } else if (payMode === 'overhead') {
      setPayMode('piecework');
      if (assigneeName === 'Накладные объекта') setAssigneeName('');
    }
  };

  const handleSelectTeamMember = (id: string) => {
    setMemberId(id);
    const m = team.find((item) => item.id === id);
    if (!m) return;
    if (!assigneeName.trim()) {
      setAssigneeName(m.roleTitle);
    }
    if (m.paymentType === 'salary' && m.monthlySalary > 0) {
      setMonthlySalary(String(m.monthlySalary));
      if (payMode === 'salary') {
        setSalaryUnit('active_projects');
        if (!salaryMonth) {
          setSalaryMonth(getCurrentMonthIso());
        }
      }
    } else if (payMode === 'piecework' && m.pieceworkRate > 0 && (!budgetAmount || budgetAmount === '40000')) {
      const est =
        m.pieceworkUnit === 'м²' && project.areaSqm > 0
          ? Math.round(m.pieceworkRate * project.areaSqm)
          : Math.round(m.pieceworkRate);
      if (est > 0) setBudgetAmount(String(est));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const isSalary = payMode === 'salary';
    const effBudget = isSalary
      ? previewSalaryBudget
      : Math.max(0, Number(budgetAmount) || 0);
    const cleanPaid = Math.min(effBudget, Math.max(0, Number(paidAmount) || 0));
    const trimmedPayableNow = payableNowAmount.trim();
    const parsedPayableNow =
      trimmedPayableNow === ''
        ? undefined
        : Math.max(cleanPaid, Math.min(effBudget, Math.max(0, Number(trimmedPayableNow) || 0)));

    const nextLine: ProjectCostLine = {
      id: editingId || createId('cl'),
      role,
      assigneeName:
        assigneeName.trim() ||
        (role === 'Бензин и печать альбомов' ? 'Накладные объекта' : role),
      memberId: memberId || undefined,
      payMode,
      budgetAmount: effBudget,
      paidAmount: cleanPaid,
      paidDate: cleanPaid > 0 ? paidDate.trim() || getTodayIso() : undefined,
      ...(parsedPayableNow !== undefined ? { payableNowAmount: parsedPayableNow } : {}),
      plannedPeriodLabel: plannedPeriodLabel.trim() || undefined,
      ...(isSalary
        ? salaryUnit === 'active_projects'
          ? {
              monthlySalary: Math.max(0, Number(monthlySalary) || 0),
              salaryUnit: 'active_projects' as const,
              salaryMonth: salaryMonth || getCurrentMonthIso(),
              workedUnits: 1,
              monthlyCapacityUnits: Math.max(1, previewActiveProjectsInfo.count),
            }
          : {
              monthlySalary: Math.max(0, Number(monthlySalary) || 0),
              salaryUnit,
              workedUnits: Math.max(0, Number(workedUnits) || 0),
              monthlyCapacityUnits: Math.max(1, Number(monthlyCapacityUnits) || 22),
            }
        : {}),
      note: note.trim() || undefined,
    };

    const nextLines = editingId
      ? costLines.map((l) => (l.id === editingId ? nextLine : l))
      : [...costLines, nextLine];

    onUpdateProject({
      ...project,
      costLines: nextLines,
    });
    setShowForm(false);
    setEditingId(null);
  };

  const handleDeleteLine = (id: string) => {
    onUpdateProject({
      ...project,
      costLines: costLines.filter((l) => l.id !== id),
    });
  };

  const handleMarkFullyPaid = (line: ProjectCostLine) => {
    const eff = getCostLineEffectiveBudget(line, effectiveAllProjects, project.id);
    const nextPaid = line.paidAmount >= eff ? 0 : eff;
    onUpdateProject({
      ...project,
      costLines: costLines.map((l) =>
        l.id === line.id
          ? {
              ...l,
              paidAmount: nextPaid,
              paidDate: nextPaid > 0 ? l.paidDate || getTodayIso() : undefined,
            }
          : l
      ),
    });
  };

  const handleCostLinePaidDateChange = (lineId: string, nextDate: string) => {
    onUpdateProject({
      ...project,
      costLines: costLines.map((l) =>
        l.id === lineId ? { ...l, paidDate: nextDate || undefined } : l
      ),
    });
  };

  return (
    <section
      aria-label="Команда и затраты объекта"
      className="border border-[#0A0A0A] bg-white"
    >
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#0A0A0A] px-5 py-4 sm:flex-row sm:items-center">
        <div>
          <div className="text-[11px] text-[#525252]">
            Только для Руководителя и Помощника · Совмещение ролей, сдельщики, окладники и накладные
          </div>
          <h2 className="mt-0.5 text-base font-bold tracking-tight text-[#0A0A0A]">
            Команда и затраты объекта
          </h2>
        </div>
        <button
          type="button"
          onClick={() => openNewForm()}
          className="flex h-9 items-center gap-1.5 self-start bg-[#0A0A0A] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#262626] sm:self-auto whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          Добавить строку затрат
        </button>
      </div>

      {/* Margin & FOT Traffic Light Strip */}
      <div className="grid grid-cols-1 gap-px border-b border-[#0A0A0A] bg-[#D4D4D4] lg:grid-cols-12">
        <div className="flex items-start gap-3 bg-white px-5 py-4 lg:col-span-4">
          <span
            className={`mt-1 h-3 w-3 shrink-0 ${trafficLight.dotClass}`}
            aria-hidden="true"
          />
          <div>
            <div className={`text-xs font-bold ${trafficLight.textClass}`}>
              {trafficLight.label}
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-[#525252]">
              {trafficLight.detail}
            </p>
          </div>
        </div>

        <div className="bg-[#F4F4F4] px-4 py-3.5 lg:col-span-2">
          <div className="text-[10px] text-[#525252]">План на весь срок</div>
          <div className="mt-1 font-mono text-sm font-bold tabular-nums text-[#0A0A0A]">
            {formatCurrency(linesSummary.totalBudget)}
          </div>
          <div className="font-mono text-[10px] tabular-nums text-[#525252]">
            ФОТ {finance.fotPercentOfContract.toFixed(1)}% от КП
          </div>
        </div>

        <div className="bg-[#F4F4F4] px-4 py-3.5 lg:col-span-2">
          <div className="text-[10px] text-[#525252]">К оплате сейчас</div>
          <div className="mt-1 font-mono text-sm font-bold tabular-nums text-[#2563EB]">
            {formatCurrency(linesSummary.totalPayableNow)}
          </div>
          <div className="font-mono text-[10px] tabular-nums text-[#525252]">
            {linesSummary.totalPayableNowRemaining > 0
              ? `Доплатить: ${formatCurrency(linesSummary.totalPayableNowRemaining)}`
              : 'Текущий этап закрыт'}
          </div>
        </div>

        <div className="bg-[#F4F4F4] px-4 py-3.5 lg:col-span-2">
          <div className="text-[10px] text-[#525252]">Выплачено</div>
          <div className="mt-1 font-mono text-sm font-bold tabular-nums text-[#15803D]">
            {formatCurrency(linesSummary.totalPaid)}
          </div>
          <div className="font-mono text-[10px] tabular-nums text-[#525252]">
            {linesSummary.paidPct}% от плана
          </div>
        </div>

        <div className="bg-[#0A0A0A] px-4 py-3.5 text-white lg:col-span-2">
          <div className="text-[10px] text-[#A3A3A3]">Маржа объекта</div>
          <div
            className={`mt-1 font-mono text-sm font-bold tabular-nums ${
              finance.isNegativeMargin
                ? 'text-[#F87171]'
                : finance.fotPercentOfContract > (finance.fotLimitPercent || 45)
                ? 'text-[#FBBF24]'
                : 'text-[#4ADE80]'
            }`}
          >
            {finance.projectedMarginPercent.toFixed(1)}%
          </div>
          <div className="font-mono text-[10px] tabular-nums text-[#A3A3A3]">
            {formatCurrency(finance.projectedMarginAmount)}
          </div>
        </div>
      </div>

      {/* Collapsible Explanation of 45% FOT Threshold & Multi-Project Specialists */}
      <div className="border-b border-[#D4D4D4] px-4 py-2.5 sm:px-5">
        <FotThresholdExplainer
          fotLimitPercent={finance.fotLimitPercent || defaultFotLimitPercent}
          compact={true}
        />
      </div>

      {/* Add / Edit Cost Line Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="border-b border-[#0A0A0A] bg-[#F4F4F4] p-5"
        >
          <div className="flex items-center justify-between border-b border-[#D4D4D4] pb-3">
            <div className="text-xs font-bold text-[#0A0A0A]">
              {editingId ? 'Редактировать строку затрат' : 'Новая строка затрат по роли / совмещению'}
            </div>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="text-[#525252] hover:text-[#0A0A0A]"
              aria-label="Закрыть форму"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                Роль / статья затрат *
              </label>
              <select
                value={role}
                onChange={(e) => handleRoleChange(e.target.value as ProjectCostRole)}
                className="h-9 w-full border border-[#0A0A0A] bg-white px-2.5 text-xs font-medium text-[#0A0A0A] focus:outline-none"
              >
                {COST_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                Исполнитель (можно совмещать роли) *
              </label>
              <input
                type="text"
                required
                list="project-assignee-suggestions"
                value={assigneeName}
                onChange={(e) => setAssigneeName(e.target.value)}
                placeholder="Например: Алина, София, Вика..."
                className="h-9 w-full border border-[#0A0A0A] bg-white px-3 text-xs text-[#0A0A0A] focus:outline-none"
              />
              <datalist id="project-assignee-suggestions">
                {existingAssignees.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                Формат расчёта
              </label>
              <select
                value={payMode}
                onChange={(e) => {
                  const nextMode = e.target.value as CostLinePayMode;
                  setPayMode(nextMode);
                  if (nextMode === 'salary' && !editingId) {
                    setSalaryUnit('active_projects');
                  }
                }}
                className="h-9 w-full border border-[#0A0A0A] bg-white px-2.5 text-xs text-[#0A0A0A] focus:outline-none"
              >
                <option value="piecework">Сдельная / фикс за роль</option>
                <option value="salary">Окладник (авто по активным объектам за месяц)</option>
                <option value="overhead">Накладные (бензин, печать)</option>
              </select>
            </div>

            {payMode === 'salary' ? (
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                  Сотрудник из справочника (опц.)
                </label>
                <select
                  value={memberId}
                  onChange={(e) => handleSelectTeamMember(e.target.value)}
                  className="h-9 w-full border border-[#D4D4D4] bg-white px-2.5 text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                >
                  <option value="">Задать оклад вручную</option>
                  {salariedTeam.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.roleTitle} ({formatCurrency(m.monthlySalary)}/мес)
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                  Бюджет (Всего), ₽ *
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={budgetAmount}
                  onChange={(e) => setBudgetAmount(e.target.value)}
                  className="h-9 w-full border border-[#0A0A0A] bg-white px-3 font-mono text-xs font-semibold tabular-nums text-[#0A0A0A] focus:outline-none"
                />
              </div>
            )}

            {payMode === 'piecework' && team.length > 0 && (
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                  Привязка к сотруднику (для 2+ объектов)
                </label>
                <select
                  value={memberId}
                  onChange={(e) => handleSelectTeamMember(e.target.value)}
                  className="h-9 w-full border border-[#D4D4D4] bg-white px-2.5 text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                >
                  <option value="">Без привязки (по имени)</option>
                  {team.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} · {m.roleTitle}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {payMode === 'salary' && (
              <>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                    Оклад в месяц, ₽ *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={monthlySalary}
                    onChange={(e) => setMonthlySalary(e.target.value)}
                    className="h-9 w-full border border-[#0A0A0A] bg-white px-3 font-mono text-xs tabular-nums text-[#0A0A0A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                    Расчёт доли оклада
                  </label>
                  <select
                    value={salaryUnit}
                    onChange={(e) => {
                      const next = e.target.value as SalaryAllocationUnit;
                      setSalaryUnit(next);
                      if (next === 'days') {
                        setMonthlyCapacityUnits('22');
                      } else if (next === 'sqm') {
                        setMonthlyCapacityUnits('200');
                        if (project.areaSqm > 0) {
                          setWorkedUnits(String(project.areaSqm));
                        }
                      }
                    }}
                    className="h-9 w-full border border-[#0A0A0A] bg-white px-2.5 text-xs text-[#0A0A0A]"
                  >
                    <option value="active_projects">Авто по активным объектам за месяц</option>
                    <option value="days">Вручную по рабочим дням</option>
                    <option value="sqm">Вручную по отработанным м²</option>
                  </select>
                </div>

                {salaryUnit === 'active_projects' ? (
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                      Месяц расчёта (оклад делится на активные объекты сотрудника)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="month"
                        required
                        value={salaryMonth}
                        onChange={(e) => setSalaryMonth(e.target.value || getCurrentMonthIso())}
                        className="h-9 border border-[#0A0A0A] bg-white px-2.5 font-mono text-xs text-[#0A0A0A]"
                      />
                      <span className="text-[11px] text-[#525252]">
                        Активных объектов:{' '}
                        <strong className="font-mono text-[#0A0A0A]">
                          {previewActiveProjectsInfo.count}
                        </strong>
                        {previewActiveProjectsInfo.projectNames.length > 0
                          ? ` (${previewActiveProjectsInfo.projectNames.join(', ')})`
                          : ''}
                      </span>
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                        Отработано на объекте ({salaryUnit === 'days' ? 'дней' : 'м²'})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        required
                        value={workedUnits}
                        onChange={(e) => setWorkedUnits(e.target.value)}
                        className="h-9 w-full border border-[#0A0A0A] bg-white px-3 font-mono text-xs tabular-nums text-[#0A0A0A]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                        Месячная норма ({salaryUnit === 'days' ? 'дн./мес' : 'м²/мес'})
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="any"
                        required
                        value={monthlyCapacityUnits}
                        onChange={(e) => setMonthlyCapacityUnits(e.target.value)}
                        className="h-9 w-full border border-[#0A0A0A] bg-white px-3 font-mono text-xs tabular-nums text-[#0A0A0A]"
                      />
                    </div>
                  </>
                )}
              </>
            )}

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                К оплате сейчас (текущий этап), ₽
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={payableNowAmount}
                onChange={(e) => setPayableNowAmount(e.target.value)}
                placeholder={`Авто (${finance.paidPercent}%): ${previewAutoPayableNow}`}
                className="h-9 w-full border border-[#0A0A0A] bg-white px-3 font-mono text-xs tabular-nums text-[#0A0A0A] focus:outline-none"
              />
              <div className="mt-1 text-[10px] text-[#525252]">
                Пусто = авто по оплате КП ({formatCurrency(previewAutoPayableNow)}) · 0 = план на будущее
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                Срок / период плана (опц.)
              </label>
              <input
                type="text"
                value={plannedPeriodLabel}
                onChange={(e) => setPlannedPeriodLabel(e.target.value)}
                placeholder="Напр.: 1,5 мес. или Этап 2"
                className="h-9 w-full border border-[#D4D4D4] bg-white px-3 text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                Выплачено на сегодня, ₽
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={paidAmount}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setPaidAmount(nextVal);
                  if ((Number(nextVal) || 0) > 0 && !paidDate) {
                    setPaidDate(getTodayIso());
                  }
                }}
                className="h-9 w-full border border-[#D4D4D4] bg-white px-3 font-mono text-xs tabular-nums text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                Дата выплаты (для сверки месяца)
              </label>
              <input
                type="date"
                value={paidDate}
                onChange={(e) => setPaidDate(e.target.value)}
                className="h-9 w-full border border-[#D4D4D4] bg-white px-2.5 font-mono text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                Комментарий / объём работ
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Напр.: 3D-визуализация + правки"
                className="h-9 w-full border border-[#D4D4D4] bg-white px-3 text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
              />
            </div>
          </div>

          {role === 'Замерщик' &&
            (measurementFeeInfo.hasKpMeasurement ||
              measurementFeeInfo.hasExistingMeasurerCostLine) && (
              <div className="mt-3 flex items-start gap-2.5 border border-[#D97706] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                <div className="space-y-0.5 leading-snug">
                  <div className="font-semibold text-[#78350F]">
                    Подсказка: по этому объекту уже учтены замеры
                  </div>
                  <div>
                    {measurementFeeInfo.hasKpMeasurement && (
                      <span>
                        В КП уже учтена сумма замеров{' '}
                        <strong className="font-mono">
                          {formatCurrency(measurementFeeInfo.kpMeasurementAmount)}
                        </strong>{' '}
                        ({measurementFeeInfo.kpSourceLabel}).{' '}
                      </span>
                    )}
                    {measurementFeeInfo.hasExistingMeasurerCostLine && (
                      <span>
                        В затратах объекта уже есть строка «Замерщик» на{' '}
                        <strong className="font-mono">
                          {formatCurrency(measurementFeeInfo.existingMeasurerCostAmount)}
                        </strong>
                        .{' '}
                      </span>
                    )}
                    Проверьте сумму, чтобы не задвоить учёт замеров.
                  </div>
                </div>
              </div>
            )}

          {payMode === 'salary' && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-[#0A0A0A] bg-white px-3.5 py-2.5 text-xs">
              {salaryUnit === 'active_projects' ? (
                <span className="text-[#525252]">
                  Авто-расчёт по активным объектам за {formatMonthLabel(previewActiveProjectsInfo.monthIso)}:{' '}
                  <span className="font-mono text-[#0A0A0A]">
                    {formatCurrency(Number(monthlySalary) || 0)} ÷ {previewActiveProjectsInfo.count} актив. об.
                  </span>
                </span>
              ) : (
                <span className="text-[#525252]">
                  Авто-списание доли оклада в себестоимость объекта:{' '}
                  <span className="font-mono text-[#0A0A0A]">
                    {formatCurrency(Number(monthlySalary) || 0)} × ({workedUnits || 0} /{' '}
                    {monthlyCapacityUnits || 22}{' '}
                    {salaryUnit === 'days' ? 'дн.' : 'м²'})
                  </span>
                </span>
              )}
              <span className="font-mono text-sm font-bold tabular-nums text-[#0A0A0A]">
                = {formatCurrency(previewSalaryBudget)}
              </span>
            </div>
          )}

          <div className="mt-4 flex items-center justify-end gap-2 border-t border-[#D4D4D4] pt-3">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="h-9 border border-[#0A0A0A] bg-white px-4 text-xs font-medium text-[#0A0A0A] hover:bg-white/60"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="flex h-9 items-center gap-1.5 bg-[#0A0A0A] px-5 text-xs font-semibold text-white hover:bg-[#262626]"
            >
              <Check className="h-3.5 w-3.5" />
              {editingId ? 'Сохранить строку' : 'Добавить в бюджет'}
            </button>
          </div>
        </form>
      )}

      {/* Cost Lines Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[#0A0A0A] bg-[#F4F4F4] text-[11px] font-semibold text-[#0A0A0A]">
              <th className="px-5 py-3">Роль и исполнитель</th>
              <th className="px-4 py-3">Формат</th>
              <th className="px-4 py-3 text-right">План (на весь срок)</th>
              <th className="px-4 py-3 text-right">К оплате сейчас</th>
              <th className="px-4 py-3 text-right">Выплачено</th>
              <th className="px-4 py-3 text-right">Остаток</th>
              <th className="px-5 py-3 text-right">Действия</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D4D4D4] text-xs">
            {costLines.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center text-[#525252]">
                  Строки затрат команды и накладных ещё не добавлены. Нажмите «+ Добавить строку затрат».
                </td>
              </tr>
            ) : (
              costLines.map((line) => {
                const effBudget = getCostLineEffectiveBudget(line, effectiveAllProjects, project.id);
                const payableNow = getCostLineEffectivePayableNow(
                  line,
                  finance.paidPercent,
                  effectiveAllProjects,
                  project.id
                );
                const activeSalaryInfo =
                  line.payMode === 'salary' && line.salaryUnit === 'active_projects'
                    ? getSalariedLineActiveProjectsInfo(line, effectiveAllProjects, project.id)
                    : null;
                const paid = Math.min(effBudget, Math.max(0, Number(line.paidAmount) || 0));
                const remaining = Math.max(0, effBudget - paid);
                const paidPct = effBudget > 0 ? Math.round((paid / effBudget) * 100) : 100;
                const remPct = effBudget > 0 ? Math.max(0, 100 - paidPct) : 0;
                const assigneeKey = (line.assigneeName || '').trim().toLowerCase();
                const multiInfo =
                  line.payMode !== 'overhead' ? assigneeCounts.get(assigneeKey) : undefined;
                const isMultiRole = Boolean(multiInfo && multiInfo.count > 1);
                const crossInfo =
                  line.payMode !== 'overhead'
                    ? (line.memberId ? crossProjectStats.get(`id:${line.memberId}`) : undefined) ||
                      crossProjectStats.get(`name:${assigneeKey}`)
                    : undefined;
                const isMultiProject = Boolean(crossInfo && crossInfo.projectCount >= 2);
                const isSettled = remaining === 0;

                return (
                  <tr key={line.id} className="hover:bg-[#F4F4F4]">
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#0A0A0A]">{line.role}</span>
                        <span className="text-[#D4D4D4]">·</span>
                        <span className="font-medium text-[#0A0A0A]">{line.assigneeName}</span>
                        {line.plannedPeriodLabel && (
                          <span className="border border-[#D4D4D4] bg-[#F4F4F4] px-1.5 py-0.5 font-mono text-[10px] text-[#525252]">
                            {line.plannedPeriodLabel}
                          </span>
                        )}
                        {isMultiRole && (
                          <span
                            className="border border-[#0A0A0A] bg-[#F4F4F4] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0A0A0A]"
                            title={`Сотрудник совмещает ${multiInfo!.count} роли на этом объекте (итого ${formatCurrency(multiInfo!.totalBudget)})`}
                          >
                            совмещение ×{multiInfo!.count}
                          </span>
                        )}
                        {isMultiProject && crossInfo && (
                          <span
                            className="border border-[#2563EB] bg-[#EFF6FF] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#1D4ED8]"
                            title={`Работает на ${crossInfo.projectCount} объектах (${crossInfo.projectNames.join(', ')}), всего по студии ${formatCurrency(crossInfo.totalStudioBudget)}. В этот объект включена только сумма по данному проекту.`}
                          >
                            {crossInfo.projectCount} об. в студии
                          </span>
                        )}
                      </div>
                      {line.note && (
                        <div className="mt-0.5 text-[11px] text-[#525252]">{line.note}</div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-[11px] text-[#525252] whitespace-nowrap">
                      {line.payMode === 'salary' ? (
                        <div>
                          <div className="font-semibold text-[#0A0A0A]">Окладник</div>
                          {activeSalaryInfo ? (
                            <div
                              className="font-mono text-[10px] tabular-nums"
                              title={
                                activeSalaryInfo.projectNames.length > 0
                                  ? `Активные объекты за ${formatMonthLabel(activeSalaryInfo.monthIso)}: ${activeSalaryInfo.projectNames.join(', ')}`
                                  : undefined
                              }
                            >
                              {formatCurrency(line.monthlySalary || 0)} ÷ {activeSalaryInfo.count}{' '}
                              актив. об. ({formatMonthLabel(activeSalaryInfo.monthIso)})
                            </div>
                          ) : (
                            <div className="font-mono text-[10px] tabular-nums">
                              {formatNumber(line.workedUnits || 0)} /{' '}
                              {formatNumber(line.monthlyCapacityUnits || 22)}{' '}
                              {line.salaryUnit === 'sqm' ? 'м²' : 'дн.'} от{' '}
                              {formatCurrency(line.monthlySalary || 0)}
                            </div>
                          )}
                        </div>
                      ) : line.payMode === 'overhead' ? (
                        <span className="font-medium text-[#525252]">Накладные</span>
                      ) : (
                        <span className="font-medium text-[#0A0A0A]">Сдельная</span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="font-mono font-bold tabular-nums text-[#0A0A0A]">
                        {formatCurrency(effBudget)}
                      </div>
                      {effBudget > payableNow && (
                        <div className="font-mono text-[10px] tabular-nums text-[#525252]">
                          далее: {formatCurrency(effBudget - payableNow)}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="font-mono font-semibold tabular-nums text-[#2563EB]">
                        {formatCurrency(payableNow)}
                      </div>
                      <div className="font-mono text-[10px] tabular-nums text-[#525252]">
                        {typeof line.payableNowAmount === 'number'
                          ? payableNow > paid
                            ? `допл. ${formatCurrency(payableNow - paid)}`
                            : 'закрыто'
                          : `авто ${finance.paidPercent}%`}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="font-mono font-semibold tabular-nums text-[#15803D]">
                        {formatCurrency(paid)}
                      </div>
                      <div className="font-mono text-[10px] tabular-nums text-[#525252]">
                        {paidPct}%
                        {paid > 0 && line.paidDate ? ` · ${formatDate(line.paidDate)}` : ''}
                      </div>
                      {paid > 0 && (
                        <div className="mt-1 flex justify-end">
                          <input
                            type="date"
                            aria-label={`Дата выплаты: ${line.role} ${line.assigneeName}`}
                            value={line.paidDate || ''}
                            onChange={(e) =>
                              handleCostLinePaidDateChange(line.id, e.target.value)
                            }
                            className="h-6 border border-[#D4D4D4] bg-white px-1.5 font-mono text-[10px] text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
                          />
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div
                        className={`font-mono font-bold tabular-nums ${
                          remaining > 0 ? 'text-[#0A0A0A]' : 'text-[#15803D]'
                        }`}
                      >
                        {formatCurrency(remaining)}
                      </div>
                      <div className="font-mono text-[10px] tabular-nums text-[#525252]">
                        {remPct}%
                      </div>
                    </td>

                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {effBudget > 0 && (
                          <button
                            type="button"
                            onClick={() => handleMarkFullyPaid(line)}
                            className={`flex h-7 items-center gap-1 border px-2 text-[10px] font-semibold transition-colors whitespace-nowrap ${
                              isSettled
                                ? 'border-[#15803D] bg-[#F0FDF4] text-[#15803D] hover:bg-white'
                                : 'border-[#0A0A0A] bg-white text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white'
                            }`}
                            title={
                              isSettled
                                ? 'Снять отметку полной выплаты'
                                : 'Отметить как выплачено 100%'
                            }
                          >
                            <CheckCheck className="h-3 w-3" />
                            {isSettled ? 'Оплачено' : 'Выплатить'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => startEdit(line)}
                          className="flex h-7 w-7 items-center justify-center border border-[#D4D4D4] bg-white text-[#0A0A0A] hover:border-[#0A0A0A]"
                          aria-label="Редактировать строку"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLine(line.id)}
                          className="flex h-7 w-7 items-center justify-center border border-[#D4D4D4] bg-white text-[#525252] hover:border-[#DC2626] hover:text-[#DC2626]"
                          aria-label="Удалить строку"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          {costLines.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-[#0A0A0A] bg-[#F4F4F4] text-xs font-bold text-[#0A0A0A]">
                <td colSpan={2} className="px-5 py-3.5">
                  Итого по команде ({costLines.length} поз.)
                </td>
                <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                  {formatCurrency(linesSummary.totalBudget)}
                </td>
                <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#2563EB]">
                  {formatCurrency(linesSummary.totalPayableNow)}
                </td>
                <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#15803D]">
                  {formatCurrency(linesSummary.totalPaid)} ({linesSummary.paidPct}%)
                </td>
                <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                  {formatCurrency(linesSummary.totalRemaining)} ({linesSummary.remPct}%)
                </td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Multi-role Consolidation Summary Strip */}
      {multiRoleSpecialists.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 border-t border-[#D4D4D4] bg-white px-5 py-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#0A0A0A]">
            <Users className="h-3.5 w-3.5" />
            Сводка по совмещению ролей:
          </span>
          {multiRoleSpecialists.map((spec) => (
            <span
              key={spec.displayName}
              className="border border-[#0A0A0A] bg-[#F4F4F4] px-2.5 py-1 font-mono text-[11px] tabular-nums text-[#0A0A0A]"
            >
              {spec.displayName} ({spec.count} роли) —{' '}
              <strong>{formatCurrency(spec.totalBudget)}</strong>
            </span>
          ))}
        </div>
      )}
    </section>
  );
};
