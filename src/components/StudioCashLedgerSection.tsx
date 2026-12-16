import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Receipt,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { createId } from '../data/demoData';
import {
  AppData,
  StudioExpense,
  StudioExpenseCategory,
} from '../types';
import {
  STUDIO_EXPENSE_CATEGORIES,
  calculateStudioCashAndMonthlyLedger,
  formatCurrency,
  formatDate,
  formatMonthLabel,
  getCurrentMonthIso,
  getTodayIso,
  shiftMonthIso,
} from '../utils/calculations';

interface StudioCashLedgerSectionProps {
  data: AppData;
  onUpdateInitialCashBalance: (amount: number) => void;
  onAddStudioExpense: (expense: StudioExpense) => void;
  onUpdateStudioExpense: (expense: StudioExpense) => void;
  onDeleteStudioExpense: (id: string) => void;
  onSelectProject?: (projectId: string) => void;
}

const SHORT_MONTH_NAMES = [
  'Янв',
  'Фев',
  'Мар',
  'Апр',
  'Май',
  'Июн',
  'Июл',
  'Авг',
  'Сен',
  'Окт',
  'Ноя',
  'Дек',
];

function formatShortMonthLabel(monthIso: string): string {
  const parts = (monthIso || '').split('-');
  if (parts.length !== 2) return monthIso;
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return monthIso;
  return `${SHORT_MONTH_NAMES[monthIdx]} ${year.slice(-2)}`;
}

