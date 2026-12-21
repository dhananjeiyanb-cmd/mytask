import React, { useMemo, useState } from 'react';
import {
  Plus,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  Search,
  Edit3,
  Trash2,
  ChevronRight,
  Lock,
  ShieldCheck,
  Sparkles,
  MapPin
} from 'lucide-react';
import {
  AssigneeContact,
  BrainCampusEvent,
  WhatsAppBirthdayConfig
} from '../../types';
import {
  EVENT_CATEGORIES,
  EventFormInput,
  computeEventWorkflowSummary,
  getEffectiveStageStatus
} from '../../utils/brainCampusEventUtils';
import { formatReminderFullDate, getLocalTodayDateStr } from '../../utils/reminderUtils';
import { BrainCampusEventModal } from './BrainCampusEventModal';
import { EventWorkflowDrawer } from './EventWorkflowDrawer';

interface BrainCampusEventsTabProps {
  events: BrainCampusEvent[];
  staffMaster?: AssigneeContact[];
  whatsappConfig?: WhatsAppBirthdayConfig;
  onSaveEvent: (input: EventFormInput, existing?: BrainCampusEvent | null) => Promise<void>;
  onUpdateEvent: (nextEvent: BrainCampusEvent, toastMessage?: string) => Promise<void>;
  onDeleteEvent: (eventId: string) => Promise<void>;
  onShowToast?: (message: string, type: 'success' | 'info' | 'error') => void;
}

