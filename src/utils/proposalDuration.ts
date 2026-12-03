import {
  CommercialProposal,
  CommercialProposalTemplateChoice,
  StageDurationConfig,
  StageDurationUnit,
} from '../types';

export interface ParsedDuration {
  value: number;
  unit: StageDurationUnit;
  calendarDays: number;
  workingDays: number;
}

export interface StageDurationPreset {
  label: string;
  value: number;
  unit: StageDurationUnit;
}

export interface ProjectDurationSummary {
  totalCalendarDays: number;
  totalWorkingDays: number;
  hasWorkingDays: boolean;
  hasCalendarUnits: boolean;
  isMixed: boolean;
  formattedTotal: string;
  formulaSummary: string;
}

export const STAGE_DURATION_UNITS: Array<{ id: StageDurationUnit; label: string; shortLabel: string }> = [
  { id: 'days', label: 'дней', shortLabel: 'дн.' },
  { id: 'weeks', label: 'недель', shortLabel: 'нед.' },
  { id: 'working_days', label: 'р.д.', shortLabel: 'р.д.' },
];

export const STAGE_DURATION_PRESETS: StageDurationPreset[] = [
  { label: '7 дн. (1 нед.)', value: 7, unit: 'days' },
  { label: '10 дней', value: 10, unit: 'days' },
  { label: '10 р.д.', value: 10, unit: 'working_days' },
  { label: '14 дн. (2 нед.)', value: 14, unit: 'days' },
  { label: '15 р.д.', value: 15, unit: 'working_days' },
  { label: '21 день (3 нед.)', value: 21, unit: 'days' },
  { label: '3 недели', value: 3, unit: 'weeks' },
  { label: '30 дней', value: 30, unit: 'days' },
  { label: '4 недели', value: 4, unit: 'weeks' },
];

export const LEGACY_TEMPLATE_DURATION_LABELS = new Set<string>([
  '1 месяц (сроки от 30 до 50 дней)',
  '1 месяц (30 дней)',
]);

export function pluralRu(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(Math.floor(Number.isFinite(n) ? n : 0));
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod100 >= 11 && mod100 <= 14) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

export function sanitizeDurationValue(raw: unknown, fallback = 0): number {
  const num = typeof raw === 'number' ? raw : Number(String(raw ?? '').replace(',', '.'));
  if (!Number.isFinite(num)) return Math.max(0, Math.round(fallback));
  return Math.max(0, Math.min(999, Math.round(num)));
}

export function sanitizeDurationUnit(raw: unknown, fallback: StageDurationUnit = 'days'): StageDurationUnit {
  if (raw === 'days' || raw === 'weeks' || raw === 'working_days') {
    return raw;
  }
  return fallback;
}

export function getDefaultStageDurationConfig(
  templateChoice: CommercialProposalTemplateChoice,
  _stageKey: string
): StageDurationConfig {
  if (templateChoice === 'template_2_stages') {
    return { value: 15, unit: 'working_days' };
  }
  return { value: 10, unit: 'working_days' };
}

export function formatStageDurationText(valueRaw: number, unit: StageDurationUnit): string {
  const value = sanitizeDurationValue(valueRaw, 0);
  if (unit === 'working_days') {
    return `${value} р.д.`;
  }
  if (unit === 'weeks') {
    const weeksWord = pluralRu(value, 'неделя', 'недели', 'недель');
    if (value === 0) return '0 недель';
    const days = value * 7;
    const daysWord = pluralRu(days, 'день', 'дня', 'дней');
    return `${value} ${weeksWord} (${days} ${daysWord})`;
  }
  const daysWord = pluralRu(value, 'день', 'дня', 'дней');
  if (value >= 14 && value % 7 === 0) {
    const weeks = value / 7;
    return `${value} ${daysWord} (${weeks} нед.)`;
  }
  return `${value} ${daysWord}`;
}

export function formatStageDurationCompact(valueRaw: number, unit: StageDurationUnit): string {
  const value = sanitizeDurationValue(valueRaw, 0);
  if (unit === 'working_days') {
    return `${value} р.д.`;
  }
  if (unit === 'weeks') {
    return `${value} ${pluralRu(value, 'неделя', 'недели', 'недель')}`;
  }
  return `${value} ${pluralRu(value, 'день', 'дня', 'дней')}`;
}

