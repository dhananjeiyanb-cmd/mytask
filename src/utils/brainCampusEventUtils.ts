import {
  BrainCampusEvent,
  BrainCampusEventCategory,
  EventChecklistItem,
  EventDocumentRecord,
  EventHistoryEntry,
  EventWorkflowStage,
  EventWorkflowStatus,
  EventWorkflowSummary,
  NotificationItem,
  ReminderItem,
  Task,
  TaskStatus
} from '../types';
import { getLocalTodayDateStr } from './reminderUtils';

export const EVENT_CATEGORIES: BrainCampusEventCategory[] = [
  'Workshop',
  'Seminar',
  'Conference',
  'FDP',
  'Industrial Visit',
  'Student Trip',
  'Competition',
  'Other'
];

export const EVENT_WORKFLOW_STATUS_ORDER: EventWorkflowStatus[] = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'PENDING_APPROVAL',
  'WAITING_DESIGN_TEAM',
  'COMPLETED',
  'OVERDUE'
];

export const EVENT_STATUS_META: Record<
  EventWorkflowStatus,
  {
    label: string;
    taskStatus: TaskStatus;
    badgeClass: string;
    dotClass: string;
  }
> = {
  NOT_STARTED: {
    label: 'Not Started',
    taskStatus: 'NEW',
    badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    dotClass: 'bg-slate-400'
  },
  IN_PROGRESS: {
    label: 'In Progress',
    taskStatus: 'IN_PROGRESS',
    badgeClass: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800',
    dotClass: 'bg-blue-500'
  },
  PENDING_APPROVAL: {
    label: 'Pending Approval',
    taskStatus: 'PENDING',
    badgeClass: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    dotClass: 'bg-amber-500'
  },
  WAITING_DESIGN_TEAM: {
    label: 'Waiting for Designing Team',
    taskStatus: 'ON_HOLD',
    badgeClass: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300 border-violet-200 dark:border-violet-800',
    dotClass: 'bg-violet-500'
  },
  COMPLETED: {
    label: 'Completed',
    taskStatus: 'COMPLETED',
    badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    dotClass: 'bg-emerald-500'
  },
  OVERDUE: {
    label: 'Overdue',
    taskStatus: 'OVERDUE',
    badgeClass: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800',
    dotClass: 'bg-rose-500'
  }
};

export interface WorkflowStageTemplate {
  stageNumber: number;
  title: string;
  shortTitle: string;
  description: string;
  defaultStatus: EventWorkflowStatus;
  defaultAssigneeRole: 'COORDINATOR' | 'FACULTY' | 'DESIGN_TEAM';
  requiresDashboardApproval?: boolean;
  checklist: string[];
}

/**
 * Prescribed 7-stage Brain Campus Institutional Event Approval & Execution Workflow.
 * Exact titles and checklist items as specified.
 */