export const BrainCampusEventsTab: React.FC<BrainCampusEventsTabProps> = ({
  events = [],
  staffMaster = [],
  whatsappConfig,
  onSaveEvent,
  onUpdateEvent,
  onDeleteEvent,
  onShowToast
}) => {
  const todayStr = getLocalTodayDateStr();

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<BrainCampusEvent | null>(null);
  const [activeEventId, setActiveEventId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const activeEvents = useMemo(
    () => (events || []).filter((e) => e && !e.isArchived),
    [events]
  );

  const activeEvent = useMemo(
    () => activeEvents.find((e) => e.id === activeEventId) || null,
    [activeEvents, activeEventId]
  );

  const enriched = useMemo(
    () =>
      activeEvents.map((ev) => ({
        event: ev,
        summary: computeEventWorkflowSummary(ev, todayStr)
      })),
    [activeEvents, todayStr]
  );

  const kpis = useMemo(() => {
    let totalTasks = 0;
    let completedTasks = 0;
    let pendingTasks = 0;
    let overdueTasks = 0;
    let approvedEvents = 0;

    for (const row of enriched) {
      totalTasks += row.summary.totalTasks;
      completedTasks += row.summary.completedTasks;
      pendingTasks += row.summary.pendingTasks;
      overdueTasks += row.summary.overdueTasks;
      if (row.summary.allApprovalsCompleted) approvedEvents++;
    }

    return {
      totalEvents: enriched.length,
      approvedEvents,
      totalTasks,
      completedTasks,
      pendingTasks,
      overdueTasks
    };
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enriched
      .filter(({ event, summary }) => {
        if (categoryFilter !== 'ALL' && event.category !== categoryFilter) return false;
        if (statusFilter === 'OVERDUE' && summary.overdueTasks === 0) return false;
        if (statusFilter === 'PENDING_APPROVAL' && summary.allApprovalsCompleted) return false;
        if (statusFilter === 'APPROVED' && !summary.allApprovalsCompleted) return false;
        if (statusFilter === 'COMPLETED' && !summary.isFullyCompleted) return false;
        if (q) {
          const hay = [
            event.eventName,
            event.category,
            event.organisingDepartment,
            event.coordinatorName,
            event.facultyInCharge,
            event.venue,
            summary.currentApprovalStage,
            summary.nextPendingAction
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.event.eventDate.localeCompare(b.event.eventDate));
  }, [enriched, searchQuery, categoryFilter, statusFilter]);

  const handleOpenCreate = () => {
    setEditingEvent(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (ev: BrainCampusEvent) => {
    setEditingEvent(ev);
    setIsModalOpen(true);
  };

  const handleConfirmDelete = async (eventId: string) => {
    await onDeleteEvent(eventId);
    setConfirmDeleteId(null);
    if (activeEventId === eventId) {
      setActiveEventId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#ECEEF5] dark:border-slate-800 bg-[#F8F9FC] dark:bg-slate-900/70 px-4 py-3.5">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#6C47FF]" />
            Automated Event Approval &amp; Reminder Workflow
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Creating an event auto-generates all 7 institutional approval tasks, checklists, and reminders due 4 calendar days before the Event Date — synced directly to Task Manager and Reminders.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="px-4 py-2 rounded-xl bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Event / Trip
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] font-semibold text-slate-500">Total Events</div>
          <div className="text-xl font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
            {kpis.totalEvents}
          </div>
        </div>
        <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] font-semibold text-slate-500">Total Tasks</div>
          <div className="text-xl font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
            {kpis.totalTasks}
          </div>
        </div>
        <div className="p-3.5 rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20">
          <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">Completed Tasks</div>
          <div className="text-xl font-black text-emerald-700 dark:text-emerald-300 mt-0.5 tabular-nums">
            {kpis.completedTasks}
          </div>
        </div>
        <div className="p-3.5 rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20">
          <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">Pending Tasks</div>
          <div className="text-xl font-black text-amber-700 dark:text-amber-300 mt-0.5 tabular-nums">
            {kpis.pendingTasks}
          </div>
        </div>
        <div className="p-3.5 rounded-2xl border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20">
          <div className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">Overdue Tasks</div>
          <div className="text-xl font-black text-rose-700 dark:text-rose-300 mt-0.5 tabular-nums">
            {kpis.overdueTasks}
          </div>
        </div>
        <div className="p-3.5 rounded-2xl border border-[#6C47FF]/25 bg-[#F5F2FF]/60 dark:bg-indigo-950/25">
          <div className="text-[11px] font-semibold text-[#6C47FF] dark:text-indigo-300">Approvals Done</div>
          <div className="text-xl font-black text-[#6C47FF] dark:text-indigo-300 mt-0.5 tabular-nums">
            {kpis.approvedEvents}/{kpis.totalEvents}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search event name, department, coordinator, venue, or stage..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          <option value="ALL">All Categories</option>
          {EVENT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          <option value="ALL">All Statuses</option>
          <option value="PENDING_APPROVAL">Pending Approval (1–4)</option>
          <option value="APPROVED">Approvals Complete</option>
          <option value="OVERDUE">Has Overdue Tasks</option>
          <option value="COMPLETED">Fully Completed</option>
        </select>
      </div>

      {/* Events List / Dashboard */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/40 px-6 py-12 text-center space-y-3">
          <Calendar className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="text-sm font-bold text-slate-800 dark:text-slate-200">
            {activeEvents.length === 0
              ? 'No Brain Campus events created yet'
              : 'No events match your current filters'}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {activeEvents.length === 0
              ? 'Add your first Workshop, Seminar, FDP, Industrial Visit, Student Trip, or Competition to automatically generate all 7 approval tasks, checklists, and reminders.'
              : 'Try adjusting your search or filter selections.'}
          </p>
          {activeEvents.length === 0 && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="px-4 py-2 rounded-xl bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create First Event
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(({ event, summary }) => (
            <div
              key={event.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 hover:border-[#6C47FF]/50 transition-colors space-y-3.5"
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className="text-[#6C47FF] dark:text-indigo-300 uppercase tracking-wider">
                      {event.category}
                    </span>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {event.organisingDepartment}
                    </span>
                    {summary.dashboardApprovalConfirmed ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Dashboard Approved
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                        <Lock className="w-3 h-3" />
                        Poster Locked (Needs Dashboard Approval)
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveEventId(event.id)}
                    className="text-left text-base font-black text-slate-900 dark:text-white hover:text-[#6C47FF] cursor-pointer block truncate max-w-full"
                  >
                    {event.eventName}
                  </button>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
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
                    <span>
                      Coordinator: <strong className="text-slate-700 dark:text-slate-300">{event.coordinatorName}</strong>
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveEventId(event.id)}
                    className="px-3.5 py-2 rounded-xl bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    Open Workflow
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(event)}
                    title="Edit Event & Recalculate Dates"
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#6C47FF] hover:text-[#6C47FF] cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  {confirmDeleteId === event.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleConfirmDelete(event.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 text-[11px] font-semibold text-slate-500 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(event.id)}
                      title="Delete Event & Linked Tasks"
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:border-rose-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Dashboard Metrics Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-400">Tasks</div>
                  <div className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                    {summary.completedTasks}/{summary.totalTasks} Done
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-400">Pending / Overdue</div>
                  <div className="font-bold tabular-nums flex items-center gap-1.5">
                    <span className="text-amber-600">{summary.pendingTasks}</span>
                    <span className="text-slate-300">/</span>
                    <span className={summary.overdueTasks > 0 ? 'text-rose-600 inline-flex items-center gap-0.5' : 'text-slate-400'}>
                      {summary.overdueTasks > 0 && <AlertCircle className="w-3 h-3" />}
                      {summary.overdueTasks}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-400">Completion</div>
                  <div className="font-black text-[#6C47FF] dark:text-indigo-300 tabular-nums">
                    {summary.completionPercent}%
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1 lg:col-span-1">
                  <div className="text-[10px] font-semibold uppercase text-slate-400">Current Stage</div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {summary.currentApprovalStage}
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-[10px] font-semibold uppercase text-slate-400">Next Pending Action</div>
                  <div className="font-medium text-slate-700 dark:text-slate-300 truncate">
                    {summary.nextPendingAction}
                  </div>
                </div>
              </div>

              {/* Mini 7-Stage Pipeline Bar */}
              <div className="grid grid-cols-7 gap-1.5">
                {event.stages.map((st) => {
                  const eff = getEffectiveStageStatus(st, todayStr);
                  return (
                    <button
                      key={st.stageNumber}
                      type="button"
                      onClick={() => setActiveEventId(event.id)}
                      title={`Stage ${st.stageNumber}: ${st.title} (${eff})`}
                      className={`h-2 rounded-full cursor-pointer transition-opacity hover:opacity-80 ${
                        eff === 'COMPLETED'
                          ? 'bg-emerald-500'
                          : eff === 'OVERDUE'
                          ? 'bg-rose-500'
                          : eff === 'IN_PROGRESS'
                          ? 'bg-blue-500'
                          : eff === 'PENDING_APPROVAL'
                          ? 'bg-amber-400'
                          : eff === 'WAITING_DESIGN_TEAM'
                          ? 'bg-violet-400'
                          : 'bg-slate-200 dark:bg-slate-800'
                      }`}
                    />
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  1. Principal · 2. Jimry Sir · 3. BNCAT · 4. Final · 5. Poster · 6. Design F/U · 7. Execution
                </span>
                {summary.isFullyCompleted && (
                  <span className="inline-flex items-center gap-1 text-emerald-600 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Completed
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Event Modal */}
      <BrainCampusEventModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingEvent(null);
        }}
        editingEvent={editingEvent}
        staffMaster={staffMaster}
        onSave={onSaveEvent}
      />

      {/* Full Workflow Management Drawer */}
      <EventWorkflowDrawer
        event={activeEvent}
        isOpen={Boolean(activeEvent)}
        onClose={() => setActiveEventId(null)}
        staffMaster={staffMaster}
        whatsappConfig={whatsappConfig}
        onUpdateEvent={onUpdateEvent}
        onEditEventDetails={(ev) => {
          setEditingEvent(ev);
          setIsModalOpen(true);
        }}
        onShowToast={onShowToast}
      />
    </div>
  );
};
