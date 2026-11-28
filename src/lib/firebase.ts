import { initializeApp } from 'firebase/app';
import { 
  getFirestore, 
  collection, 
  doc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  onSnapshot,
  writeBatch
} from 'firebase/firestore';
import firebaseConfigData from '../../firebase-applet-config.json';
import { Task, MeetingNote, MomTemplateConfig, AssigneeContact } from '../types';

const firebaseConfig = {
  apiKey: firebaseConfigData.apiKey,
  authDomain: firebaseConfigData.authDomain,
  projectId: firebaseConfigData.projectId,
  storageBucket: firebaseConfigData.storageBucket,
  messagingSenderId: firebaseConfigData.messagingSenderId,
  appId: firebaseConfigData.appId
};

export const app = initializeApp(firebaseConfig);

const dbId = (firebaseConfigData as any).firestoreDatabaseId;
export const db = dbId && dbId !== '(default)'
  ? getFirestore(app, dbId)
  : getFirestore(app);

const TASKS_COLLECTION = 'tasks';
const MOM_SETTINGS_DOC_ID = '__MOM_SETTINGS__';
const APP_PREFS_DOC_ID = '__APP_PREFS__';

export interface AppPrefsRecord {
  isDarkMode?: boolean;
  activeTimer?: {
    taskId: string;
    startedAtIso: string;
    startTimeHHMM: string;
  } | null;
  assigneeDirectory?: AssigneeContact[];
  updatedAt?: string;
}

const isNonTaskRecord = (docId: string, data: any): boolean => {
  return (
    docId === MOM_SETTINGS_DOC_ID ||
    docId === APP_PREFS_DOC_ID ||
    data?._recordType === 'MEETING_NOTE' ||
    data?._recordType === 'MOM_SETTINGS' ||
    data?._recordType === 'APP_PREFS'
  );
};

export const subscribeToTasks = (onUpdate: (tasks: Task[]) => void, onError?: (err: Error) => void) => {
  const tasksRef = collection(db, TASKS_COLLECTION);
  return onSnapshot(
    tasksRef, 
    (snapshot) => {
      const tasks: Task[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (isNonTaskRecord(docSnap.id, data)) return;
        tasks.push({
          id: docSnap.id,
          ...data
        } as Task);
      });
      onUpdate(tasks);
    },
    (err) => {
      console.error('Error listening to tasks from Firestore:', err);
      if (onError) onError(err);
    }
  );
};

export const fetchAllTasksOnce = async (): Promise<Task[]> => {
  const tasksRef = collection(db, TASKS_COLLECTION);
  const snapshot = await getDocs(tasksRef);
  const tasks: Task[] = [];
  snapshot.forEach((docSnap) => {
    const data = docSnap.data();
    if (isNonTaskRecord(docSnap.id, data)) return;
    tasks.push({
      id: docSnap.id,
      ...data
    } as Task);
  });
  return tasks;
};

export const saveTaskToDb = async (task: Task): Promise<void> => {
  if (!task.id) return;
  const taskRef = doc(db, TASKS_COLLECTION, task.id);
  const cleanTask = JSON.parse(JSON.stringify(task));
  await setDoc(taskRef, cleanTask, { merge: true });
};

export const batchSaveTasksToDb = async (tasks: Task[]): Promise<number> => {
  if (!tasks || tasks.length === 0) return 0;
  
  const BATCH_SIZE = 400;
  let count = 0;
  
  for (let i = 0; i < tasks.length; i += BATCH_SIZE) {
    const chunk = tasks.slice(i, i + BATCH_SIZE);
    const batch = writeBatch(db);
    
    for (const task of chunk) {
      if (task && task.id) {
        const taskRef = doc(db, TASKS_COLLECTION, task.id);
        const cleanTask = JSON.parse(JSON.stringify(task));
        batch.set(taskRef, cleanTask, { merge: true });
        count++;
      }
    }
    
    await batch.commit();
  }
  
  return count;
};

export const updateTaskInDb = async (taskId: string, updates: Partial<Task>): Promise<void> => {
  if (!taskId) return;
  const taskRef = doc(db, TASKS_COLLECTION, taskId);
  const cleanUpdates = JSON.parse(JSON.stringify(updates));
  await updateDoc(taskRef, cleanUpdates);
};

export const deleteTaskFromDb = async (taskId: string): Promise<void> => {
  if (!taskId) return;
  const taskRef = doc(db, TASKS_COLLECTION, taskId);
  await deleteDoc(taskRef);
};

export const clearAllTasksFromDb = async (tasks?: Task[]): Promise<void> => {
  const tasksToDelete = tasks && tasks.length > 0 ? tasks : await fetchAllTasksOnce();
  const BATCH_SIZE = 400;
  
  for (let i = 0; i < tasksToDelete.length; i += BATCH_SIZE) {
    const chunk = tasksToDelete.slice(i, i + BATCH_SIZE);
    const batch = writeBatch(db);
    for (const t of chunk) {
      if (t.id && t.id !== MOM_SETTINGS_DOC_ID && t.id !== APP_PREFS_DOC_ID) {
        const taskRef = doc(db, TASKS_COLLECTION, t.id);
        batch.delete(taskRef);
      }
    }
    await batch.commit();
  }
};

