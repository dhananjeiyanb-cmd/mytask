import { Task } from '../types';

/**
 * Starts completely empty so the workspace contains only fresh, real user data.
 * Every new task created or updated is automatically persisted to the database.
 */
export const INITIAL_TASKS: Task[] = [];

/**
 * Signatures of legacy seed/dummy tasks from earlier versions.
 * Used strictly to purge previously seeded dummy rows from Firestore / localStorage / MySQL
 * without ever affecting fresh user-created tasks (even if they reuse TASK-1001, etc.).
 */
const LEGACY_DUMMY_SIGNATURES: Record<string, string> = {
  'TASK-1001': 'Finalize CIAT-II Question Paper Approval with HOD',
  'TASK-1002': 'Submit NBA SAR Criterion 4 Documentation Review',
  'TASK-1003': 'Smart India Hackathon 2026 Internal Screening Round',
  'TASK-1004': 'Follow-up with TechCorp for MoU Signing & Student Internships',
  'TASK-1005': 'Submit Monthly NAAC IQAC AQAR Department Metrics Report',
  'TASK-1006': 'NPTEL Deep Learning Course Assignment 4 Submission',
  'TASK-1007': 'Pay Annual Home Broadband & Electricity Bills',
  'TASK-1008': 'State Level AI Project Expo Certificate Distribution',
  'TASK-1009': 'Weekly Faculty Meeting Agenda & Minutes Documentation',
  'TASK-1010': 'Follow-up with Controller of Examinations regarding Special Retest',
  'TASK-1011': 'Submit Research Paper on Transformers to IEEE Conference',
  'TASK-1012': 'Order Lab Computer Supplies & Replacement SSDs',
  'TASK-1013': 'TCS Digital & Ninja On-Campus Placement Drive Coordination',
  'TASK-1014': 'HR Follow-up for Zoho Corporation MOU & Internship Drive',
};

export function isLegacyDummyTask(task: Task | null | undefined): boolean {
  if (!task || !task.id || !task.title) return false;
  const legacyTitle = LEGACY_DUMMY_SIGNATURES[task.id];
  return Boolean(legacyTitle && task.title.trim() === legacyTitle);
}
