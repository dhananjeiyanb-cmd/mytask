import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  BrainCampusEvent,
  BrainCampusEventCategory,
  EventDocumentRecord,
  EventHistoryEntry,
  EventWorkflowStage
} from '../types';

const MAX_EVENTS_QUERY = 250;
export const LOCAL_BC_EVENTS_KEY = 'exec_portal_brain_campus_events_v1';

const VALID_CATEGORIES = new Set<BrainCampusEventCategory>([
  'Workshop',
  'Seminar',
  'Conference',
  'FDP',
  'Industrial Visit',
  'Student Trip',
  'Competition',
  'Other'
]);

const clampStr = (val: unknown, maxLen: number, fallback = ''): string => {
  const s = typeof val === 'string' ? val.trim() : '';
  return s.length > maxLen ? s.slice(0, maxLen) : s || fallback;
};

const clampNonEmpty = (val: unknown, maxLen: number, fallback: string): string => {
  const s = typeof val === 'string' ? val.trim() : '';
  const out = s || fallback;
  return out.length > maxLen ? out.slice(0, maxLen) : out;
};

export const sanitizeEventId = (raw: string): string => {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `BCE_${Date.now()}`;
};

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function sanitizeDocuments(docs: EventDocumentRecord[] = []): EventDocumentRecord[] {
  return (docs || [])
    .filter((d) => d && d.name)
    .slice(0, 50)
    .map((d) => ({
      id: clampNonEmpty(d.id, 100, `DOC_${Date.now()}`),
      name: clampNonEmpty(d.name, 200, 'Document'),
      size: clampStr(d.size, 40, 'Metadata'),
      type: clampStr(d.type, 100, 'file'),
      ...(d.url ? { url: clampStr(d.url, 1000) } : {}),
      ...(d.note ? { note: clampStr(d.note, 300) } : {}),
      uploadedAtIso: clampNonEmpty(d.uploadedAtIso, 64, new Date().toISOString()),
      ...(d.uploadedBy ? { uploadedBy: clampStr(d.uploadedBy, 120) } : {})
    }));
}

function sanitizeStages(stages: EventWorkflowStage[] = []): EventWorkflowStage[] {
  return (stages || []).slice(0, 7).map((s) => ({
    stageNumber: s.stageNumber,
    taskId: clampNonEmpty(s.taskId, 128, `TSK_BCE_S${s.stageNumber}`),
    reminderId: clampNonEmpty(s.reminderId, 128, `REM_BCE_S${s.stageNumber}`),
    title: clampNonEmpty(s.title, 200, `Stage ${s.stageNumber}`),
    shortTitle: clampNonEmpty(s.shortTitle, 80, `Stage ${s.stageNumber}`),
    description: clampStr(s.description, 1000, ''),
    assigneeName: clampNonEmpty(s.assigneeName, 200, 'Event Coordinator'),
    ...(s.assigneeEmail ? { assigneeEmail: clampStr(s.assigneeEmail, 320) } : {}),
    ...(s.assigneePhone ? { assigneePhone: clampStr(s.assigneePhone, 64) } : {}),
    status: s.status,
    dueDate: clampNonEmpty(s.dueDate, 32, new Date().toISOString().slice(0, 10)),
    requiresDashboardApproval: Boolean(s.requiresDashboardApproval),
    dashboardApprovalConfirmed: Boolean(s.dashboardApprovalConfirmed),
    checklist: (s.checklist || []).slice(0, 40).map((c) => ({
      id: clampNonEmpty(c.id, 100, `CHK_${s.stageNumber}`),
      text: clampNonEmpty(c.text, 400, 'Checklist item'),
      completed: Boolean(c.completed),
      ...(c.completedAtIso ? { completedAtIso: clampStr(c.completedAtIso, 64) } : {}),
      ...(c.completedBy ? { completedBy: clampStr(c.completedBy, 120) } : {}),
      ...(c.isCustom ? { isCustom: true } : {})
    })),
    documents: sanitizeDocuments(s.documents),
    ...(s.startedAtIso ? { startedAtIso: clampStr(s.startedAtIso, 64) } : {}),
    ...(s.completedAtIso ? { completedAtIso: clampStr(s.completedAtIso, 64) } : {}),
    updatedAtIso: clampNonEmpty(s.updatedAtIso, 64, new Date().toISOString())
  }));
}

function sanitizeHistory(history: EventHistoryEntry[] = []): EventHistoryEntry[] {
  return (history || []).slice(0, 250).map((h) => ({
    id: clampNonEmpty(h.id, 100, `HIS_${Date.now()}`),
    timestampIso: clampNonEmpty(h.timestampIso, 64, new Date().toISOString()),
    action: h.action,
    description: clampStr(h.description, 500, ''),
    ...(h.actor ? { actor: clampStr(h.actor, 120) } : {}),
    ...(h.stageNumber ? { stageNumber: h.stageNumber } : {})
  }));
}