export const EVENT_WORKFLOW_TEMPLATES: WorkflowStageTemplate[] = [
  {
    stageNumber: 1,
    title: "Principal's Initial Approval",
    shortTitle: 'Principal Initial',
    description: "Prepare initial event proposal, obtain Principal's signature and permission, and upload the signed document.",
    defaultStatus: 'PENDING_APPROVAL',
    defaultAssigneeRole: 'COORDINATOR',
    checklist: [
      'Prepare event proposal.',
      'Prepare event details and objectives.',
      "Obtain Principal's initial signature.",
      'Obtain initial permission from the Principal.',
      'Upload signed approval document.'
    ]
  },
  {
    stageNumber: 2,
    title: "Jimry Sir's Approval",
    shortTitle: 'Jimry Sir Approval',
    description: 'Submit the proposal and detailed event agenda to Jimry Sir and upload approved documents.',
    defaultStatus: 'NOT_STARTED',
    defaultAssigneeRole: 'COORDINATOR',
    checklist: [
      'Submit the event proposal to Jimry Sir.',
      'Obtain necessary approval.',
      'Prepare the detailed event agenda.',
      'Submit the event agenda.',
      'Upload approval and agenda documents.'
    ]
  },
  {
    stageNumber: 3,
    title: 'BNCAT Principal Dashboard Entry',
    shortTitle: 'BNCAT Dashboard',
    description: 'Enter complete event details on the BNCAT Principal Dashboard, upload documents, and submit for approval.',
    defaultStatus: 'NOT_STARTED',
    defaultAssigneeRole: 'COORDINATOR',
    checklist: [
      'Login to BNCAT Principal Dashboard.',
      'Enter complete event details.',
      'Upload event proposal.',
      'Upload event agenda.',
      'Verify all submitted information.',
      'Submit the event for dashboard approval.'
    ]
  },
  {
    stageNumber: 4,
    title: 'Final Approval – Dashboard and Hard Copy',
    shortTitle: 'Final Approval',
    description: "Verify BNCAT dashboard approval, obtain ED Sir's and Secretary Ma'am's hard-copy approvals, and upload scans.",
    defaultStatus: 'NOT_STARTED',
    defaultAssigneeRole: 'COORDINATOR',
    checklist: [
      'Verify BNCAT Principal Dashboard approval.',
      "Obtain ED Sir's approval through hard-copy documentation.",
      "Obtain Secretary Ma'am's approval through hard-copy documentation.",
      'Upload scanned approval documents.',
      'Update final approval status.'
    ]
  },
  {
    stageNumber: 5,
    title: 'Poster Design',
    shortTitle: 'Poster Design',
    description: 'Verify dashboard approval, confirm handoff to the Designing Team, review corrections, and obtain final poster.',
    defaultStatus: 'WAITING_DESIGN_TEAM',
    defaultAssigneeRole: 'DESIGN_TEAM',
    requiresDashboardApproval: true,
    checklist: [
      'Verify event approval in BNCAT Principal Dashboard.',
      'Confirm automatic forwarding to the Designing Team.',
      'Share event details and requirements if requested.',
      'Share approved event agenda.',
      'Check poster content and corrections.',
      'Obtain final poster.'
    ]
  },
  {
    stageNumber: 6,
    title: 'Designing Team Follow-up',
    shortTitle: 'Design Follow-up',
    description: 'Follow up regularly with the Designing Team on poster preparation, modifications, and final delivery.',
    defaultStatus: 'WAITING_DESIGN_TEAM',
    defaultAssigneeRole: 'COORDINATOR',
    requiresDashboardApproval: true,
    checklist: [
      'Contact the Designing Team.',
      'Follow up on poster preparation.',
      'Check poster preparation status.',
      'Coordinate required modifications.',
      'Confirm final poster delivery.'
    ]
  },
  {
    stageNumber: 7,
    title: 'Event Execution',
    shortTitle: 'Event Execution',
    description: 'Confirm logistics and guests, conduct the event, gather attendance/photos, and submit completion report.',
    defaultStatus: 'NOT_STARTED',
    defaultAssigneeRole: 'FACULTY',
    checklist: [
      'Confirm event arrangements.',
      'Confirm resource persons / guests.',
      'Confirm venue and infrastructure.',
      'Confirm participant communication.',
      'Conduct the event as per the approved plan.',
      'Collect event photographs and attendance.',
      'Prepare event completion report.',
      'Upload supporting documents and event report.',
      'Mark the event as completed.'
    ]
  }
];

// ============================================================================
// Date & Reference Helpers (Strict UTC calendar math — zero DST shift)
// ============================================================================
const parseYMD = (dateStr: string): { y: number; m: number; d: number } | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m, d };
};

const formatYMD = (y: number, m: number, d: number): string =>
  `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

export const addCalendarDays = (dateYmd: string, deltaDays: number): string => {
  const p = parseYMD(dateYmd);
  if (!p) return dateYmd;
  const dt = new Date(Date.UTC(p.y, p.m - 1, p.d + deltaDays));
  return formatYMD(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
};

export const diffCalendarDays = (fromYmd: string, toYmd: string): number => {
  const a = parseYMD(fromYmd);
  const b = parseYMD(toYmd);
  if (!a || !b) return 0;
  return Math.round(
    (Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000
  );
};

/**
 * Mandatory rule: Task Due Date = Event Date - 4 Calendar Days
 * Example: 2026-12-30 -> 2026-12-26
 */
export const calculateEventTaskDueDate = (eventDateYmd: string): string => {
  return addCalendarDays(eventDateYmd, -4);
};

export const makeEventWorkflowTag = (eventId: string, stageNumber: number): string =>
  `BCEVENT:${eventId}:S${stageNumber}`;

export const extractEventWorkflowRef = (
  relatedEvent?: string
): { eventId: string; stageNumber: number } | null => {
  if (!relatedEvent) return null;
  const m = /^BCEVENT:([a-zA-Z0-9_-]+):S([1-7])$/.exec(relatedEvent.trim());
  if (!m) return null;
  return { eventId: m[1], stageNumber: Number(m[2]) };
};

export const isEventWorkflowTask = (task?: Pick<Task, 'id' | 'relatedEvent'> | null): boolean => {
  if (!task) return false;
  if (task.id && task.id.startsWith('TSK_BCE_')) return true;
  return Boolean(extractEventWorkflowRef(task.relatedEvent));
};

export const isEventWorkflowReminder = (reminder?: Pick<ReminderItem, 'id'> | null): boolean => {
  return Boolean(reminder?.id && reminder.id.startsWith('REM_BCE_'));
};

export const makeWorkflowTaskId = (eventId: string, stageNumber: number): string =>
  `TSK_BCE_${eventId}_S${stageNumber}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);

