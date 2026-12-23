import { createDemoData } from '../data/demoData';
import { STUDIO_KP_TEMPLATES } from '../data/proposalTemplates';
import {
  AppData,
  CommercialProposal,
  CommercialProposalStatus,
  CommercialProposalTemplateChoice,
  CostRoleGroup,
  DirectExpense,
  ExpenseCategory,
  PaymentStage,
  Project,
  ProjectCostLine,
  ProjectCostRole,
  ProjectStatus,
  StageDurationConfig,
  StudioExpense,
  StudioExpenseCategory,
  TeamMember,
  WorkSubStage,
  WorklogEntry,
} from '../types';

const STORAGE_KEY = 'limur_studio_os_data_v1';
const SYNC_META_KEY = 'limur_studio_os_sync_meta_v1';
export const LAST_CLOUD_SNAPSHOT_KEY = 'limur_last_cloud_snapshot';

export interface LocalSyncMeta {
  localUpdatedAt: number;
  hasPendingChanges: boolean;
  pendingCount: number;
  lastSyncedAt: number | null;
}

export interface CloudSnapshotBackup {
  savedAt: number;
  data: AppData;
}

const DEFAULT_SYNC_META: LocalSyncMeta = {
  localUpdatedAt: 0,
  hasPendingChanges: false,
  pendingCount: 0,
  lastSyncedAt: null,
};

const VALID_PROJECT_STATUSES: ProjectStatus[] = ['В работе', 'На паузе', 'Заморожен', 'Сдан'];
const VALID_COST_GROUPS: Array<Exclude<CostRoleGroup, 'Печать и логистика'>> = [
  'Дизайнер',
  'Визуализатор',
  'Чертёжник',
  'Замеры',
  'Комплектатор',
  'Ассистент и ведомость',
  'Руководитель проекта',
  'Прочие роли',
];
const VALID_PROJECT_COST_ROLES: ProjectCostRole[] = [
  'Дизайнер',
  'Визуализатор',
  'Чертёжник',
  'Замерщик',
  'Комплектатор',
  'Ассистент и ведомость',
  'Бензин и печать альбомов',
];
const VALID_EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Печать и альбомы',
  'Выкрасы и образцы',
  'Бензин и логистика',
  'Прочие расходы',
];
const VALID_STUDIO_EXPENSE_CATEGORIES: StudioExpenseCategory[] = [
  'Зарплаты (ЗП)',
  'Налоги и пороги',
  'Аренда и офис',
  'Сервисы и ПО',
  'Маркетинг',
  'Прочие расходы студии',
];
const VALID_PROPOSAL_STATUSES: CommercialProposalStatus[] = ['draft', 'sent', 'approved'];

function safeStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function safeNum(val: unknown, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function sanitizeTeamMember(raw: unknown, idx: number): TeamMember | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<TeamMember>;
  const roleTitle = safeStr(r.roleTitle).trim() || 'Сотрудник';
  const code = safeStr(r.code).trim() || roleTitle.slice(0, 3).toUpperCase() || `Т${idx + 1}`;
  const costGroup = VALID_COST_GROUPS.includes(r.costGroup as Exclude<CostRoleGroup, 'Печать и логистика'>)
    ? (r.costGroup as Exclude<CostRoleGroup, 'Печать и логистика'>)
    : 'Дизайнер';
  const paymentType = r.paymentType === 'piecework' ? 'piecework' : 'salary';
  const allocationBasis = r.allocationBasis === 'hours' ? 'hours' : 'area';
  const pieceworkUnit =
    r.pieceworkUnit === 'этап' || r.pieceworkUnit === 'выезд' ? r.pieceworkUnit : 'м²';

  return {
    id: safeStr(r.id).trim() || `tm_safe_${idx}`,
    roleTitle,
    code,
    costGroup,
    paymentType,
    monthlySalary: Math.max(0, safeNum(r.monthlySalary, 0)),
    allocationBasis,
    pieceworkRate: Math.max(0, safeNum(r.pieceworkRate, 0)),
    pieceworkUnit,
  };
}

