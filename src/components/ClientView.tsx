import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileDown,
  FileText,
  FolderOpen,
  Loader2,
  Ruler,
  X,
} from 'lucide-react';
import { CommercialProposal, CommercialProposalStatus, Project } from '../types';
import {
  ClientSnapshot,
  findProposalForProject,
  loadStoredProposalForProject,
} from '../utils/storage';
import { SyncStatus } from '../utils/supabaseSync';
import { SyncIndicator } from './Header';
import { LimurLogo } from './LimurLogo';
import { calculateProposalSchedule } from './ProposalBuilderView';
import { exportProposalPdf } from '../utils/exportProposalPdf';
import { STUDIO_KP_TEMPLATES } from '../data/proposalTemplates';
import {
  formatCurrency,
  formatDate,
  formatTaskPlanActualDates,
} from '../utils/calculations';

interface ClientViewProps {
  project: Project | ClientSnapshot | null;
  proposals?: CommercialProposal[];
  allProjects?: Project[];
  isLockedClient: boolean;
  syncStatus?: SyncStatus;
  onSelectPreviewProject?: (projectId: string) => void;
  onExportPdf?: (project: Project | ClientSnapshot, format?: 'a4' | 'mobile') => Promise<void>;
}

const KP_STATUS_LABELS: Record<CommercialProposalStatus, string> = {
  draft: 'Черновик',
  sent: 'Отправлено',
  approved: 'Согласовано',
};

const KP_STATUS_CLASSES: Record<CommercialProposalStatus, string> = {
  draft: 'border-[#D4D4D4] bg-[#F8F9FA] text-[#525252]',
  sent: 'border-[#F59E0B] bg-[#FFFBEB] text-[#B45309]',
  approved: 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]',
};

function normalizeUrl(url: string): string {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `https://${url}`;
}

