import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Info } from 'lucide-react';

interface FotThresholdExplainerProps {
  fotLimitPercent: number;
  compact?: boolean;
  className?: string;
}

export const FotThresholdExplainer: React.FC<FotThresholdExplainerProps> = ({
  fotLimitPercent,
  compact = false,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const safeLimit = Number.isFinite(fotLimitPercent) && fotLimitPercent > 0 ? fotLimitPercent : 45;

  return (
    <div className={`border border-[#D4D4D4] bg-[#F8F9FA] ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`flex w-full items-center justify-between gap-2 text-left transition-colors hover:bg-[#F0F0F0] ${
          compact ? 'px-3 py-2.5' : 'px-4 py-3'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2 text-xs font-semibold text-[#0A0A0A]">
          <Info className="h-3.5 w-3.5 shrink-0 text-[#0A0A0A]" />
          <span className="truncate">
            Как работает порог ФОТ {safeLimit}% и учёт специалиста на 2+ проектах
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#525252]">
          <span className="hidden sm:inline">{open ? 'Скрыть' : 'Пояснение'}</span>
          {open ? (
            <ChevronUp className="h-3.5 w-3.5 text-[#0A0A0A]" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-[#0A0A0A]" />
          )}
        </span>
      </button>

      {open && (
        <div
          className={`space-y-3 border-t border-[#D4D4D4] bg-white text-xs leading-relaxed text-[#525252] ${
            compact ? 'p-3' : 'p-4'
          }`}
        >
          <div>
            <div className="font-bold text-[#0A0A0A]">
              1. Откуда берётся ориентир ФОТ {safeLimit}%
            </div>
            <p className="mt-1">
              Порог <strong className="text-[#0A0A0A]">{safeLimit}% от суммы договора КП</strong>{' '}
              контролирует долю затрат на команду (дизайнер, визуализатор, чертёжник, замеры,
              комплектатор). Оставшиеся{' '}
              <strong className="text-[#0A0A0A]">{Math.max(0, 100 - safeLimit)}%</strong> бюджета
              объекта нужны студии на печать и логистику (5–10%), налоги, сервисы и офис (10–15%) и
              чистую прибыль студии (от 30–35%). Если ФОТ превышает {safeLimit}%, проект теряет
              запас прочности и рискует уйти в кассовый разрыв.
            </p>
          </div>

          <div>
            <div className="font-bold text-[#0A0A0A]">
              2. Как порог проверяется в проекте и при расчёте скидки
            </div>
            <p className="mt-1">
              По объекту считается{' '}
              <span className="font-mono text-[11px] text-[#0A0A0A]">
                ФОТ % = (Затраты команды объекта / Сумма КП) × 100%
              </span>
              . При скидке сумма договора уменьшается, а выплаты команде обычно остаются прежними —
              поэтому процент ФОТ от новой суммы растёт. Рекомендуемая скидка заранее проверяет оба
              условия: чтобы после скидки ФОТ не превысил{' '}
              <strong className="text-[#0A0A0A]">{safeLimit}%</strong>, а маржинальность осталась
              не ниже целевого уровня.
            </p>
          </div>

          <div>
            <div className="font-bold text-[#0A0A0A]">
              3. Если один специалист (например, визуализатор) работает на 2+ проектах
            </div>
            <p className="mt-1">
              Внутри <strong className="text-[#0A0A0A]">каждого проекта</strong> учитывается только
              его сумма именно по этому объекту (сдельная ставка по объекту или пропорциональная
              часть оклада за отработанные дни / м²) — чужие бюджеты не смешиваются. А в сводке{' '}
              <strong className="text-[#0A0A0A]">«Сотрудники и объёмы»</strong> нагрузка,
              начисления и остаток к выплате этого специалиста суммируются сразу по всем его
              объектам с разбивкой по каждому проекту.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
