export type UserRole = 'director' | 'assistant' | 'client';

export type ProjectStatus = 'В работе' | 'На паузе' | 'Заморожен' | 'Сдан';

export type PaymentType = 'salary' | 'piecework';

export type AllocationBasis = 'area' | 'hours';

export type DelayReason = 'none' | 'client' | 'studio';

export type CommercialProposalStatus = 'draft' | 'sent' | 'approved';

export type CommercialProposalObjectType = 'residential' | 'commercial';

export type CommercialProposalTemplateChoice = 'template_3_stages' | 'template_2_stages';

export type CommercialProposalPaymentTemplate = '30_50_20' | '50_50' | string;

export type CommercialProposalPackageType = 'base' | 'standard' | 'premium' | string;

export type PaymentSchemeTemplate = '3-stage-30-50-20' | '2-stage-50-50' | 'custom';

export type MeasurementAdvanceMode = 'deduct_stage1' | 'already_paid' | 'remove';

export type StageDurationUnit = 'days' | 'weeks' | 'working_days';

export interface StageDurationConfig {
  value: number;
  unit: StageDurationUnit;
  customText?: string;
}

export interface CommercialProposal {
  id: string;
  number: string; // Автонумерация, например КП-2026/001
  createdAt: string; // YYYY-MM-DD
  status: CommercialProposalStatus;
  clientName: string;
  clientPhone: string;
  objectTitle: string;
  city: string;
  objectType: CommercialProposalObjectType;
  areaSqm: number;
  ratePerSqm: number;
  discountAmount: number;
  finalContractTotal: number;
  hasMeasurementAdvance: boolean;
  measurementAdvanceAmount: number;
  measurementMode?: MeasurementAdvanceMode;
  templateChoice: CommercialProposalTemplateChoice;
  customDeliverables: string[];
  outsideProjectNotes: string;
  whatYouGetInHand: string;
  bonusNotes?: string;
  customStageAmounts?: Record<string, number>;
  customStageLabels?: Record<string, string>;
  customStageWorkingDays?: Record<string, string>;
  customStageDurations?: Record<string, StageDurationConfig>;
  customMeasurementWorkingDays?: string;
  customProjectDuration?: string;
  isProjectDurationManual?: boolean;
  options: {
    supervision: boolean;
    sourcing: boolean;
  };
  measurementPlanUrl: string;
  showSignatureBlock?: boolean;
  convertedProjectId?: string;
  // Backward compatibility optional fields
  paymentTemplate?: CommercialProposalPaymentTemplate;
  packageType?: CommercialProposalPackageType;
  revisionRounds?: number;
  validDays?: number;
  albumFormat?: string;
}

export type ExpenseCategory =
  | 'Печать и альбомы'
  | 'Выкрасы и образцы'
  | 'Бензин и логистика'
  | 'Прочие расходы';

export type StudioExpenseCategory =
  | 'Зарплаты (ЗП)'
  | 'Налоги и пороги'
  | 'Аренда и офис'
  | 'Сервисы и ПО'
  | 'Маркетинг'
  | 'Прочие расходы студии';

export type CostRoleGroup =
  | 'Дизайнер'
  | 'Визуализатор'
  | 'Чертёжник'
  | 'Замеры'
  | 'Комплектатор'
  | 'Ассистент и ведомость'
  | 'Руководитель проекта'
  | 'Печать и логистика'
  | 'Прочие роли';

export type ProjectCostRole =
  | 'Дизайнер'
  | 'Визуализатор'
  | 'Чертёжник'
  | 'Замерщик'
  | 'Комплектатор'
  | 'Ассистент и ведомость'
  | 'Бензин и печать альбомов';

export type CostLinePayMode = 'piecework' | 'salary' | 'overhead';
export type SalaryAllocationUnit = 'active_projects' | 'sqm' | 'days';

export interface ProjectCostLine {
  id: string;
  role: ProjectCostRole;
  assigneeName: string; // Supports совмещение ролей: same person can appear on multiple lines
  memberId?: string; // Optional link to studio team directory
  payMode: CostLinePayMode; // 'piecework' | 'salary' | 'overhead'
  budgetAmount: number; // Used for piecework & overhead; auto-derived for salary
  paidAmount: number; // Already paid ₽
  paidDate?: string; // YYYY-MM-DD — дата фактической выплаты по строке
  payableNowAmount?: number; // К оплате на текущем этапе / текущей дате (undefined = авто по % оплаты КП)
  plannedPeriodLabel?: string; // Срок/период плана работы (напр. «1,5 мес.», «Этап 2»)
  // Salaried staff allocation fields (when payMode === 'salary')
  monthlySalary?: number;
  salaryUnit?: SalaryAllocationUnit; // 'active_projects' (по активным объектам за месяц), 'sqm' (м²) or 'days' (дни)
  salaryMonth?: string; // YYYY-MM — месяц расчёта оклада по активным объектам
  workedUnits?: number; // Worked м² or days on this project
  monthlyCapacityUnits?: number; // Total monthly norm (e.g. 22 days or 150 м²) or active projects count snapshot
  note?: string;
}