export const makeWorkflowReminderId = (eventId: string, stageNumber: number): string =>
  `REM_BCE_${eventId}_S${stageNumber}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);

export const generateBrainCampusEventId = (): string => {
  const datePart = getLocalTodayDateStr().replace(/-/g, '');
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `BCE_${datePart}_${rand}`;
};

export const makeHistoryEntry = (
  action: EventHistoryEntry['action'],
  description: string,
  options?: { actor?: string; stageNumber?: number }
): EventHistoryEntry => ({
  id: `HIS_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  timestampIso: new Date().toISOString(),
  action,
  description: description.slice(0, 500),
  ...(options?.actor ? { actor: options.actor.slice(0, 120) } : {}),
  ...(options?.stageNumber ? { stageNumber: options.stageNumber } : {})
});

export const appendEventHistory = (
  history: EventHistoryEntry[],
  entry: EventHistoryEntry
): EventHistoryEntry[] => [entry, ...(history || [])].slice(0, 250);

// ============================================================================
// Status Mapping & Dependency Enforcement
// ============================================================================
export const mapWorkflowStatusToTaskStatus = (status: EventWorkflowStatus): TaskStatus =>
  EVENT_STATUS_META[status]?.taskStatus || 'PENDING';

export const mapTaskStatusToWorkflowStatus = (
  taskStatus: TaskStatus,
  stageNumber: number
): EventWorkflowStatus => {
  switch (taskStatus) {
    case 'COMPLETED':
      return 'COMPLETED';
    case 'IN_PROGRESS':
      return 'IN_PROGRESS';
    case 'OVERDUE':
      return 'OVERDUE';
    case 'ON_HOLD':
      return stageNumber === 5 || stageNumber === 6 ? 'WAITING_DESIGN_TEAM' : 'PENDING_APPROVAL';
    case 'PENDING':
      return 'PENDING_APPROVAL';
    case 'NEW':
    case 'CANCELLED':
    default:
      return 'NOT_STARTED';
  }
};

export const isDashboardApprovalConfirmed = (event: BrainCampusEvent): boolean => {
  const stage3 = event.stages.find((s) => s.stageNumber === 3);
  const stage4 = event.stages.find((s) => s.stageNumber === 4);
  const stage5 = event.stages.find((s) => s.stageNumber === 5);
  return Boolean(
    stage3?.dashboardApprovalConfirmed ||
      stage4?.dashboardApprovalConfirmed ||
      stage5?.dashboardApprovalConfirmed
  );
};

export interface StageGateResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Enforce strict sequential approval workflow & explicit BNCAT Dashboard approval gate for Poster Design.
 * Never auto-completes any approval.
 */
export const canCompleteStage = (
  event: BrainCampusEvent,
  stageNumber: number
): StageGateResult => {
  if (stageNumber <= 1) return { allowed: true };

  // Poster Design & Designing Team Follow-up explicitly require dashboard approval first
  if (stageNumber === 5 || stageNumber === 6) {
    const stage3 = event.stages.find((s) => s.stageNumber === 3);
    if (!stage3 || stage3.status !== 'COMPLETED') {
      return {
        allowed: false,
        reason: 'Complete Stage 3 (BNCAT Principal Dashboard Entry) before finalizing Poster Design.'
      };
    }
    if (!isDashboardApprovalConfirmed(event)) {
      return {
        allowed: false,
        reason:
          'Poster Design must remain pending until BNCAT Principal Dashboard approval is confirmed.'
      };
    }
    if (stageNumber === 6) {
      const stage5 = event.stages.find((s) => s.stageNumber === 5);
      if (!stage5 || stage5.status !== 'COMPLETED') {
        return {
          allowed: false,
          reason: 'Complete Stage 5 (Poster Design) before completing Designing Team Follow-up.'
        };
      }
    }
    return { allowed: true };
  }

  const prevStage = event.stages.find((s) => s.stageNumber === stageNumber - 1);
  if (!prevStage || prevStage.status !== 'COMPLETED') {
    return {
      allowed: false,
      reason: `Complete Stage ${stageNumber - 1} (${prevStage?.title || 'Previous Stage'}) first to follow the approval sequence.`
    };
  }

  return { allowed: true };
};