/**
 * Parses a human-entered duration string like "21 день (3 нед.)", "3 недели", "15 р.д.",
 * "10-14 дней", "1,5 месяца" into a structured duration without falling into the
 * parenthesis-unit trap (e.g. "21 день (3 нед.)" must yield 21 days, not 21*7 = 147 days).
 */
export function parseStageDurationText(
  rawText: string,
  fallbackConfig?: StageDurationConfig
): ParsedDuration {
  const fallbackVal = fallbackConfig ? sanitizeDurationValue(fallbackConfig.value, 0) : 0;
  const fallbackUnit: StageDurationUnit = fallbackConfig ? sanitizeDurationUnit(fallbackConfig.unit, 'days') : 'days';

  if (typeof rawText !== 'string' || !rawText.trim()) {
    return buildParsedDuration(0, fallbackUnit);
  }

  const normalized = rawText.toLowerCase().replace(/,/g, '.').trim();
  // Prefer text outside parentheses first so "21 день (3 нед.)" parses "21 день"
  const primaryPart = normalized.replace(/\([^)]*\)/g, ' ').trim() || normalized;

  const parseSegment = (segment: string): ParsedDuration | null => {
    // Match optional range like "10-15 дней" or single value like "21 день", "3 нед.", "15 р.д."
    const tokenRegex =
      /(-?\d+(?:\.\d+)?)\s*(?:[-–—]\s*(-?\d+(?:\.\d+)?)\s*)?(р\.?\s*д\.?|раб\w*\s*д\w*|нед\w*|мес\w*|дн\w*|день|д\.)?/i;
    const match = segment.match(tokenRegex);
    if (!match) return null;

    const firstNum = parseFloat(match[1]);
    const secondNum = match[2] !== undefined ? parseFloat(match[2]) : NaN;
    const rawNum = Number.isFinite(secondNum) ? Math.max(firstNum, secondNum) : firstNum;
    const safeNum = Number.isFinite(rawNum) ? Math.max(0, rawNum) : 0;
    const unitToken = (match[3] || '').trim();

    if (/^(р\.?\s*д\.?|раб)/i.test(unitToken)) {
      return buildParsedDuration(Math.round(safeNum), 'working_days');
    }
    if (/^нед/i.test(unitToken)) {
      const calDays = Math.round(safeNum * 7);
      return {
        value: Math.round(safeNum),
        unit: 'weeks',
        calendarDays: calDays,
        workingDays: 0,
      };
    }
    if (/^мес/i.test(unitToken)) {
      const calDays = Math.round(safeNum * 30);
      return {
        value: calDays,
        unit: 'days',
        calendarDays: calDays,
        workingDays: 0,
      };
    }
    if (/^(дн|день|д\.)/i.test(unitToken)) {
      return buildParsedDuration(Math.round(safeNum), 'days');
    }

    // No explicit unit next to number — check rest of segment for unit hints
    if (/р\.?\s*д\.?|раб\w*\s*д/i.test(segment)) {
      return buildParsedDuration(Math.round(safeNum), 'working_days');
    }
    if (/нед/i.test(segment)) {
      const calDays = Math.round(safeNum * 7);
      return {
        value: Math.round(safeNum),
        unit: 'weeks',
        calendarDays: calDays,
        workingDays: 0,
      };
    }
    if (/мес/i.test(segment)) {
      const calDays = Math.round(safeNum * 30);
      return {
        value: calDays,
        unit: 'days',
        calendarDays: calDays,
        workingDays: 0,
      };
    }

    return buildParsedDuration(Math.round(safeNum), 'days');
  };

  const parsed = parseSegment(primaryPart) || parseSegment(normalized);
  if (parsed) return parsed;

  return buildParsedDuration(fallbackVal, fallbackUnit);
}