export const StudioCashLedgerSection: React.FC<StudioCashLedgerSectionProps> = ({
  data,
  onUpdateInitialCashBalance,
  onAddStudioExpense,
  onUpdateStudioExpense,
  onDeleteStudioExpense,
  onSelectProject,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthIso());
  const [activePanel, setActivePanel] = useState<'ledger' | 'studio_expenses'>('ledger');
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'debit' | 'credit'>('all');
  const [showAllStudioPeriods, setShowAllStudioPeriods] = useState(false);

  // Initial Cash Balance inline editor
  const initialCashValue =
    typeof data.settings?.initialCashBalance === 'number' &&
    Number.isFinite(data.settings.initialCashBalance)
      ? data.settings.initialCashBalance
      : 0;
  const [editingInitialCash, setEditingInitialCash] = useState(false);
  const [initialCashDraft, setInitialCashDraft] = useState(String(initialCashValue));

  useEffect(() => {
    if (!editingInitialCash) {
      setInitialCashDraft(String(initialCashValue));
    }
  }, [initialCashValue, editingInitialCash]);

  // Studio Expense form state
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [editingExpId, setEditingExpId] = useState<string | null>(null);
  const [expDate, setExpDate] = useState(getTodayIso());
  const [expCategory, setExpCategory] = useState<StudioExpenseCategory>('Зарплаты (ЗП)');
  const [expMemberId, setExpMemberId] = useState('');
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expComment, setExpComment] = useState('');

  const teamMemberMap = useMemo(
    () => new Map((Array.isArray(data.team) ? data.team : []).map((m) => [m.id, m])),
    [data.team]
  );

  const ledger = useMemo(
    () => calculateStudioCashAndMonthlyLedger(data, selectedMonth),
    [data, selectedMonth]
  );

  const visibleLedgerEntries = useMemo(() => {
    if (ledgerFilter === 'all') return ledger.monthEntries;
    return ledger.monthEntries.filter((e) => e.direction === ledgerFilter);
  }, [ledger.monthEntries, ledgerFilter]);

  const studioExpensesList = useMemo(() => {
    const all = Array.isArray(data.studioExpenses) ? data.studioExpenses : [];
    return all
      .filter((e) => showAllStudioPeriods || (e.date || '').startsWith(selectedMonth))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [data.studioExpenses, selectedMonth, showAllStudioPeriods]);

  const studioExpensesShownTotal = useMemo(
    () => studioExpensesList.reduce((acc, item) => acc + (Number(item.amount) || 0), 0),
    [studioExpensesList]
  );

  const saveInitialCash = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = Number(initialCashDraft.replace(/\s+/g, '').replace(',', '.'));
    const nextAmount = Number.isFinite(cleaned) ? Math.round(cleaned) : 0;
    onUpdateInitialCashBalance(nextAmount);
    setEditingInitialCash(false);
  };

  const openNewStudioExpense = () => {
    setEditingExpId(null);
    const today = getTodayIso();
    setExpDate(today.startsWith(selectedMonth) ? today : `${selectedMonth}-01`);
    setExpCategory('Зарплаты (ЗП)');
    setExpMemberId('');
    setExpTitle('');
    setExpAmount('');
    setExpComment('');
    setActivePanel('studio_expenses');
    setShowExpenseForm(true);
  };

  const startEditStudioExpense = (item: StudioExpense) => {
    setEditingExpId(item.id);
    setExpDate(item.date || getTodayIso());
    setExpCategory(item.category);
    setExpMemberId(item.memberId || '');
    setExpTitle(item.title);
    setExpAmount(String(item.amount || ''));
    setExpComment(item.comment || '');
    setActivePanel('studio_expenses');
    setShowExpenseForm(true);
  };

  const handleExpMemberChange = (nextMemberId: string) => {
    const prevMember = expMemberId ? teamMemberMap.get(expMemberId) : undefined;
    setExpMemberId(nextMemberId);
    const nextMember = nextMemberId ? teamMemberMap.get(nextMemberId) : undefined;
    if (!nextMember) return;
    if (!expTitle.trim() || (prevMember && expTitle.trim() === `ЗП: ${prevMember.roleTitle}`)) {
      setExpTitle(`ЗП: ${nextMember.roleTitle}`);
    }
    if (!expAmount.trim() && nextMember.paymentType === 'salary' && nextMember.monthlySalary > 0) {
      setExpAmount(String(nextMember.monthlySalary));
    }
  };

  const submitStudioExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Math.max(0, Math.round(Number(expAmount) || 0));
    if (amountNum <= 0) return;

    const record: StudioExpense = {
      id: editingExpId || createId('sexp'),
      date: expDate || getTodayIso(),
      category: expCategory,
      title: expTitle.trim() || expCategory,
      amount: amountNum,
      memberId:
        expCategory === 'Зарплаты (ЗП)' && expMemberId ? expMemberId : undefined,
      comment: expComment.trim() || undefined,
    };

    if (editingExpId) {
      onUpdateStudioExpense(record);
    } else {
      onAddStudioExpense(record);
    }
    setShowExpenseForm(false);
    setEditingExpId(null);
  };

  const isCurrentMonthSelected = selectedMonth === getCurrentMonthIso();
  const shortMonth = formatShortMonthLabel(selectedMonth);

  return (
    <section
      aria-label="Касса студии и дебет-кредит за месяц"
      className="min-w-0 overflow-hidden border border-[#0A0A0A] bg-white"
    >
      {/* Header Bar */}
      <div className="flex flex-col justify-between gap-3 border-b border-[#0A0A0A] px-4 py-4 sm:gap-4 sm:px-5 lg:flex-row lg:items-center">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] text-[#525252]">
            <Wallet className="h-3.5 w-3.5 shrink-0 text-[#0A0A0A]" />
            <span className="break-words">
              Кассовый учёт на {formatDate(ledger.todayIso)} · Дебет и кредит
            </span>
          </div>
          <h2 className="mt-0.5 text-base font-bold tracking-tight text-[#0A0A0A]">
            Касса на сегодня и Дебет / Кредит за месяц
          </h2>
        </div>

        {/* Month Navigation Controls */}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="flex w-full items-center justify-between border border-[#0A0A0A] bg-[#F4F4F4] sm:w-auto">
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthIso(m, -1))}
              className="flex h-10 w-10 shrink-0 items-center justify-center border-r border-[#D4D4D4] text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white sm:h-9 sm:w-8"
              aria-label="Предыдущий месяц"
              title="Предыдущий месяц"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 flex-1 items-center justify-center px-2">
              <Calendar className="mr-1.5 h-3.5 w-3.5 shrink-0 text-[#525252]" />
              <input
                type="month"
                aria-label="Выбрать месяц сверки"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) setSelectedMonth(e.target.value);
                }}
                className="h-10 min-w-0 bg-transparent font-mono text-xs font-semibold text-[#0A0A0A] focus:outline-none sm:h-9"
              />
            </div>
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthIso(m, 1))}
              className="flex h-10 w-10 shrink-0 items-center justify-center border-l border-[#D4D4D4] text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white sm:h-9 sm:w-8"
              aria-label="Следующий месяц"
              title="Следующий месяц"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isCurrentMonthSelected && (
              <button
                type="button"
                onClick={() => setSelectedMonth(getCurrentMonthIso())}
                className="min-h-[40px] flex-1 border border-[#0A0A0A] bg-white px-3 text-xs font-medium text-[#0A0A0A] hover:bg-[#F4F4F4] sm:min-h-[36px] sm:flex-none sm:whitespace-nowrap"
              >
                Текущий месяц
              </button>
            )}

            <button
              type="button"
              onClick={openNewStudioExpense}
              className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 bg-[#0A0A0A] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#262626] sm:min-h-[36px] sm:flex-none sm:whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span>Добавить расход студии</span>
            </button>
          </div>
        </div>
      </div>

      {/* Top Cash-on-Hand & Initial Balance Strip */}
      <div className="grid grid-cols-1 gap-px border-b border-[#0A0A0A] bg-[#D4D4D4] lg:grid-cols-12">
        {/* Editable Initial Cash Balance */}
        <div className="min-w-0 bg-[#F4F4F4] p-4 sm:p-5 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#525252]">
              Начальный остаток в кассе
            </span>
            {!editingInitialCash && (
              <button
                type="button"
                onClick={() => {
                  setInitialCashDraft(String(initialCashValue));
                  setEditingInitialCash(true);
                }}
                className="inline-flex min-h-[30px] items-center gap-1 border border-[#0A0A0A] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white"
              >
                <Pencil className="h-2.5 w-2.5" />
                Задать
              </button>
            )}
          </div>

          {editingInitialCash ? (
            <form onSubmit={saveInitialCash} className="mt-2.5 flex items-center gap-1.5">
              <input
                type="number"
                step="any"
                value={initialCashDraft}
                onChange={(e) => setInitialCashDraft(e.target.value)}
                autoFocus
                placeholder="0"
                className="h-10 w-full min-w-0 border border-[#0A0A0A] bg-white px-2.5 font-mono text-sm font-bold tabular-nums text-[#0A0A0A] focus:outline-none sm:h-9"
              />
              <button
                type="submit"
                className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#0A0A0A] text-white hover:bg-[#262626] sm:h-9 sm:w-9"
                aria-label="Сохранить начальный остаток"
              >
                <Check className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingInitialCash(false);
                  setInitialCashDraft(String(initialCashValue));
                }}
                className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#0A0A0A] bg-white text-[#0A0A0A] hover:bg-[#E5E5E5] sm:h-9 sm:w-9"
                aria-label="Отменить"
              >
                <X className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#0A0A0A]">
              {formatCurrency(ledger.initialCashBalance)}
            </div>
          )}

          <p className="mt-1.5 text-[11px] leading-snug text-[#525252]">
            Стартовая сумма на счетах и в кассе до учёта операций в системе. Сохраняется в облаке.
          </p>
        </div>

        {/* Cumulative Formula Breakdown up to Today */}
        <div className="min-w-0 bg-white p-4 sm:p-5 lg:col-span-4">
          <div className="text-[11px] font-semibold text-[#525252]">
            Движение средств на {formatDate(ledger.todayIso)} (нарастающим итогом)
          </div>
          <div className="mt-2.5 space-y-1.5 text-xs">
            <div className="flex items-start justify-between gap-2">
              <span className="text-[#525252]">+ Поступления от клиентов (дебет)</span>
              <span className="shrink-0 font-mono font-semibold tabular-nums text-[#15803D]">
                +{formatCurrency(ledger.totalDebitToDate)}
              </span>
            </div>
            <div className="flex items-start justify-between gap-2">
              <span className="text-[#525252]">− Выплаты и чеки по объектам</span>
              <span className="shrink-0 font-mono font-semibold tabular-nums text-[#0A0A0A]">
                −{formatCurrency(ledger.totalProjectCreditToDate)}
              </span>
            </div>
            <div className="flex items-start justify-between gap-2">
              <span className="text-[#525252]">− Прочие расходы студии (ЗП, налоги и др.)</span>
              <span className="shrink-0 font-mono font-semibold tabular-nums text-[#DC2626]">
                −{formatCurrency(ledger.totalStudioCreditToDate)}
              </span>
            </div>
          </div>
          {ledger.futureEntriesCount > 0 && (
            <div className="mt-2 text-[10px] text-[#737373]">
              Не включено операций с будущей датой: {ledger.futureEntriesCount}
            </div>
          )}
        </div>

        {/* Focal Dark Block: Actual Cash on Hand Today */}
        <div className="flex min-w-0 flex-col justify-between bg-[#0A0A0A] p-4 text-white sm:p-5 lg:col-span-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold tracking-wide text-[#A3A3A3]">
                Итоговый остаток в кассе на сегодня
              </span>
              <span
                className={`h-2.5 w-2.5 shrink-0 ${
                  ledger.cashOnHandToday < 0 ? 'bg-[#DC2626]' : 'bg-[#15803D]'
                }`}
              />
            </div>
            <div
              className={`mt-2 font-mono text-2xl font-bold tabular-nums sm:text-3xl ${
                ledger.cashOnHandToday < 0 ? 'text-[#F87171]' : 'text-[#4ADE80]'
              }`}
            >
              {ledger.cashOnHandToday >= 0 ? '' : '−'}
              {formatCurrency(Math.abs(ledger.cashOnHandToday))}
            </div>
          </div>
          <div className="mt-3 break-words border-t border-[#262626] pt-2.5 font-mono text-[11px] tabular-nums text-[#A3A3A3]">
            Нач. {formatCurrency(ledger.initialCashBalance)} +{' '}
            {formatCurrency(ledger.totalDebitToDate)} − {formatCurrency(ledger.totalCreditToDate)}
          </div>
        </div>
      </div>

      {/* Monthly Debit / Credit Reconciliation Strip */}
      <div className="border-b border-[#0A0A0A] bg-white">
        <div className="flex flex-col gap-1 border-b border-[#D4D4D4] bg-[#F4F4F4] px-4 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5">
          <div className="text-xs font-bold text-[#0A0A0A]">
            Сводка Дебет / Кредит за {formatMonthLabel(selectedMonth)}
          </div>
          <div className="break-words font-mono text-[11px] tabular-nums text-[#525252]">
            Нач. ({formatCurrency(ledger.openingBalanceMonth)}) + Дебет − Кредит = Конец (
            {formatCurrency(ledger.closingBalanceMonth)})
          </div>
        </div>

        <div className="grid grid-cols-2 gap-px bg-[#D4D4D4] xl:grid-cols-5">
          {/* 1. Opening Balance of Month */}
          <div className="min-w-0 bg-white p-3.5 sm:p-4">
            <div className="text-[11px] text-[#525252]">Начало месяца</div>
            <div className="mt-1 truncate font-mono text-base font-bold tabular-nums text-[#0A0A0A] sm:text-lg">
              {formatCurrency(ledger.openingBalanceMonth)}
            </div>
            <div className="mt-0.5 text-[10px] text-[#737373]">
              На 01.{selectedMonth.slice(5, 7)}.{selectedMonth.slice(0, 4)}
            </div>
          </div>

          {/* 2. Month Debit (Incoming) */}
          <div className="min-w-0 bg-white p-3.5 sm:p-4">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-[#15803D]">
              <ArrowDownLeft className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Дебет (+)</span>
            </div>
            <div className="mt-1 truncate font-mono text-base font-bold tabular-nums text-[#15803D] sm:text-lg">
              +{formatCurrency(ledger.monthDebit)}
            </div>
            <div className="mt-0.5 truncate text-[10px] text-[#525252]">Оплаты клиентов</div>
          </div>

          {/* 3. Month Credit: Projects */}
          <div className="min-w-0 bg-white p-3.5 sm:p-4">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-[#0A0A0A]">
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Кредит · Проекты</span>
            </div>
            <div className="mt-1 truncate font-mono text-base font-bold tabular-nums text-[#0A0A0A] sm:text-lg">
              −{formatCurrency(ledger.monthCreditProjects)}
            </div>
            <div className="mt-0.5 truncate text-[10px] text-[#525252]">Команда и чеки</div>
          </div>

          {/* 4. Month Credit: Studio Expenses */}
          <div className="min-w-0 bg-white p-3.5 sm:p-4">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-[#DC2626]">
              <Receipt className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Кредит · Студия</span>
            </div>
            <div className="mt-1 truncate font-mono text-base font-bold tabular-nums text-[#DC2626] sm:text-lg">
              −{formatCurrency(ledger.monthCreditStudio)}
            </div>
            <div className="mt-0.5 truncate text-[10px] text-[#525252]">ЗП, налоги, офис</div>
          </div>

          {/* 5. Month Net & Closing Cash Balance */}
          <div className="col-span-2 min-w-0 bg-[#F4F4F4] p-3.5 sm:p-4 xl:col-span-1">
            <div className="text-[11px] font-semibold text-[#0A0A0A]">
              Итог месяца (Δ) / Конец мес.
            </div>
            <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2 xl:block">
              <div
                className={`font-mono text-base font-bold tabular-nums sm:text-lg ${
                  ledger.monthNet < 0 ? 'text-[#DC2626]' : 'text-[#15803D]'
                }`}
              >
                {ledger.monthNet >= 0 ? '+' : '−'}
                {formatCurrency(Math.abs(ledger.monthNet))}
              </div>
              <div className="font-mono text-[11px] font-semibold tabular-nums text-[#0A0A0A] xl:mt-1">
                Касса: {formatCurrency(ledger.closingBalanceMonth)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Tabs Bar: Monthly Operations Ledger vs Studio Other Expenses (Mobile-Safe, Zero Overflow) */}
      <div className="flex flex-col gap-2.5 border-b border-[#D4D4D4] bg-white px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid w-full grid-cols-2 gap-1 border border-[#0A0A0A] bg-[#F4F4F4] p-1 lg:inline-flex lg:w-auto">
          <button
            type="button"
            onClick={() => setActivePanel('ledger')}
            className={`min-w-0 min-h-[38px] px-2 py-1.5 text-center text-[11px] font-semibold leading-tight transition-colors sm:px-3 sm:text-xs ${
              activePanel === 'ledger'
                ? 'bg-[#0A0A0A] text-white'
                : 'text-[#525252] hover:text-[#0A0A0A]'
            }`}
          >
            <span className="sm:hidden">
              Реестр · {shortMonth} ({ledger.monthEntries.length})
            </span>
            <span className="hidden sm:inline">
              Реестр за {formatMonthLabel(selectedMonth)} ({ledger.monthEntries.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActivePanel('studio_expenses')}
            className={`min-w-0 min-h-[38px] px-2 py-1.5 text-center text-[11px] font-semibold leading-tight transition-colors sm:px-3 sm:text-xs ${
              activePanel === 'studio_expenses'
                ? 'bg-[#0A0A0A] text-white'
                : 'text-[#525252] hover:text-[#0A0A0A]'
            }`}
          >
            <span className="sm:hidden">
              Расходы студии ({(data.studioExpenses || []).length})
            </span>
            <span className="hidden sm:inline">
              Прочие расходы студии ({(data.studioExpenses || []).length})
            </span>
          </button>
        </div>

        {activePanel === 'ledger' ? (
          <div className="grid w-full grid-cols-3 gap-1.5 lg:flex lg:w-auto lg:items-center">
            {(
              [
                ['all', 'Все'],
                ['debit', 'Дебет (+)'],
                ['credit', 'Кредит (−)'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setLedgerFilter(val)}
                className={`min-h-[38px] border px-2 text-[11px] font-semibold transition-colors sm:min-h-[34px] sm:px-3 ${
                  ledgerFilter === val
                    ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                    : 'border-[#D4D4D4] bg-white text-[#525252] hover:border-[#0A0A0A] hover:text-[#0A0A0A]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        ) : (
          <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-xs text-[#525252]">
            <input
              type="checkbox"
              checked={showAllStudioPeriods}
              onChange={(e) => setShowAllStudioPeriods(e.target.checked)}
              className="h-4 w-4 accent-[#0A0A0A]"
            />
            <span>Показать за все месяцы</span>
          </label>
        )}
      </div>

      {/* Add / Edit Studio Expense Form */}
      {showExpenseForm && (
        <form
          onSubmit={submitStudioExpense}
          className="border-b border-[#0A0A0A] bg-[#F4F4F4] p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#D4D4D4] pb-3">
            <div className="text-xs font-bold text-[#0A0A0A]">
              {editingExpId
                ? 'Редактировать расход студии'
                : 'Новый прочий расход студии (ЗП, налоги / пороги, офис и др.)'}
            </div>
            <button
              type="button"
              onClick={() => {
                setShowExpenseForm(false);
                setEditingExpId(null);
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center text-[#525252] hover:text-[#0A0A0A]"
              aria-label="Закрыть форму расхода студии"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                Дата списания *
              </label>
              <input
                type="date"
                required
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="h-10 w-full border border-[#0A0A0A] bg-white px-2.5 font-mono text-xs text-[#0A0A0A] focus:outline-none sm:h-9"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                Категория *
              </label>
              <select
                value={expCategory}
                onChange={(e) => {
                  const nextCat = e.target.value as StudioExpenseCategory;
                  setExpCategory(nextCat);
                  if (nextCat !== 'Зарплаты (ЗП)') {
                    setExpMemberId('');
                  }
                }}
                className="h-10 w-full border border-[#0A0A0A] bg-white px-2.5 text-xs font-medium text-[#0A0A0A] focus:outline-none sm:h-9"
              >
                {STUDIO_EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {expCategory === 'Зарплаты (ЗП)' && (data.team || []).length > 0 && (
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                  Сотрудник из справочника (опц.)
                </label>
                <select
                  value={expMemberId}
                  onChange={(e) => handleExpMemberChange(e.target.value)}
                  className="h-10 w-full border border-[#D4D4D4] bg-white px-2.5 text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none sm:h-9"
                >
                  <option value="">Не выбран</option>
                  {(data.team || []).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} · {m.roleTitle}
                      {m.paymentType === 'salary' && m.monthlySalary > 0
                        ? ` (${formatCurrency(m.monthlySalary)}/мес)`
                        : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                Назначение / статья *
              </label>
              <input
                type="text"
                required
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="Напр.: Оклад ассистента, Налог УСН / порог"
                className="h-10 w-full border border-[#0A0A0A] bg-white px-3 text-xs text-[#0A0A0A] focus:outline-none sm:h-9"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                Сумма, ₽ *
              </label>
              <input
                type="number"
                required
                min="1"
                step="any"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="0"
                className="h-10 w-full border border-[#0A0A0A] bg-white px-3 font-mono text-xs font-semibold tabular-nums text-[#0A0A0A] focus:outline-none sm:h-9"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#525252]">
                Комментарий (опц.)
              </label>
              <input
                type="text"
                value={expComment}
                onChange={(e) => setExpComment(e.target.value)}
                placeholder="Детали платежа, карта / расчётный счёт"
                className="h-10 w-full border border-[#D4D4D4] bg-white px-3 text-xs text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none sm:h-9"
              />
            </div>
          </div>

          <div className="mt-4 flex items-center justify-end gap-2 border-t border-[#D4D4D4] pt-3">
            <button
              type="button"
              onClick={() => {
                setShowExpenseForm(false);
                setEditingExpId(null);
              }}
              className="min-h-[40px] border border-[#0A0A0A] bg-white px-4 text-xs font-medium text-[#0A0A0A] hover:bg-white/60 sm:min-h-[36px]"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="flex min-h-[40px] items-center gap-1.5 bg-[#0A0A0A] px-5 text-xs font-semibold text-white hover:bg-[#262626] sm:min-h-[36px]"
            >
              <Check className="h-3.5 w-3.5" />
              {editingExpId ? 'Сохранить расход' : 'Записать в кассу'}
            </button>
          </div>
        </form>
      )}

      {/* Panel 1: Monthly Debit / Credit Operations */}
      {activePanel === 'ledger' ? (
        <div>
          {/* Mobile Cards List (< md) — Zero Horizontal Scroll */}
          <div className="block md:hidden">
            {visibleLedgerEntries.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#525252]">
                За {formatMonthLabel(selectedMonth)} операций по выбранному фильтру нет.
              </div>
            ) : (
              <div className="divide-y divide-[#D4D4D4]">
                {visibleLedgerEntries.map((entry) => (
                  <div key={entry.id} className="space-y-1.5 px-4 py-3">
                    {/* Row 1: Date + Category + Amount */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] tabular-nums text-[#525252]">
                          {formatDate(entry.date)}
                          {entry.isDateEstimated ? ' (ориент.)' : ''}
                        </span>
                        <span
                          className={`inline-block border px-1.5 py-0.5 text-[10px] font-semibold leading-tight ${
                            entry.direction === 'debit'
                              ? 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]'
                              : entry.sourceType === 'studio_expense'
                              ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]'
                              : 'border-[#D4D4D4] bg-[#F4F4F4] text-[#0A0A0A]'
                          }`}
                        >
                          {entry.category}
                        </span>
                      </div>

                      <span
                        className={`shrink-0 font-mono text-xs font-bold tabular-nums whitespace-nowrap ${
                          entry.direction === 'debit'
                            ? 'text-[#15803D]'
                            : entry.sourceType === 'studio_expense'
                            ? 'text-[#DC2626]'
                            : 'text-[#0A0A0A]'
                        }`}
                      >
                        {entry.direction === 'debit'
                          ? `+${formatCurrency(entry.amount)}`
                          : `−${formatCurrency(entry.amount)}`}
                      </span>
                    </div>

                    {/* Row 2: Full Readable Operation / Project Title & Subtitle */}
                    <div className="min-w-0">
                      {entry.projectId && onSelectProject ? (
                        <button
                          type="button"
                          onClick={() => onSelectProject(entry.projectId!)}
                          className="text-left text-xs font-semibold leading-snug text-[#0A0A0A] underline-offset-4 hover:underline break-words"
                        >
                          {entry.title}
                        </button>
                      ) : (
                        <div className="text-xs font-semibold leading-snug text-[#0A0A0A] break-words">
                          {entry.title}
                        </div>
                      )}
                      {entry.subtitle && (
                        <div className="mt-0.5 text-[11px] leading-snug text-[#525252] break-words">
                          {entry.subtitle}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Mobile Totals Footer */}
            <div className="border-t-2 border-[#0A0A0A] bg-[#F4F4F4] px-4 py-3 text-xs">
              <div className="flex items-center justify-between gap-2 font-bold text-[#0A0A0A]">
                <span>Итог · {shortMonth}</span>
                <span
                  className={`font-mono tabular-nums ${
                    ledger.monthNet < 0 ? 'text-[#DC2626]' : 'text-[#15803D]'
                  }`}
                >
                  {ledger.monthNet >= 0 ? '+' : '−'}
                  {formatCurrency(Math.abs(ledger.monthNet))}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 border-t border-[#D4D4D4] pt-2 text-[11px]">
                <div>
                  <span className="text-[#525252]">Дебет (+): </span>
                  <span className="font-mono font-bold tabular-nums text-[#15803D]">
                    +{formatCurrency(ledger.monthDebit)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[#525252]">Кредит (−): </span>
                  <span className="font-mono font-bold tabular-nums text-[#0A0A0A]">
                    −{formatCurrency(ledger.monthCreditTotal)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[700px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#0A0A0A] bg-[#F4F4F4] text-[11px] font-semibold text-[#0A0A0A]">
                  <th className="px-5 py-3">Дата</th>
                  <th className="px-4 py-3">Категория</th>
                  <th className="px-4 py-3">Операция / объект</th>
                  <th className="px-4 py-3 text-right">Дебет (+)</th>
                  <th className="px-5 py-3 text-right">Кредит (−)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D4D4D4] text-xs">
                {visibleLedgerEntries.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-[#525252]">
                      За {formatMonthLabel(selectedMonth)} операций по выбранному фильтру нет.
                    </td>
                  </tr>
                ) : (
                  visibleLedgerEntries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-[#F4F4F4]">
                      <td className="px-5 py-3 font-mono tabular-nums text-[#525252] whitespace-nowrap">
                        {formatDate(entry.date)}
                        {entry.isDateEstimated && (
                          <span
                            className="ml-1.5 text-[10px] text-[#737373]"
                            title="Дата взята из плана/старта объекта — можно уточнить в карточке объекта"
                          >
                            (ориент.)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-block border px-2 py-0.5 text-[10px] font-semibold ${
                            entry.direction === 'debit'
                              ? 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]'
                              : entry.sourceType === 'studio_expense'
                              ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]'
                              : 'border-[#D4D4D4] bg-[#F4F4F4] text-[#0A0A0A]'
                          }`}
                        >
                          {entry.category}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {entry.projectId && onSelectProject ? (
                            <button
                              type="button"
                              onClick={() => onSelectProject(entry.projectId!)}
                              className="text-left font-semibold text-[#0A0A0A] underline-offset-4 hover:underline"
                            >
                              {entry.title}
                            </button>
                          ) : (
                            <span className="font-semibold text-[#0A0A0A]">{entry.title}</span>
                          )}
                        </div>
                        {entry.subtitle && (
                          <div className="mt-0.5 text-[11px] text-[#525252]">{entry.subtitle}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#15803D] whitespace-nowrap">
                        {entry.direction === 'debit' ? `+${formatCurrency(entry.amount)}` : '—'}
                      </td>
                      <td
                        className={`px-5 py-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                          entry.direction === 'credit'
                            ? entry.sourceType === 'studio_expense'
                              ? 'text-[#DC2626]'
                              : 'text-[#0A0A0A]'
                            : 'text-[#A3A3A3]'
                        }`}
                      >
                        {entry.direction === 'credit' ? `−${formatCurrency(entry.amount)}` : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[#0A0A0A] bg-[#F4F4F4] text-xs font-bold text-[#0A0A0A]">
                  <td colSpan={3} className="px-5 py-3">
                    Итого за {formatMonthLabel(selectedMonth)} · Разница:{' '}
                    <span
                      className={`font-mono tabular-nums ${
                        ledger.monthNet < 0 ? 'text-[#DC2626]' : 'text-[#15803D]'
                      }`}
                    >
                      {ledger.monthNet >= 0 ? '+' : '−'}
                      {formatCurrency(Math.abs(ledger.monthNet))}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#15803D] whitespace-nowrap">
                    +{formatCurrency(ledger.monthDebit)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-[#0A0A0A] whitespace-nowrap">
                    −{formatCurrency(ledger.monthCreditTotal)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : (
        /* Panel 2: Studio Other Expenses CRUD */
        <div>
          {ledger.studioExpensesByCategory.length > 0 && !showAllStudioPeriods && (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[#D4D4D4] bg-[#FAFAFA] px-4 py-2.5 text-[11px] sm:gap-2 sm:px-5">
              <span className="font-semibold text-[#525252]">
                За {formatMonthLabel(selectedMonth)}:
              </span>
              {ledger.studioExpensesByCategory.map((item) => (
                <span
                  key={item.category}
                  className="border border-[#D4D4D4] bg-white px-2 py-0.5 font-mono tabular-nums text-[#0A0A0A]"
                >
                  {item.category}: <strong>{formatCurrency(item.amount)}</strong>
                </span>
              ))}
            </div>
          )}

          {/* Mobile Cards List (< md) — Zero Horizontal Scroll */}
          <div className="block md:hidden">
            {studioExpensesList.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#525252]">
                {showAllStudioPeriods
                  ? 'Прочих расходов студии пока нет. Добавьте ЗП, налоги/пороги, аренду или сервисы.'
                  : `За ${formatMonthLabel(selectedMonth)} прочих расходов студии нет.`}
              </div>
            ) : (
              <div className="divide-y divide-[#D4D4D4]">
                {studioExpensesList.map((item) => {
                  const linkedMember = item.memberId ? teamMemberMap.get(item.memberId) : undefined;
                  return (
                  <div key={item.id} className="space-y-2 px-4 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] tabular-nums text-[#525252]">
                          {formatDate(item.date)}
                        </span>
                        <span className="border border-[#0A0A0A] bg-[#F4F4F4] px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-[#0A0A0A]">
                          {item.category}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-[#DC2626] whitespace-nowrap">
                        −{formatCurrency(item.amount)}
                      </span>
                    </div>

                    <div className="flex items-end justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold leading-snug text-[#0A0A0A] break-words">
                          {item.title}
                        </div>
                        {linkedMember && (
                          <div className="mt-0.5 text-[11px] leading-snug text-[#525252] break-words">
                            Сотрудник: {linkedMember.code} · {linkedMember.roleTitle}
                          </div>
                        )}
                        {item.comment && (
                          <div className="mt-0.5 text-[11px] leading-snug text-[#525252] break-words">
                            {item.comment}
                          </div>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEditStudioExpense(item)}
                          className="flex h-9 w-9 items-center justify-center border border-[#D4D4D4] bg-white text-[#0A0A0A] hover:border-[#0A0A0A]"
                          aria-label="Редактировать расход студии"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteStudioExpense(item.id)}
                          className="flex h-9 w-9 items-center justify-center border border-[#D4D4D4] bg-white text-[#525252] hover:border-[#DC2626] hover:text-[#DC2626]"
                          aria-label="Удалить расход студии"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}

            {studioExpensesList.length > 0 && (
              <div className="flex items-center justify-between gap-2 border-t-2 border-[#0A0A0A] bg-[#F4F4F4] px-4 py-3 text-xs font-bold text-[#0A0A0A]">
                <span>Итого расходы ({studioExpensesList.length})</span>
                <span className="font-mono tabular-nums text-[#DC2626]">
                  −{formatCurrency(studioExpensesShownTotal)}
                </span>
              </div>
            )}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#0A0A0A] bg-[#F4F4F4] text-[11px] font-semibold text-[#0A0A0A]">
                  <th className="px-5 py-3">Дата</th>
                  <th className="px-4 py-3">Категория</th>
                  <th className="px-4 py-3">Статья / описание</th>
                  <th className="px-4 py-3 text-right">Сумма</th>
                  <th className="px-5 py-3 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D4D4D4] text-xs">
                {studioExpensesList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-[#525252]">
                      {showAllStudioPeriods
                        ? 'Прочих расходов студии пока нет. Добавьте ЗП, налоги/пороги, аренду или сервисы.'
                        : `За ${formatMonthLabel(selectedMonth)} прочих расходов студии нет.`}
                    </td>
                  </tr>
                ) : (
                  studioExpensesList.map((item) => {
                    const linkedMember = item.memberId ? teamMemberMap.get(item.memberId) : undefined;
                    return (
                    <tr key={item.id} className="hover:bg-[#F4F4F4]">
                      <td className="px-5 py-3 font-mono tabular-nums text-[#525252] whitespace-nowrap">
                        {formatDate(item.date)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="border border-[#0A0A0A] bg-[#F4F4F4] px-2 py-0.5 text-[10px] font-semibold text-[#0A0A0A]">
                          {item.category}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#0A0A0A]">{item.title}</div>
                        {linkedMember && (
                          <div className="mt-0.5 text-[11px] text-[#525252]">
                            Сотрудник: {linkedMember.code} · {linkedMember.roleTitle}
                          </div>
                        )}
                        {item.comment && (
                          <div className="mt-0.5 text-[11px] text-[#525252]">{item.comment}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#DC2626] whitespace-nowrap">
                        −{formatCurrency(item.amount)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => startEditStudioExpense(item)}
                            className="flex h-7 w-7 items-center justify-center border border-[#D4D4D4] bg-white text-[#0A0A0A] hover:border-[#0A0A0A]"
                            aria-label="Редактировать расход студии"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteStudioExpense(item.id)}
                            className="flex h-7 w-7 items-center justify-center border border-[#D4D4D4] bg-white text-[#525252] hover:border-[#DC2626] hover:text-[#DC2626]"
                            aria-label="Удалить расход студии"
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
              {studioExpensesList.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-[#0A0A0A] bg-[#F4F4F4] text-xs font-bold text-[#0A0A0A]">
                    <td colSpan={3} className="px-5 py-3">
                      Итого прочие расходы студии ({studioExpensesList.length})
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#DC2626] whitespace-nowrap">
                      −{formatCurrency(studioExpensesShownTotal)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}
    </section>
  );
};
