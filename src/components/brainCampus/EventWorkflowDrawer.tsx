import React, { useState } from 'react';
import {
  X,
  CheckCircle2,
  Circle,
  Lock,
  Calendar,
  Clock,
  MapPin,
  Building2,
  Users,
  Paperclip,
  Plus,
  Trash2,
  Edit3,
  History,
  BellRing,
  MessageCircle,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  ExternalLink
} from 'lucide-react';
import {
  AssigneeContact,
  BrainCampusEvent,
  EventDocumentRecord,
  EventWorkflowStage,
  EventWorkflowStatus,
  WhatsAppBirthdayConfig
} from '../../types';
import {
  EVENT_STATUS_META,
  EVENT_WORKFLOW_STATUS_ORDER,
  addCalendarDays,
  appendEventHistory,
  canCompleteStage,
  computeEventWorkflowSummary,
  getEffectiveStageStatus,
  isDashboardApprovalConfirmed,
  makeHistoryEntry
} from '../../utils/brainCampusEventUtils';
import { formatReminderFullDate, getLocalTodayDateStr } from '../../utils/reminderUtils';
import { buildWhatsAppShareUrl } from '../../utils/whatsappBirthdayUtils';

interface EventWorkflowDrawerProps {
  event: BrainCampusEvent | null;
  isOpen: boolean;
  onClose: () => void;
  staffMaster?: AssigneeContact[];
  whatsappConfig?: WhatsAppBirthdayConfig;
  onUpdateEvent: (nextEvent: BrainCampusEvent, toastMessage?: string) => Promise<void>;
  onEditEventDetails: (event: BrainCampusEvent) => void;
  onShowToast?: (message: string, type: 'success' | 'info' | 'error') => void;
}