export interface TeamMember {
  id: string;
  roleTitle: string;
  code: string;
  costGroup: Exclude<CostRoleGroup, 'Печать и логистика'>;
  paymentType: PaymentType;
  monthlySalary: number;
  allocationBasis: AllocationBasis;
  pieceworkRate: number;
  pieceworkUnit: 'м²' | 'этап' | 'выезд';
}

export interface PaymentStage {
  id: string;
  order: number;
  title: string;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  isPaid: boolean;
  paidDate: string; // YYYY-MM-DD or ''
}

export interface WorkSubStage {
  id: string;
  paymentStageId: string;
  title: string;
  assigneeId: string; // TeamMember.id or ''
  planStart: string; // YYYY-MM-DD
  planEnd: string; // YYYY-MM-DD
  actualStart: string; // YYYY-MM-DD or ''
  actualEnd: string; // YYYY-MM-DD or ''
  progress: number; // 0..100
  delayReason: DelayReason;
  internalNote: string; // Never shown in Client View
}

export interface ProjectLinks {
  proposalUrl: string; // Коммерческое предложение
  measurementUrl: string; // Обмерный план
  folderUrl: string; // Папка с материалами и рендерами
}

export interface Project {
  id: string;
  isDemo?: boolean;
  name: string;
  address: string;
  areaSqm: number;
  ratePerSqm?: number; // Тариф, ₽/м²
  contractAmount?: number; // Итоговая сумма по договору (с учётом округления/скидки)
  paymentScheme?: PaymentSchemeTemplate;
  separateMeasurementFee?: boolean;
  measurementFeeAmount?: number;
  status: ProjectStatus;
  clientContact: string;
  startDate: string; // YYYY-MM-DD
  fotLimitPercent: number; // Default 45
  plannedCategoryBudgets?: Partial<Record<CostRoleGroup, number>>;
  links: ProjectLinks;
  teamIds: string[];
  costLines?: ProjectCostLine[]; // Детальные строки команды, совмещения ролей и накладных расходов
  paymentStages: PaymentStage[];
  workStages: WorkSubStage[];
}

export interface WorklogEntry {
  id: string;
  projectId: string;
  memberId: string;
  month: string; // YYYY-MM
  date: string; // YYYY-MM-DD
  areaSqm: number;
  hours: number;
  pieceworkAmount: number;
  comment: string;
}

export interface DirectExpense {
  id: string;
  projectId: string;
  date: string; // YYYY-MM-DD
  category: ExpenseCategory;
  amount: number;
  comment: string;
}

export interface StudioExpense {
  id: string;
  date: string; // YYYY-MM-DD
  category: StudioExpenseCategory;
  title: string;
  amount: number;
  memberId?: string; // Опциональная привязка к сотруднику из справочника (для категории «Зарплаты (ЗП)»)
  comment?: string;
}

export interface StudioSettings {
  defaultFotLimitPercent: number;
  studioName: string;
  initialCashBalance?: number;
}

export interface AppData {
  version: number;
  settings: StudioSettings;
  team: TeamMember[];
  projects: Project[];
  worklogs: WorklogEntry[];
  expenses: DirectExpense[];
  studioExpenses: StudioExpense[];
  commercialProposals: CommercialProposal[];
}

export type CashLedgerSourceType =
  | 'client_payment'
  | 'project_cost_line'
  | 'direct_expense'
  | 'worklog_piecework'
  | 'studio_expense';

export interface CashLedgerEntry {
  id: string;
  date: string; // YYYY-MM-DD or '' if undated
  isDateEstimated?: boolean;
  direction: 'debit' | 'credit';
  sourceType: CashLedgerSourceType;
  category: string;
  title: string;
  subtitle?: string;
  projectId?: string;
  amount: number;
}