export const ClientView: React.FC<ClientViewProps> = ({
  project,
  proposals = [],
  allProjects = [],
  isLockedClient,
  syncStatus,
  onSelectPreviewProject,
  onExportPdf,
}) => {
  const [exportingFormat, setExportingFormat] = useState<'a4' | 'mobile' | null>(null);
  const [isProposalModalOpen, setIsProposalModalOpen] = useState(false);
  const [downloadingKpFormat, setDownloadingKpFormat] = useState<'a4' | 'mobile' | null>(null);
  const [kpNotice, setKpNotice] = useState<string | null>(null);
  const [kpPdfError, setKpPdfError] = useState<string | null>(null);

  // Close KP viewer when switching preview project
  useEffect(() => {
    setIsProposalModalOpen(false);
    setKpNotice(null);
    setKpPdfError(null);
  }, [project?.id]);

  // Close modal on Escape key
  useEffect(() => {
    if (!isProposalModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsProposalModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isProposalModalOpen]);

  // Resolve internal KP:
  // 1. Live Supabase / App state proposals
  // 2. Embedded proposal inside share URL snapshot
  // 3. Read-only lookup from localStorage (never generates demo data)
  const resolvedProposal = useMemo<CommercialProposal | null>(() => {
    if (!project) return null;

    const fromLiveState = findProposalForProject(project.id, project.name, proposals);
    if (fromLiveState) return fromLiveState;

    const snapshotProposal = (project as ClientSnapshot).proposal;
    if (snapshotProposal && typeof snapshotProposal === 'object') {
      return snapshotProposal;
    }

    return loadStoredProposalForProject(project.id, project.name);
  }, [project, proposals]);

  const resolvedProposalCalc = useMemo(() => {
    if (!resolvedProposal) return null;
    return calculateProposalSchedule(resolvedProposal);
  }, [resolvedProposal]);

  const resolvedProposalDeliverables = useMemo(() => {
    if (!resolvedProposal || !Array.isArray(resolvedProposal.customDeliverables)) return [];
    return resolvedProposal.customDeliverables.map((item) => (item || '').trim()).filter(Boolean);
  }, [resolvedProposal]);

  const externalProposalUrl = project?.links?.proposalUrl?.trim() || '';

  const handleExportPdfClick = async (format: 'a4' | 'mobile' = 'a4') => {
    if (!project || !onExportPdf || exportingFormat) return;
    setExportingFormat(format);
    try {
      await onExportPdf(project, format);
    } finally {
      setExportingFormat(null);
    }
  };

  const handleOpenProposalClick = () => {
    setKpPdfError(null);
    if (resolvedProposal) {
      setKpNotice(null);
      setIsProposalModalOpen(true);
      return;
    }
    if (externalProposalUrl) {
      setKpNotice(null);
      return;
    }
    setKpNotice(
      'Коммерческое предложение для этого объекта ещё не добавлено. Обратитесь в студию для получения актуальной версии.'
    );
  };

  const handleDownloadProposalPdf = async (format: 'a4' | 'mobile') => {
    if (!resolvedProposal || !resolvedProposalCalc || downloadingKpFormat) return;
    setDownloadingKpFormat(format);
    setKpPdfError(null);
    try {
      const activeTemplate =
        STUDIO_KP_TEMPLATES[resolvedProposal.templateChoice || 'template_3_stages'] ||
        STUDIO_KP_TEMPLATES.template_3_stages;
      await exportProposalPdf({
        proposal: resolvedProposal,
        packageTitle: activeTemplate.title,
        calc: resolvedProposalCalc,
        format,
      });
    } catch (err) {
      setKpPdfError(
        err instanceof Error
          ? `Не удалось сформировать PDF: ${err.message}`
          : 'Не удалось сформировать PDF коммерческого предложения.'
      );
    } finally {
      setDownloadingKpFormat(null);
    }
  };

  const financials = useMemo(() => {
    if (!project) return { total: 0, paid: 0, remaining: 0, paidPct: 0 };
    const total = project.paymentStages.reduce((acc, s) => acc + (Number(s.amount) || 0), 0);
    const paid = project.paymentStages
      .filter((s) => s.isPaid)
      .reduce((acc, s) => acc + (Number(s.amount) || 0), 0);
    const remaining = Math.max(0, total - paid);
    const paidPct = total > 0 ? Math.round((paid / total) * 100) : 0;
    return { total, paid, remaining, paidPct };
  }, [project]);

  const overallProgress = useMemo(() => {
    if (!project || !project.workStages.length) return 0;
    const sum = project.workStages.reduce((acc, ws) => acc + (ws.progress || 0), 0);
    return Math.round(sum / project.workStages.length);
  }, [project]);

  const groupedWork = useMemo(() => {
    if (!project) return [];
    return project.paymentStages.map((ps) => {
      const tasks = project.workStages.filter((ws) => ws.paymentStageId === ps.id);
      const avg = tasks.length
        ? Math.round(tasks.reduce((a, t) => a + (t.progress || 0), 0) / tasks.length)
        : 0;
      return {
        stage: ps,
        tasks,
        progress: avg,
      };
    });
  }, [project]);

  return (
    <div className="min-h-screen bg-white text-[#0A0A0A]">
      {/* Minimal locked client top line (no role switcher, no other projects) */}
      {isLockedClient && (
        <header className="border-b border-[#0A0A0A] bg-white">
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:h-16 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3.5">
              <LimurLogo className="h-10 w-auto shrink-0 sm:h-12" />
              {syncStatus && (
                <>
                  <span className="h-3.5 w-px bg-[#D4D4D4]" aria-hidden="true" />
                  <SyncIndicator status={syncStatus} />
                </>
              )}
            </div>
            <span className="text-xs font-medium text-[#525252]">Кабинет проекта</span>
          </div>
        </header>
      )}

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        {/* Preview Project Selector (only when testing via Role Switcher, NEVER in locked client URL) */}
        {!isLockedClient && allProjects.length > 1 && onSelectPreviewProject && project && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border border-[#0A0A0A] bg-[#F4F4F4] px-4 py-3 text-xs">
            <span className="font-medium text-[#525252]">
              Предпросмотр экрана клиента для объекта:
            </span>
            <select
              value={project.id}
              onChange={(e) => onSelectPreviewProject(e.target.value)}
              className="h-8 border border-[#0A0A0A] bg-white px-2.5 text-xs font-semibold text-[#0A0A0A]"
            >
              {allProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {!project ? (
          <div className="border border-[#0A0A0A] bg-white px-6 py-16 text-center">
            <h1 className="text-lg font-bold text-[#0A0A0A]">Проект не найден</h1>
            <p className="mt-2 text-xs text-[#525252]">
              Проверьте корректность ссылки или обратитесь в студию для получения актуальной ссылки
              на объект.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Project Hero Header */}
            <section className="border border-[#0A0A0A] border-t-4 border-t-[#0A0A0A] bg-white p-6 sm:p-8">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#525252]">
                    <span className="font-semibold text-[#0A0A0A]">{project.status}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-semibold tabular-nums text-[#0A0A0A]">
                      {project.areaSqm} м²
                    </span>
                    {project.address && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{project.address}</span>
                      </>
                    )}
                  </div>

                  <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#0A0A0A] [text-wrap:balance] sm:text-4xl">
                    {project.name}
                  </h1>
                </div>

                {onExportPdf && (
                  <div className="flex flex-wrap items-center gap-2 self-start">
                    <button
                      type="button"
                      disabled={exportingFormat !== null}
                      onClick={() => {
                        void handleExportPdfClick('a4');
                      }}
                      className="flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap bg-[#0A0A0A] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#262626] disabled:opacity-60"
                    >
                      {exportingFormat === 'a4' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileDown className="h-3.5 w-3.5" />
                      )}
                      {exportingFormat === 'a4' ? 'Формирование...' : 'Скачать PDF-отчёт'}
                    </button>
                    <button
                      type="button"
                      disabled={exportingFormat !== null}
                      onClick={() => {
                        void handleExportPdfClick('mobile');
                      }}
                      className="flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap border border-[#0A0A0A] bg-white px-3 text-xs font-semibold text-[#0A0A0A] transition-colors hover:bg-[#F4F4F4] disabled:opacity-60"
                    >
                      {exportingFormat === 'mobile' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      {exportingFormat === 'mobile' ? 'Формирование...' : 'PDF (телефон)'}
                    </button>
                  </div>
                )}
              </div>

              {/* Overall Readiness Bar */}
              <div className="mt-6">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-[#525252]">Общая готовность дизайн-проекта</span>
                  <span className="font-mono text-base font-bold tabular-nums text-[#0A0A0A]">
                    {overallProgress}%
                  </span>
                </div>
                <div className="mt-2 h-2 w-full bg-[#F4F4F4]">
                  <div
                    className={`h-full ${overallProgress === 100 ? 'bg-[#15803D]' : 'bg-[#0A0A0A]'}`}
                    style={{ width: `${overallProgress}%` }}
                  />
                </div>
              </div>

              {/* Quick Material & Document Links */}
              <div className="mt-7 border-t border-[#D4D4D4] pt-6">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {resolvedProposal ? (
                    <button
                      type="button"
                      onClick={handleOpenProposalClick}
                      className="flex min-h-[48px] items-center justify-between bg-[#0A0A0A] px-4 py-3 text-left text-xs font-semibold text-white transition-colors hover:bg-[#262626]"
                    >
                      <span className="flex items-center gap-2.5">
                        <FileText className="h-4 w-4 shrink-0" />
                        <span>
                          <span className="block">Коммерческое предложение</span>
                          <span className="block font-mono text-[10px] font-normal text-[#A3A3A3]">
                            {resolvedProposal.number} · Открыть просмотр
                          </span>
                        </span>
                      </span>
                      <FileDown className="h-3.5 w-3.5 shrink-0 opacity-75" />
                    </button>
                  ) : externalProposalUrl ? (
                    <a
                      href={normalizeUrl(externalProposalUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-[48px] items-center justify-between bg-[#0A0A0A] px-4 py-3 text-xs font-semibold text-white transition-colors hover:bg-[#262626]"
                    >
                      <span className="flex items-center gap-2.5">
                        <FileText className="h-4 w-4 shrink-0" />
                        Коммерческое предложение
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-75" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={handleOpenProposalClick}
                      className="flex min-h-[48px] items-center justify-between border border-dashed border-[#A3A3A3] bg-[#F4F4F4] px-4 py-3 text-left text-xs text-[#525252] transition-colors hover:border-[#0A0A0A] hover:bg-white"
                    >
                      <span className="flex items-center gap-2.5">
                        <FileText className="h-4 w-4 shrink-0" />
                        <span>
                          <span className="block font-medium text-[#0A0A0A]">
                            Коммерческое предложение
                          </span>
                          <span className="block text-[10px] text-[#737373]">
                            Документ готовится
                          </span>
                        </span>
                      </span>
                    </button>
                  )}

                  {project.links.measurementUrl ? (
                    <a
                      href={normalizeUrl(project.links.measurementUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-[48px] items-center justify-between border border-[#0A0A0A] bg-white px-4 py-3 text-xs font-semibold text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white"
                    >
                      <span className="flex items-center gap-2.5">
                        <Ruler className="h-4 w-4 shrink-0" />
                        Обмерный план
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-70" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="flex min-h-[48px] cursor-not-allowed items-center justify-between border border-dashed border-[#D4D4D4] bg-[#F4F4F4] px-4 py-3 text-left text-xs text-[#737373] opacity-75"
                    >
                      <span className="flex items-center gap-2.5">
                        <Ruler className="h-4 w-4 shrink-0" />
                        <span>
                          <span className="block font-medium text-[#525252]">Обмерный план</span>
                          <span className="block text-[10px] text-[#737373]">
                            Документ готовится
                          </span>
                        </span>
                      </span>
                    </button>
                  )}

                  {project.links.folderUrl ? (
                    <a
                      href={normalizeUrl(project.links.folderUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-[48px] items-center justify-between border border-[#0A0A0A] bg-white px-4 py-3 text-xs font-semibold text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-white"
                    >
                      <span className="flex items-center gap-2.5">
                        <FolderOpen className="h-4 w-4 shrink-0" />
                        Папка с материалами
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-70" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="flex min-h-[48px] cursor-not-allowed items-center justify-between border border-dashed border-[#D4D4D4] bg-[#F4F4F4] px-4 py-3 text-left text-xs text-[#737373] opacity-75"
                    >
                      <span className="flex items-center gap-2.5">
                        <FolderOpen className="h-4 w-4 shrink-0" />
                        <span>
                          <span className="block font-medium text-[#525252]">
                            Папка с материалами
                          </span>
                          <span className="block text-[10px] text-[#737373]">
                            Документ готовится
                          </span>
                        </span>
                      </span>
                    </button>
                  )}
                </div>

                {kpNotice && (
                  <div
                    role="status"
                    className="mt-3 flex items-start justify-between gap-3 border border-[#D4D4D4] bg-[#F8F9FA] px-4 py-3 text-xs text-[#525252]"
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#525252]" />
                      <span>{kpNotice}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setKpNotice(null)}
                      aria-label="Скрыть уведомление"
                      className="shrink-0 text-[#737373] hover:text-[#0A0A0A]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Transparent Payment Schedule with Inverse #0A0A0A Summary Bar */}
            <section className="border border-[#0A0A0A] bg-white">
              <div className="border-b border-[#0A0A0A] px-6 py-5">
                <h2 className="text-base font-bold tracking-tight text-[#0A0A0A]">
                  График платежей по КП
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-px border-b border-[#0A0A0A] bg-[#262626] sm:grid-cols-3">
                <div className="bg-[#0A0A0A] px-6 py-5 text-white">
                  <div className="text-xs text-[#A3A3A3]">Стоимость проекта</div>
                  <div className="mt-1.5 font-mono text-xl font-bold tabular-nums text-white">
                    {formatCurrency(financials.total)}
                  </div>
                </div>
                <div className="bg-[#0A0A0A] px-6 py-5 text-white">
                  <div className="text-xs text-[#A3A3A3]">Оплачено ({financials.paidPct}%)</div>
                  <div className="mt-1.5 font-mono text-xl font-bold tabular-nums text-[#4ADE80]">
                    {formatCurrency(financials.paid)}
                  </div>
                </div>
                <div className="bg-[#0A0A0A] px-6 py-5 text-white">
                  <div className="text-xs text-[#A3A3A3]">Остаток к оплате</div>
                  <div
                    className={`mt-1.5 font-mono text-xl font-bold tabular-nums ${
                      financials.remaining > 0 ? 'text-[#F87171]' : 'text-[#4ADE80]'
                    }`}
                  >
                    {formatCurrency(financials.remaining)}
                  </div>
                </div>
              </div>

              <div className="divide-y divide-[#D4D4D4]">
                {project.paymentStages.map((ps) => (
                  <div
                    key={ps.id}
                    className="flex flex-col justify-between gap-2 px-6 py-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="text-sm font-semibold text-[#0A0A0A]">{ps.title}</div>
                      <div className="mt-0.5 font-mono text-xs tabular-nums text-[#525252]">
                        {ps.isPaid
                          ? `Оплачено ${formatDate(ps.paidDate)}`
                          : `Плановый срок: ${formatDate(ps.dueDate)}`}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-6 sm:justify-end">
                      <span className="font-mono text-sm font-bold tabular-nums text-[#0A0A0A]">
                        {formatCurrency(ps.amount)}
                      </span>
                      <span
                        className={`w-24 text-right text-xs font-bold ${
                          ps.isPaid ? 'text-[#15803D]' : 'text-[#DC2626]'
                        }`}
                      >
                        {ps.isPaid ? 'Оплачено' : 'Ожидается'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Simplified Work Progress & Timeline (No Internal Notes or Staff Info) */}
            <section className="border border-[#0A0A0A] bg-white">
              <div className="border-b border-[#0A0A0A] px-6 py-5">
                <h2 className="text-base font-bold tracking-tight text-[#0A0A0A]">
                  Этапы работ и график выполнения
                </h2>
              </div>

              <div className="divide-y divide-[#D4D4D4]">
                {groupedWork.map(({ stage, tasks, progress }) => (
                  <div key={stage.id} className="p-6">
                    <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                      <h3 className="text-sm font-bold text-[#0A0A0A]">{stage.title}</h3>
                      <span className="font-mono text-xs font-bold tabular-nums text-[#0A0A0A]">
                        Готовность этапа: {progress}%
                      </span>
                    </div>

                    {tasks.length === 0 ? (
                      <p className="mt-3 text-xs text-[#737373]">Подэтапы формируются.</p>
                    ) : (
                      <div className="mt-4 space-y-4">
                        {tasks.map((task) => {
                          const dates = formatTaskPlanActualDates(task);
                          const statusText =
                            task.progress === 100
                              ? 'Выполнено'
                              : task.delayReason === 'client'
                              ? 'Ожидаем обратную связь'
                              : task.progress > 0
                              ? 'В работе'
                              : 'Ожидает старта';

                          const statusColor =
                            task.progress === 100
                              ? 'text-[#15803D]'
                              : task.delayReason === 'client'
                              ? 'text-[#D97706]'
                              : 'text-[#525252]';

                          return (
                            <div key={task.id} className="space-y-1.5">
                              <div className="flex flex-col justify-between gap-1 text-xs sm:flex-row sm:items-center">
                                <span className="font-semibold text-[#0A0A0A]">{task.title}</span>
                                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px]">
                                  <span className="font-mono tabular-nums text-[#525252]">
                                    {dates.combined}
                                  </span>
                                  <span className="hidden text-[#D4D4D4] sm:inline">·</span>
                                  <span className={`font-semibold ${statusColor}`}>
                                    {statusText}
                                  </span>
                                  <span className="font-mono font-bold tabular-nums text-[#0A0A0A]">
                                    {task.progress}%
                                  </span>
                                </div>
                              </div>
                              <div className="h-1.5 w-full bg-[#F4F4F4]">
                                <div
                                  className={`h-full ${
                                    task.progress === 100
                                      ? 'bg-[#15803D]'
                                      : task.delayReason === 'client'
                                      ? 'bg-[#D97706]'
                                      : 'bg-[#0A0A0A]'
                                  }`}
                                  style={{ width: `${task.progress}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Client-Facing Commercial Proposal Viewer Modal */}
      {isProposalModalOpen && resolvedProposal && resolvedProposalCalc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Коммерческое предложение ${resolvedProposal.number}`}
          onClick={() => setIsProposalModalOpen(false)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-4xl flex-col border border-[#0A0A0A] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0A0A0A] bg-white px-4 py-3.5 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <LimurLogo className="h-8 w-auto shrink-0" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#0A0A0A]">
                      {resolvedProposal.number}
                    </span>
                    <span
                      className={`border px-1.5 py-0.5 text-[10px] font-semibold ${
                        KP_STATUS_CLASSES[resolvedProposal.status] || KP_STATUS_CLASSES.draft
                      }`}
                    >
                      {KP_STATUS_LABELS[resolvedProposal.status] || 'Коммерческое предложение'}
                    </span>
                  </div>
                  <div className="truncate text-[11px] text-[#525252]">
                    от {formatDate(resolvedProposal.createdAt)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={downloadingKpFormat !== null}
                  onClick={() => {
                    void handleDownloadProposalPdf('mobile');
                  }}
                  className="flex h-9 items-center gap-1.5 border border-[#0A0A0A] bg-white px-3 text-[11px] font-semibold text-[#0A0A0A] transition-colors hover:bg-[#F4F4F4] disabled:opacity-60 whitespace-nowrap"
                >
                  {downloadingKpFormat === 'mobile' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  PDF (телефон)
                </button>
                <button
                  type="button"
                  disabled={downloadingKpFormat !== null}
                  onClick={() => {
                    void handleDownloadProposalPdf('a4');
                  }}
                  className="flex h-9 items-center gap-1.5 bg-[#0A0A0A] px-3 text-[11px] font-semibold text-white transition-colors hover:bg-[#262626] disabled:opacity-60 whitespace-nowrap"
                >
                  {downloadingKpFormat === 'a4' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileDown className="h-3.5 w-3.5" />
                  )}
                  PDF (А4)
                </button>
                <button
                  type="button"
                  onClick={() => setIsProposalModalOpen(false)}
                  aria-label="Закрыть просмотр КП"
                  className="flex h-9 w-9 items-center justify-center border border-[#D4D4D4] text-[#525252] transition-colors hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Modal Scrollable Body */}
            <div className="flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
              {kpPdfError && (
                <div className="flex items-start gap-2 border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{kpPdfError}</span>
                </div>
              )}

              {/* Passport Summary */}
              <div className="space-y-4">
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-[#0A0A0A] sm:text-2xl">
                    {resolvedProposal.objectTitle?.trim() || project?.name || 'Коммерческое предложение'}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#525252]">
                    {resolvedProposal.clientName?.trim() && (
                      <span>{resolvedProposal.clientName.trim()}</span>
                    )}
                    {resolvedProposal.city?.trim() && (
                      <>
                        {resolvedProposal.clientName?.trim() && <span aria-hidden="true">·</span>}
                        <span>{resolvedProposal.city.trim()}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>
                      {resolvedProposal.objectType === 'commercial'
                        ? 'Коммерческое помещение'
                        : 'Жилой интерьер'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-px border border-[#0A0A0A] bg-[#D4D4D4] sm:grid-cols-4">
                  <div className="bg-[#F8F9FA] p-3.5">
                    <div className="text-[10px] font-medium uppercase tracking-wide text-[#525252]">
                      Площадь
                    </div>
                    <div className="mt-1 font-mono text-base font-bold tabular-nums text-[#0A0A0A]">
                      {resolvedProposalCalc.safeArea} м²
                    </div>
                  </div>
                  <div className="bg-[#F8F9FA] p-3.5">
                    <div className="text-[10px] font-medium uppercase tracking-wide text-[#525252]">
                      Тариф
                    </div>
                    <div className="mt-1 font-mono text-base font-bold tabular-nums text-[#0A0A0A]">
                      {formatCurrency(resolvedProposal.ratePerSqm)}/м²
                    </div>
                  </div>
                  <div className="bg-[#F8F9FA] p-3.5">
                    <div className="text-[10px] font-medium uppercase tracking-wide text-[#525252]">
                      Срок выполнения
                    </div>
                    <div className="mt-1 text-xs font-bold text-[#0A0A0A]">
                      {resolvedProposalCalc.effectiveProjectDurationLabel}
                    </div>
                  </div>
                  <div className="bg-[#0A0A0A] p-3.5 text-white">
                    <div className="text-[10px] font-medium uppercase tracking-wide text-[#A3A3A3]">
                      Итоговая стоимость
                    </div>
                    <div className="mt-1 font-mono text-base font-bold tabular-nums text-white">
                      {formatCurrency(resolvedProposalCalc.finalTotal)}
                    </div>
                  </div>
                </div>

                {resolvedProposalCalc.discountAmount > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs">
                    <span className="font-medium text-[#991B1B]">
                      Базовая стоимость: {formatCurrency(resolvedProposalCalc.baseTotal)}
                    </span>
                    <span className="font-mono font-bold tabular-nums text-[#DC2626]">
                      Скидка: −{formatCurrency(resolvedProposalCalc.discountAmount)} (−
                      {resolvedProposalCalc.discountPercent}%)
                    </span>
                  </div>
                )}
              </div>

              {/* 01. Состав работ (hidden when empty) */}
              {resolvedProposalDeliverables.length > 0 && (
                <section>
                  <h3 className="border-b border-[#0A0A0A] pb-1.5 text-xs font-bold uppercase tracking-wide text-[#0A0A0A]">
                    01. Состав работ
                  </h3>
                  <ol className="mt-3 space-y-2 text-xs leading-relaxed text-[#0A0A0A]">
                    {resolvedProposalDeliverables.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="mt-0.5 shrink-0 font-mono text-[11px] font-bold text-[#737373]">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {/* 02. Расчёт стоимости и график платежей */}
              <section>
                <h3 className="border-b border-[#0A0A0A] pb-1.5 text-xs font-bold uppercase tracking-wide text-[#0A0A0A]">
                  02. Расчёт стоимости и график платежей
                </h3>
                <div className="mt-3 divide-y divide-[#D4D4D4] border border-[#D4D4D4]">
                  {resolvedProposalCalc.rows.map((row) => (
                    <div
                      key={row.key}
                      className={`flex flex-col justify-between gap-2 px-4 py-3 sm:flex-row sm:items-center ${
                        row.isAlreadyPaid
                          ? 'bg-[#F0FDF4]'
                          : row.isAdvance
                          ? 'bg-[#F8F9FA]'
                          : 'bg-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <div
                          className={`text-xs font-semibold ${
                            row.isAlreadyPaid ? 'text-[#15803D]' : 'text-[#0A0A0A]'
                          }`}
                        >
                          {row.label}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-[#525252]">
                          Срок: {row.workingDays} · Доля: {row.percentLabel}
                        </div>
                      </div>
                      <div
                        className={`shrink-0 font-mono text-sm font-bold tabular-nums ${
                          row.isAlreadyPaid ? 'text-[#15803D]' : 'text-[#0A0A0A]'
                        }`}
                      >
                        {formatCurrency(row.amount)}
                      </div>
                    </div>
                  ))}
                  <div className="flex items-center justify-between bg-[#0A0A0A] px-4 py-3 text-white">
                    <span className="text-xs font-semibold">Итого к оплате по КП</span>
                    <span className="font-mono text-sm font-bold tabular-nums">
                      {formatCurrency(resolvedProposalCalc.finalTotal)}
                    </span>
                  </div>
                </div>
              </section>

              {/* Optional client-visible sections (hidden when empty) */}
              {(resolvedProposal.whatYouGetInHand?.trim() ||
                resolvedProposal.outsideProjectNotes?.trim() ||
                resolvedProposal.bonusNotes?.trim()) && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {resolvedProposal.whatYouGetInHand?.trim() && (
                    <div className="border border-[#D4D4D4] bg-[#F8F9FA] p-4">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-[#0A0A0A]">
                        Что вы получаете на руки
                      </div>
                      <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-[#525252]">
                        {resolvedProposal.whatYouGetInHand.trim()}
                      </p>
                    </div>
                  )}
                  {resolvedProposal.outsideProjectNotes?.trim() && (
                    <div className="border border-[#D4D4D4] bg-[#F8F9FA] p-4">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-[#0A0A0A]">
                        За рамками проекта
                      </div>
                      <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-[#525252]">
                        {resolvedProposal.outsideProjectNotes.trim()}
                      </p>
                    </div>
                  )}
                  {resolvedProposal.bonusNotes?.trim() && (
                    <div className="border border-[#15803D] bg-[#F0FDF4] p-4 sm:col-span-2">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-[#15803D]">
                        Бонус
                      </div>
                      <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-[#14532D]">
                        {resolvedProposal.bonusNotes.trim()}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* External links inside KP viewer (if set) */}
              {(externalProposalUrl || resolvedProposal.measurementPlanUrl?.trim()) && (
                <div className="flex flex-wrap items-center gap-3 border-t border-[#E5E5E5] pt-4 text-xs">
                  {externalProposalUrl && (
                    <a
                      href={normalizeUrl(externalProposalUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-medium text-[#0A0A0A] underline underline-offset-4 hover:text-[#525252]"
                    >
                      Внешняя ссылка на КП
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  {resolvedProposal.measurementPlanUrl?.trim() && (
                    <a
                      href={normalizeUrl(resolvedProposal.measurementPlanUrl.trim())}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-medium text-[#0A0A0A] underline underline-offset-4 hover:text-[#525252]"
                    >
                      Обмерный план
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