function sanitizeCostLine(raw: unknown, idx: number): ProjectCostLine | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<ProjectCostLine> & { plannedAmount?: unknown; dueNowAmount?: unknown };
  const role = VALID_PROJECT_COST_ROLES.includes(r.role as ProjectCostRole)
    ? (r.role as ProjectCostRole)
    : 'Дизайнер';
  const payMode =
    r.payMode === 'salary' || r.payMode === 'overhead' ? r.payMode : 'piecework';

  const rawBudget = r.budgetAmount !== undefined ? r.budgetAmount : r.plannedAmount;
  const rawPayable = r.payableNowAmount !== undefined ? r.payableNowAmount : r.dueNowAmount;

  return {
    id: safeStr(r.id).trim() || `cl_safe_${idx}`,
    role,
    assigneeName: safeStr(r.assigneeName),
    memberId: typeof r.memberId === 'string' && r.memberId.trim() ? r.memberId : undefined,
    payMode,
    budgetAmount: Math.max(0, safeNum(rawBudget, 0)),
    paidAmount: Math.max(0, safeNum(r.paidAmount, 0)),
    paidDate: typeof r.paidDate === 'string' ? r.paidDate : undefined,
    payableNowAmount:
      rawPayable !== undefined && rawPayable !== null && Number.isFinite(Number(rawPayable))
        ? Math.max(0, Number(rawPayable))
        : undefined,
    plannedPeriodLabel:
      typeof r.plannedPeriodLabel === 'string' ? r.plannedPeriodLabel : undefined,
    monthlySalary:
      r.monthlySalary !== undefined ? Math.max(0, safeNum(r.monthlySalary, 0)) : undefined,
    salaryUnit:
      r.salaryUnit === 'active_projects' || r.salaryUnit === 'sqm' || r.salaryUnit === 'days'
        ? r.salaryUnit
        : undefined,
    salaryMonth:
      typeof r.salaryMonth === 'string' && /^\d{4}-\d{2}$/.test(r.salaryMonth.trim())
        ? r.salaryMonth.trim()
        : undefined,
    workedUnits: r.workedUnits !== undefined ? Math.max(0, safeNum(r.workedUnits, 0)) : undefined,
    monthlyCapacityUnits:
      r.monthlyCapacityUnits !== undefined
        ? Math.max(1, safeNum(r.monthlyCapacityUnits, 22))
        : undefined,
    note: typeof r.note === 'string' ? r.note : undefined,
  };
}

function sanitizePaymentStage(raw: unknown, idx: number): PaymentStage | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<PaymentStage>;
  return {
    id: safeStr(r.id).trim() || `ps_safe_${idx}`,
    order: safeNum(r.order, idx + 1),
    title: safeStr(r.title) || `Этап ${idx + 1}`,
    amount: Math.max(0, safeNum(r.amount, 0)),
    dueDate: safeStr(r.dueDate),
    isPaid: Boolean(r.isPaid),
    paidDate: safeStr(r.paidDate),
  };
}

function sanitizeWorkStage(raw: unknown, idx: number): WorkSubStage | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<WorkSubStage>;
  const delayReason =
    r.delayReason === 'client' || r.delayReason === 'studio' ? r.delayReason : 'none';
  return {
    id: safeStr(r.id).trim() || `ws_safe_${idx}`,
    paymentStageId: safeStr(r.paymentStageId),
    title: safeStr(r.title) || `Задача ${idx + 1}`,
    assigneeId: safeStr(r.assigneeId),
    planStart: safeStr(r.planStart),
    planEnd: safeStr(r.planEnd),
    actualStart: safeStr(r.actualStart),
    actualEnd: safeStr(r.actualEnd),
    progress: Math.min(100, Math.max(0, safeNum(r.progress, 0))),
    delayReason,
    internalNote: safeStr(r.internalNote),
  };
}

