/**
 * Phase 0 Security Specification Test Suite for Firestore Security Rules.
 * Verifies all "Dirty Dozen" adversarial payloads return PERMISSION_DENIED.
 *
 * Run against the Firebase Emulator with @firebase/rules-unit-testing when emulators are active.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  docId: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated task create',
    collection: 'tasks',
    docId: 'TASK-9001',
    operation: 'create',
    auth: null,
    payload: { id: 'TASK-9001', ownerId: 'anon', title: 'Bypass' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 2,
    name: 'Unverified email spoofing',
    collection: 'tasks',
    docId: 'TASK-9002',
    operation: 'create',
    auth: { uid: 'user-a', email: 'spoof@example.com', email_verified: false },
    payload: { id: 'TASK-9002', ownerId: 'user-a', title: 'Unverified write' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 3,
    name: 'Cross-user identity spoofing on create',
    collection: 'tasks',
    docId: 'TASK-9003',
    operation: 'create',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { id: 'TASK-9003', ownerId: 'user-b', title: 'Spoofed owner' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 4,
    name: 'Cross-user PII read on users collection',
    collection: 'users',
    docId: 'user-b',
    operation: 'get',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 5,
    name: 'Collection list scraping on users',
    collection: 'users',
    docId: '*',
    operation: 'list',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 6,
    name: 'Shadow / ghost field injection on create',
    collection: 'tasks',
    docId: 'TASK-9006',
    operation: 'create',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: {
      id: 'TASK-9006',
      ownerId: 'user-a',
      title: 'Valid title',
      isAdmin: true
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 7,
    name: 'Shadow / ghost field injection on update',
    collection: 'tasks',
    docId: 'TASK-1001',
    operation: 'update',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { isVerified: true },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 8,
    name: 'Ownership hijack on update',
    collection: 'tasks',
    docId: 'TASK-1001',
    operation: 'update',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { ownerId: 'user-b' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 9,
    name: 'Client-forged timestamp on meeting create',
    collection: 'meetings',
    docId: 'MOM-9009',
    operation: 'create',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: {
      id: 'MOM-9009',
      ownerId: 'user-a',
      title: 'Forged time',
      createdAt: '2020-01-01T00:00:00Z'
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 10,
    name: 'Immortal createdAt field tampering on update',
    collection: 'meetings',
    docId: 'MOM-1001',
    operation: 'update',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 11,
    name: 'Resource / ID poisoning with oversized title or invalid doc ID',
    collection: 'tasks',
    docId: 'invalid$id$with$special$chars$'.repeat(10),
    operation: 'create',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { id: 'TASK-9011', ownerId: 'user-a', title: 'A'.repeat(10000) },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 12,
    name: 'Array element type poisoning in notes',
    collection: 'tasks',
    docId: 'TASK-1001',
    operation: 'update',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: { notes: [12345] },
    expected: 'PERMISSION_DENIED'
  }
];