export interface MonthlyCashReconciliation {
  monthIso: string; // YYYY-MM
  todayIso: string; // YYYY-MM-DD
  initialCashBalance: number;
  totalDebitToDate: number;
  totalProjectCreditToDate: number;
  totalStudioCreditToDate: number;
  totalCreditToDate: number;
  cashOnHandToday: number;
  futureEntriesCount: number;
  openingBalanceMonth: number;
  monthDebit: number;
  monthCreditProjects: number;
  monthCreditStudio: number;
  monthCreditTotal: number;
  monthNet: number;
  closingBalanceMonth: number;
  monthEntries: CashLedgerEntry[];
  studioExpensesByCategory: Array<{
    category: StudioExpenseCategory;
    amount: number;
    count: number;
  }>;
  availableMonths: string[];
}

export interface SalaryAllocationDetail {
  month: string;
  memberId: string;
  memberRole: string;
  memberCode: string;
  costGroup: CostRoleGroup;
  monthlySalary: number;
  basis: AllocationBasis;
  projectVolume: number;
  totalMonthVolume: number;
  sharePercent: number;
  allocatedAmount: number;
}

export interface CostBreakdownItem {
  group: CostRoleGroup;
  amount: number;
  percent: number;
}

export interface ProjectFinanceSummary {
  contractTotal: number;
  paidTotal: number;
  remainingTotal: number;
  paidPercent: number;
  allocatedSalaryTotal: number;
  pieceworkTotal: number;
  fotTotal: number; // allocatedSalaryTotal + pieceworkTotal
  directExpensesTotal: number;
  totalCosts: number;
  totalPayableNow: number; // Текущие обязательства к оплате на текущем этапе (с учётом уже выплаченного)
  totalPayableNowRemaining: number; // Осталось выплатить по текущим обязательствам сейчас
  futurePlannedCosts: number; // Плановый бюджет будущих периодов/этапов (не к оплате сейчас)
  totalCostsPaid: number;
  totalCostsRemaining: number;
  netBalanceFromPaid: number; // paidTotal - totalPayableNow
  projectedMarginAmount: number; // contractTotal - totalCosts
  projectedMarginPercent: number; // (contractTotal - totalCosts) / contractTotal * 100
  fotPercentOfContract: number; // fotTotal / contractTotal * 100
  fotLimitPercent: number;
  isOverFotLimit: boolean;
  isNegativeMargin: boolean;
  isCashNegative: boolean;
  salaryAllocations: SalaryAllocationDetail[];
  costBreakdown: CostBreakdownItem[];
}

export interface RiskItem {
  id: string;
  severity: 'critical' | 'warning';
  category: 'salary' | 'fot' | 'deadline' | 'payment' | 'margin';
  projectId?: string;
  title: string;
  detail: string;
}

export type DiscountLimitingFactor =
  | 'no_base'
  | 'already_over_limit'
  | 'fot_limit'
  | 'margin_floor';

export interface ProposalDiscountRecommendation {
  baseTotal: number;
  currentFinalTotal: number;
  currentDiscountAmount: number;
  forecastFot: number;
  forecastOverhead: number;
  forecastTotalCosts: number;
  fotLimitPercent: number;
  safeMarginTargetPercent: number;
  baseFotPercent: number;
  baseMarginPercent: number;
  currentFotPercent: number;
  currentMarginAmount: number;
  currentMarginPercent: number;
  maxDiscountByFot: number;
  maxDiscountByMargin: number;
  maxDiscountWithoutLoss: number;
  recommendedDiscountAmount: number;
  recommendedDiscountPercent: number;
  newContractAfterRecommended: number;
  fotPercentAfterRecommended: number;
  marginAmountAfterRecommended: number;
  marginPercentAfterRecommended: number;
  limitingFactor: DiscountLimitingFactor;
  isCurrentDiscountOverSafe: boolean;
  isCurrentOverFotLimit: boolean;
  isCurrentBelowMarginTarget: boolean;
  isRisky: boolean;
  statusMessage: string;
}

export interface TeamMemberProjectWorkload {
  projectId: string;
  projectName: string;
  areaSqm: number;
  roles: string[];
  plannedBudget: number;
  paidAmount: number;
  remainingAmount: number;
}

export interface TeamMemberWorkloadSummary {
  id: string;
  memberId?: string;
  code: string;
  roleTitle: string;
  costGroup: string;
  paymentTypeLabel: string;
  isDirectoryMember: boolean;
  assignedProjects: TeamMemberProjectWorkload[];
  totalWorkloadSqm: number;
  totalAssignedBudget: number;
  paidTotal: number;
  paidForMonth: number;
  remainingPayout: number;
}