function sanitizeProject(raw: unknown, idx: number, defaultFotLimit: number): Project | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<Project>;
  const status = VALID_PROJECT_STATUSES.includes(r.status as ProjectStatus)
    ? (r.status as ProjectStatus)
    : 'В работе';
  const rawLinks = (r.links && typeof r.links === 'object' ? r.links : {}) as Partial<
    Project['links']
  >;

  return {
    ...r,
    id: safeStr(r.id).trim() || `proj_safe_${idx}`,
    isDemo: Boolean(r.isDemo),
    name: safeStr(r.name) || 'Объект без названия',
    address: safeStr(r.address),
    areaSqm: Math.max(0, safeNum(r.areaSqm, 0)),
    ratePerSqm: r.ratePerSqm !== undefined ? Math.max(0, safeNum(r.ratePerSqm, 0)) : undefined,
    contractAmount:
      r.contractAmount !== undefined ? Math.max(0, safeNum(r.contractAmount, 0)) : undefined,
    paymentScheme: r.paymentScheme,
    separateMeasurementFee:
      r.separateMeasurementFee !== undefined ? Boolean(r.separateMeasurementFee) : undefined,
    measurementFeeAmount:
      r.measurementFeeAmount !== undefined
        ? Math.max(0, safeNum(r.measurementFeeAmount, 0))
        : undefined,
    status,
    clientContact: safeStr(r.clientContact),
    startDate: safeStr(r.startDate),
    fotLimitPercent: Math.max(5, Math.min(100, safeNum(r.fotLimitPercent, defaultFotLimit))),
    plannedCategoryBudgets:
      r.plannedCategoryBudgets && typeof r.plannedCategoryBudgets === 'object'
        ? r.plannedCategoryBudgets
        : undefined,
    links: {
      proposalUrl: safeStr(rawLinks.proposalUrl),
      measurementUrl: safeStr(rawLinks.measurementUrl),
      folderUrl: safeStr(rawLinks.folderUrl),
    },
    teamIds: Array.isArray(r.teamIds)
      ? r.teamIds.filter((id): id is string => typeof id === 'string')
      : [],
    costLines: Array.isArray(r.costLines)
      ? r.costLines
          .map((item, i) => sanitizeCostLine(item, i))
          .filter((item): item is ProjectCostLine => item !== null)
      : [],
    paymentStages: Array.isArray(r.paymentStages)
      ? r.paymentStages
          .map((item, i) => sanitizePaymentStage(item, i))
          .filter((item): item is PaymentStage => item !== null)
      : [],
    workStages: Array.isArray(r.workStages)
      ? r.workStages
          .map((item, i) => sanitizeWorkStage(item, i))
          .filter((item): item is WorkSubStage => item !== null)
      : [],
  };
}

function sanitizeWorklog(raw: unknown, idx: number): WorklogEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<WorklogEntry>;
  return {
    id: safeStr(r.id).trim() || `wl_safe_${idx}`,
    projectId: safeStr(r.projectId),
    memberId: safeStr(r.memberId),
    month: safeStr(r.month),
    date: safeStr(r.date),
    areaSqm: Math.max(0, safeNum(r.areaSqm, 0)),
    hours: Math.max(0, safeNum(r.hours, 0)),
    pieceworkAmount: Math.max(0, safeNum(r.pieceworkAmount, 0)),
    comment: safeStr(r.comment),
  };
}

function sanitizeDirectExpense(raw: unknown, idx: number): DirectExpense | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<DirectExpense>;
  const category = VALID_EXPENSE_CATEGORIES.includes(r.category as ExpenseCategory)
    ? (r.category as ExpenseCategory)
    : 'Прочие расходы';
  return {
    id: safeStr(r.id).trim() || `exp_safe_${idx}`,
    projectId: safeStr(r.projectId),
    date: safeStr(r.date),
    category,
    amount: Math.max(0, safeNum(r.amount, 0)),
    comment: safeStr(r.comment),
  };
}