function buildEventPayload(
  event: BrainCampusEvent,
  uid: string,
  forUpdate: boolean
): Record<string, unknown> {
  const safeId = sanitizeEventId(event.id);
  const nowIso = new Date().toISOString();

  const payload: Record<string, unknown> = {
    id: safeId,
    ownerId: uid,
    eventName: clampNonEmpty(event.eventName, 300, 'Untitled Event'),
    category: VALID_CATEGORIES.has(event.category) ? event.category : 'Other',
    eventDate: clampNonEmpty(event.eventDate, 32, nowIso.slice(0, 10)),
    eventTime: clampStr(event.eventTime, 16, '09:30'),
    venue: clampStr(event.venue, 300, ''),
    organisingDepartment: clampStr(event.organisingDepartment, 200, ''),
    coordinatorName: clampStr(event.coordinatorName, 200, ''),
    ...(event.coordinatorEmail ? { coordinatorEmail: clampStr(event.coordinatorEmail, 320) } : {}),
    ...(event.coordinatorPhone ? { coordinatorPhone: clampStr(event.coordinatorPhone, 64) } : {}),
    facultyInCharge: clampStr(event.facultyInCharge, 200, ''),
    ...(event.facultyEmail ? { facultyEmail: clampStr(event.facultyEmail, 320) } : {}),
    ...(event.facultyPhone ? { facultyPhone: clampStr(event.facultyPhone, 64) } : {}),
    expectedParticipants: Math.max(0, Math.min(100000, Math.round(Number(event.expectedParticipants) || 0))),
    description: clampStr(event.description, 10000, ''),
    agenda: clampStr(event.agenda, 15000, ''),
    documents: sanitizeDocuments(event.documents),
    taskDueDate: clampNonEmpty(event.taskDueDate, 32, event.eventDate || nowIso.slice(0, 10)),
    stages: sanitizeStages(event.stages),
    history: sanitizeHistory(event.history),
    isArchived: Boolean(event.isArchived),
    updatedAtIso: nowIso,
    updatedAt: serverTimestamp()
  };

  if (!forUpdate) {
    payload.createdAtIso = event.createdAtIso || nowIso;
    payload.createdAt = serverTimestamp();
  }

  return stripUndefined(payload);
}

function mapDocToEvent(id: string, data: Record<string, unknown>, ownerId: string): BrainCampusEvent {
  return {
    id: typeof data.id === 'string' ? data.id : id,
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : ownerId,
    eventName: typeof data.eventName === 'string' ? data.eventName : 'Untitled Event',
    category: VALID_CATEGORIES.has(data.category as BrainCampusEventCategory)
      ? (data.category as BrainCampusEventCategory)
      : 'Other',
    eventDate: typeof data.eventDate === 'string' ? data.eventDate : '',
    eventTime: typeof data.eventTime === 'string' ? data.eventTime : '09:30',
    venue: typeof data.venue === 'string' ? data.venue : '',
    organisingDepartment: typeof data.organisingDepartment === 'string' ? data.organisingDepartment : '',
    coordinatorName: typeof data.coordinatorName === 'string' ? data.coordinatorName : '',
    coordinatorEmail: typeof data.coordinatorEmail === 'string' ? data.coordinatorEmail : undefined,
    coordinatorPhone: typeof data.coordinatorPhone === 'string' ? data.coordinatorPhone : undefined,
    facultyInCharge: typeof data.facultyInCharge === 'string' ? data.facultyInCharge : '',
    facultyEmail: typeof data.facultyEmail === 'string' ? data.facultyEmail : undefined,
    facultyPhone: typeof data.facultyPhone === 'string' ? data.facultyPhone : undefined,
    expectedParticipants: typeof data.expectedParticipants === 'number' ? data.expectedParticipants : 0,
    description: typeof data.description === 'string' ? data.description : '',
    agenda: typeof data.agenda === 'string' ? data.agenda : '',
    documents: Array.isArray(data.documents) ? (data.documents as EventDocumentRecord[]) : [],
    taskDueDate: typeof data.taskDueDate === 'string' ? data.taskDueDate : '',
    stages: Array.isArray(data.stages) ? (data.stages as EventWorkflowStage[]) : [],
    history: Array.isArray(data.history) ? (data.history as EventHistoryEntry[]) : [],
    isArchived: Boolean(data.isArchived),
    createdAtIso: typeof data.createdAtIso === 'string' ? data.createdAtIso : new Date().toISOString(),
    updatedAtIso: typeof data.updatedAtIso === 'string' ? data.updatedAtIso : new Date().toISOString()
  };
}

export function subscribeToBrainCampusEvents(
  uid: string,
  onUpdate: (events: BrainCampusEvent[]) => void,
  onError?: (err: Error) => void
) {
  const path = `users/${uid}/brainCampusEvents`;
  const q = query(
    collection(db, 'users', uid, 'brainCampusEvents'),
    orderBy('eventDate', 'asc'),
    limit(MAX_EVENTS_QUERY)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: BrainCampusEvent[] = [];
      snapshot.forEach((docSnap) => {
        items.push(mapDocToEvent(docSnap.id, docSnap.data() as Record<string, unknown>, uid));
      });
      onUpdate(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (structuredErr) {
        onError?.(structuredErr as Error);
      }
    }
  );
}

export async function saveBrainCampusEventToDb(
  uid: string,
  event: BrainCampusEvent
): Promise<BrainCampusEvent> {
  const safeId = sanitizeEventId(event.id);
  const path = `users/${uid}/brainCampusEvents/${safeId}`;
  const docRef = doc(db, 'users', uid, 'brainCampusEvents', safeId);

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      await updateDoc(docRef, buildEventPayload({ ...event, id: safeId }, uid, true));
    } else {
      await setDoc(docRef, buildEventPayload({ ...event, id: safeId }, uid, false));
    }
    return { ...event, id: safeId, ownerId: uid };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteBrainCampusEventFromDb(uid: string, eventId: string): Promise<void> {
  const safeId = sanitizeEventId(eventId);
  const path = `users/${uid}/brainCampusEvents/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'brainCampusEvents', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function loadLocalBrainCampusEvents(): BrainCampusEvent[] {
  try {
    const raw = localStorage.getItem(LOCAL_BC_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalBrainCampusEvents(events: BrainCampusEvent[]): void {
  try {
    localStorage.setItem(LOCAL_BC_EVENTS_KEY, JSON.stringify(events.slice(0, 250)));
  } catch {
    // ignore storage quota errors
  }
}