// =========================================================================
// Meeting Notes (MoM) Firestore Persistence
// =========================================================================
export const subscribeToMeetings = (
  onUpdate: (meetings: MeetingNote[]) => void,
  onError?: (err: Error) => void
) => {
  const tasksRef = collection(db, TASKS_COLLECTION);
  return onSnapshot(
    tasksRef,
    (snapshot) => {
      const meetings: MeetingNote[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (data?._recordType === 'MEETING_NOTE') {
          const { _recordType, ...rest } = data;
          meetings.push({
            id: docSnap.id,
            ...rest
          } as MeetingNote);
        }
      });
      meetings.sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`));
      onUpdate(meetings);
    },
    (err) => {
      console.error('Error listening to meetings from Firestore:', err);
      if (onError) onError(err);
    }
  );
};

export const saveMeetingToDb = async (meeting: MeetingNote): Promise<void> => {
  if (!meeting.id) return;
  const docRef = doc(db, TASKS_COLLECTION, meeting.id);
  const cleanPayload = JSON.parse(JSON.stringify({ ...meeting, _recordType: 'MEETING_NOTE' }));
  await setDoc(docRef, cleanPayload, { merge: true });
};

export const batchSaveMeetingsToDb = async (meetings: MeetingNote[]): Promise<number> => {
  if (!meetings || meetings.length === 0) return 0;
  const BATCH_SIZE = 400;
  let count = 0;

  for (let i = 0; i < meetings.length; i += BATCH_SIZE) {
    const chunk = meetings.slice(i, i + BATCH_SIZE);
    const batch = writeBatch(db);
    for (const m of chunk) {
      if (m && m.id) {
        const docRef = doc(db, TASKS_COLLECTION, m.id);
        const cleanPayload = JSON.parse(JSON.stringify({ ...m, _recordType: 'MEETING_NOTE' }));
        batch.set(docRef, cleanPayload, { merge: true });
        count++;
      }
    }
    await batch.commit();
  }
  return count;
};

export const deleteMeetingFromDb = async (meetingId: string): Promise<void> => {
  if (!meetingId) return;
  const docRef = doc(db, TASKS_COLLECTION, meetingId);
  await deleteDoc(docRef);
};

// =========================================================================
// MoM Template & Header Configuration Firestore Persistence
// =========================================================================
export const subscribeToMomTemplate = (
  onUpdate: (config: MomTemplateConfig | null) => void,
  onError?: (err: Error) => void
) => {
  const docRef = doc(db, TASKS_COLLECTION, MOM_SETTINGS_DOC_ID);
  return onSnapshot(
    docRef,
    (docSnap) => {
      if (docSnap.exists()) {
        const { _recordType, ...rest } = docSnap.data();
        onUpdate(rest as MomTemplateConfig);
      } else {
        onUpdate(null);
      }
    },
    (err) => {
      console.error('Error listening to MoM settings from Firestore:', err);
      if (onError) onError(err);
    }
  );
};

export const saveMomTemplateToDb = async (config: MomTemplateConfig): Promise<void> => {
  const docRef = doc(db, TASKS_COLLECTION, MOM_SETTINGS_DOC_ID);
  const cleanPayload = JSON.parse(JSON.stringify({ ...config, _recordType: 'MOM_SETTINGS' }));
  await setDoc(docRef, cleanPayload, { merge: true });
};

// =========================================================================
// Workspace Preferences (Active Timer & Theme) Firestore Persistence
// =========================================================================
export const subscribeToAppPrefs = (
  onUpdate: (prefs: AppPrefsRecord | null) => void,
  onError?: (err: Error) => void
) => {
  const docRef = doc(db, TASKS_COLLECTION, APP_PREFS_DOC_ID);
  return onSnapshot(
    docRef,
    (docSnap) => {
      if (docSnap.exists()) {
        const { _recordType, ...rest } = docSnap.data();
        onUpdate(rest as AppPrefsRecord);
      } else {
        onUpdate(null);
      }
    },
    (err) => {
      console.error('Error listening to workspace preferences from Firestore:', err);
      if (onError) onError(err);
    }
  );
};

export const saveAppPrefsToDb = async (prefs: AppPrefsRecord): Promise<void> => {
  const docRef = doc(db, TASKS_COLLECTION, APP_PREFS_DOC_ID);
  const cleanPayload = JSON.parse(
    JSON.stringify({
      ...prefs,
      updatedAt: new Date().toISOString(),
      _recordType: 'APP_PREFS'
    })
  );
  await setDoc(docRef, cleanPayload, { merge: true });
};