function sanitizeStudioExpense(raw: unknown, idx: number): StudioExpense | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<StudioExpense>;
  const category = VALID_STUDIO_EXPENSE_CATEGORIES.includes(r.category as StudioExpenseCategory)
    ? (r.category as StudioExpenseCategory)
    : 'Прочие расходы студии';
  return {
    id: safeStr(r.id).trim() || `sexp_safe_${idx}`,
    date: safeStr(r.date),
    category,
    title: safeStr(r.title) || category,
    amount: Math.max(0, safeNum(r.amount, 0)),
    memberId: typeof r.memberId === 'string' && r.memberId.trim() ? r.memberId.trim() : undefined,
    comment: typeof r.comment === 'string' && r.comment.trim() ? r.comment : undefined,
  };
}

function sanitizeProposal(raw: unknown, idx: number): CommercialProposal | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<CommercialProposal>;
  const templateChoice: CommercialProposalTemplateChoice =
    r.templateChoice === 'template_2_stages' ||
    (!r.templateChoice && r.paymentTemplate === '50_50')
      ? 'template_2_stages'
      : 'template_3_stages';
  const def = STUDIO_KP_TEMPLATES[templateChoice];
  const status = VALID_PROPOSAL_STATUSES.includes(r.status as CommercialProposalStatus)
    ? (r.status as CommercialProposalStatus)
    : 'draft';
  const rawOpts = (r.options && typeof r.options === 'object' ? r.options : {}) as Partial<
    CommercialProposal['options']
  >;

  const rawCustomDurations =
    r.customStageDurations && typeof r.customStageDurations === 'object'
      ? r.customStageDurations
      : undefined;
  let sanitizedStageDurations: Record<string, StageDurationConfig> | undefined;
  if (rawCustomDurations) {
    const nextDurations: Record<string, StageDurationConfig> = {};
    for (const [key, cfg] of Object.entries(rawCustomDurations)) {
      if (!cfg || typeof cfg !== 'object') continue;
      const c = cfg as Partial<StageDurationConfig>;
      const unit =
        c.unit === 'days' || c.unit === 'weeks' || c.unit === 'working_days' ? c.unit : 'days';
      const val = Math.max(0, Math.min(999, Math.round(safeNum(c.value, 0))));
      nextDurations[key] = {
        value: val,
        unit,
        ...(typeof c.customText === 'string' && c.customText.trim()
          ? { customText: c.customText }
          : {}),
      };
    }
    if (Object.keys(nextDurations).length > 0) {
      sanitizedStageDurations = nextDurations;
    }
  }

  const rawCustomWorkingDays =
    r.customStageWorkingDays && typeof r.customStageWorkingDays === 'object'
      ? r.customStageWorkingDays
      : undefined;
  let sanitizedWorkingDays: Record<string, string> | undefined;
  if (rawCustomWorkingDays) {
    const nextWd: Record<string, string> = {};
    for (const [key, val] of Object.entries(rawCustomWorkingDays)) {
      if (typeof val === 'string') {
        nextWd[key] = val;
      }
    }
    if (Object.keys(nextWd).length > 0) {
      sanitizedWorkingDays = nextWd;
    }
  }

  return {
    ...r,
    id: safeStr(r.id).trim() || `kp_safe_${idx}`,
    number: safeStr(r.number) || `КП-${new Date().getFullYear()}/${String(idx + 1).padStart(3, '0')}`,
    createdAt: safeStr(r.createdAt) || new Date().toISOString().slice(0, 10),
    status,
    clientName: safeStr(r.clientName),
    clientPhone: safeStr(r.clientPhone),
    objectTitle: safeStr(r.objectTitle),
    city: safeStr(r.city),
    objectType: r.objectType === 'commercial' ? 'commercial' : 'residential',
    areaSqm: Math.max(0, safeNum(r.areaSqm, 0)),
    ratePerSqm: Math.max(0, safeNum(r.ratePerSqm, def.defaultRate)),
    discountAmount: Math.max(0, safeNum(r.discountAmount, 0)),
    finalContractTotal: Math.max(0, safeNum(r.finalContractTotal, 0)),
    hasMeasurementAdvance: Boolean(r.hasMeasurementAdvance),
    measurementAdvanceAmount: Math.max(0, safeNum(r.measurementAdvanceAmount, 10000)),
    measurementMode:
      r.measurementMode === 'deduct_stage1' ||
      r.measurementMode === 'already_paid' ||
      r.measurementMode === 'remove'
        ? r.measurementMode
        : undefined,
    templateChoice,
    customDeliverables: Array.isArray(r.customDeliverables)
      ? r.customDeliverables.map((item) => safeStr(item))
      : [...def.deliverables],
    outsideProjectNotes:
      typeof r.outsideProjectNotes === 'string'
        ? r.outsideProjectNotes
        : def.outsideProjectNotes,
    whatYouGetInHand:
      typeof r.whatYouGetInHand === 'string' ? r.whatYouGetInHand : def.whatYouGetInHand,
    bonusNotes:
      typeof r.bonusNotes === 'string'
        ? r.bonusNotes
        : templateChoice === 'template_2_stages'
        ? def.bonusNotes
        : undefined,
    customStageWorkingDays: sanitizedWorkingDays,
    customStageDurations: sanitizedStageDurations,
    customMeasurementWorkingDays:
      typeof r.customMeasurementWorkingDays === 'string'
        ? r.customMeasurementWorkingDays
        : undefined,
    customProjectDuration:
      typeof r.customProjectDuration === 'string' ? r.customProjectDuration : undefined,
    isProjectDurationManual:
      typeof r.isProjectDurationManual === 'boolean' ? r.isProjectDurationManual : undefined,
    showSignatureBlock: Boolean(r.showSignatureBlock),
    options: {
      supervision: Boolean(rawOpts.supervision),
      sourcing: Boolean(rawOpts.sourcing),
    },
    measurementPlanUrl: safeStr(r.measurementPlanUrl),
    convertedProjectId:
      typeof r.convertedProjectId === 'string' && r.convertedProjectId.trim()
        ? r.convertedProjectId
        : undefined,
  };
}