export const getEffectiveStageStatus = (
  stage: EventWorkflowStage,
  todayStr = getLocalTodayDateStr()
): EventWorkflowStatus => {
  if (stage.status === 'COMPLETED') return 'COMPLETED';
  if (stage.dueDate && stage.dueDate < todayStr) return 'OVERDUE';
  return stage.status;
};

// ============================================================================
// Event Factory & Automatic Date Recalculation
// ============================================================================
export interface EventFormInput {
  id?: string;
  eventName: string;
  category: BrainCampusEventCategory;
  eventDate: string;
  eventTime: string;
  venue: string;
  organisingDepartment: string;
  coordinatorName: string;
  coordinatorEmail?: string;
  coordinatorPhone?: string;
  facultyInCharge: string;
  facultyEmail?: string;
  facultyPhone?: string;
  expectedParticipants: number;
  description: string;
  agenda: string;
  documents: EventDocumentRecord[];
}

export const createBrainCampusEventRecord = (
  input: EventFormInput,
  ownerId: string,
  actorName?: string
): BrainCampusEvent => {
  const id = input.id || generateBrainCampusEventId();
  const nowIso = new Date().toISOString();
  const taskDueDate = calculateEventTaskDueDate(input.eventDate);
  const todayStr = getLocalTodayDateStr();

  const stages: EventWorkflowStage[] = EVENT_WORKFLOW_TEMPLATES.map((tpl) => {
    let assigneeName = input.coordinatorName || 'Event Coordinator';
    let assigneeEmail = input.coordinatorEmail;
    let assigneePhone = input.coordinatorPhone;

    if (tpl.defaultAssigneeRole === 'FACULTY') {
      assigneeName = input.facultyInCharge || input.coordinatorName || 'Faculty In-charge';
      assigneeEmail = input.facultyEmail || input.coordinatorEmail;
      assigneePhone = input.facultyPhone || input.coordinatorPhone;
    } else if (tpl.defaultAssigneeRole === 'DESIGN_TEAM') {
      assigneeName = 'Designing Team';
      assigneeEmail = input.coordinatorEmail;
      assigneePhone = input.coordinatorPhone;
    }

    const checklist: EventChecklistItem[] = tpl.checklist.map((text, idx) => ({
      id: `CHK_${tpl.stageNumber}_${idx + 1}`,
      text,
      completed: false
    }));

    const initialStatus: EventWorkflowStatus =
      taskDueDate < todayStr ? 'OVERDUE' : tpl.defaultStatus;

    return {
      stageNumber: tpl.stageNumber,
      taskId: makeWorkflowTaskId(id, tpl.stageNumber),
      reminderId: makeWorkflowReminderId(id, tpl.stageNumber),
      title: tpl.title,
      shortTitle: tpl.shortTitle,
      description: tpl.description,
      assigneeName,
      ...(assigneeEmail ? { assigneeEmail } : {}),
      ...(assigneePhone ? { assigneePhone } : {}),
      status: initialStatus,
      dueDate: taskDueDate,
      requiresDashboardApproval: Boolean(tpl.requiresDashboardApproval),
      dashboardApprovalConfirmed: false,
      checklist,
      documents: [],
      updatedAtIso: nowIso
    };
  });

  const history: EventHistoryEntry[] = [
    makeHistoryEntry(
      'WORKFLOW_GENERATED',
      `Automatically generated 7 approval workflow tasks with due date ${taskDueDate} (Event Date ${input.eventDate} – 4 calendar days).`,
      { actor: actorName || input.coordinatorName }
    ),
    makeHistoryEntry(
      'EVENT_CREATED',
      `Event "${input.eventName}" (${input.category}) scheduled for ${input.eventDate} at ${input.venue}.`,
      { actor: actorName || input.coordinatorName }
    )
  ];

  return {
    id,
    ownerId,
    eventName: input.eventName.trim(),
    category: input.category,
    eventDate: input.eventDate,
    eventTime: input.eventTime || '09:30',
    venue: input.venue.trim(),
    organisingDepartment: input.organisingDepartment.trim(),
    coordinatorName: input.coordinatorName.trim(),
    ...(input.coordinatorEmail?.trim() ? { coordinatorEmail: input.coordinatorEmail.trim() } : {}),
    ...(input.coordinatorPhone?.trim() ? { coordinatorPhone: input.coordinatorPhone.trim() } : {}),
    facultyInCharge: input.facultyInCharge.trim(),
    ...(input.facultyEmail?.trim() ? { facultyEmail: input.facultyEmail.trim() } : {}),
    ...(input.facultyPhone?.trim() ? { facultyPhone: input.facultyPhone.trim() } : {}),
    expectedParticipants: Math.max(0, Math.round(Number(input.expectedParticipants) || 0)),
    description: input.description.trim(),
    agenda: input.agenda.trim(),
    documents: input.documents || [],
    taskDueDate,
    stages,
    history,
    isArchived: false,
    createdAtIso: nowIso,
    updatedAtIso: nowIso
  };
};