export function buildParsedDuration(valueRaw: number, unit: StageDurationUnit): ParsedDuration {
  const value = sanitizeDurationValue(valueRaw, 0);
  if (unit === 'working_days') {
    return {
      value,
      unit,
      calendarDays: 0,
      workingDays: value,
    };
  }
  if (unit === 'weeks') {
    return {
      value,
      unit,
      calendarDays: value * 7,
      workingDays: 0,
    };
  }
  return {
    value,
    unit: 'days',
    calendarDays: value,
    workingDays: 0,
  };
}

export function resolveStageDuration(
  proposal: CommercialProposal,
  stageKey: string
): {
  config: StageDurationConfig;
  displayText: string;
  parsed: ParsedDuration;
} {
  const templateChoice: CommercialProposalTemplateChoice =
    proposal.templateChoice === 'template_2_stages' ? 'template_2_stages' : 'template_3_stages';
  const defaultConfig = getDefaultStageDurationConfig(templateChoice, stageKey);
  const structured = proposal.customStageDurations?.[stageKey];
  const rawWorkingDaysText = proposal.customStageWorkingDays?.[stageKey];

  if (structured) {
    const safeVal = sanitizeDurationValue(structured.value, defaultConfig.value);
    const safeUnit = sanitizeDurationUnit(structured.unit, defaultConfig.unit);

    if (typeof structured.customText === 'string' && structured.customText.trim().length > 0) {
      const parsed = parseStageDurationText(structured.customText, { value: safeVal, unit: safeUnit });
      return {
        config: { value: safeVal, unit: safeUnit, customText: structured.customText },
        displayText: structured.customText,
        parsed,
      };
    }

    const displayText = formatStageDurationText(safeVal, safeUnit);
    return {
      config: { value: safeVal, unit: safeUnit },
      displayText,
      parsed: buildParsedDuration(safeVal, safeUnit),
    };
  }

  if (typeof rawWorkingDaysText === 'string') {
    const parsed = parseStageDurationText(rawWorkingDaysText, defaultConfig);
    return {
      config: {
        value: parsed.value,
        unit: parsed.unit,
        customText: rawWorkingDaysText,
      },
      displayText: rawWorkingDaysText.trim() ? rawWorkingDaysText : '0 дней',
      parsed,
    };
  }

  const displayText = formatStageDurationText(defaultConfig.value, defaultConfig.unit);
  return {
    config: defaultConfig,
    displayText,
    parsed: buildParsedDuration(defaultConfig.value, defaultConfig.unit),
  };
}

function formatDecimalRu(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(1).replace('.', ',');
}

export function formatCalendarDaysExplanation(totalDaysRaw: number): string {
  const totalDays = sanitizeDurationValue(totalDaysRaw, 0);
  if (totalDays === 0) return '0 дней';

  const daysWord = pluralRu(totalDays, 'день', 'дня', 'дней');
  const mainPart = `${totalDays} ${daysWord}`;

  if (totalDays < 7) {
    return mainPart;
  }

  const notes: string[] = [];

  if (totalDays % 30 === 0) {
    const months = totalDays / 30;
    notes.push(`${months} ${pluralRu(months, 'месяц', 'месяца', 'месяцев')}`);
  } else {
    if (totalDays % 7 === 0) {
      const weeks = totalDays / 7;
      notes.push(`${weeks} ${pluralRu(weeks, 'неделя', 'недели', 'недель')}`);
    } else if (totalDays < 30) {
      const weeksApprox = Math.round((totalDays / 7) * 2) / 2;
      notes.push(`~${formatDecimalRu(weeksApprox)} нед.`);
    }

    if (totalDays >= 30) {
      const monthsApprox = Math.round((totalDays / 30) * 10) / 10;
      const isExactHalf = totalDays % 15 === 0;
      const prefix = isExactHalf ? '' : '~';
      notes.push(`${prefix}${formatDecimalRu(monthsApprox)} мес.`);
    }
  }

  return notes.length > 0 ? `${mainPart} (${notes.join(', ')})` : mainPart;
}

