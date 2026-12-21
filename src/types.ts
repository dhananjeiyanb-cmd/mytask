export type Priority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type TaskStatus = 'NEW' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'ON_HOLD' | 'OVERDUE' | 'CANCELLED';

export type BuiltinMainCategory =
  | 'TOP_PRIORITY'
  | 'DEPARTMENT_WORK'
  | 'FOLLOW_UPS'
  | 'INSTITUTIONAL_WORK'
  | 'INNOVATION_HUB'
  | 'PERSONAL_WORK'
  | 'HOME_WORKS';

export type MainCategory = BuiltinMainCategory | (string & {});

export interface CustomCategoryItem {
  id: string;
  label: string;
}

export interface PersonalSubTab {
  id: string;
  name: string;
  description?: string;
  createdAt?: string;
}

export type SubCategory =
  | 'Academic'
  | 'Lesson Plan'
  | 'Syllabus Completion'
  | 'Attendance'
  | 'CIAT / Internal Assessment'
  | 'Examination'
  | 'Student Mentoring'
  | 'Placement'
  | 'Placement Drive'
  | 'Placement Cell'
  | 'Placement Training'
  | 'Placement Follow-up'
  | 'Company HR Follow-up'
  | 'Faculty Follow-up'
  | 'Department Meetings'
  | 'NBA'
  | 'NAAC'
  | 'IQAC'
  | 'NIRF'
  | 'IIPC'
  | 'CDC'
  | 'Accreditation'
  | 'Student Activities'
  | 'Faculty Activities'
  | 'Department Events'
  | 'Reports'
  | 'Documentation'
  // Innovation Hub
  | 'Hackathons'
  | 'Startup Activities'
  | 'Innovation Projects'
  | 'Student Projects'
  | 'Project Expo'
  | 'Incubation'
  | 'Ideation'
  | 'Patents'
  | 'AI/ML Projects'
  | 'Industry Collaboration'
  | 'Competitions'
  | 'Innovation Events'
  | 'Student Achievements'
  | 'Certificates & Awards'
  // Institutional
  | 'Principal Office'
  | 'Academic Office'
  | 'Examination Cell'
  | 'Placement Cell'
  | 'FDP & Workshops'
  // Personal & Home
  | 'Learning & Research'
  | 'Publications'
  | 'NPTEL & Certifications'
  | 'Personal Appointments'
  | 'Shopping & Supplies'
  | 'Bills & Finances'
  | 'Repairs & Maintenance'
  | 'General';

export type InnovationLevel = 'College' | 'District' | 'State' | 'National' | 'International';

export type RecurrencePattern = 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY' | 'CUSTOM';

export interface ActivityLog {
  id: string;
  timestamp: string;
  action: 'Created' | 'Updated' | 'Status Change' | 'Follow-up Contact' | 'Rescheduled' | 'Completed' | 'Note Added' | 'Duplicated' | 'Follow-up Logged' | 'Work Session Logged';
  description: string;
  author?: string;
}

export interface WorkSession {
  id: string;
  date: string;           // YYYY-MM-DD
  startTime: string;      // HH:mm (24h format)
  endTime: string;        // HH:mm (24h format)
  durationMinutes: number;
  outcome: 'COMPLETED' | 'IN_PROGRESS' | 'PENDING';
  remarks?: string;       // Pending remarks, blockers, or session notes
  createdAt: string;
}

export interface AssigneeContact {
  id: string;
  name: string;
  email: string;
  phone?: string;
  department?: string;
  designation?: string;
  whatsappEnabled?: boolean;
  notes?: string;
}

export type MeetingPointType = 'DISCUSSION' | 'ACTION_ITEM' | 'FOLLOW_UP' | 'DECISION';

export interface MeetingPoint {
  id: string;
  text: string;
  type: MeetingPointType;
  owner?: string;
  ownerEmail?: string;
  dueDate?: string;
  priority?: Priority;
  remarks?: string;
  addedToTaskId?: string;
  addedToFollowUpId?: string;
  calendarEventId?: string;
  calendarEventLink?: string;
  calendarAssignedEmail?: string;
}