/**
 * Normalizes and validates raw AppData coming from localStorage, JSON import, or Supabase
 * (`public.studio_state`), ensuring all arrays, nested collections, strings, and numbers
 * have safe defaults so legacy or partial data can never crash the UI.
 */
export function sanitizeAppData(raw: unknown): AppData | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<AppData>;

  if (!Array.isArray(candidate.projects) || !Array.isArray(candidate.team)) {
    return null;
  }

  const rawSettings = (
    candidate.settings && typeof candidate.settings === 'object' ? candidate.settings : {}
  ) as Partial<AppData['settings']>;

  const defaultFotLimitPercent = Math.max(
    5,
    Math.min(100, safeNum(rawSettings.defaultFotLimitPercent, 45))
  );
  const initialCashBalance = safeNum(rawSettings.initialCashBalance, 0);

  return {
    version: typeof candidate.version === 'number' && Number.isFinite(candidate.version)
      ? candidate.version
      : 2,
    settings: {
      defaultFotLimitPercent,
      studioName: safeStr(rawSettings.studioName).trim() || 'LIMUR PROJECT',
      initialCashBalance,
    },
    team: candidate.team
      .map((item, idx) => sanitizeTeamMember(item, idx))
      .filter((item): item is TeamMember => item !== null),
    projects: candidate.projects
      .map((item, idx) => sanitizeProject(item, idx, defaultFotLimitPercent))
      .filter((item): item is Project => item !== null),
    worklogs: Array.isArray(candidate.worklogs)
      ? candidate.worklogs
          .map((item, idx) => sanitizeWorklog(item, idx))
          .filter((item): item is WorklogEntry => item !== null)
      : [],
    expenses: Array.isArray(candidate.expenses)
      ? candidate.expenses
          .map((item, idx) => sanitizeDirectExpense(item, idx))
          .filter((item): item is DirectExpense => item !== null)
      : [],
    studioExpenses: Array.isArray(candidate.studioExpenses)
      ? candidate.studioExpenses
          .map((item, idx) => sanitizeStudioExpense(item, idx))
          .filter((item): item is StudioExpense => item !== null)
      : [],
    commercialProposals: Array.isArray(candidate.commercialProposals)
      ? candidate.commercialProposals
          .map((item, idx) => sanitizeProposal(item, idx))
          .filter((item): item is CommercialProposal => item !== null)
      : [],
  };
}