/**
 * Updates an event's fields and recalculates all 7 task due dates whenever eventDate changes.
 * Strictly preserves completed checklist items, uploaded documents, completion timestamps, and history.
 */
export const updateBrainCampusEventDetails = (
  existing: BrainCampusEvent,
  patch: Omit<EventFormInput, 'id'>,
  actorName?: string
): BrainCampusEvent => {
  const nowIso = new Date().toISOString();
  const todayStr = getLocalTodayDateStr();
  const dateChanged = patch.eventDate !== existing.eventDate;
  const newTaskDueDate = calculateEventTaskDueDate(patch.eventDate);

  const stages = existing.stages.map((stage) => {
    let nextStatus = stage.status;
    if (dateChanged && stage.status !== 'COMPLETED') {
      if (newTaskDueDate < todayStr) {
        nextStatus = 'OVERDUE';
      } else if (stage.status === 'OVERDUE') {
        const tpl = EVENT_WORKFLOW_TEMPLATES.find((t) => t.stageNumber === stage.stageNumber);
        nextStatus = tpl?.defaultStatus || 'PENDING_APPROVAL';
      }
    }
    return {
      ...stage,
      dueDate: newTaskDueDate,
      status: nextStatus,
      updatedAtIso: nowIso
    };
  });

  let history = appendEventHistory(
    existing.history,
    makeHistoryEntry(
      'EVENT_UPDATED',
      `Updated event details for "${patch.eventName.trim()}".`,
      { actor: actorName || patch.coordinatorName }
    )
  );

  if (dateChanged) {
    history = appendEventHistory(
      history,
      makeHistoryEntry(
        'DATE_RECALCULATED',
        `Event date changed from ${existing.eventDate} to ${patch.eventDate}. Recalculated all 7 workflow task due dates to ${newTaskDueDate} (Event Date – 4 calendar days). Completed checklist history preserved.`,
        { actor: actorName || patch.coordinatorName }
      )
    );
  }

  return {
    ...existing,
    eventName: patch.eventName.trim(),
    category: patch.category,
    eventDate: patch.eventDate,
    eventTime: patch.eventTime || existing.eventTime,
    venue: patch.venue.trim(),
    organisingDepartment: patch.organisingDepartment.trim(),
    coordinatorName: patch.coordinatorName.trim(),
    ...(patch.coordinatorEmail?.trim() ? { coordinatorEmail: patch.coordinatorEmail.trim() } : { coordinatorEmail: undefined }),
    ...(patch.coordinatorPhone?.trim() ? { coordinatorPhone: patch.coordinatorPhone.trim() } : { coordinatorPhone: undefined }),
    facultyInCharge: patch.facultyInCharge.trim(),
    ...(patch.facultyEmail?.trim() ? { facultyEmail: patch.facultyEmail.trim() } : { facultyEmail: undefined }),
    ...(patch.facultyPhone?.trim() ? { facultyPhone: patch.facultyPhone.trim() } : { facultyPhone: undefined }),
    expectedParticipants: Math.max(0, Math.round(Number(patch.expectedParticipants) || 0)),
    description: patch.description.trim(),
    agenda: patch.agenda.trim(),
    documents: patch.documents || existing.documents,
    taskDueDate: newTaskDueDate,
    stages,
    history,
    updatedAtIso: nowIso
  };
};