export interface MeetingNote {
  id: string;                 // e.g., MOM-2026-001
  refNumber: string;
  title: string;
  date: string;               // YYYY-MM-DD
  startTime: string;          // HH:mm
  endTime: string;            // HH:mm
  venue: string;
  chairperson: string;
  department: string;
  attendees: string[];
  agenda: string;
  notes?: string;
  summary: string;
  points: MeetingPoint[];
  nextMeetingDate?: string;
  preparedBy?: string;
  approvedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type MomLayoutPreset = 'FORMAL_TABLE' | 'EXECUTIVE_BRIEF' | 'CUSTOM_TEMPLATE';

export interface MomTemplateConfig {
  organizationName: string;
  departmentLine: string;
  documentTitle: string;
  headerAlignment: 'left' | 'center';
  headerImageDataUrl?: string;
  headerImageName?: string;
  headerHtmlContent?: string;
  headerHtmlFileName?: string;
  layoutPreset: MomLayoutPreset;
  customFormatContent?: string;
  customFormatFileName?: string;
  footerNote: string;
  preparedByLabel: string;
  approvedByLabel: string;
  showAttendeeList: boolean;
  showSummarySection: boolean;
  showSignatories: boolean;
  updatedAt?: string;
}

export interface Attachment {
  id: string;
  name: string;
  size: string;
  type: string;
  url?: string;
  uploadedAt: string;
}

export interface InnovationDetails {
  eventName?: string;
  studentOrTeam?: string;
  eventDate?: string;
  registrationDeadline?: string;
  venue?: string;
  organizer?: string;
  participationType?: 'Individual' | 'Team';
  level?: InnovationLevel;
  prize?: string;
  certificateStatus?: 'Pending' | 'Received' | 'Issued' | 'N/A';
  result?: 'Won 1st Prize' | 'Won 2nd Prize' | 'Won 3rd Prize' | 'Finalist' | 'Participated' | 'Awaiting Result';
  remarks?: string;
}

export interface PlacementDetails {
  companyName?: string;
  hrName?: string;
  designation?: string;
  contactEmail?: string;
  contactPhone?: string;
  placementType?: 'On-Campus Drive' | 'Off-Campus Drive' | 'Internship' | 'Industrial Visit' | 'Placement Training' | 'MOU Signing' | 'Job Offer Follow-up';
  ctcPackage?: string; // e.g. "6.5 LPA"
  eligibleBranches?: string; // e.g. "CSE, ECE, IT (2026 Batch)"
  driveDate?: string;
  studentsShortlisted?: string; // e.g. "12 Students"
  placementStatus?: 'Upcoming Drive' | 'Interview Scheduled' | 'Awaiting Offer Letters' | 'Completed' | 'Follow-up Pending';
  remarks?: string;
}

export interface ContactDetails {
  personName?: string;
  departmentOrOrg?: string;
  contactType?: 'Email' | 'Phone' | 'In-Person' | 'WhatsApp' | 'Official Portal';
  email?: string;
  phone?: string;
  lastContactedDate?: string;
  nextFollowUpDate?: string;
  notes?: string;
  status?: 'Pending' | 'Contacted' | 'Awaiting Response' | 'Resolved';
}

export interface Task {
  id: string; // e.g., TASK-1001
  title: string;
  description: string;
  category: MainCategory;
  subcategory: SubCategory;
  priority: Priority;
  status: TaskStatus;
  assignedTo?: string;
  assignedEmail?: string;
  assignedPhone?: string;
  createdDate: string;
  startDate?: string;
  dueDate: string;
  reminderDate?: string;
  completionDate?: string;
  estimatedTimeHours?: number;
  actualTimeHours?: number;
  
  // Follow-up
  followUpRequired?: boolean;
  followUpDate?: string;
  contact?: ContactDetails;
  
  // Placement
  placement?: PlacementDetails;

  // Innovation Hub
  innovation?: InnovationDetails;
  
