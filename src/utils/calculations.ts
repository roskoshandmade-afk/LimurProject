import {
  AppData,
  CashLedgerEntry,
  CostBreakdownItem,
  CostRoleGroup,
  MonthlyCashReconciliation,
  Project,
  ProjectCostLine,
  ProjectCostRole,
  ProjectFinanceSummary,
  ProposalDiscountRecommendation,
  RiskItem,
  SalaryAllocationDetail,
  StudioExpenseCategory,
  TeamMember,
  TeamMemberProjectWorkload,
  TeamMemberWorkloadSummary,
} from '../types';

export const STUDIO_EXPENSE_CATEGORIES: StudioExpenseCategory[] = [
  'Зарплаты (ЗП)',
  'Налоги и пороги',
  'Аренда и офис',
  'Сервисы и ПО',
  'Маркетинг',
  'Прочие расходы студии',
];

export function formatCurrency(value: number): string {
  const safeVal = Number.isFinite(value) ? value : 0;
  const rounded = Math.round(safeVal);
  return (
    new Intl.NumberFormat('ru-RU', {
      maximumFractionDigits: 0,
    }).format(rounded) + ' ₽'
  );
}

export function formatNumber(value: number, maxDecimals = 1): string {
  const safeVal = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('ru-RU', {
    maximumFractionDigits: maxDecimals,
  }).format(safeVal);
}