// ============================================================================
// Sync Builders: Event Stage <-> Task Manager Task & Reminder Module Item
// ============================================================================
export const buildWorkflowTask = (
  event: BrainCampusEvent,
  stage: EventWorkflowStage,
  existingTask?: Task
): Task => {
  const todayStr = getLocalTodayDateStr();
  const effectiveStatus = getEffectiveStageStatus(stage, todayStr);
  const doneCount = stage.checklist.filter((c) => c.completed).length;
  const totalCount = stage.checklist.length;
  const checklistPreview = stage.checklist
    .map((c) => `${c.completed ? '[x]' : '[ ]'} ${c.text}`)
    .join('\n');

  const desc = [
    `Brain Campus Event Approval Workflow · Stage ${stage.stageNumber}/7`,
    `Event: ${event.eventName} (${event.category})`,
    `Event Date: ${event.eventDate} at ${event.eventTime} · Venue: ${event.venue}`,
    `Department: ${event.organisingDepartment} · Coordinator: ${event.coordinatorName}`,
    `Auto Due Date: ${stage.dueDate} (Event Date – 4 calendar days)`,
    `Workflow Status: ${EVENT_STATUS_META[effectiveStatus].label}`,
    '',
    stage.description,
    '',
    `Checklist (${doneCount}/${totalCount} completed):`,
    checklistPreview
  ].join('\n');

  const taskStatus = mapWorkflowStatusToTaskStatus(effectiveStatus);
  const mergedAttachments = stage.documents.map((d) => ({
    id: d.id,
    name: d.name,
    size: d.size,
    type: d.type,
    ...(d.url ? { url: d.url } : {}),
    uploadedAt: d.uploadedAtIso
  }));

  return {
    id: stage.taskId,
    title: `[Event Approval ${stage.stageNumber}/7] ${stage.title} — ${event.eventName}`.slice(0, 480),
    description: desc.slice(0, 19500),
    category: 'INSTITUTIONAL_WORK',
    subcategory: 'Department Events',
    priority: effectiveStatus === 'OVERDUE' ? 'CRITICAL' : stage.stageNumber <= 4 ? 'HIGH' : 'MEDIUM',
    status: taskStatus,
    assignedTo: stage.assigneeName,
    assignedEmail: stage.assigneeEmail,
    assignedPhone: stage.assigneePhone,
    createdDate: existingTask?.createdDate || event.createdAtIso.slice(0, 10) || todayStr,
    startDate: event.createdAtIso.slice(0, 10) || todayStr,
    dueDate: stage.dueDate,
    reminderDate: addCalendarDays(stage.dueDate, -2),
    completionDate: stage.completedAtIso ? stage.completedAtIso.slice(0, 10) : undefined,
    estimatedTimeHours: existingTask?.estimatedTimeHours ?? 1,
    actualTimeHours: existingTask?.actualTimeHours,
    followUpRequired: stage.stageNumber === 6 || effectiveStatus === 'PENDING_APPROVAL' || effectiveStatus === 'WAITING_DESIGN_TEAM',
    followUpDate: addCalendarDays(stage.dueDate, -1),
    relatedOrganization: event.organisingDepartment,
    relatedEvent: makeEventWorkflowTag(event.id, stage.stageNumber),
    notes: existingTask?.notes || [],
    attachments: mergedAttachments.slice(0, 50),
    workSessions: existingTask?.workSessions || [],
    activityLogs: existingTask?.activityLogs || [
      {
        id: `act_bce_${Date.now()}_${stage.stageNumber}`,
        timestamp: new Date().toLocaleString(),
        action: 'Created',
        description: `Auto-generated Stage ${stage.stageNumber}/7 for event "${event.eventName}" (Due ${stage.dueDate} = Event Date – 4 days).`
      }
    ],
    recurrence: 'NONE',
    isArchived: Boolean(event.isArchived)
  };
};

export const buildWorkflowReminder = (
  event: BrainCampusEvent,
  stage: EventWorkflowStage,
  existingReminder?: ReminderItem
): ReminderItem => {
  const nowIso = new Date().toISOString();
  const r2Days = addCalendarDays(stage.dueDate, -2);
  const r1Day = addCalendarDays(stage.dueDate, -1);
  const effectiveStatus = getEffectiveStageStatus(stage);
  const doneCount = stage.checklist.filter((c) => c.completed).length;

  return {
    id: stage.reminderId,
    type: 'GENERAL',
    title: `[Event ${stage.stageNumber}/7] ${stage.title} — ${event.eventName}`.slice(0, 290),
    personName: stage.assigneeName,
    relation: `${event.category} · ${event.organisingDepartment}`.slice(0, 120),
    date: stage.dueDate,
    time: '09:00',
    allDay: false,
    recurrence: 'NONE',
    popupMinutesBefore: 2880, // 2 days before due date
    sendEmailReminder: Boolean(stage.assigneeEmail),
    phone: stage.assigneePhone || event.coordinatorPhone,
    whatsappNumber: stage.assigneePhone || event.coordinatorPhone,
    email: stage.assigneeEmail || event.coordinatorEmail,
    notes: [
      `Event: ${event.eventName} (${event.eventDate} ${event.eventTime}) · Venue: ${event.venue}`,
      `Coordinator: ${event.coordinatorName} | Assigned: ${stage.assigneeName}`,
      `Status: ${EVENT_STATUS_META[effectiveStatus].label} (${doneCount}/${stage.checklist.length} checklist items)`,
      `Auto Due Date: ${stage.dueDate} (Event Date – 4 calendar days)`,
      `Reminder Schedule: 2 days before (${r2Days}) · 1 day before (${r1Day}) · On due date (${stage.dueDate}) · Overdue alerts`
    ].join('\n').slice(0, 4900),
    isCompleted: stage.status === 'COMPLETED',
    createdAt: existingReminder?.createdAt || nowIso,
    updatedAt: nowIso
  };
};