  // Metadata
  relatedOrganization?: string;
  relatedEvent?: string;
  notes?: string[];
  attachments?: Attachment[];
  workSessions?: WorkSession[];
  activityLogs: ActivityLog[];
  recurrence?: RecurrencePattern;
  isArchived?: boolean;
  googleCalendarEventId?: string;
  googleCalendarLink?: string;
  googleTaskId?: string;
  googleSyncEmail?: string;
  personalSubTabId?: string;
}

export interface TaskFilterOptions {
  searchQuery: string;
  category?: MainCategory | 'ALL';
  subcategory?: string | 'ALL';
  priority?: Priority | 'ALL';
  status?: TaskStatus | 'ALL';
  assignedTo?: string;
  dueFilter?: 'ALL' | 'TODAY' | 'TOMORROW' | 'THIS_WEEK' | 'UPCOMING' | 'OVERDUE';
  followUpOnly?: boolean;
}

export type ReminderType = 'BILL' | 'BIRTHDAY' | 'SPECIAL_DAY' | 'GENERAL';

export type ReminderRecurrence =
  | 'YEARLY'
  | 'NONE'
  | 'DAILY'
  | 'WEEKLY'
  | 'BI_WEEKLY'
  | 'MONTHLY'
  | 'BI_MONTHLY'
  | 'QUARTERLY'
  | 'HALF_YEARLY';

export interface ReminderItem {
  id: string;
  type: ReminderType;
  title: string;
  personName?: string;
  relation?: string;
  billCategory?: string;    // e.g., Phone Bill, EB Bill, LIC / Insurance
  amount?: string;          // Optional bill amount e.g. "₹1,200"
  consumerNumber?: string;  // Optional policy/service/account number
  date: string;           // YYYY-MM-DD (birth date for BIRTHDAY, due date for BILL, event date for SPECIAL_DAY / GENERAL)
  endDate?: string;       // Optional YYYY-MM-DD for multi-day SPECIAL_DAY / GENERAL reminders
  time?: string;          // HH:mm (optional, default 09:00)
  allDay?: boolean;       // Default true for BILL, BIRTHDAY & SPECIAL_DAY
  recurrence: ReminderRecurrence;
  popupMinutesBefore?: number;
  sendEmailReminder?: boolean;
  phone?: string;
  whatsappNumber?: string;      // Dedicated WhatsApp number (with country code, e.g., +91 9876543210)
  whatsappAutoSend?: boolean;   // Automatically send birthday wish via WhatsApp on birthday
  lastWhatsappSentYear?: number;// Year of last sent WhatsApp birthday wish (prevents duplicate sends)
  lastWhatsappSentAt?: string;  // ISO timestamp of last sent WhatsApp wish
  email?: string;
  notes?: string;
  isCompleted?: boolean;
  googleCalendarEventId?: string;
  googleCalendarLink?: string;
  googleSyncedAt?: string;
  personalSubTabId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface WhatsAppBirthdayTemplate {
  id: string;
  name: string;
  body: string; // Supports {{name}}, {{relation}}, {{age}}, {{sender}}
  isDefault?: boolean;
}

export interface WhatsAppDeliveryLog {
  id: string;
  reminderId: string;
  personName: string;
  recipientNumber: string;
  year: number;
  message: string;
  status: 'SENT' | 'OPENED_WEB' | 'FAILED';
  provider: 'WHATSAPP_CLOUD_API' | 'WA_ME_LINK';
  sentAtIso: string;
  error?: string;
}

export interface WhatsAppBirthdayConfig {
  enabled: boolean;
  senderWhatsAppNumber: string; // User's fixed WhatsApp sender number
  senderName: string;           // Display name used in {{sender}}
  defaultCountryCode: string;   // Default '91'
  sendTime: string;             // HH:mm daily auto-send time (default '09:00')
  timezone: string;             // Default 'Asia/Kolkata'
  activeTemplateId: string;
  templates: WhatsAppBirthdayTemplate[];
  taskReminderTemplate?: string;
  followUpReminderTemplate?: string;
  deliveryLogs?: WhatsAppDeliveryLog[];
  updatedAt?: string;
}

export interface NotificationItem {
  id: string;
  taskId: string;
  title: string;
  type: 'DUE_TODAY' | 'DUE_TOMORROW' | 'OVERDUE' | 'FOLLOW_UP_DUE' | 'REGISTRATION_DEADLINE' | 'EVENT_DATE' | 'PERSONAL' | 'BIRTHDAY' | 'SPECIAL_DAY' | 'REMINDER';
  message: string;
  timestamp: string;
  isRead: boolean;
  severity: 'critical' | 'warning' | 'info' | 'success';
}

export type ViewMode = 
  | 'DASHBOARD'
  | 'HABIT_TRACKER'
  | 'DAILY_WORKING'
  | 'MEETING_NOTES'
  | 'REMINDERS'
  | 'MY_TASKS'
  | 'TOP_PRIORITY'
  | 'DEPARTMENT_WORK'
  | 'FOLLOW_UPS'
  | 'INSTITUTIONAL_WORK'
  | 'INNOVATION_HUB'
  | 'PERSONAL_WORK'
  | 'HOME_WORKS'
  | 'CALENDAR'
  | 'REPORTS'
  | 'BALANCE';

// ============================================================================
// Habit Tracker, Water Reminder, Daily Routine & Smart Notification Types
// ============================================================================
export type HabitSubTab =
  | 'OVERVIEW'
  | 'HABITS'
  | 'WATER'
  | 'ROUTINE'
  | 'ACHIEVEMENTS'
  | 'ANALYTICS'
  | 'NOTIFICATIONS';

export type HabitCategory =
  | 'Health & Fitness'
  | 'Drinking Water'
  | 'Walking'
  | 'Exercise'
  | 'Sleep Schedule'
  | 'Reading'
  | 'Learning'
  | 'Meditation'
  | 'Nutrition'
  | 'Productivity'
  | 'Personal Development'
  | 'Custom Habits';

export type HabitScheduleType = 'DAILY' | 'WEEKLY' | 'CUSTOM';

export type HabitStatus = 'ACTIVE' | 'PAUSED' | 'ARCHIVED';

export interface HabitItem {
  id: string;
  name: string;
  description: string;
  category: HabitCategory;
  icon: string;              // Lucide icon key or short identifier
  color: string;             // Accent hex or semantic token
  startDate: string;         // YYYY-MM-DD
  targetFrequency: number;   // Target completions per day or per week
  scheduleType: HabitScheduleType;
  specificDays: number[];    // 0 (Sun) - 6 (Sat)
  reminderEnabled: boolean;
  reminderTime?: string;     // HH:mm
  reminderIntervalMinutes?: number; // Optional interval in minutes
  startTime?: string;        // HH:mm window start
  endTime?: string;          // HH:mm window end
  goalDurationDays?: number; // e.g., 30, 60, 100
  status: HabitStatus;
  soundEnabled?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type HabitLogStatus = 'COMPLETED' | 'SKIPPED' | 'MISSED';

export interface HabitLog {
  id: string;                // e.g., HLOG_{habitId}_{YYYY-MM-DD}
  habitId: string;
  date: string;              // YYYY-MM-DD
  status: HabitLogStatus;
  completedCount: number;
  completedAtIso?: string;
  notes?: string;
  updatedAt?: string;
}

export interface WaterLog {
  id: string;                // e.g., WLOG_{timestamp}
  date: string;              // YYYY-MM-DD
  time: string;              // HH:mm
  amountMl: number;
  note?: string;
  createdAtIso?: string;
}

export interface WaterReminderSettings {
  enabled: boolean;
  dailyTargetMl: number;       // Customizable default 2500 ml (not medical advice)
  glassSizeMl: number;         // Default 250 ml
  intervalMinutes: number;     // 15, 20, 30, 45, 60, 90, or custom
  startTime: string;           // HH:mm default 09:00
  endTime: string;             // HH:mm default 18:00
  activeDays: number[];        // 0-6
  soundEnabled: boolean;
  autoPauseWhenGoalReached: boolean;
}

export interface NotificationPreferences {
  inAppPopupEnabled: boolean;
  desktopNotificationEnabled: boolean;
  backgroundPushEnabled: boolean;
  soundEnabled: boolean;
  soundVolume: number;         // 0 to 1
  defaultSnoozeMinutes: number;// 5, 10, 15
  quietHoursEnabled: boolean;
  quietHoursStart: string;     // HH:mm e.g. 22:30
  quietHoursEnd: string;       // HH:mm e.g. 06:30
  timezone: string;            // Default 'Asia/Kolkata'
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
  clockFormat: '12H' | '24H';
}

export type NotificationCategory =
  | 'WATER'
  | 'HABIT'
  | 'TASK'
  | 'PERSONAL'
  | 'SYSTEM';

export type NotificationDeliveryStatus =
  | 'UPCOMING'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'SNOOZED'
  | 'SKIPPED'
  | 'DISMISSED'
  | 'MISSED';

export interface SnoozedReminderItem {
  id: string;
  occurrenceId: string;
  category: NotificationCategory;
  sourceId: string;
  title: string;
  message: string;
  triggerAtIso: string;
  snoozeMinutes: number;
  createdAtIso: string;
}

export interface UnifiedNotificationLog {
  id: string;
  occurrenceId: string;
  category: NotificationCategory;
  sourceId?: string;
  title: string;
  message: string;
  scheduledTime?: string;      // HH:mm or ISO
  deliveredAtIso: string;
  status: NotificationDeliveryStatus;
  isRead: boolean;
  actionTaken?: string;
}

export interface DailyRoutineItem {
  id: string;
  title: string;
  time: string;                // HH:mm
  endTime?: string;            // Optional HH:mm
  category: HabitCategory;
  repeatDays: number[];        // 0-6
  reminderEnabled: boolean;
  notes?: string;
  linkedHabitId?: string;
  completedDates: string[];    // Bounded list of YYYY-MM-DD dates completed
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface HabitSettingsDoc {
  water: WaterReminderSettings;
  notifications: NotificationPreferences;
  snoozedReminders: SnoozedReminderItem[];
  notificationLogs: UnifiedNotificationLog[];
  updatedAt?: string;
}

export interface ActiveSmartPopup {
  occurrenceId: string;
  category: NotificationCategory;
  sourceId: string;
  title: string;
  message: string;
  scheduledTime: string;
  nextReminderTime?: string;
  waterConsumedMl?: number;
  waterTargetMl?: number;
}

export interface BrandEquityCompletionLog {
  id: string;              // Deterministic key, e.g. "2026-12__REM_BRAND_PITCH_DAY__MONTHLY"
  taskDefId: string;       // One of the 8 Brand Equity task IDs (REM_BRAND_*)
  monthKey: string;        // "YYYY-MM", e.g. "2026-12"
  slotKey: string;         // "MONTHLY" | "CYCLE_1" | "CYCLE_2" | "YYYY-MM-DD"
  completedDate: string;   // "YYYY-MM-DD"
  completedAtIso: string;  // ISO timestamp
  note?: string;           // Optional department/event proof or remarks
}

export * from './types/brainCampusEvent';