export const EventWorkflowDrawer: React.FC<EventWorkflowDrawerProps> = ({
  event,
  isOpen,
  onClose,
  staffMaster = [],
  whatsappConfig,
  onUpdateEvent,
  onEditEventDetails,
  onShowToast
}) => {
  const [expandedStage, setExpandedStage] = useState<number>(1);
  const [activePanel, setActivePanel] = useState<'WORKFLOW' | 'HISTORY' | 'DETAILS'>('WORKFLOW');
  const [newChecklistText, setNewChecklistText] = useState<Record<number, string>>({});
  const [editingItemKey, setEditingItemKey] = useState<string | null>(null);
  const [editingItemText, setEditingItemText] = useState('');
  const [docNameDraft, setDocNameDraft] = useState<Record<number, string>>({});
  const [docUrlDraft, setDocUrlDraft] = useState<Record<number, string>>({});
  const [gateWarning, setGateWarning] = useState<string | null>(null);

  if (!isOpen || !event) return null;

  const todayStr = getLocalTodayDateStr();
  const summary = computeEventWorkflowSummary(event, todayStr);
  const dashboardConfirmed = isDashboardApprovalConfirmed(event);
  const actorName = event.coordinatorName || 'Coordinator';

  const commitStageChange = async (
    stageNumber: number,
    updater: (stage: EventWorkflowStage) => EventWorkflowStage,
    historyAction: Parameters<typeof makeHistoryEntry>[0],
    historyDescription: string,
    toastMessage?: string
  ) => {
    const nowIso = new Date().toISOString();
    const nextStages = event.stages.map((s) =>
      s.stageNumber === stageNumber ? { ...updater(s), updatedAtIso: nowIso } : s
    );
    const nextEvent: BrainCampusEvent = {
      ...event,
      stages: nextStages,
      history: appendEventHistory(
        event.history,
        makeHistoryEntry(historyAction, historyDescription, {
          actor: actorName,
          stageNumber
        })
      ),
      updatedAtIso: nowIso
    };
    await onUpdateEvent(nextEvent, toastMessage);
  };

  const handleToggleChecklistItem = async (stage: EventWorkflowStage, itemId: string) => {
    setGateWarning(null);
    const target = stage.checklist.find((c) => c.id === itemId);
    if (!target) return;
    const nextDone = !target.completed;
    const nowIso = new Date().toISOString();

    await commitStageChange(
      stage.stageNumber,
      (s) => ({
        ...s,
        status:
          nextDone && s.status === 'NOT_STARTED'
            ? 'IN_PROGRESS'
            : s.status,
        startedAtIso: s.startedAtIso || (nextDone ? nowIso : undefined),
        checklist: s.checklist.map((c) =>
          c.id === itemId
            ? {
                ...c,
                completed: nextDone,
                completedAtIso: nextDone ? nowIso : undefined,
                completedBy: nextDone ? actorName : undefined
              }
            : c
        )
      }),
      'CHECKLIST_UPDATED',
      `Stage ${stage.stageNumber}: ${nextDone ? 'Completed' : 'Unchecked'} "${target.text}"`
    );
  };

  const handleAddChecklistItem = async (stage: EventWorkflowStage) => {
    const text = (newChecklistText[stage.stageNumber] || '').trim();
    if (!text) return;
    const newItem = {
      id: `CHK_${stage.stageNumber}_C_${Date.now()}`,
      text,
      completed: false,
      isCustom: true
    };
    setNewChecklistText((prev) => ({ ...prev, [stage.stageNumber]: '' }));
    await commitStageChange(
      stage.stageNumber,
      (s) => ({ ...s, checklist: [...s.checklist, newItem] }),
      'CHECKLIST_MODIFIED',
      `Stage ${stage.stageNumber}: Added checklist item "${text}"`,
      'Checklist item added.'
    );
  };

  const handleSaveEditedChecklistItem = async (stage: EventWorkflowStage, itemId: string) => {
    const text = editingItemText.trim();
    if (!text) return;
    setEditingItemKey(null);
    setEditingItemText('');
    await commitStageChange(
      stage.stageNumber,
      (s) => ({
        ...s,
        checklist: s.checklist.map((c) => (c.id === itemId ? { ...c, text } : c))
      }),
      'CHECKLIST_MODIFIED',
      `Stage ${stage.stageNumber}: Updated checklist item text to "${text}"`
    );
  };

  const handleDeleteChecklistItem = async (stage: EventWorkflowStage, itemId: string) => {
    const target = stage.checklist.find((c) => c.id === itemId);
    if (!target) return;
    await commitStageChange(
      stage.stageNumber,
      (s) => ({ ...s, checklist: s.checklist.filter((c) => c.id !== itemId) }),
      'CHECKLIST_MODIFIED',
      `Stage ${stage.stageNumber}: Removed checklist item "${target.text}"`
    );
  };

  const handleChangeStatus = async (stage: EventWorkflowStage, nextStatus: EventWorkflowStatus) => {
    setGateWarning(null);
    if (nextStatus === 'COMPLETED') {
      const gate = canCompleteStage(event, stage.stageNumber);
      if (!gate.allowed) {
        setGateWarning(gate.reason || 'Previous approval stage must be completed first.');
        onShowToast?.(gate.reason || 'Complete previous approval stage first.', 'error');
        return;
      }
    }

    const nowIso = new Date().toISOString();
    await commitStageChange(
      stage.stageNumber,
      (s) => ({
        ...s,
        status: nextStatus,
        startedAtIso: s.startedAtIso || (nextStatus !== 'NOT_STARTED' ? nowIso : undefined),
        completedAtIso: nextStatus === 'COMPLETED' ? nowIso : undefined
      }),
      'STATUS_CHANGED',
      `Stage ${stage.stageNumber} (${stage.shortTitle}): Status changed from ${EVENT_STATUS_META[stage.status].label} to ${EVENT_STATUS_META[nextStatus].label}`,
      `Stage ${stage.stageNumber} marked "${EVENT_STATUS_META[nextStatus].label}".`
    );
  };

  const handleToggleDashboardApproval = async (stage: EventWorkflowStage) => {
    setGateWarning(null);
    const nextVal = !dashboardConfirmed;
    const nowIso = new Date().toISOString();
    const nextStages = event.stages.map((s) =>
      s.stageNumber === 3 || s.stageNumber === 4 || s.stageNumber === 5
        ? { ...s, dashboardApprovalConfirmed: nextVal, updatedAtIso: nowIso }
        : s
    );
    const nextEvent: BrainCampusEvent = {
      ...event,
      stages: nextStages,
      history: appendEventHistory(
        event.history,
        makeHistoryEntry(
          'APPROVAL_CONFIRMED',
          nextVal
            ? 'BNCAT Principal Dashboard approval confirmed manually. Poster Design (Stage 5) is now unlocked.'
            : 'BNCAT Principal Dashboard approval confirmation cleared. Poster Design returned to pending gate.',
          { actor: actorName, stageNumber: stage.stageNumber }
        )
      ),
      updatedAtIso: nowIso
    };
    await onUpdateEvent(
      nextEvent,
      nextVal
        ? 'Dashboard approval confirmed — Poster Design unlocked!'
        : 'Dashboard approval confirmation removed.'
    );
  };

  const handleUpdateAssignee = async (
    stage: EventWorkflowStage,
    assigneeName: string,
    assigneeEmail?: string,
    assigneePhone?: string
  ) => {
    await commitStageChange(
      stage.stageNumber,
      (s) => ({
        ...s,
        assigneeName: assigneeName.trim() || 'Event Coordinator',
        assigneeEmail: assigneeEmail?.trim() || undefined,
        assigneePhone: assigneePhone?.trim() || undefined
      }),
      'ASSIGNEE_CHANGED',
      `Stage ${stage.stageNumber}: Reassigned from "${stage.assigneeName}" to "${assigneeName.trim() || 'Event Coordinator'}"`,
      `Stage ${stage.stageNumber} assigned to ${assigneeName.trim() || 'Event Coordinator'}.`
    );
  };

  const handleUploadStageFileMeta = async (
    stage: EventWorkflowStage,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []) as File[];
    if (!files.length) return;
    const nowIso = new Date().toISOString();
    const added: EventDocumentRecord[] = files.map((file, idx) => ({
      id: `DOC_S${stage.stageNumber}_${Date.now()}_${idx}`,
      name: file.name,
      size: file.size < 1024 ? `${file.size} B` : file.size < 1048576 ? `${(file.size / 1024).toFixed(1)} KB` : `${(file.size / 1048576).toFixed(1)} MB`,
      type: file.type || 'document',
      uploadedAtIso: nowIso,
      uploadedBy: actorName
    }));
    e.target.value = '';
    await commitStageChange(
      stage.stageNumber,
      (s) => ({ ...s, documents: [...s.documents, ...added].slice(0, 50) }),
      'DOCUMENT_ADDED',
      `Stage ${stage.stageNumber}: Recorded ${added.length} approval/evidence file(s): ${added.map((a) => a.name).join(', ')}`,
      'Document evidence recorded.'
    );
  };

  const handleAddStageDocLink = async (stage: EventWorkflowStage) => {
    const name = (docNameDraft[stage.stageNumber] || '').trim();
    if (!name) return;
    const url = (docUrlDraft[stage.stageNumber] || '').trim();
    const added: EventDocumentRecord = {
      id: `DOC_S${stage.stageNumber}_${Date.now()}`,
      name,
      size: url ? 'Link' : 'Reference',
      type: url ? 'url' : 'document',
      ...(url ? { url } : {}),
      uploadedAtIso: new Date().toISOString(),
      uploadedBy: actorName
    };
    setDocNameDraft((p) => ({ ...p, [stage.stageNumber]: '' }));
    setDocUrlDraft((p) => ({ ...p, [stage.stageNumber]: '' }));
    await commitStageChange(
      stage.stageNumber,
      (s) => ({ ...s, documents: [...s.documents, added].slice(0, 50) }),
      'DOCUMENT_ADDED',
      `Stage ${stage.stageNumber}: Attached document "${name}"`,
      'Document attached.'
    );
  };

  const handleRemoveStageDoc = async (stage: EventWorkflowStage, docId: string) => {
    const target = stage.documents.find((d) => d.id === docId);
    if (!target) return;
    await commitStageChange(
      stage.stageNumber,
      (s) => ({ ...s, documents: s.documents.filter((d) => d.id !== docId) }),
      'DOCUMENT_REMOVED',
      `Stage ${stage.stageNumber}: Removed document "${target.name}"`
    );
  };

  const buildStageWhatsAppHref = (stage: EventWorkflowStage): string | null => {
    const phone = stage.assigneePhone || event.coordinatorPhone;
    if (!phone) return null;
    const msg = [
      `Hello ${stage.assigneeName}, reminder for Brain Campus Event Approval:`,
      `• Event: ${event.eventName} (${event.eventDate})`,
      `• Stage ${stage.stageNumber}/7: ${stage.title}`,
      `• Auto Due Date: ${stage.dueDate} (Event – 4 days)`,
      `• Status: ${EVENT_STATUS_META[getEffectiveStageStatus(stage, todayStr)].label}`,
      `Please update the checklist & upload supporting documents.`,
      `— ${whatsappConfig?.senderName || event.coordinatorName}`
    ].join('\n');
    return buildWhatsAppShareUrl(phone, msg, whatsappConfig?.defaultCountryCode || '91');
  };

  const reminder2Days = addCalendarDays(event.taskDueDate, -2);
  const reminder1Day = addCalendarDays(event.taskDueDate, -1);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-xs">
      <div className="w-full max-w-4xl h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col">
        {/* Top Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span className="text-[#6C47FF] dark:text-indigo-300 uppercase tracking-wider">
                  {event.category}
                </span>
                <span className="text-slate-300 dark:text-slate-700">•</span>
                <span className="text-slate-500 dark:text-slate-400">
                  {event.organisingDepartment}
                </span>
                {summary.allApprovalsCompleted && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300">
                    Approvals Completed (1–4)
                  </span>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mt-0.5 truncate">
                {event.eventName}
              </h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  Event: <strong className="text-slate-800 dark:text-slate-200">{formatReminderFullDate(event.eventDate)}</strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#6C47FF]" />
                  Tasks Due: <strong className="text-[#6C47FF] dark:text-indigo-300">{formatReminderFullDate(event.taskDueDate)}</strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {event.venue}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onEditEventDetails(event)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#6C47FF] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit Event
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Progress Bar + Stats Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <div className="px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[10px] font-semibold text-slate-500 uppercase">Progress</div>
              <div className="text-base font-black text-[#6C47FF] dark:text-indigo-300 tabular-nums">
                {summary.completionPercent}%
              </div>
            </div>
            <div className="px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[10px] font-semibold text-slate-500 uppercase">Stages Done</div>
              <div className="text-base font-black text-emerald-600 tabular-nums">
                {summary.completedTasks}/{summary.totalTasks}
              </div>
            </div>
            <div className="px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[10px] font-semibold text-slate-500 uppercase">Pending</div>
              <div className="text-base font-black text-amber-600 tabular-nums">
                {summary.pendingTasks}
              </div>
            </div>
            <div className="px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[10px] font-semibold text-slate-500 uppercase">Overdue</div>
              <div className={`text-base font-black tabular-nums ${summary.overdueTasks > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                {summary.overdueTasks}
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
              <div className="text-[10px] font-semibold text-slate-500 uppercase">Checklist</div>
              <div className="text-base font-black text-slate-800 dark:text-slate-200 tabular-nums">
                {summary.completedChecklistItems}/{summary.totalChecklistItems}
              </div>
            </div>
          </div>

          <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-[#6C47FF] transition-all duration-300"
              style={{ width: `${summary.completionPercent}%` }}
            />
          </div>

          {/* Sub-navigation */}
          <div className="flex items-center gap-5 text-xs font-semibold border-t border-slate-200/70 dark:border-slate-800 pt-2.5">
            <button
              type="button"
              onClick={() => setActivePanel('WORKFLOW')}
              className={`cursor-pointer pb-1 border-b-2 transition-colors ${
                activePanel === 'WORKFLOW'
                  ? 'border-[#6C47FF] text-[#6C47FF] dark:text-indigo-300'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              7-Stage Workflow &amp; Checklists
            </button>
            <button
              type="button"
              onClick={() => setActivePanel('DETAILS')}
              className={`cursor-pointer pb-1 border-b-2 transition-colors ${
                activePanel === 'DETAILS'
                  ? 'border-[#6C47FF] text-[#6C47FF] dark:text-indigo-300'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Event Info &amp; Reminders
            </button>
            <button
              type="button"
              onClick={() => setActivePanel('HISTORY')}
              className={`cursor-pointer pb-1 border-b-2 transition-colors inline-flex items-center gap-1.5 ${
                activePanel === 'HISTORY'
                  ? 'border-[#6C47FF] text-[#6C47FF] dark:text-indigo-300'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Audit History ({event.history.length})
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 custom-scrollbar">
          {gateWarning && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="flex-1 font-medium">{gateWarning}</span>
              <button
                type="button"
                onClick={() => setGateWarning(null)}
                className="text-amber-700 hover:text-amber-900 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activePanel === 'WORKFLOW' && (
            <div className="space-y-3">
              {/* BNCAT Dashboard Approval Gate Banner */}
              <div
                className={`rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                  dashboardConfirmed
                    ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                    : 'border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  {dashboardConfirmed ? (
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                  ) : (
                    <Lock className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {dashboardConfirmed
                      ? 'BNCAT Principal Dashboard approval confirmed — Poster Design (Stage 5) & Follow-up are unlocked.'
                      : 'Poster Design (Stage 5) remains pending until BNCAT Principal Dashboard approval is confirmed manually.'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleDashboardApproval(event.stages[2] || event.stages[0])}
                  className={`px-3 py-1.5 rounded-lg font-semibold text-[11px] cursor-pointer whitespace-nowrap shrink-0 ${
                    dashboardConfirmed
                      ? 'border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-600 hover:bg-amber-700 text-white'
                  }`}
                >
                  {dashboardConfirmed ? 'Clear Confirmation' : 'Confirm Dashboard Approval'}
                </button>
              </div>

              {/* 7 Stages Accordion */}
              {event.stages.map((stage) => {
                const effStatus = getEffectiveStageStatus(stage, todayStr);
                const meta = EVENT_STATUS_META[effStatus];
                const isExpanded = expandedStage === stage.stageNumber;
                const doneItems = stage.checklist.filter((c) => c.completed).length;
                const gate = canCompleteStage(event, stage.stageNumber);
                const waUrl = buildStageWhatsAppHref(stage);

                return (
                  <div
                    key={stage.stageNumber}
                    className={`rounded-2xl border overflow-hidden transition-colors ${
                      effStatus === 'COMPLETED'
                        ? 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/20 dark:bg-emerald-950/10'
                        : effStatus === 'OVERDUE'
                        ? 'border-rose-200 dark:border-rose-900/70 bg-white dark:bg-slate-900'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                    }`}
                  >
                    {/* Stage Header Row */}
                    <button
                      type="button"
                      onClick={() => setExpandedStage(isExpanded ? 0 : stage.stageNumber)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg text-xs font-black flex items-center justify-center shrink-0 ${
                            effStatus === 'COMPLETED'
                              ? 'bg-emerald-600 text-white'
                              : !gate.allowed
                              ? 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                              : 'bg-[#EEEBFF] dark:bg-indigo-950 text-[#6C47FF] dark:text-indigo-300'
                          }`}
                        >
                          {effStatus === 'COMPLETED' ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : !gate.allowed ? (
                            <Lock className="w-3.5 h-3.5" />
                          ) : (
                            stage.stageNumber
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {stage.title}
                            </span>
                            <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${meta.badgeClass}`}>
                              {meta.label}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                            <span>Assigned: <strong className="text-slate-700 dark:text-slate-300">{stage.assigneeName}</strong></span>
                            <span className="tabular-nums">Due: {stage.dueDate}</span>
                            <span className="tabular-nums">Checklist: {doneItems}/{stage.checklist.length}</span>
                            {stage.documents.length > 0 && (
                              <span className="inline-flex items-center gap-1">
                                <Paperclip className="w-3 h-3" />
                                {stage.documents.length}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>

                    {/* Stage Details Body */}
                    {isExpanded && (
                      <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-4">
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {stage.description}
                        </p>

                        {!gate.allowed && (
                          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11.5px] text-amber-800 dark:text-amber-300">
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                            <span>{gate.reason}</span>
                          </div>
                        )}

                        {/* Status, Assignee & WhatsApp Reminder Controls */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                              Task Status (Manual Update Only)
                            </label>
                            <select
                              value={stage.status}
                              onChange={(e) =>
                                void handleChangeStatus(stage, e.target.value as EventWorkflowStatus)
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-900 dark:text-slate-100"
                            >
                              {EVENT_WORKFLOW_STATUS_ORDER.map((st) => (
                                <option key={st} value={st}>
                                  {EVENT_STATUS_META[st].label}
                                </option>
                              ))}
                            </select>
                            <p className="text-[10px] text-slate-400 mt-1">
                              Auto due date locked: <strong>{stage.dueDate}</strong> (Event – 4 days)
                            </p>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                              Assigned Person
                            </label>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                defaultValue={stage.assigneeName}
                                onBlur={(e) => {
                                  if (e.target.value.trim() && e.target.value.trim() !== stage.assigneeName) {
                                    void handleUpdateAssignee(stage, e.target.value, stage.assigneeEmail, stage.assigneePhone);
                                  }
                                }}
                                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                              />
                              {staffMaster.length > 0 && (
                                <select
                                  defaultValue=""
                                  onChange={(e) => {
                                    const member = staffMaster.find((m) => m.id === e.target.value);
                                    if (member) {
                                      void handleUpdateAssignee(stage, member.name, member.email, member.phone);
                                    }
                                    e.target.value = '';
                                  }}
                                  className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer"
                                  title="Pick from Staff Master"
                                >
                                  <option value="">Staff</option>
                                  {staffMaster.map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.name}
                                    </option>
                                  ))}
                                </select>
                              )}
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Send WhatsApp Reminder"
                                  className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                            {stage.assigneeEmail && (
                              <p className="text-[10px] text-slate-400 mt-1 truncate">
                                {stage.assigneeEmail}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Interactive Checklist */}
                        <div className="space-y-2">
                          <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            Stage Checklist ({doneItems}/{stage.checklist.length})
                          </div>
                          <div className="space-y-1.5">
                            {stage.checklist.map((item) => {
                              const itemKey = `${stage.stageNumber}:${item.id}`;
                              const isEditing = editingItemKey === itemKey;
                              return (
                                <div
                                  key={item.id}
                                  className="flex items-start gap-2 px-3 py-2 rounded-lg border border-slate-200/70 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs group"
                                >
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleChecklistItem(stage, item.id)}
                                    className="mt-0.5 cursor-pointer shrink-0"
                                  >
                                    {item.completed ? (
                                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                    ) : (
                                      <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600 hover:text-[#6C47FF]" />
                                    )}
                                  </button>

                                  {isEditing ? (
                                    <div className="flex-1 flex items-center gap-1.5">
                                      <input
                                        type="text"
                                        value={editingItemText}
                                        onChange={(e) => setEditingItemText(e.target.value)}
                                        className="flex-1 px-2 py-1 rounded border border-[#6C47FF] bg-white dark:bg-slate-900 text-xs"
                                        autoFocus
                                      />
                                      <button
                                        type="button"
                                        onClick={() => void handleSaveEditedChecklistItem(stage, item.id)}
                                        className="px-2 py-1 rounded bg-[#6C47FF] text-white text-[11px] font-semibold cursor-pointer"
                                      >
                                        Save
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingItemKey(null)}
                                        className="px-2 py-1 text-[11px] text-slate-500 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex-1 min-w-0">
                                      <div className={item.completed ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200 font-medium'}>
                                        {item.text}
                                      </div>
                                      {item.completed && item.completedAtIso && (
                                        <div className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5">
                                          Done {new Date(item.completedAtIso).toLocaleString()}
                                          {item.completedBy ? ` · ${item.completedBy}` : ''}
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {!isEditing && (
                                    <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingItemKey(itemKey);
                                          setEditingItemText(item.text);
                                        }}
                                        title="Edit checklist item"
                                        className="p-1 text-slate-400 hover:text-[#6C47FF] cursor-pointer"
                                      >
                                        <Edit3 className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleDeleteChecklistItem(stage, item.id)}
                                        title="Remove checklist item"
                                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {/* Add custom checklist item */}
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={newChecklistText[stage.stageNumber] || ''}
                              onChange={(e) =>
                                setNewChecklistText((p) => ({ ...p, [stage.stageNumber]: e.target.value }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void handleAddChecklistItem(stage);
                                }
                              }}
                              placeholder="Add custom checklist item..."
                              className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={() => void handleAddChecklistItem(stage)}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#6C47FF] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Add
                            </button>
                          </div>
                        </div>

                        {/* Supporting Evidence Documents */}
                        <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                              <Paperclip className="w-3.5 h-3.5 text-[#6C47FF]" />
                              Uploaded Approval / Supporting Documents ({stage.documents.length})
                            </span>
                            <label className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#6C47FF] cursor-pointer">
                              + Attach File
                              <input
                                type="file"
                                multiple
                                className="hidden"
                                onChange={(e) => void handleUploadStageFileMeta(stage, e)}
                              />
                            </label>
                          </div>

                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={docNameDraft[stage.stageNumber] || ''}
                              onChange={(e) =>
                                setDocNameDraft((p) => ({ ...p, [stage.stageNumber]: e.target.value }))
                              }
                              placeholder="Document name (e.g., Signed Principal Letter)"
                              className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                            />
                            <input
                              type="url"
                              value={docUrlDraft[stage.stageNumber] || ''}
                              onChange={(e) =>
                                setDocUrlDraft((p) => ({ ...p, [stage.stageNumber]: e.target.value }))
                              }
                              placeholder="Document link (optional)"
                              className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                            />
                            <button
                              type="button"
                              onClick={() => void handleAddStageDocLink(stage)}
                              className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold cursor-pointer shrink-0"
                            >
                              Save
                            </button>
                          </div>

                          {stage.documents.length > 0 && (
                            <div className="space-y-1">
                              {stage.documents.map((doc) => (
                                <div
                                  key={doc.id}
                                  className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs"
                                >
                                  <div className="min-w-0 truncate flex items-center gap-2">
                                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                      {doc.name}
                                    </span>
                                    <span className="text-[10px] text-slate-400">{doc.size}</span>
                                    {doc.url && (
                                      <a
                                        href={doc.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[#6C47FF] inline-flex items-center gap-0.5 hover:underline"
                                      >
                                        <ExternalLink className="w-3 h-3" />
                                      </a>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => void handleRemoveStageDoc(stage, doc.id)}
                                    className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {activePanel === 'DETAILS' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950">
                  <div className="text-slate-500 font-semibold mb-1 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" />
                    Organising Department
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">{event.organisingDepartment}</div>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950">
                  <div className="text-slate-500 font-semibold mb-1 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    Expected Participants
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">{event.expectedParticipants}</div>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950">
                  <div className="text-slate-500 font-semibold mb-1">Event Coordinator</div>
                  <div className="font-bold text-slate-900 dark:text-white">{event.coordinatorName}</div>
                  {event.coordinatorEmail && <div className="text-slate-500 mt-0.5">{event.coordinatorEmail}</div>}
                  {event.coordinatorPhone && <div className="text-slate-500">{event.coordinatorPhone}</div>}
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950">
                  <div className="text-slate-500 font-semibold mb-1">Faculty In-charge</div>
                  <div className="font-bold text-slate-900 dark:text-white">{event.facultyInCharge}</div>
                  {event.facultyEmail && <div className="text-slate-500 mt-0.5">{event.facultyEmail}</div>}
                  {event.facultyPhone && <div className="text-slate-500">{event.facultyPhone}</div>}
                </div>
              </div>

              <div className="p-4 rounded-xl border border-[#6C47FF]/25 bg-[#F5F2FF] dark:bg-indigo-950/30 space-y-2 text-xs">
                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <BellRing className="w-4 h-4 text-[#6C47FF]" />
                  Automated Reminder Schedule (Synced to Reminders Module)
                </div>
                <ul className="space-y-1 text-slate-700 dark:text-indigo-200 list-disc pl-5">
                  <li>Task assigned notification generated immediately when event was created.</li>
                  <li><strong>2 days before due date:</strong> {formatReminderFullDate(reminder2Days)}</li>
                  <li><strong>1 day before due date:</strong> {formatReminderFullDate(reminder1Day)}</li>
                  <li><strong>On task due date:</strong> {formatReminderFullDate(event.taskDueDate)} (Event Date – 4 calendar days)</li>
                  <li><strong>Overdue alerts:</strong> Triggered automatically for any incomplete stage past {event.taskDueDate}.</li>
                  <li><strong>Coordinator alerts:</strong> Pending approval notifications &amp; completion alert when Stages 1–4 are done.</li>
                </ul>
              </div>

              {event.description && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1 text-xs">
                  <div className="font-bold text-slate-800 dark:text-slate-200">Description</div>
                  <p className="text-slate-600 dark:text-slate-400 whitespace-pre-line">{event.description}</p>
                </div>
              )}

              {event.agenda && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1 text-xs">
                  <div className="font-bold text-slate-800 dark:text-slate-200">Agenda</div>
                  <p className="text-slate-600 dark:text-slate-400 whitespace-pre-line">{event.agenda}</p>
                </div>
              )}

              {event.documents.length > 0 && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                  <div className="font-bold text-slate-800 dark:text-slate-200">Event Supporting Documents</div>
                  {event.documents.map((d) => (
                    <div key={d.id} className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
                      <span className="truncate">{d.name}</span>
                      <span className="text-[11px] text-slate-400">{d.size}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activePanel === 'HISTORY' && (
            <div className="space-y-2">
              {event.history.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">No workflow history recorded yet.</p>
              ) : (
                event.history.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 text-xs flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {entry.description}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {entry.actor ? `By ${entry.actor} · ` : ''}
                        {new Date(entry.timestampIso).toLocaleString()}
                      </div>
                    </div>
                    {entry.stageNumber && (
                      <span className="px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                        Stage {entry.stageNumber}
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