// ============================================================================
// Dashboard Summary & Real-time Reminder Notifications
// ============================================================================
export const computeEventWorkflowSummary = (
  event: BrainCampusEvent,
  todayStr = getLocalTodayDateStr()
): EventWorkflowSummary => {
  const totalTasks = event.stages.length;
  let completedTasks = 0;
  let overdueTasks = 0;
  let inProgressTasks = 0;
  let waitingDesignTasks = 0;
  let totalChecklistItems = 0;
  let completedChecklistItems = 0;

  let currentStage: EventWorkflowStage | undefined;

  for (const stage of event.stages) {
    const eff = getEffectiveStageStatus(stage, todayStr);
    totalChecklistItems += stage.checklist.length;
    completedChecklistItems += stage.checklist.filter((c) => c.completed).length;

    if (eff === 'COMPLETED') {
      completedTasks++;
    } else {
      if (!currentStage) currentStage = stage;
      if (eff === 'OVERDUE') overdueTasks++;
      else if (eff === 'IN_PROGRESS') inProgressTasks++;
      else if (eff === 'WAITING_DESIGN_TEAM') waitingDesignTasks++;
    }
  }

  const pendingTasks = totalTasks - completedTasks;
  const approvalStages = event.stages.filter((s) => s.stageNumber <= 4);
  const allApprovalsCompleted = approvalStages.every((s) => s.status === 'COMPLETED');
  const dashboardConfirmed = isDashboardApprovalConfirmed(event);

  const completionPercent =
    totalChecklistItems > 0
      ? Math.round((completedChecklistItems / totalChecklistItems) * 100)
      : totalTasks > 0
      ? Math.round((completedTasks / totalTasks) * 100)
      : 0;

  const firstPendingItem = currentStage?.checklist.find((c) => !c.completed);
  const isFullyCompleted = completedTasks === totalTasks && totalTasks > 0;

  let currentApprovalStage = isFullyCompleted
    ? 'All Stages Completed'
    : currentStage
    ? `Stage ${currentStage.stageNumber}: ${currentStage.title}`
    : 'Not Started';

  let nextPendingAction = isFullyCompleted
    ? 'Event completed & all records archived'
    : firstPendingItem
    ? firstPendingItem.text
    : currentStage
    ? `Update status for ${currentStage.title}`
    : 'Review workflow stages';

  if (
    currentStage &&
    (currentStage.stageNumber === 5 || currentStage.stageNumber === 6) &&
    !dashboardConfirmed
  ) {
    nextPendingAction = 'Waiting for BNCAT Principal Dashboard approval confirmation';
  }

  return {
    totalTasks,
    completedTasks,
    pendingTasks,
    overdueTasks,
    inProgressTasks,
    waitingDesignTasks,
    totalChecklistItems,
    completedChecklistItems,
    completionPercent,
    currentApprovalStage,
    currentStageNumber: currentStage?.stageNumber || 7,
    nextPendingAction,
    allApprovalsCompleted,
    dashboardApprovalConfirmed: dashboardConfirmed,
    isFullyCompleted
  };
};

/**
 * Generates all required real-time event workflow alerts for the Notification Drawer:
 * - Newly assigned task alert
 * - 2 days before due date
 * - 1 day before due date
 * - On due date
 * - Overdue incomplete tasks
 * - Coordinator pending approvals alert
 * - Coordinator all-approvals-completed alert
 */
