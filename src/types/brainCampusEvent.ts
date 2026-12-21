export type BrainCampusEventCategory =
  | 'Workshop'
  | 'Seminar'
  | 'Conference'
  | 'FDP'
  | 'Industrial Visit'
  | 'Student Trip'
  | 'Competition'
  | 'Other';

export type EventWorkflowStatus =
  | 'NOT_STARTED'
  | 'IN_PROGRESS'
  | 'PENDING_APPROVAL'
  | 'WAITING_DESIGN_TEAM'
  | 'COMPLETED'
  | 'OVERDUE';

export interface EventChecklistItem {
  id: string;
  text: string;
  completed: boolean;
  completedAtIso?: string;
  completedBy?: string;
  isCustom?: boolean;
}

export interface EventDocumentRecord {
  id: string;
  name: string;
  size: string;
  type: string;
  url?: string;
  note?: string;
  uploadedAtIso: string;
  uploadedBy?: string;
}

export interface EventHistoryEntry {
  id: string;
  timestampIso: string;
  action:
    | 'EVENT_CREATED'
    | 'EVENT_UPDATED'
    | 'DATE_RECALCULATED'
    | 'WORKFLOW_GENERATED'
    | 'STATUS_CHANGED'
    | 'CHECKLIST_UPDATED'
    | 'CHECKLIST_MODIFIED'
    | 'ASSIGNEE_CHANGED'
    | 'DOCUMENT_ADDED'
    | 'DOCUMENT_REMOVED'
    | 'APPROVAL_CONFIRMED'
    | 'TASK_SYNCED';
  description: string;
  actor?: string;
  stageNumber?: number;
}

export interface EventWorkflowStage {
  stageNumber: number; // 1..7
  taskId: string; // Deterministic ID: TSK_BCE_{eventId}_S{stageNumber}
  reminderId: string; // Deterministic ID: REM_BCE_{eventId}_S{stageNumber}
  title: string;
  shortTitle: string;
  description: string;
  assigneeName: string;
  assigneeEmail?: string;
  assigneePhone?: string;
  status: EventWorkflowStatus;
  dueDate: string; // Auto-calculated: Event Date - 4 calendar days (YYYY-MM-DD)
  requiresDashboardApproval?: boolean;
  dashboardApprovalConfirmed?: boolean;
  checklist: EventChecklistItem[];
  documents: EventDocumentRecord[];
  startedAtIso?: string;
  completedAtIso?: string;
  updatedAtIso: string;
}

export interface BrainCampusEvent {
  id: string; // e.g., BCE_20261221_abc123
  ownerId: string;
  eventName: string;
  category: BrainCampusEventCategory;
  eventDate: string; // YYYY-MM-DD
  eventTime: string; // HH:mm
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
  taskDueDate: string; // Auto-calculated: Event Date - 4 calendar days
  stages: EventWorkflowStage[]; // Always 7 ordered stages
  history: EventHistoryEntry[]; // Bounded audit trail (max 250)
  isArchived?: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface EventWorkflowSummary {
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  overdueTasks: number;
  inProgressTasks: number;
  waitingDesignTasks: number;
  totalChecklistItems: number;
  completedChecklistItems: number;
  completionPercent: number;
  currentApprovalStage: string;
  currentStageNumber: number;
  nextPendingAction: string;
  allApprovalsCompleted: boolean; // Stages 1–4 completed
  dashboardApprovalConfirmed: boolean;
  isFullyCompleted: boolean;
}