export function formatWorkingDaysExplanation(totalWdRaw: number): string {
  const totalWd = sanitizeDurationValue(totalWdRaw, 0);
  if (totalWd === 0) return '0 р.д.';

  const mainPart = `${totalWd} р.д.`;
  if (totalWd < 5) {
    return mainPart;
  }

  const notes: string[] = [];
  if (totalWd % 5 === 0) {
    const weeks = totalWd / 5;
    notes.push(`${weeks} ${pluralRu(weeks, 'неделя', 'недели', 'недель')}`);
  } else if (totalWd < 20) {
    const weeksApprox = Math.round((totalWd / 5) * 2) / 2;
    notes.push(`~${formatDecimalRu(weeksApprox)} нед.`);
  }

  const approxCalendarDays = Math.round((totalWd * 7) / 5);
  if (approxCalendarDays >= 28) {
    const monthsApprox = Math.round((approxCalendarDays / 30) * 10) / 10;
    notes.push(`~${formatDecimalRu(monthsApprox)} мес.`);
  }

  return notes.length > 0 ? `${mainPart} (${notes.join(', ')})` : mainPart;
}

export function calculateProjectDurationSummary(
  stageRows: Array<{ label?: string; workingDays: string; isAdvance?: boolean; parsedDuration?: ParsedDuration }>
): ProjectDurationSummary {
  // Measurements (isAdvance) are always part of Stage 1 and are NOT added on top of project stages
  const nonAdvanceStages = stageRows.filter((row) => !row.isAdvance);

  let totalCalendarDays = 0;
  let totalWorkingDays = 0;
  let hasWorkingDays = false;
  let hasCalendarUnits = false;
  const formulaParts: string[] = [];

  nonAdvanceStages.forEach((row, idx) => {
    const parsed = row.parsedDuration || parseStageDurationText(row.workingDays);
    if (parsed.unit === 'working_days') {
      totalWorkingDays += parsed.workingDays;
      hasWorkingDays = true;
      formulaParts.push(`Этап ${idx + 1}: ${parsed.workingDays} р.д.`);
    } else {
      totalCalendarDays += parsed.calendarDays;
      hasCalendarUnits = true;
      formulaParts.push(
        `Этап ${idx + 1}: ${parsed.calendarDays} ${pluralRu(parsed.calendarDays, 'дн.', 'дн.', 'дн.')}`
      );
    }
  });

  const isMixed = hasWorkingDays && hasCalendarUnits;
  let formattedTotal = '0 дней';

  if (isMixed) {
    const approxTotalCal = totalCalendarDays + Math.round((totalWorkingDays * 7) / 5);
    const calPart = `${totalCalendarDays} ${pluralRu(totalCalendarDays, 'день', 'дня', 'дней')}`;
    const approxLabel = formatCalendarDaysExplanation(approxTotalCal);
    formattedTotal = `${totalWorkingDays} р.д. + ${calPart} (~${approxLabel})`;
  } else if (hasWorkingDays) {
    formattedTotal = formatWorkingDaysExplanation(totalWorkingDays);
  } else {
    formattedTotal = formatCalendarDaysExplanation(totalCalendarDays);
  }

  return {
    totalCalendarDays,
    totalWorkingDays,
    hasWorkingDays,
    hasCalendarUnits,
    isMixed,
    formattedTotal,
    formulaSummary: formulaParts.join(' + '),
  };
}

export function isManualProjectDurationActive(proposal: CommercialProposal): boolean {
  if (proposal.isProjectDurationManual === true) {
    return Boolean((proposal.customProjectDuration || '').trim());
  }
  if (proposal.isProjectDurationManual === false) {
    return false;
  }
  // Legacy records before isProjectDurationManual existed:
  // Ignore empty strings and old static template labels so auto-calculation kicks in automatically.
  const raw = (proposal.customProjectDuration || '').trim();
  if (!raw || LEGACY_TEMPLATE_DURATION_LABELS.has(raw)) {
    return false;
  }
  return true;
}

export function resolveProjectDurationText(
  proposal: CommercialProposal,
  autoDurationLabel: string
): string {
  if (isManualProjectDurationActive(proposal)) {
    return (proposal.customProjectDuration || '').trim() || autoDurationLabel;
  }
  return autoDurationLabel;
}