export const generateEventWorkflowNotifications = (
  events: BrainCampusEvent[],
  todayStr = getLocalTodayDateStr()
): NotificationItem[] => {
  const alerts: NotificationItem[] = [];

  for (const ev of events || []) {
    if (!ev || ev.isArchived) continue;
    const summary = computeEventWorkflowSummary(ev, todayStr);

    // Notify coordinator when ALL approval stages (1–4) are completed
    if (summary.allApprovalsCompleted && !summary.isFullyCompleted) {
      alerts.push({
        id: `bce-all-approved-${ev.id}`,
        taskId: ev.stages[4]?.taskId || ev.stages[0]?.taskId || ev.id,
        title: `All Approvals Completed: ${ev.eventName}`,
        type: 'EVENT_DATE',
        message: `Coordinator ${ev.coordinatorName}: Stages 1–4 are complete! Ready for Poster Design & Event Execution (${ev.eventDate}).`,
        timestamp: 'Ready',
        isRead: false,
        severity: 'success'
      });
    }

    // Notify coordinator about pending approvals (Stages 1–4)
    const pendingApprovals = ev.stages.filter(
      (s) => s.stageNumber <= 4 && s.status !== 'COMPLETED'
    );
    if (pendingApprovals.length > 0) {
      const daysToDue = diffCalendarDays(todayStr, ev.taskDueDate);
      alerts.push({
        id: `bce-coord-pending-${ev.id}`,
        taskId: pendingApprovals[0].taskId,
        title: `Pending Approvals (${pendingApprovals.length}/4): ${ev.eventName}`,
        type: 'FOLLOW_UP_DUE',
        message: `Coordinator ${ev.coordinatorName}: Next stage is "${pendingApprovals[0].title}". Task due ${ev.taskDueDate} (${daysToDue < 0 ? `${Math.abs(daysToDue)}d overdue` : daysToDue === 0 ? 'today' : `in ${daysToDue}d`}).`,
        timestamp: daysToDue < 0 ? 'Overdue' : daysToDue === 0 ? 'Today' : `Due ${ev.taskDueDate}`,
        isRead: false,
        severity: daysToDue < 0 ? 'critical' : daysToDue <= 2 ? 'warning' : 'info'
      });
    }

    // Per-stage due-date triggers: 2d before, 1d before, due date, overdue, and newly assigned
    for (const stage of ev.stages) {
      if (stage.status === 'COMPLETED') continue;
      const daysUntilDue = diffCalendarDays(todayStr, stage.dueDate);

      if (daysUntilDue < 0) {
        alerts.push({
          id: `bce-overdue-${stage.taskId}`,
          taskId: stage.taskId,
          title: `Overdue (${Math.abs(daysUntilDue)}d): ${stage.shortTitle} — ${ev.eventName}`,
          type: 'OVERDUE',
          message: `Assigned to ${stage.assigneeName} · Due ${stage.dueDate} (Event ${ev.eventDate}). Please complete pending checklist items.`,
          timestamp: `${Math.abs(daysUntilDue)}d overdue`,
          isRead: false,
          severity: 'critical'
        });
      } else if (daysUntilDue === 0) {
        alerts.push({
          id: `bce-due-today-${stage.taskId}`,
          taskId: stage.taskId,
          title: `Due Today: ${stage.shortTitle} — ${ev.eventName}`,
          type: 'DUE_TODAY',
          message: `Assigned to ${stage.assigneeName} · Task due today (${stage.dueDate}) for event on ${ev.eventDate}.`,
          timestamp: 'Due Today',
          isRead: false,
          severity: 'warning'
        });
      } else if (daysUntilDue === 1) {
        alerts.push({
          id: `bce-due-1d-${stage.taskId}`,
          taskId: stage.taskId,
          title: `1 Day Left: ${stage.shortTitle} — ${ev.eventName}`,
          type: 'DUE_TOMORROW',
          message: `Assigned to ${stage.assigneeName} · Due tomorrow (${stage.dueDate}) for event on ${ev.eventDate}.`,
          timestamp: 'Tomorrow',
          isRead: false,
          severity: 'warning'
        });
      } else if (daysUntilDue === 2) {
        alerts.push({
          id: `bce-due-2d-${stage.taskId}`,
          taskId: stage.taskId,
          title: `2 Days Left: ${stage.shortTitle} — ${ev.eventName}`,
          type: 'REMINDER',
          message: `Assigned to ${stage.assigneeName} · Due ${stage.dueDate} (Event Date ${ev.eventDate} – 4 days).`,
          timestamp: 'In 2 days',
          isRead: false,
          severity: 'info'
        });
      } else if (
        ev.createdAtIso &&
        diffCalendarDays(ev.createdAtIso.slice(0, 10), todayStr) === 0 &&
        stage.stageNumber === 1
      ) {
        alerts.push({
          id: `bce-assigned-${stage.taskId}`,
          taskId: stage.taskId,
          title: `Workflow Assigned: ${ev.eventName}`,
          type: 'REMINDER',
          message: `7 approval tasks generated & assigned starting with ${stage.assigneeName}. Auto due date: ${stage.dueDate}.`,
          timestamp: 'New',
          isRead: false,
          severity: 'info'
        });
      }
    }
  }

  return alerts;
};