/**
 * Clears ONLY browser-local cache keys without modifying or deleting cloud data in Supabase.
 */
export function clearLocalAppCache(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(SYNC_META_KEY);
    localStorage.removeItem(LAST_CLOUD_SNAPSHOT_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function loadSyncMeta(): LocalSyncMeta {
  try {
    const raw = localStorage.getItem(SYNC_META_KEY);
    if (!raw) return { ...DEFAULT_SYNC_META };
    const parsed = JSON.parse(raw) as Partial<LocalSyncMeta>;
    const hasPendingChanges = Boolean(parsed?.hasPendingChanges);
    const rawPendingCount =
      typeof parsed?.pendingCount === 'number' && Number.isFinite(parsed.pendingCount)
        ? Math.max(0, Math.floor(parsed.pendingCount))
        : 0;

    return {
      localUpdatedAt:
        typeof parsed?.localUpdatedAt === 'number' && Number.isFinite(parsed.localUpdatedAt)
          ? parsed.localUpdatedAt
          : 0,
      hasPendingChanges,
      pendingCount: hasPendingChanges ? Math.max(1, rawPendingCount) : 0,
      lastSyncedAt:
        typeof parsed?.lastSyncedAt === 'number' && Number.isFinite(parsed.lastSyncedAt)
          ? parsed.lastSyncedAt
          : null,
    };
  } catch {
    return { ...DEFAULT_SYNC_META };
  }
}

export function saveSyncMeta(meta: LocalSyncMeta): void {
  try {
    localStorage.setItem(SYNC_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

/**
 * Saves the last known confirmed cloud snapshot into the safety key `limur_last_cloud_snapshot`
 * before offline local mutations overwrite Supabase.
 */
export function saveLastCloudSnapshot(data: AppData): CloudSnapshotBackup | null {
  try {
    const backup: CloudSnapshotBackup = {
      savedAt: Date.now(),
      data,
    };
    localStorage.setItem(LAST_CLOUD_SNAPSHOT_KEY, JSON.stringify(backup));
    return backup;
  } catch {
    return null;
  }
}

export function loadLastCloudSnapshot(): CloudSnapshotBackup | null {
  try {
    const raw = localStorage.getItem(LAST_CLOUD_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CloudSnapshotBackup>;
    if (!parsed || typeof parsed.savedAt !== 'number') {
      return null;
    }
    const sanitized = sanitizeAppData(parsed.data);
    if (!sanitized) return null;
    return {
      savedAt: parsed.savedAt,
      data: sanitized,
    };
  } catch {
    return null;
  }
}

export function loadAppData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const demo = createDemoData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(demo));
      return demo;
    }
    const parsed = JSON.parse(raw) as Partial<AppData>;
    const sanitized = sanitizeAppData(parsed);
    if (!sanitized) {
      const demo = createDemoData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(demo));
      return demo;
    }

    // Seamlessly upgrade untouched v1 single demo project to the new v2 3-project studio portfolio
    const syncMeta = loadSyncMeta();
    const isUntouchedLegacyDemo =
      !syncMeta.hasPendingChanges &&
      (parsed.version || 1) < 2 &&
      sanitized.projects.length === 1 &&
      sanitized.projects[0]?.id === 'proj_demo_presnya';
    if (isUntouchedLegacyDemo) {
      const demo = createDemoData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(demo));
      return demo;
    }

    return sanitized;
  } catch {
    return createDemoData();
  }
}