export function formatDate(dateStr: string): string {
  if (typeof dateStr !== 'string' || !dateStr) return '—';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function formatShortDate(dateStr: string): string {
  if (typeof dateStr !== 'string' || !dateStr) return '—';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}.${parts[1]}`;
}

export interface TaskPlanActualDates {
  planRange: string;
  actualRange: string;
  planLabel: string;
  actualLabel: string;
  hasPlan: boolean;
  hasActual: boolean;
  combined: string;
}

export function formatTaskDateRange(start?: string, end?: string): string {
  const s = typeof start === 'string' ? start.trim() : '';
  const e = typeof end === 'string' ? end.trim() : '';
  if (s && e) {
    const sf = formatShortDate(s);
    const ef = formatShortDate(e);
    return sf === ef ? sf : `${sf}–${ef}`;
  }
  if (s) return formatShortDate(s);
  if (e) return `до ${formatShortDate(e)}`;
  return '';
}

export function formatTaskPlanActualDates(task: {
  planStart?: string;
  planEnd?: string;
  actualStart?: string;
  actualEnd?: string;
}): TaskPlanActualDates {
  const planRange = formatTaskDateRange(task.planStart, task.planEnd);
  const actualRange = formatTaskDateRange(task.actualStart, task.actualEnd);
  const hasPlan = Boolean(planRange);
  const hasActual = Boolean(actualRange);
  const planLabel = hasPlan ? `План: ${planRange}` : 'План: не задан';
  const actualLabel = hasActual ? `Факт: ${actualRange}` : 'Факт: уточняется';
  return {
    planRange,
    actualRange,
    planLabel,
    actualLabel,
    hasPlan,
    hasActual,
    combined: `${planLabel} · ${actualLabel}`,
  };
}

const MONTH_NAMES = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

export function formatMonthLabel(monthStr: string): string {
  if (typeof monthStr !== 'string' || !monthStr) return '—';
  const [y, m] = monthStr.split('-');
  const idx = Number(m) - 1;
  if (idx < 0 || idx > 11) return monthStr;
  return `${MONTH_NAMES[idx]} ${y}`;
}

export function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getCurrentMonthIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftMonthIso(monthIso: string, deltaMonths: number): string {
  const base = typeof monthIso === 'string' && monthIso ? monthIso : getCurrentMonthIso();
  const [yStr, mStr] = base.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = (Number(mStr) || new Date().getMonth() + 1) - 1;
  const next = new Date(y, m + deltaMonths, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
}

export function getProjectProgress(project: Project): number {
  const stages = Array.isArray(project?.workStages) ? project.workStages : [];
  if (!stages.length) return 0;
  const sum = stages.reduce((acc, s) => acc + (Number(s?.progress) || 0), 0);
  return Math.round(sum / stages.length);
}

export function mapCostRoleToGroup(role: ProjectCostRole): CostRoleGroup {
  switch (role) {
    case 'Дизайнер':
      return 'Дизайнер';
    case 'Визуализатор':
      return 'Визуализатор';
    case 'Чертёжник':
      return 'Чертёжник';
    case 'Замерщик':
      return 'Замеры';
    case 'Комплектатор':
      return 'Комплектатор';
    case 'Ассистент и ведомость':
      return 'Ассистент и ведомость';
    case 'Бензин и печать альбомов':
      return 'Печать и логистика';
    default:
      return 'Прочие роли';
  }
}

export interface SalariedActiveProjectsInfo {
  count: number;
  projectNames: string[];
  monthIso: string;
}

/**
 * Counts how many active projects a salaried employee works on in the selected month
 * so that their monthly salary is divided evenly across parallel projects instead of being duplicated.
 */
export function getSalariedLineActiveProjectsInfo(
  line: Pick<ProjectCostLine, 'memberId' | 'assigneeName' | 'salaryMonth'>,
  allProjects?: Project[],
  currentProjectId?: string
): SalariedActiveProjectsInfo {
  const monthIso =
    typeof line.salaryMonth === 'string' && /^\d{4}-\d{2}$/.test(line.salaryMonth.trim())
      ? line.salaryMonth.trim()
      : getCurrentMonthIso();

  const safeProjects = Array.isArray(allProjects) ? allProjects : [];
  if (safeProjects.length === 0) {
    return { count: 1, projectNames: [], monthIso };
  }

  const targetMemberId = (line.memberId || '').trim();
  const targetAssigneeNorm = normalizeSpecialistKey(line.assigneeName);

  const matchedIds = new Set<string>();
  const matchedNames: string[] = [];

  for (const p of safeProjects) {
    if (!p) continue;
    const isCurrent = Boolean(currentProjectId && p.id === currentProjectId);

    if (isCurrent) {
      if (!matchedIds.has(p.id)) {
        matchedIds.add(p.id);
        matchedNames.push(p.name || 'Текущий объект');
      }
      continue;
    }

    if (p.status !== 'В работе') continue;
    if (p.startDate && p.startDate.length >= 7 && p.startDate.slice(0, 7) > monthIso) {
      continue;
    }

    const pLines = Array.isArray(p.costLines) ? p.costLines : [];
    const matchingLines = pLines.filter((cl) => {
      if (!cl || cl.payMode === 'overhead' || cl.role === 'Бензин и печать альбомов') return false;
      if (targetMemberId && cl.memberId && cl.memberId === targetMemberId) return true;
      if (targetAssigneeNorm) {
        const clNorm = normalizeSpecialistKey(cl.assigneeName);
        if (clNorm && clNorm === targetAssigneeNorm) return true;
      }
      return false;
    });

    let participates = false;
    if (matchingLines.length > 0) {
      // If the project has explicit active_projects salary lines for this person, check month match
      const hasMatchingMonthOrNonMonthScoped = matchingLines.some((cl) => {
        if (cl.payMode === 'salary' && cl.salaryUnit === 'active_projects' && cl.salaryMonth) {
          return cl.salaryMonth === monthIso;
        }
        return true;
      });
      participates = hasMatchingMonthOrNonMonthScoped;
    } else if (targetMemberId && Array.isArray(p.teamIds) && p.teamIds.includes(targetMemberId)) {
      participates = true;
    }

    if (participates && !matchedIds.has(p.id)) {
      matchedIds.add(p.id);
      matchedNames.push(p.name || 'Объект');
    }
  }

  return {
    count: Math.max(1, matchedIds.size),
    projectNames: matchedNames,
    monthIso,
  };
}

export interface ProjectMeasurementFeeInfo {
  hasKpMeasurement: boolean;
  kpMeasurementAmount: number;
  kpSourceLabel: string;
  hasExistingMeasurerCostLine: boolean;
  existingMeasurerCostAmount: number;
}

/**
 * Checks whether a project already accounts for measurements from its KP
 * (either via a payment stage mentioning «Замер» or via separateMeasurementFee)
 * and whether a «Замерщик» cost line already exists.
 */
export function getProjectMeasurementFeeInfo(
  project: Project | null | undefined,
  excludeCostLineId?: string | null
): ProjectMeasurementFeeInfo {
  if (!project) {
    return {
      hasKpMeasurement: false,
      kpMeasurementAmount: 0,
      kpSourceLabel: '',
      hasExistingMeasurerCostLine: false,
      existingMeasurerCostAmount: 0,
    };
  }

  const paymentStages = Array.isArray(project.paymentStages) ? project.paymentStages : [];
  const measurementStage = paymentStages.find(
    (ps) => ps && /замер/i.test(ps.title || '') && (Number(ps.amount) || 0) > 0
  );

  let hasKpMeasurement = false;
  let kpMeasurementAmount = 0;
  let kpSourceLabel = '';

  if (measurementStage) {
    hasKpMeasurement = true;
    kpMeasurementAmount = Math.max(0, Number(measurementStage.amount) || 0);
    kpSourceLabel = `этап КП «${measurementStage.title}»`;
  } else if (project.separateMeasurementFee && (Number(project.measurementFeeAmount) || 0) > 0) {
    hasKpMeasurement = true;
    kpMeasurementAmount = Math.max(0, Number(project.measurementFeeAmount) || 0);
    kpSourceLabel = 'отдельный платёж за замеры в КП';
  }

  const costLines = Array.isArray(project.costLines) ? project.costLines : [];
  const existingMeasurerLines = costLines.filter(
    (cl) => cl && cl.role === 'Замерщик' && cl.id !== excludeCostLineId
  );
  const existingMeasurerCostAmount = existingMeasurerLines.reduce(
    (acc, cl) => acc + Math.max(0, Number(cl.budgetAmount) || 0),
    0
  );

  return {
    hasKpMeasurement,
    kpMeasurementAmount,
    kpSourceLabel,
    hasExistingMeasurerCostLine: existingMeasurerLines.length > 0,
    existingMeasurerCostAmount,
  };
}

/**
 * Computes effective budget amount for a single ProjectCostLine.
 * For salaried staff (payMode === 'salary'):
 * - 'active_projects': monthlySalary / activeProjectsInMonth (prevents duplicating salary across parallel projects)
 * - 'days' / 'sqm': monthlySalary * (workedUnits / monthlyCapacityUnits)
 */
export function getCostLineEffectiveBudget(
  line: ProjectCostLine,
  allProjects?: Project[],
  currentProjectId?: string
): number {
  if (line.payMode === 'salary') {
    const salary = Math.max(0, Number(line.monthlySalary) || 0);
    if (line.salaryUnit === 'active_projects') {
      if (Array.isArray(allProjects) && allProjects.length > 0) {
        const { count } = getSalariedLineActiveProjectsInfo(line, allProjects, currentProjectId);
        return Math.round(salary / Math.max(1, count));
      }
      const fallbackCount = Math.max(1, Number(line.monthlyCapacityUnits) || 1);
      return Math.round(salary / fallbackCount);
    }
    const worked = Math.max(0, Number(line.workedUnits) || 0);
    const capacity = Math.max(1, Number(line.monthlyCapacityUnits) || 22);
    return Math.round(salary * (worked / capacity));
  }
  return Math.max(0, Number(line.budgetAmount) || 0);
}

export function getCostLineEffectivePayableNow(
  line: ProjectCostLine,
  projectPaidPercent = 0,
  allProjects?: Project[],
  currentProjectId?: string
): number {
  const effBudget = getCostLineEffectiveBudget(line, allProjects, currentProjectId);
  const paid = Math.min(effBudget, Math.max(0, Number(line.paidAmount) || 0));
  if (
    typeof line.payableNowAmount === 'number' &&
    Number.isFinite(line.payableNowAmount)
  ) {
    return Math.max(paid, Math.min(effBudget, Math.max(0, line.payableNowAmount)));
  }
  const clampedPaidPct = Math.max(0, Math.min(100, projectPaidPercent));
  const proportional = Math.round(effBudget * (clampedPaidPct / 100));
  return Math.max(paid, Math.min(effBudget, proportional));
}

/**
 * Calculates monthly salary allocations for a specific project across all months
 * from the studio worklog journal.
 */
export function calculateProjectSalaryAllocations(
  data: AppData,
  projectId: string
): SalaryAllocationDetail[] {
  const team = Array.isArray(data?.team) ? data.team : [];
  const worklogs = Array.isArray(data?.worklogs) ? data.worklogs : [];
  const salariedMembers = team.filter((m) => m && m.paymentType === 'salary' && m.monthlySalary > 0);
  const memberMap = new Map(salariedMembers.map((m) => [m.id, m]));

  const totalByMonthMember = new Map<string, number>();
  const projectByMonthMember = new Map<string, number>();

  for (const entry of worklogs) {
    if (!entry) continue;
    const member = memberMap.get(entry.memberId);
    if (!member) continue;
    const key = `${entry.month || ''}::${entry.memberId}`;
    const vol = member.allocationBasis === 'area' ? Number(entry.areaSqm) || 0 : Number(entry.hours) || 0;
    if (vol <= 0) continue;

    totalByMonthMember.set(key, (totalByMonthMember.get(key) || 0) + vol);
    if (entry.projectId === projectId) {
      projectByMonthMember.set(key, (projectByMonthMember.get(key) || 0) + vol);
    }
  }

  const results: SalaryAllocationDetail[] = [];

  for (const [key, projectVol] of projectByMonthMember.entries()) {
    const [month, memberId] = key.split('::');
    const member = memberMap.get(memberId);
    if (!member) continue;

    const totalVol = totalByMonthMember.get(key) || 0;
    if (totalVol <= 0) continue;

    const ratio = projectVol / totalVol;
    const allocatedAmount = member.monthlySalary * ratio;

    results.push({
      month,
      memberId,
      memberRole: member.roleTitle,
      memberCode: member.code,
      costGroup: member.costGroup,
      monthlySalary: member.monthlySalary,
      basis: member.allocationBasis,
      projectVolume: projectVol,
      totalMonthVolume: totalVol,
      sharePercent: ratio * 100,
      allocatedAmount,
    });
  }

  return results.sort((a, b) => b.month.localeCompare(a.month) || b.allocatedAmount - a.allocatedAmount);
}

export function calculateProjectFinance(data: AppData, project: Project): ProjectFinanceSummary {
  const paymentStages = Array.isArray(project?.paymentStages) ? project.paymentStages : [];
  const team = Array.isArray(data?.team) ? data.team : [];
  const worklogs = Array.isArray(data?.worklogs) ? data.worklogs : [];
  const expenses = Array.isArray(data?.expenses) ? data.expenses : [];

  const contractTotal = paymentStages.reduce((acc, s) => acc + (Number(s?.amount) || 0), 0);
  const paidTotal = paymentStages
    .filter((s) => Boolean(s?.isPaid))
    .reduce((acc, s) => acc + (Number(s?.amount) || 0), 0);
  const remainingTotal = Math.max(0, contractTotal - paidTotal);
  const paidPercent = contractTotal > 0 ? Math.round((paidTotal / contractTotal) * 100) : 0;

  // 1. Journal-based salary allocations
  const salaryAllocations = calculateProjectSalaryAllocations(data, project.id);
  let allocatedSalaryTotal = salaryAllocations.reduce((acc, item) => acc + item.allocatedAmount, 0);

  const memberMap = new Map(team.map((m) => [m.id, m]));

  // 2. Journal-based piecework costs
  const projectWorklogs = worklogs.filter((w) => w && w.projectId === project.id);
  const groupTotals = new Map<CostRoleGroup, number>();
  let pieceworkTotal = 0;

  for (const alloc of salaryAllocations) {
    groupTotals.set(alloc.costGroup, (groupTotals.get(alloc.costGroup) || 0) + alloc.allocatedAmount);
  }

  for (const wl of projectWorklogs) {
    const member = memberMap.get(wl.memberId);
    const amt = Number(wl.pieceworkAmount) || 0;
    if (amt > 0) {
      pieceworkTotal += amt;
      const group: CostRoleGroup =
        member?.costGroup ||
        (wl.memberId === 'tm_assistant_vedomost' ? 'Ассистент и ведомость' : 'Прочие роли');
      groupTotals.set(group, (groupTotals.get(group) || 0) + amt);
    }
  }

  // 3. Journal-based direct expenses
  const projectExpenses = expenses.filter((e) => e && e.projectId === project.id);
  let directExpensesTotal = projectExpenses.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);

  if (directExpensesTotal > 0) {
    groupTotals.set(
      'Печать и логистика',
      (groupTotals.get('Печать и логистика') || 0) + directExpensesTotal
    );
  }

  // 4. Project-level Cost Lines (Команда и затраты объекта: совмещение ролей, сдельщики, окладники, накладные)
  let costLinesPaidTotal = 0;
  let costLinesPayableNowTotal = 0;
  const allProjects = Array.isArray(data?.projects) ? data.projects : [project];
  const costLines = Array.isArray(project.costLines) ? project.costLines : [];
  for (const line of costLines) {
    const effBudget = getCostLineEffectiveBudget(line, allProjects, project.id);
    const paid = Math.min(effBudget, Math.max(0, Number(line.paidAmount) || 0));
    const payableNow = getCostLineEffectivePayableNow(line, paidPercent, allProjects, project.id);
    costLinesPaidTotal += paid;
    costLinesPayableNowTotal += payableNow;

    const group = mapCostRoleToGroup(line.role);
    if (effBudget > 0) {
      groupTotals.set(group, (groupTotals.get(group) || 0) + effBudget);
    }

    if (line.payMode === 'overhead' || line.role === 'Бензин и печать альбомов') {
      directExpensesTotal += effBudget;
    } else if (line.payMode === 'salary') {
      allocatedSalaryTotal += effBudget;
    } else {
      pieceworkTotal += effBudget;
    }
  }

  // Journal worklogs & expenses are considered paid upon entry
  const journalCostsTotal =
    salaryAllocations.reduce((a, i) => a + i.allocatedAmount, 0) +
    projectWorklogs.reduce((a, w) => a + (Number(w.pieceworkAmount) || 0), 0) +
    projectExpenses.reduce((a, e) => a + (Number(e.amount) || 0), 0);

  const fotTotal = allocatedSalaryTotal + pieceworkTotal;
  const totalCosts = fotTotal + directExpensesTotal;
  const totalPayableNow = costLinesPayableNowTotal + journalCostsTotal;
  const totalCostsPaid = costLinesPaidTotal + journalCostsTotal;
  const totalPayableNowRemaining = Math.max(0, totalPayableNow - totalCostsPaid);
  const futurePlannedCosts = Math.max(0, totalCosts - totalPayableNow);
  const totalCostsRemaining = Math.max(0, totalCosts - totalCostsPaid);

  const netBalanceFromPaid = paidTotal - totalPayableNow;
  const projectedMarginAmount = contractTotal - totalCosts;
  const projectedMarginPercent =
    contractTotal > 0 ? (projectedMarginAmount / contractTotal) * 100 : 0;
  const fotPercentOfContract = contractTotal > 0 ? (fotTotal / contractTotal) * 100 : 0;
  const fotLimitPercent = project.fotLimitPercent || data?.settings?.defaultFotLimitPercent || 45;

  const orderedGroups: CostRoleGroup[] = [
    'Дизайнер',
    'Визуализатор',
    'Чертёжник',
    'Замеры',
    'Комплектатор',
    'Ассистент и ведомость',
    'Руководитель проекта',
    'Печать и логистика',
    'Прочие роли',
  ];

  const costBreakdown: CostBreakdownItem[] = orderedGroups
    .map((group) => {
      const amount = groupTotals.get(group) || 0;
      return {
        group,
        amount,
        percent: totalCosts > 0 ? (amount / totalCosts) * 100 : 0,
      };
    })
    .filter((item) => item.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  return {
    contractTotal,
    paidTotal,
    remainingTotal,
    paidPercent,
    allocatedSalaryTotal,
    pieceworkTotal,
    fotTotal,
    directExpensesTotal,
    totalCosts,
    totalPayableNow,
    totalPayableNowRemaining,
    futurePlannedCosts,
    totalCostsPaid,
    totalCostsRemaining,
    netBalanceFromPaid,
    projectedMarginAmount,
    projectedMarginPercent,
    fotPercentOfContract,
    fotLimitPercent,
    isOverFotLimit: contractTotal > 0 && fotPercentOfContract > fotLimitPercent,
    isNegativeMargin: projectedMarginAmount < 0,
    isCashNegative: netBalanceFromPaid < 0,
    salaryAllocations,
    costBreakdown,
  };
}

export const CORE_COST_CATEGORIES: CostRoleGroup[] = [
  'Дизайнер',
  'Визуализатор',
  'Чертёжник',
  'Замеры',
  'Печать и логистика',
];

const DEFAULT_CATEGORY_WEIGHTS: Record<CostRoleGroup, number> = {
  Дизайнер: 0.34,
  Визуализатор: 0.28,
  Чертёжник: 0.24,
  Замеры: 0.06,
  Комплектатор: 0.0,
  'Ассистент и ведомость': 0.0,
  'Печать и логистика': 0.08,
  'Руководитель проекта': 0,
  'Прочие роли': 0,
};

export function getPlannedCategoryBudgets(
  project: Project,
  contractTotal: number,
  defaultFotLimitPercent: number
): Record<CostRoleGroup, number> {
  const fotPct = (project.fotLimitPercent || defaultFotLimitPercent || 45) / 100;
  const totalPlannedCostBudget = Math.round(contractTotal * Math.min(0.85, fotPct + 0.04));

  const result: Record<CostRoleGroup, number> = {
    Дизайнер: 0,
    Визуализатор: 0,
    Чертёжник: 0,
    Замеры: 0,
    Комплектатор: 0,
    'Ассистент и ведомость': 0,
    'Руководитель проекта': 0,
    'Печать и логистика': 0,
    'Прочие роли': 0,
  };

  for (const cat of Object.keys(result) as CostRoleGroup[]) {
    const custom = project.plannedCategoryBudgets?.[cat];
    if (typeof custom === 'number' && !Number.isNaN(custom)) {
      result[cat] = Math.max(0, custom);
    } else {
      result[cat] = Math.round(totalPlannedCostBudget * (DEFAULT_CATEGORY_WEIGHTS[cat] || 0));
    }
  }

  return result;
}

export interface StudioPulseSummary {
  totalContract: number;
  totalPaid: number;
  totalReceivables: number;
  totalCosts: number;
  totalPayableNow: number;
  totalCostsPaid: number;
  futurePlannedCosts: number;
  totalAllocatedSalary: number;
  totalPiecework: number;
  totalDirectExpenses: number;
  totalFot: number;
  cashBalance: number;
  initialCashBalance: number;
  totalStudioExpenses: number;
  cashOnHandToday: number;
  totalMargin: number;
  averageMarginPercent: number;
  activeProjectsCount: number;
  pausedProjectsCount: number;
  riskProjectsCount: number;
  totalAreaSqm: number;
  monthlySalaryBurn: number;
  unallocatedCurrentMonthSalary: number;
  studioCostBreakdown: CostBreakdownItem[];
  risks: RiskItem[];
  projectFinances: Record<string, ProjectFinanceSummary>;
  projectRiskLevel: Record<string, 'ok' | 'warning' | 'critical'>;
  projectAtRisk: Record<string, boolean>;
  projectRiskReasons: Record<string, string[]>;
}

/**
 * Computes studio cash on hand today (starting from initialCashBalance) and a strict
 * monthly Debit / Credit reconciliation ledger for the selected YYYY-MM month.
 */
export function calculateStudioCashAndMonthlyLedger(
  data: AppData,
  selectedMonthIso?: string
): MonthlyCashReconciliation {
  const todayIso = getTodayIso();
  const monthIso =
    selectedMonthIso && /^\d{4}-\d{2}$/.test(selectedMonthIso)
      ? selectedMonthIso
      : getCurrentMonthIso();
  const monthStart = `${monthIso}-01`;

  const initialCashBalance =
    typeof data.settings?.initialCashBalance === 'number' &&
    Number.isFinite(data.settings.initialCashBalance)
      ? data.settings.initialCashBalance
      : 0;

  const projects = Array.isArray(data?.projects) ? data.projects : [];
  const team = Array.isArray(data?.team) ? data.team : [];
  const expenses = Array.isArray(data?.expenses) ? data.expenses : [];
  const worklogs = Array.isArray(data?.worklogs) ? data.worklogs : [];
  const studioExpenses = Array.isArray(data?.studioExpenses) ? data.studioExpenses : [];

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const memberMap = new Map(team.map((m) => [m.id, m]));
  const entries: CashLedgerEntry[] = [];

  // 1. Incoming client payments (Дебет)
  for (const project of projects) {
    if (!project) continue;
    const paymentStages = Array.isArray(project.paymentStages) ? project.paymentStages : [];
    for (const ps of paymentStages) {
      if (!ps) continue;
      const amount = Math.max(0, Number(ps.amount) || 0);
      if (!ps.isPaid || amount <= 0) continue;
      const explicitDate = (ps.paidDate || '').trim();
      const effectiveDate =
        explicitDate || (ps.dueDate || '').trim() || (project.startDate || '').trim();
      entries.push({
        id: `pay_${project.id}_${ps.id}`,
        date: effectiveDate,
        isDateEstimated: !explicitDate,
        direction: 'debit',
        sourceType: 'client_payment',
        category: 'Поступление по КП',
        title: project.name || 'Объект',
        subtitle: ps.title || '',
        projectId: project.id,
        amount,
      });
    }

    // 2. Paid project team & overhead cost lines (Кредит — проекты)
    const costLines = Array.isArray(project.costLines) ? project.costLines : [];
    for (const line of costLines) {
      if (!line) continue;
      const effBudget = getCostLineEffectiveBudget(line, projects, project.id);
      const paid = Math.min(effBudget, Math.max(0, Number(line.paidAmount) || 0));
      if (paid <= 0) continue;
      const explicitDate = (line.paidDate || '').trim();
      const effectiveDate = explicitDate || (project.startDate || '').trim();
      entries.push({
        id: `cl_${project.id}_${line.id}`,
        date: effectiveDate,
        isDateEstimated: !explicitDate,
        direction: 'credit',
        sourceType: 'project_cost_line',
        category:
          line.payMode === 'overhead' || line.role === 'Бензин и печать альбомов'
            ? 'Накладные объекта'
            : 'Выплата команде',
        title: `${project.name || 'Объект'} · ${line.role || 'Роль'}`,
        subtitle: [line.assigneeName, line.note].filter(Boolean).join(' — '),
        projectId: project.id,
        amount: paid,
      });
    }
  }

  // 3. Direct project expenses from journal (Кредит — проекты)
  for (const exp of expenses) {
    if (!exp) continue;
    const amount = Math.max(0, Number(exp.amount) || 0);
    if (amount <= 0) continue;
    const projectName = projectMap.get(exp.projectId)?.name || 'Объект';
    entries.push({
      id: `exp_${exp.id}`,
      date: (exp.date || '').trim(),
      direction: 'credit',
      sourceType: 'direct_expense',
      category: exp.category || 'Прочие расходы',
      title: `${projectName} · ${exp.category || 'Прочие расходы'}`,
      subtitle: exp.comment || undefined,
      projectId: exp.projectId,
      amount,
    });
  }

  // 4. Piecework payouts logged in worklog journal (Кредит — проекты)
  for (const wl of worklogs) {
    if (!wl) continue;
    const amount = Math.max(0, Number(wl.pieceworkAmount) || 0);
    if (amount <= 0) continue;
    const explicitDate = (wl.date || '').trim();
    const effectiveDate = explicitDate || (wl.month ? `${wl.month}-01` : '');
    const projectName = projectMap.get(wl.projectId)?.name || 'Объект';
    const member = memberMap.get(wl.memberId);
    const memberTitle =
      member?.roleTitle ||
      (wl.memberId === 'tm_assistant_vedomost' ? 'Ассистент и ведомость' : 'Сотрудник');
    entries.push({
      id: `wl_${wl.id}`,
      date: effectiveDate,
      isDateEstimated: !explicitDate,
      direction: 'credit',
      sourceType: 'worklog_piecework',
      category: 'Сдельная (журнал)',
      title: `${projectName} · ${memberTitle}`,
      subtitle: wl.comment || undefined,
      projectId: wl.projectId,
      amount,
    });
  }

  // 5. Studio-level other expenses: ЗП, налоги и пороги, аренда, сервисы и др. (Кредит — студия)
  for (const se of studioExpenses) {
    if (!se) continue;
    const amount = Math.max(0, Number(se.amount) || 0);
    if (amount <= 0) continue;
    const linkedMember = se.memberId ? memberMap.get(se.memberId) : undefined;
    const titleStr = (se.title || '').trim() || se.category || 'Расход студии';
    const memberTag =
      linkedMember && !titleStr.toLowerCase().includes(linkedMember.roleTitle.toLowerCase())
        ? `Сотрудник: ${linkedMember.roleTitle}`
        : '';
    const subtitleParts = [memberTag, (se.comment || '').trim()].filter(Boolean);
    entries.push({
      id: `se_${se.id}`,
      date: (se.date || '').trim(),
      direction: 'credit',
      sourceType: 'studio_expense',
      category: se.category || 'Прочие расходы студии',
      title: titleStr,
      subtitle: subtitleParts.length > 0 ? subtitleParts.join(' · ') : undefined,
      amount,
    });
  }

  // Aggregate cash up to today (inclusive) + selected month debit/credit
  let totalDebitToDate = 0;
  let totalProjectCreditToDate = 0;
  let totalStudioCreditToDate = 0;
  let futureEntriesCount = 0;

  let priorDebit = 0;
  let priorCredit = 0;
  let monthDebit = 0;
  let monthCreditProjects = 0;
  let monthCreditStudio = 0;
  const monthEntries: CashLedgerEntry[] = [];
  const monthSet = new Set<string>([getCurrentMonthIso(), monthIso]);

  const studioCatMap = new Map<StudioExpenseCategory, { amount: number; count: number }>();

  for (const entry of entries) {
    if (entry.date && entry.date.length >= 7) {
      monthSet.add(entry.date.slice(0, 7));
    }

    // Cumulative up to today (undated confirmed entries also count toward today's balance)
    if (!entry.date || entry.date <= todayIso) {
      if (entry.direction === 'debit') {
        totalDebitToDate += entry.amount;
      } else if (entry.sourceType === 'studio_expense') {
        totalStudioCreditToDate += entry.amount;
      } else {
        totalProjectCreditToDate += entry.amount;
      }
    } else {
      futureEntriesCount += 1;
    }

    // Monthly reconciliation buckets
    if (entry.date && entry.date.startsWith(monthIso)) {
      monthEntries.push(entry);
      if (entry.direction === 'debit') {
        monthDebit += entry.amount;
      } else if (entry.sourceType === 'studio_expense') {
        monthCreditStudio += entry.amount;
        const cat = entry.category as StudioExpenseCategory;
        const curr = studioCatMap.get(cat) || { amount: 0, count: 0 };
        curr.amount += entry.amount;
        curr.count += 1;
        studioCatMap.set(cat, curr);
      } else {
        monthCreditProjects += entry.amount;
      }
    } else if (!entry.date || entry.date < monthStart) {
      if (entry.direction === 'debit') {
        priorDebit += entry.amount;
      } else {
        priorCredit += entry.amount;
      }
    }
  }

  monthEntries.sort((a, b) => {
    const dateCmp = (b.date || '').localeCompare(a.date || '');
    if (dateCmp !== 0) return dateCmp;
    if (a.direction !== b.direction) return a.direction === 'debit' ? -1 : 1;
    return b.amount - a.amount;
  });

  const totalCreditToDate = totalProjectCreditToDate + totalStudioCreditToDate;
  const cashOnHandToday = initialCashBalance + totalDebitToDate - totalCreditToDate;

  const openingBalanceMonth = initialCashBalance + priorDebit - priorCredit;
  const monthCreditTotal = monthCreditProjects + monthCreditStudio;
  const monthNet = monthDebit - monthCreditTotal;
  const closingBalanceMonth = openingBalanceMonth + monthNet;

  const studioExpensesByCategory = STUDIO_EXPENSE_CATEGORIES.map((category) => {
    const stats = studioCatMap.get(category);
    return {
      category,
      amount: stats?.amount || 0,
      count: stats?.count || 0,
    };
  }).filter((item) => item.amount > 0);

  const availableMonths = Array.from(monthSet).sort((a, b) => b.localeCompare(a));

  return {
    monthIso,
    todayIso,
    initialCashBalance,
    totalDebitToDate,
    totalProjectCreditToDate,
    totalStudioCreditToDate,
    totalCreditToDate,
    cashOnHandToday,
    futureEntriesCount,
    openingBalanceMonth,
    monthDebit,
    monthCreditProjects,
    monthCreditStudio,
    monthCreditTotal,
    monthNet,
    closingBalanceMonth,
    monthEntries,
    studioExpensesByCategory,
    availableMonths,
  };
}

export function calculateStudioPulse(data: AppData): StudioPulseSummary {
  const today = getTodayIso();
  const currMonth = getCurrentMonthIso();

  let totalContract = 0;
  let totalPaid = 0;
  let totalReceivables = 0;
  let totalCosts = 0;
  let totalPayableNow = 0;
  let totalCostsPaid = 0;
  let futurePlannedCosts = 0;
  let totalAllocatedSalary = 0;
  let totalPiecework = 0;
  let totalDirectExpenses = 0;
  let totalFot = 0;
  let activeProjectsCount = 0;
  let pausedProjectsCount = 0;
  let totalAreaSqm = 0;

  const projectFinances: Record<string, ProjectFinanceSummary> = {};
  const projectRiskLevel: Record<string, 'ok' | 'warning' | 'critical'> = {};
  const projectAtRisk: Record<string, boolean> = {};
  const projectRiskReasons: Record<string, string[]> = {};
  const studioGroupTotals = new Map<CostRoleGroup, number>();
  const risks: RiskItem[] = [];

  const elevateRisk = (projectId: string, level: 'warning' | 'critical') => {
    const curr = projectRiskLevel[projectId] || 'ok';
    if (curr === 'critical') return;
    if (level === 'critical' || curr === 'ok') {
      projectRiskLevel[projectId] = level;
    }
  };

  const flagProjectRisk = (projectId: string, reason: string) => {
    projectAtRisk[projectId] = true;
    if (!projectRiskReasons[projectId]) {
      projectRiskReasons[projectId] = [];
    }
    if (!projectRiskReasons[projectId].includes(reason)) {
      projectRiskReasons[projectId].push(reason);
    }
  };

  const projects = Array.isArray(data?.projects) ? data.projects : [];
  const team = Array.isArray(data?.team) ? data.team : [];
  const worklogs = Array.isArray(data?.worklogs) ? data.worklogs : [];

  for (const project of projects) {
    if (!project) continue;
    const fin = calculateProjectFinance(data, project);
    projectFinances[project.id] = fin;
    projectRiskLevel[project.id] = 'ok';
    projectAtRisk[project.id] = false;
    projectRiskReasons[project.id] = [];

    totalContract += fin.contractTotal;
    totalPaid += fin.paidTotal;
    totalReceivables += fin.remainingTotal;
    totalCosts += fin.totalCosts;
    totalPayableNow += fin.totalPayableNow;
    totalCostsPaid += fin.totalCostsPaid;
    futurePlannedCosts += fin.futurePlannedCosts;
    totalAllocatedSalary += fin.allocatedSalaryTotal;
    totalPiecework += fin.pieceworkTotal;
    totalDirectExpenses += fin.directExpensesTotal;
    totalFot += fin.fotTotal;
    totalAreaSqm += Number(project.areaSqm) || 0;

    for (const item of fin.costBreakdown) {
      studioGroupTotals.set(item.group, (studioGroupTotals.get(item.group) || 0) + item.amount);
    }

    if (project.status === 'В работе') {
      activeProjectsCount += 1;
    } else if (project.status === 'На паузе' || project.status === 'Заморожен') {
      pausedProjectsCount += 1;
    }

    // Risk 1: Over FOT limit (по умолчанию 45%)
    if (fin.isOverFotLimit) {
      elevateRisk(project.id, 'critical');
      flagProjectRisk(project.id, `Перерасход ФОТ (${fin.fotPercentOfContract.toFixed(0)}%)`);
      risks.push({
        id: `risk_fot_${project.id}`,
        severity: 'critical',
        category: 'fot',
        projectId: project.id,
        title: `Превышен лимит ФОТ: ${project.name}`,
        detail: `ФОТ составляет ${fin.fotPercentOfContract.toFixed(1)}% от КП при лимите ${fin.fotLimitPercent}% (${formatCurrency(fin.fotTotal)}).`,
      });
    }

    // Risk 2: Negative margin or cash deficit
    if (fin.isNegativeMargin) {
      elevateRisk(project.id, 'critical');
      flagProjectRisk(project.id, 'Уход в минус по бюджету');
      risks.push({
        id: `risk_margin_${project.id}`,
        severity: 'critical',
        category: 'margin',
        projectId: project.id,
        title: `Убыточный проект: ${project.name}`,
        detail: `Расходы превышают сумму КП на ${formatCurrency(Math.abs(fin.projectedMarginAmount))}.`,
      });
    } else if (fin.isCashNegative && project.status !== 'Сдан') {
      elevateRisk(project.id, 'warning');
      flagProjectRisk(project.id, 'Кассовый разрыв');
      risks.push({
        id: `risk_cash_${project.id}`,
        severity: 'warning',
        category: 'salary',
        projectId: project.id,
        title: `Кассовый разрыв по проекту: ${project.name}`,
        detail: `Текущие обязательства к оплате (${formatCurrency(fin.totalPayableNow)}) выше оплаченных клиентом этапов (${formatCurrency(fin.paidTotal)}).`,
      });
    }

    // Risk 3: Overdue unpaid payment stages
    const paymentStages = Array.isArray(project.paymentStages) ? project.paymentStages : [];
    const overduePayments = paymentStages.filter(
      (s) => s && !s.isPaid && s.dueDate && s.dueDate < today && project.status !== 'Заморожен'
    );
    if (overduePayments.length > 0) {
      flagProjectRisk(
        project.id,
        overduePayments.length === 1
          ? 'Просрочка оплаты КП'
          : `Просрочка оплаты (${overduePayments.length} эт.)`
      );
    }
    for (const ps of overduePayments) {
      elevateRisk(project.id, 'warning');
      risks.push({
        id: `risk_pay_${ps.id}`,
        severity: 'warning',
        category: 'payment',
        projectId: project.id,
        title: `Просрочка оплаты: ${project.name}`,
        detail: `${ps.title} (${formatCurrency(ps.amount)}) — плановый срок ${formatDate(ps.dueDate)}.`,
      });
    }

    // Risk 4: Overdue or studio-delayed work stages
    const workStages = Array.isArray(project.workStages) ? project.workStages : [];
    const overdueTasks = workStages.filter(
      (ws) =>
        ws &&
        (Number(ws.progress) || 0) < 100 &&
        project.status === 'В работе' &&
        ((ws.planEnd && ws.planEnd < today) || ws.delayReason === 'studio' || ws.delayReason === 'client')
    );
    if (overdueTasks.length > 0) {
      const studioDelays = overdueTasks.filter(
        (t) => t.delayReason === 'studio' || (t.delayReason === 'none' && t.planEnd && t.planEnd < today)
      ).length;
      if (studioDelays > 0) {
        flagProjectRisk(
          project.id,
          studioDelays === 1
            ? 'Просрочка студии'
            : `Просрочка студии (${studioDelays})`
        );
      }
      elevateRisk(project.id, studioDelays > 0 ? 'critical' : 'warning');
      risks.push({
        id: `risk_task_${project.id}`,
        severity: studioDelays > 0 ? 'critical' : 'warning',
        category: 'deadline',
        projectId: project.id,
        title: `Сдвиг сроков (${overdueTasks.length}): ${project.name}`,
        detail: overdueTasks
          .slice(0, 2)
          .map(
            (t) =>
              `${t.title} (${
                t.delayReason === 'studio'
                  ? 'задержка студии'
                  : t.delayReason === 'client'
                  ? 'ждём ОС клиента'
                  : `план до ${formatShortDate(t.planEnd)}`
              })`
          )
          .join('; '),
      });
    }
  }

  // Risk 5: Salaried staff with zero allocation in current month (only when journal worklogs are actively used)
  const salariedMembers = team.filter((m) => m && m.paymentType === 'salary' && m.monthlySalary > 0);
  const monthlySalaryBurn = salariedMembers.reduce((acc, m) => acc + (Number(m.monthlySalary) || 0), 0);
  let unallocatedCurrentMonthSalary = 0;

  const hasSalariedCostLines = projects.some((p) =>
    (Array.isArray(p?.costLines) ? p.costLines : []).some((cl) => cl?.payMode === 'salary')
  );

  if (projects.length > 0 && (worklogs.length > 0 || hasSalariedCostLines)) {
    for (const member of salariedMembers) {
      const loggedThisMonth = worklogs
        .filter((w) => w && w.memberId === member.id && w.month === currMonth)
        .reduce((acc, w) => acc + (member.allocationBasis === 'area' ? Number(w.areaSqm) || 0 : Number(w.hours) || 0), 0);
      const assignedInCostLines = projects.some((p) =>
        (Array.isArray(p?.costLines) ? p.costLines : []).some(
          (cl) => cl?.memberId === member.id && cl?.payMode === 'salary'
        )
      );
      if (loggedThisMonth <= 0 && !assignedInCostLines) {
        unallocatedCurrentMonthSalary += member.monthlySalary;
        risks.push({
          id: `risk_idle_${member.id}_${currMonth}`,
          severity: 'warning',
          category: 'salary',
          title: `Нераспределённый оклад: ${member.roleTitle}`,
          detail: `За ${formatMonthLabel(currMonth)} не внесена выработка — оклад ${formatCurrency(member.monthlySalary)} идёт в прямой убыток студии.`,
        });
      }
    }
  }

  const orderedGroups: CostRoleGroup[] = [
    'Дизайнер',
    'Визуализатор',
    'Чертёжник',
    'Замеры',
    'Комплектатор',
    'Ассистент и ведомость',
    'Руководитель проекта',
    'Печать и логистика',
    'Прочие роли',
  ];

  const studioCostBreakdown: CostBreakdownItem[] = orderedGroups
    .map((group) => {
      const amount = studioGroupTotals.get(group) || 0;
      return {
        group,
        amount,
        percent: totalCosts > 0 ? (amount / totalCosts) * 100 : 0,
      };
    })
    .filter((item) => item.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const riskProjectsCount = Object.values(projectAtRisk).filter(Boolean).length;
  const totalOutflow = totalCosts + unallocatedCurrentMonthSalary;
  const currentCashOutflow = totalPayableNow + unallocatedCurrentMonthSalary;
  const cashBalance = totalPaid - currentCashOutflow;
  const cashLedger = calculateStudioCashAndMonthlyLedger(data);
  const totalMargin = totalContract - totalOutflow;
  const averageMarginPercent = totalContract > 0 ? (totalMargin / totalContract) * 100 : 0;

  return {
    totalContract,
    totalPaid,
    totalReceivables,
    totalCosts,
    totalPayableNow,
    totalCostsPaid,
    futurePlannedCosts,
    totalAllocatedSalary,
    totalPiecework,
    totalDirectExpenses,
    totalFot,
    cashBalance,
    initialCashBalance: cashLedger.initialCashBalance,
    totalStudioExpenses: cashLedger.totalStudioCreditToDate,
    cashOnHandToday: cashLedger.cashOnHandToday,
    totalMargin,
    averageMarginPercent,
    activeProjectsCount,
    pausedProjectsCount,
    riskProjectsCount,
    totalAreaSqm,
    monthlySalaryBurn,
    unallocatedCurrentMonthSalary,
    studioCostBreakdown,
    risks,
    projectFinances,
    projectRiskLevel,
    projectAtRisk,
    projectRiskReasons,
  };
}

/**
 * Calculates a safe, recommended discount inside «Конструктор КП» taking into account:
 * 1) Target FOT threshold (default 45%): reducing contract B to (B - D) raises FOT / (B - D),
 *    so D <= B - forecastFot / (fotLimitPercent / 100).
 * 2) Safe target margin floor (default 35%): after discount, (B - D - totalCosts) / (B - D) >= safeMarginTarget,
 *    so D <= B - forecastTotalCosts / (1 - safeMarginTarget / 100).
 * 3) Strict non-negative protection Math.max(0, ...).
 */
export function calculateProposalDiscountRecommendation(params: {
  baseTotal: number;
  currentFinalTotal: number;
  forecastFotAmount: number;
  forecastOverheadAmount: number;
  fotLimitPercent?: number;
  safeMarginTargetPercent?: number;
}): ProposalDiscountRecommendation {
  const baseTotal = Math.max(0, Math.round(Number(params.baseTotal) || 0));
  const currentFinalTotal = Math.max(0, Math.round(Number(params.currentFinalTotal) || 0));
  const currentDiscountAmount = Math.max(0, baseTotal - currentFinalTotal);
  const forecastFot = Math.max(0, Math.round(Number(params.forecastFotAmount) || 0));
  const forecastOverhead = Math.max(0, Math.round(Number(params.forecastOverheadAmount) || 0));
  const forecastTotalCosts = forecastFot + forecastOverhead;
  const fotLimitPercent = Math.max(5, Math.min(95, Number(params.fotLimitPercent) || 45));
  const safeMarginTargetPercent = Math.max(
    5,
    Math.min(80, Number(params.safeMarginTargetPercent) || 35)
  );

  if (baseTotal <= 0) {
    return {
      baseTotal: 0,
      currentFinalTotal,
      currentDiscountAmount: 0,
      forecastFot,
      forecastOverhead,
      forecastTotalCosts,
      fotLimitPercent,
      safeMarginTargetPercent,
      baseFotPercent: 0,
      baseMarginPercent: 0,
      currentFotPercent: 0,
      currentMarginAmount: currentFinalTotal - forecastTotalCosts,
      currentMarginPercent: 0,
      maxDiscountByFot: 0,
      maxDiscountByMargin: 0,
      maxDiscountWithoutLoss: 0,
      recommendedDiscountAmount: 0,
      recommendedDiscountPercent: 0,
      newContractAfterRecommended: 0,
      fotPercentAfterRecommended: 0,
      marginAmountAfterRecommended: 0,
      marginPercentAfterRecommended: 0,
      limitingFactor: 'no_base',
      isCurrentDiscountOverSafe: false,
      isCurrentOverFotLimit: false,
      isCurrentBelowMarginTarget: false,
      isRisky: true,
      statusMessage: 'Укажите площадь и ставку за кв.м для расчета рекомендуемой скидки.',
    };
  }

  const baseFotPercent = (forecastFot / baseTotal) * 100;
  const baseMarginPercent = ((baseTotal - forecastTotalCosts) / baseTotal) * 100;

  const currentFotPercent = currentFinalTotal > 0 ? (forecastFot / currentFinalTotal) * 100 : 0;
  const currentMarginAmount = currentFinalTotal - forecastTotalCosts;
  const currentMarginPercent =
    currentFinalTotal > 0 ? (currentMarginAmount / currentFinalTotal) * 100 : 0;

  const fotLimitRatio = fotLimitPercent / 100;
  const marginRatio = safeMarginTargetPercent / 100;

  const minContractByFot = forecastFot > 0 ? forecastFot / fotLimitRatio : 0;
  const minContractByMargin =
    forecastTotalCosts > 0 ? forecastTotalCosts / (1 - marginRatio) : 0;

  const minSafeRaw = Math.max(minContractByFot, minContractByMargin, forecastTotalCosts);
  // Round up minimum safe contract to nearest 5,000 ₽ so the clean safe contract ends in 000 or 5000
  const cleanSafeContract = minSafeRaw <= 0 ? 0 : Math.ceil(minSafeRaw / 5000) * 5000;

  const newContractAfterRecommended = Math.max(0, Math.min(baseTotal, cleanSafeContract));
  const recommendedDiscountAmount = Math.max(0, baseTotal - newContractAfterRecommended);
  const recommendedDiscountPercent = baseTotal > 0 ? (recommendedDiscountAmount / baseTotal) * 100 : 0;

  const fotPercentAfterRecommended =
    newContractAfterRecommended > 0 ? (forecastFot / newContractAfterRecommended) * 100 : 0;
  const marginAmountAfterRecommended = newContractAfterRecommended - forecastTotalCosts;
  const marginPercentAfterRecommended =
    newContractAfterRecommended > 0
      ? (marginAmountAfterRecommended / newContractAfterRecommended) * 100
      : 0;

  let limitingFactor: ProposalDiscountRecommendation['limitingFactor'];
  if (recommendedDiscountAmount <= 0) {
    limitingFactor = 'already_over_limit';
  } else if (minContractByFot >= minContractByMargin) {
    limitingFactor = 'fot_limit';
  } else {
    limitingFactor = 'margin_floor';
  }

  const isCurrentDiscountOverSafe = currentDiscountAmount > recommendedDiscountAmount;
  const isCurrentOverFotLimit =
    currentFinalTotal > 0 && currentFotPercent > fotLimitPercent + 0.05;
  const isCurrentBelowMarginTarget =
    currentFinalTotal > 0 && currentMarginPercent < safeMarginTargetPercent - 0.05;

  const isRisky =
    recommendedDiscountAmount <= 0 ||
    isCurrentDiscountOverSafe ||
    isCurrentOverFotLimit ||
    isCurrentBelowMarginTarget ||
    currentMarginAmount < 0;

  let statusMessage: string;
  if (currentMarginAmount < 0) {
    statusMessage = `Введенная сумма договора ниже прогнозных затрат. Проект уходит в убыток.`;
  } else if (isCurrentDiscountOverSafe) {
    statusMessage = `Текущая скидка превышает безопасный лимит. ФОТ вырастет выше целевого порога.`;
  } else if (recommendedDiscountAmount <= 0) {
    statusMessage = `Безопасная скидка 0 рублей. Снижение цены выведет проект за порог ФОТ.`;
  } else if (limitingFactor === 'fot_limit') {
    statusMessage = `Ограничено порогом ФОТ ${fotLimitPercent}%. Итоговая сумма округлена до кратности 5000 рублей.`;
  } else {
    statusMessage = `Ограничено целевой маржой ${safeMarginTargetPercent}%. Итоговая сумма округлена до кратности 5000 рублей.`;
  }

  return {
    baseTotal,
    currentFinalTotal,
    currentDiscountAmount,
    forecastFot,
    forecastOverhead,
    forecastTotalCosts,
    fotLimitPercent,
    safeMarginTargetPercent,
    baseFotPercent,
    baseMarginPercent,
    currentFotPercent,
    currentMarginAmount,
    currentMarginPercent,
    maxDiscountByFot: Math.max(0, Math.floor(baseTotal - minContractByFot)),
    maxDiscountByMargin: Math.max(0, Math.floor(baseTotal - minContractByMargin)),
    maxDiscountWithoutLoss: Math.max(0, Math.floor(baseTotal - forecastTotalCosts)),
    recommendedDiscountAmount,
    recommendedDiscountPercent,
    newContractAfterRecommended,
    fotPercentAfterRecommended,
    marginAmountAfterRecommended,
    marginPercentAfterRecommended,
    limitingFactor,
    isCurrentDiscountOverSafe,
    isCurrentOverFotLimit,
    isCurrentBelowMarginTarget,
    isRisky,
    statusMessage,
  };
}

function normalizeSpecialistKey(raw: string | undefined | null): string {
  return (raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function doesCostLineMatchTeamMember(
  line: ProjectCostLine | null | undefined,
  member: TeamMember
): boolean {
  if (!line || line.payMode === 'overhead' || line.role === 'Бензин и печать альбомов') {
    return false;
  }
  if (line.memberId) {
    return line.memberId === member.id;
  }
  const assigneeNorm = normalizeSpecialistKey(line.assigneeName);
  if (!assigneeNorm) return false;
  const roleNorm = normalizeSpecialistKey(member.roleTitle);
  const codeNorm = normalizeSpecialistKey(member.code);
  if (codeNorm && assigneeNorm === codeNorm) return true;
  if (roleNorm && (assigneeNorm === roleNorm || assigneeNorm.includes(roleNorm))) return true;
  if (roleNorm && assigneeNorm.length >= 3 && roleNorm.includes(assigneeNorm)) return true;
  return false;
}

/**
 * Aggregates workload and payouts per specialist across ALL projects in the studio.
 * Strictly isolates each project's own cost lines / allocations so budgets never mix across projects,
 * while summing a specialist's combined load when they work on 2+ objects (e.g. a visualizer).
 */
export function calculateTeamWorkloadSummary(
  data: AppData,
  forecastMonth: string
): TeamMemberWorkloadSummary[] {
  const projects = Array.isArray(data?.projects) ? data.projects : [];
  const team = Array.isArray(data?.team) ? data.team : [];
  const worklogs = Array.isArray(data?.worklogs) ? data.worklogs : [];

  const matchedCostLineIds = new Set<string>();
  const summaries: TeamMemberWorkloadSummary[] = [];

  // Pre-compute journal salary allocations per project for forecastMonth
  const salaryAllocByProject = new Map<string, SalaryAllocationDetail[]>();
  for (const p of projects) {
    if (!p) continue;
    salaryAllocByProject.set(p.id, calculateProjectSalaryAllocations(data, p.id));
  }

  for (const member of team) {
    if (!member) continue;
    const projectWorkloads: TeamMemberProjectWorkload[] = [];
    let paidForMonth = 0;

    for (const p of projects) {
      if (!p) continue;
      const costLines = Array.isArray(p.costLines) ? p.costLines : [];
      const memberLines = costLines.filter((cl) => {
        if (!cl || matchedCostLineIds.has(cl.id)) return false;
        return doesCostLineMatchTeamMember(cl, member);
      });

      const memberProjectWorklogs = worklogs.filter(
        (w) => w && w.projectId === p.id && w.memberId === member.id
      );
      const memberSalaryAllocs = (salaryAllocByProject.get(p.id) || []).filter(
        (a) => a.memberId === member.id
      );
      const hasSalariedCostLineOnProject = memberLines.some((l) => l.payMode === 'salary');
      const inTeamIds = Array.isArray(p.teamIds) && p.teamIds.includes(member.id);

      if (
        memberLines.length === 0 &&
        memberProjectWorklogs.length === 0 &&
        memberSalaryAllocs.length === 0 &&
        !inTeamIds
      ) {
        continue;
      }

      let projPlanned = 0;
      let projPaid = 0;
      const roleSet = new Set<string>();

      for (const l of memberLines) {
        matchedCostLineIds.add(l.id);
        const effBudget = getCostLineEffectiveBudget(l, projects, p.id);
        const paid = Math.min(effBudget, Math.max(0, Number(l.paidAmount) || 0));
        projPlanned += effBudget;
        projPaid += paid;
        if (l.role) roleSet.add(l.role);
        if (paid > 0 && (l.paidDate || '').startsWith(forecastMonth)) {
          paidForMonth += paid;
        }
      }

      for (const wl of memberProjectWorklogs) {
        const amt = Math.max(0, Number(wl.pieceworkAmount) || 0);
        if (amt > 0) {
          projPlanned += amt;
          projPaid += amt;
          if (wl.month === forecastMonth) {
            paidForMonth += amt;
          }
        }
      }

      if (!hasSalariedCostLineOnProject && memberSalaryAllocs.length > 0) {
        for (const alloc of memberSalaryAllocs) {
          projPlanned += alloc.allocatedAmount;
          projPaid += alloc.allocatedAmount;
          if (alloc.month === forecastMonth) {
            paidForMonth += alloc.allocatedAmount;
          }
        }
      }

      if (roleSet.size === 0 && member.costGroup) {
        roleSet.add(member.costGroup);
      }

      projectWorkloads.push({
        projectId: p.id,
        projectName: p.name || 'Объект',
        areaSqm: Math.max(0, Number(p.areaSqm) || 0),
        roles: Array.from(roleSet),
        plannedBudget: Math.round(projPlanned),
        paidAmount: Math.round(projPaid),
        remainingAmount: Math.max(0, Math.round(projPlanned - projPaid)),
      });
    }

    let totalAssignedBudget = projectWorkloads.reduce((acc, pw) => acc + pw.plannedBudget, 0);
    const paidTotal = projectWorkloads.reduce((acc, pw) => acc + pw.paidAmount, 0);
    const totalWorkloadSqm = projectWorkloads.reduce((acc, pw) => acc + pw.areaSqm, 0);

    if (
      projectWorkloads.length === 0 &&
      member.paymentType === 'salary' &&
      (Number(member.monthlySalary) || 0) > 0
    ) {
      totalAssignedBudget = Math.round(Number(member.monthlySalary) || 0);
    }

    const remainingPayout = Math.max(0, Math.round(totalAssignedBudget - paidTotal));

    summaries.push({
      id: member.id,
      memberId: member.id,
      code: member.code || 'СОТ',
      roleTitle: member.roleTitle || 'Сотрудник',
      costGroup: member.costGroup || 'Прочие роли',
      paymentTypeLabel: member.paymentType === 'salary' ? 'Оклад' : 'Сдельная',
      isDirectoryMember: true,
      assignedProjects: projectWorkloads,
      totalWorkloadSqm,
      totalAssignedBudget,
      paidTotal,
      paidForMonth: Math.round(paidForMonth),
      remainingPayout,
    });
  }

  // Also include external/unlinked specialists assigned by name directly inside project costLines
  const unlinkedMap = new Map<
    string,
    {
      displayName: string;
      roles: Set<string>;
      payModes: Set<string>;
      byProject: Map<string, TeamMemberProjectWorkload>;
      paidForMonth: number;
    }
  >();

  for (const p of projects) {
    if (!p) continue;
    const costLines = Array.isArray(p.costLines) ? p.costLines : [];
    for (const line of costLines) {
      if (
        !line ||
        matchedCostLineIds.has(line.id) ||
        line.payMode === 'overhead' ||
        line.role === 'Бензин и печать альбомов'
      ) {
        continue;
      }
      const key = normalizeSpecialistKey(line.assigneeName);
      if (!key) continue;

      const effBudget = getCostLineEffectiveBudget(line, projects, p.id);
      const paid = Math.min(effBudget, Math.max(0, Number(line.paidAmount) || 0));

      let bucket = unlinkedMap.get(key);
      if (!bucket) {
        bucket = {
          displayName: (line.assigneeName || '').trim(),
          roles: new Set<string>(),
          payModes: new Set<string>(),
          byProject: new Map<string, TeamMemberProjectWorkload>(),
          paidForMonth: 0,
        };
        unlinkedMap.set(key, bucket);
      }

      if (line.role) bucket.roles.add(line.role);
      bucket.payModes.add(line.payMode === 'salary' ? 'Оклад' : 'Сдельная');
      if (paid > 0 && (line.paidDate || '').startsWith(forecastMonth)) {
        bucket.paidForMonth += paid;
      }

      const existingProj = bucket.byProject.get(p.id);
      if (existingProj) {
        existingProj.plannedBudget += Math.round(effBudget);
        existingProj.paidAmount += Math.round(paid);
        existingProj.remainingAmount = Math.max(
          0,
          existingProj.plannedBudget - existingProj.paidAmount
        );
        if (line.role && !existingProj.roles.includes(line.role)) {
          existingProj.roles.push(line.role);
        }
      } else {
        bucket.byProject.set(p.id, {
          projectId: p.id,
          projectName: p.name || 'Объект',
          areaSqm: Math.max(0, Number(p.areaSqm) || 0),
          roles: line.role ? [line.role] : [],
          plannedBudget: Math.round(effBudget),
          paidAmount: Math.round(paid),
          remainingAmount: Math.max(0, Math.round(effBudget - paid)),
        });
      }
    }
  }

  for (const [key, bucket] of unlinkedMap.entries()) {
    const projectWorkloads = Array.from(bucket.byProject.values());
    const totalAssignedBudget = projectWorkloads.reduce((acc, pw) => acc + pw.plannedBudget, 0);
    const paidTotal = projectWorkloads.reduce((acc, pw) => acc + pw.paidAmount, 0);
    const totalWorkloadSqm = projectWorkloads.reduce((acc, pw) => acc + pw.areaSqm, 0);

    summaries.push({
      id: `ext_${key}`,
      code: 'СПЕЦ',
      roleTitle: bucket.displayName,
      costGroup: Array.from(bucket.roles).join(', ') || 'Исполнитель',
      paymentTypeLabel: Array.from(bucket.payModes).join(' / ') || 'Сдельная',
      isDirectoryMember: false,
      assignedProjects: projectWorkloads,
      totalWorkloadSqm,
      totalAssignedBudget,
      paidTotal,
      paidForMonth: Math.round(bucket.paidForMonth),
      remainingPayout: Math.max(0, Math.round(totalAssignedBudget - paidTotal)),
    });
  }

  return summaries;
}

/**
 * Returns cross-project presence per specialist key (memberId or normalized assigneeName)
 * so a project's cost table can badge specialists who also work on other studio projects
 * while keeping each project's budget strictly isolated.
 */
export function getSpecialistCrossProjectStats(
  projects: Project[]
): Map<string, { projectCount: number; projectNames: string[]; totalStudioBudget: number }> {
  const tracker = new Map<
    string,
    { projectIds: Set<string>; projectNames: string[]; totalStudioBudget: number }
  >();

  const safeProjects = Array.isArray(projects) ? projects : [];
  for (const p of safeProjects) {
    if (!p) continue;
    const costLines = Array.isArray(p.costLines) ? p.costLines : [];
    for (const line of costLines) {
      if (!line || line.payMode === 'overhead' || line.role === 'Бензин и печать альбомов') {
        continue;
      }
      const effBudget = getCostLineEffectiveBudget(line, safeProjects, p.id);
      const keys: string[] = [];
      if (line.memberId) keys.push(`id:${line.memberId}`);
      const nameKey = normalizeSpecialistKey(line.assigneeName);
      if (nameKey) keys.push(`name:${nameKey}`);

      for (const k of keys) {
        let entry = tracker.get(k);
        if (!entry) {
          entry = { projectIds: new Set<string>(), projectNames: [], totalStudioBudget: 0 };
          tracker.set(k, entry);
        }
        if (!entry.projectIds.has(p.id)) {
          entry.projectIds.add(p.id);
          entry.projectNames.push(p.name || 'Объект');
        }
        entry.totalStudioBudget += effBudget;
      }
    }
  }

  const result = new Map<
    string,
    { projectCount: number; projectNames: string[]; totalStudioBudget: number }
  >();
  for (const [k, v] of tracker.entries()) {
    result.set(k, {
      projectCount: v.projectIds.size,
      projectNames: v.projectNames,
      totalStudioBudget: Math.round(v.totalStudioBudget),
    });
  }
  return result;
}