export function saveAppData(data: AppData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

/**
 * Immediately persists a local user mutation to localStorage together with
 * exact timestamp (`localUpdatedAt`), dirty flag (`hasPendingChanges: true`),
 * and incremented `pendingCount`.
 * When transitioning from clean -> dirty, preserves `previousCleanData` in `limur_last_cloud_snapshot`.
 */
export function saveLocalMutation(
  data: AppData,
  incrementPending = true,
  previousCleanData?: AppData
): LocalSyncMeta {
  const prev = loadSyncMeta();
  if (!prev.hasPendingChanges && previousCleanData) {
    saveLastCloudSnapshot(previousCleanData);
  }
  const nextMeta: LocalSyncMeta = {
    localUpdatedAt: Date.now(),
    hasPendingChanges: true,
    pendingCount: incrementPending ? prev.pendingCount + 1 : Math.max(1, prev.pendingCount),
    lastSyncedAt: prev.lastSyncedAt,
  };
  saveAppData(data);
  saveSyncMeta(nextMeta);
  return nextMeta;
}

/**
 * Marks local changes as successfully synced to Supabase (`hasPendingChanges = false`, `pendingCount = 0`).
 * Optionally updates `limur_last_cloud_snapshot` with the newly confirmed cloud state.
 */
export function markSyncCompleted(syncedAt = Date.now(), syncedData?: AppData): LocalSyncMeta {
  const prev = loadSyncMeta();
  const nextMeta: LocalSyncMeta = {
    localUpdatedAt: prev.localUpdatedAt || syncedAt,
    hasPendingChanges: false,
    pendingCount: 0,
    lastSyncedAt: syncedAt,
  };
  saveSyncMeta(nextMeta);
  if (syncedData) {
    saveLastCloudSnapshot(syncedData);
  }
  return nextMeta;
}

/**
 * Persists a clean snapshot fetched from Supabase (only called when `hasPendingChanges === false`).
 * Also updates `limur_last_cloud_snapshot`.
 */
export function saveRemoteSnapshot(data: AppData): LocalSyncMeta {
  const now = Date.now();
  const nextMeta: LocalSyncMeta = {
    localUpdatedAt: now,
    hasPendingChanges: false,
    pendingCount: 0,
    lastSyncedAt: now,
  };
  saveAppData(data);
  saveSyncMeta(nextMeta);
  saveLastCloudSnapshot(data);
  return nextMeta;
}

export function exportDataToJson(data: AppData): void {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `limur-project-backup-${stamp}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function parseImportedJson(
  rawText: string
): { ok: true; data: AppData } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawText) as Partial<AppData>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Файл не является корректным JSON-объектом.' };
    }
    if (!Array.isArray(parsed.projects) || !Array.isArray(parsed.team)) {
      return { ok: false, error: 'В файле отсутствуют обязательные разделы projects или team.' };
    }
    const sanitized = sanitizeAppData(parsed);
    if (!sanitized) {
      return { ok: false, error: 'Не удалось проверить структуру данных файла.' };
    }
    return {
      ok: true,
      data: sanitized,
    };
  } catch {
    return { ok: false, error: 'Не удалось прочитать JSON. Проверьте формат файла.' };
  }
}

export interface ClientSnapshot {
  id: string;
  name: string;
  address: string;
  areaSqm: number;
  status: AppData['projects'][number]['status'];
  links: AppData['projects'][number]['links'];
  paymentStages: AppData['projects'][number]['paymentStages'];
  workStages: Array<{
    id: string;
    paymentStageId: string;
    title: string;
    planStart: string;
    planEnd: string;
    actualStart: string;
    actualEnd: string;
    progress: number;
    delayReason: AppData['projects'][number]['workStages'][number]['delayReason'];
  }>;
  proposal?: CommercialProposal;
}

function normalizeLookupTitle(value?: string): string {
  return typeof value === 'string' ? value.trim().toLowerCase().replace(/\s+/g, ' ') : '';
}

export function findProposalForProject(
  projectId: string,
  projectName: string,
  proposals?: CommercialProposal[] | null
): CommercialProposal | null {
  if (!Array.isArray(proposals) || proposals.length === 0) return null;
  if (projectId) {
    const byProjectId = proposals.find((p) => p && p.convertedProjectId === projectId);
    if (byProjectId) return byProjectId;
  }
  const normalizedName = normalizeLookupTitle(projectName);
  if (normalizedName) {
    const byTitle = proposals.find(
      (p) => p && normalizeLookupTitle(p.objectTitle) === normalizedName
    );
    if (byTitle) return byTitle;
  }
  return null;
}

export function loadStoredProposalForProject(
  projectId: string,
  projectName: string
): CommercialProposal | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppData>;
    if (!parsed || !Array.isArray(parsed.commercialProposals)) return null;
    const sanitized = parsed.commercialProposals
      .map((item, i) => sanitizeProposal(item, i))
      .filter((item): item is CommercialProposal => item !== null);
    return findProposalForProject(projectId, projectName, sanitized);
  } catch {
    return null;
  }
}

function encodeBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Utf8(encoded: string): string {
  const pad = encoded.length % 4 === 0 ? '' : '='.repeat(4 - (encoded.length % 4));
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function buildClientShareUrl(
  project: AppData['projects'][number],
  proposal?: CommercialProposal | null
): string {
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('view', 'client');
  url.searchParams.set('project', project.id);

  // Strip all internal notes, team/salary/cost info — strictly client-visible data
  const baseSnapshot: ClientSnapshot = {
    id: project.id,
    name: project.name,
    address: project.address,
    areaSqm: project.areaSqm,
    status: project.status,
    links: project.links || { proposalUrl: '', measurementUrl: '', folderUrl: '' },
    paymentStages: Array.isArray(project.paymentStages) ? project.paymentStages : [],
    workStages: (Array.isArray(project.workStages) ? project.workStages : []).map((ws) => ({
      id: ws.id,
      paymentStageId: ws.paymentStageId,
      title: ws.title,
      planStart: ws.planStart,
      planEnd: ws.planEnd,
      actualStart: ws.actualStart,
      actualEnd: ws.actualEnd,
      progress: ws.progress,
      delayReason: ws.delayReason,
    })),
  };

  try {
    if (proposal) {
      const snapshotWithProposal: ClientSnapshot = {
        ...baseSnapshot,
        proposal,
      };
      const encodedWithProposal = encodeBase64Utf8(JSON.stringify(snapshotWithProposal));
      if (encodedWithProposal.length < 16000) {
        url.hash = `snapshot=${encodedWithProposal}`;
        return url.toString();
      }
    }

    const encodedBase = encodeBase64Utf8(JSON.stringify(baseSnapshot));
    if (encodedBase.length < 6000) {
      url.hash = `snapshot=${encodedBase}`;
    }
  } catch {
    // Fallback to query params only
  }

  return url.toString();
}

export function parseClientUrlParams(): {
  isLockedClient: boolean;
  projectId: string | null;
  snapshot: ClientSnapshot | null;
} {
  try {
    const params = new URLSearchParams(window.location.search);
    const view = params.get('view');
    const projectId = params.get('project');
    let snapshot: ClientSnapshot | null = null;

    if (window.location.hash.startsWith('#snapshot=')) {
      const encoded = window.location.hash.slice('#snapshot='.length);
      const parsed = JSON.parse(decodeBase64Utf8(encoded)) as ClientSnapshot;
      if (parsed && parsed.id && parsed.name) {
        const sanitizedProposal = parsed.proposal ? sanitizeProposal(parsed.proposal, 0) : null;
        snapshot = {
          ...parsed,
          links: parsed.links || { proposalUrl: '', measurementUrl: '', folderUrl: '' },
          paymentStages: Array.isArray(parsed.paymentStages) ? parsed.paymentStages : [],
          workStages: Array.isArray(parsed.workStages) ? parsed.workStages : [],
          proposal: sanitizedProposal || undefined,
        };
      }
    }

    return {
      isLockedClient: view === 'client',
      projectId,
      snapshot,
    };
  } catch {
    return { isLockedClient: false, projectId: null, snapshot: null };
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
