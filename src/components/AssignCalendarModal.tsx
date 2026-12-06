import React, { useState, useEffect } from 'react';
import {
  X,
  Calendar,
  Clock,
  Mail,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  Send,
  ExternalLink
} from 'lucide-react';
import { AssigneeContact, MeetingNote, MeetingPoint } from '../types';
import {
  assignTaskToPersonGoogleCalendar,
  getCachedAccessToken,
  getInclusiveDaysCount,
  googleSignInForCalendar,
  initCalendarAuth
} from '../lib/googleCalendar';
import { getTodayFormatted } from '../utils/taskUtils';

interface AssignCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  meeting: MeetingNote | null;
  point: MeetingPoint | null;
  emailOptions: AssigneeContact[];
  onAddAssigneeContact: (contact: Omit<AssigneeContact, 'id'>) => Promise<AssigneeContact> | AssigneeContact;
  onAssignedSuccess: (
    meeting: MeetingNote,
    point: MeetingPoint,
    info: {
      eventId?: string;
      htmlLink?: string;
      email: string;
      assigneeName?: string;
      dueDate: string;
      alsoCreateTask: boolean;
    }
  ) => Promise<void> | void;
  onShowToast?: (message: string, type: 'success' | 'info' | 'error') => void;
}

export const AssignCalendarModal: React.FC<AssignCalendarModalProps> = ({
  isOpen,
  onClose,
  meeting,
  point,
  emailOptions,
  onAddAssigneeContact,
  onAssignedSuccess,
  onShowToast
}) => {
  const [token, setToken] = useState<string | null>(getCachedAccessToken());
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);

  // Assignment form fields
  const [selectedEmail, setSelectedEmail] = useState<string>('');
  const [taskTitle, setTaskTitle] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>(getTodayFormatted());
  const [endDate, setEndDate] = useState<string>(getTodayFormatted());
  const [multiDayMode, setMultiDayMode] = useState<'ALL_DAY_SPAN' | 'DAILY_TIMED'>('ALL_DAY_SPAN');
  const [startTime, setStartTime] = useState<string>('10:00');
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [notes, setNotes] = useState<string>('');
  const [alsoCreateTask, setAlsoCreateTask] = useState<boolean>(true);

  // Inline "+ Add New Email ID" fields
  const [showAddEmail, setShowAddEmail] = useState<boolean>(false);
  const [newPersonName, setNewPersonName] = useState<string>('');
  const [newPersonEmail, setNewPersonEmail] = useState<string>('');

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const unsub = initCalendarAuth(
      (user, tok) => {
        setToken(tok);
        setSignedInEmail(user.email);
      },
      () => {
        setToken(null);
        setSignedInEmail(null);
      }
    );
    return () => unsub();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !point || !meeting) return;
    setTaskTitle(point.text || '');
    const initialDate = point.dueDate || meeting.date || getTodayFormatted();
    setDueDate(initialDate);
    setEndDate(initialDate);
    setMultiDayMode('ALL_DAY_SPAN');
    setStartTime('10:00');
    setDurationMinutes(30);
    setNotes(
      [
        `Meeting: ${meeting.title} (${meeting.refNumber || meeting.id})`,
        meeting.date ? `Meeting Date: ${meeting.date}` : '',
        meeting.chairperson ? `Chairperson: ${meeting.chairperson}` : '',
        point.remarks ? `Remarks: ${point.remarks}` : ''
      ]
        .filter(Boolean)
        .join('\n')
    );
    setAlsoCreateTask(!point.addedToTaskId);
    setErrorMsg(null);
    setShowAddEmail(false);
    setNewPersonName('');
    setNewPersonEmail('');

    // Preselect point's saved email if present, else first available option
    const initialEmail =
      point.calendarAssignedEmail ||
      point.ownerEmail ||
      emailOptions[0]?.email ||
      '';
    setSelectedEmail(initialEmail);
  }, [isOpen, point, meeting]);

  if (!isOpen || !meeting || !point) return null;

  const effectiveEndDate = endDate >= dueDate ? endDate : dueDate;
  const totalDays = getInclusiveDaysCount(dueDate, effectiveEndDate);
  const isMultiDay = totalDays > 1;

  const selectedContact = emailOptions.find(
    c => c.email.toLowerCase() === selectedEmail.toLowerCase()
  );

  const handleGoogleConnect = async () => {
    setIsConnecting(true);
    setErrorMsg(null);
    try {
      const res = await googleSignInForCalendar();
      if (res) {
        setToken(res.accessToken);
        setSignedInEmail(res.user.email);
        onShowToast?.(`Connected to Google Calendar (${res.user.email})!`, 'success');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not sign in to Google Calendar.');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleSaveNewEmail = async () => {
    const trimmedEmail = newPersonEmail.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address (e.g. colleague@gmail.com).');
      return;
    }
    const name = newPersonName.trim() || trimmedEmail.split('@')[0];
    setErrorMsg(null);
    try {
      const created = await onAddAssigneeContact({
        name,
        email: trimmedEmail
      });
      setSelectedEmail(created.email);
      setNewPersonName('');
      setNewPersonEmail('');
      setShowAddEmail(false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save contact email.');
    }
  };

  const handleConfirmAssign = async () => {
    if (!selectedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(selectedEmail.trim())) {
      setErrorMsg('Please select or add a valid person email ID from the dropdown.');
      return;
    }
    if (!taskTitle.trim()) {
      setErrorMsg('Please enter a task title.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      let activeToken = token || getCachedAccessToken();

      // If not yet connected to Google Calendar, automatically open Google authorization first
      if (!activeToken) {
        setIsConnecting(true);
        try {
          const authRes = await googleSignInForCalendar();
          if (authRes?.accessToken) {
            activeToken = authRes.accessToken;
            setToken(authRes.accessToken);
            setSignedInEmail(authRes.user.email);
          }
        } finally {
          setIsConnecting(false);
        }
      }

      if (!activeToken) {
        setErrorMsg('Google Calendar authorization is required to send the invite. Please try again and allow popups.');
        return;
      }

      const sendInviteWithToken = async (tok: string) =>
        assignTaskToPersonGoogleCalendar(tok, {
          assigneeEmail: selectedEmail.trim(),
          assigneeName: selectedContact?.name || point.owner,
          title: taskTitle.trim(),
          description: notes.trim(),
          startDate: dueDate,
          endDate: effectiveEndDate,
          dueDate: effectiveEndDate,
          multiDayMode,
          startTime,
          durationMinutes,
          sendUpdates: 'all'
        });

      let createdEvent;
      try {
        createdEvent = await sendInviteWithToken(activeToken);
      } catch (apiErr: any) {
        const apiMsg = String(apiErr?.message || '');
        // If cached token expired (401/403), transparently re-authenticate once and retry
        if (apiMsg.includes('401') || apiMsg.includes('403') || apiMsg.toLowerCase().includes('unauthenticated')) {
          setToken(null);
          setIsConnecting(true);
          let refreshedToken: string | null = null;
          try {
            const reAuth = await googleSignInForCalendar();
            if (reAuth?.accessToken) {
              refreshedToken = reAuth.accessToken;
              setToken(reAuth.accessToken);
              setSignedInEmail(reAuth.user.email);
            }
          } finally {
            setIsConnecting(false);
          }
          if (!refreshedToken) {
            throw new Error('Your Google Calendar session expired. Please sign in with Google again.');
          }
          createdEvent = await sendInviteWithToken(refreshedToken);
        } else {
          throw apiErr;
        }
      }

      await onAssignedSuccess(meeting, point, {
        eventId: createdEvent.id,
        htmlLink: createdEvent.htmlLink,
        email: selectedEmail.trim(),
        assigneeName: selectedContact?.name || point.owner,
        dueDate,
        alsoCreateTask
      });
      onClose();
    } catch (err: any) {
      const msg = err?.message || 'Failed to assign task on Google Calendar.';
      setErrorMsg(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-[#EEEBFF] dark:bg-indigo-950 text-[#6C47FF] dark:text-indigo-300 flex items-center justify-center">
              <Calendar className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-bold text-sm text-[#1A1D2B] dark:text-white">
                Assign Task to Person&apos;s Google Calendar
              </h3>
              <p className="text-[11px] text-slate-500">
                {meeting.refNumber || meeting.id} · {meeting.title}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs custom-scrollbar">
          {/* Google Calendar Sign-In Gate */}
          {!token ? (
            <div className="p-4 rounded-xl bg-[#F7F8FC] dark:bg-slate-800/70 border border-[#ECEEF5] dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <span className="font-bold text-slate-800 dark:text-slate-100 block">
                  Connect Google Calendar
                </span>
                <span className="text-[11px] text-slate-500">
                  Sign in with Google to send a calendar task invite directly to the assignee&apos;s calendar.
                </span>
              </div>
              <button
                type="button"
                onClick={handleGoogleConnect}
                disabled={isConnecting}
                className="px-3.5 py-2 bg-white dark:bg-slate-900 hover:bg-slate-50 text-slate-800 dark:text-white border border-slate-300 dark:border-slate-600 rounded-xl font-semibold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer shrink-0"
              >
                <svg className="w-4 h-4" viewBox="0 0 48 48">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                </svg>
                <span>{isConnecting ? 'Connecting...' : 'Sign in with Google'}</span>
              </button>
            </div>
          ) : (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-between text-[11px] text-emerald-700 dark:text-emerald-300">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Google Calendar Connected{signedInEmail ? ` (${signedInEmail})` : ''}
              </span>
              {point.calendarEventLink && (
                <a
                  href={point.calendarEventLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline font-semibold"
                >
                  Last Event <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Person Email Dropdown + Quick Add Email */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#6C47FF]" />
                <span>Select Person&apos;s Email ID *</span>
              </label>
              <button
                type="button"
                onClick={() => setShowAddEmail(prev => !prev)}
                className="text-[11px] font-semibold text-[#6C47FF] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3 h-3" />
                <span>{showAddEmail ? 'Cancel Add' : '+ Add New Email ID'}</span>
              </button>
            </div>

            <select
              value={selectedEmail}
              onChange={(e) => {
                if (e.target.value === '__ADD_NEW__') {
                  setShowAddEmail(true);
                } else {
                  setSelectedEmail(e.target.value);
                }
              }}
              className="w-full px-3.5 py-2.5 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl font-medium text-[#1A1D2B] dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]"
            >
              <option value="">
                {emailOptions.length > 0
                  ? '-- Choose assignee email ID --'
                  : '-- No saved emails yet (add one below) --'}
              </option>
              {emailOptions.map(contact => (
                <option key={contact.email} value={contact.email}>
                  {contact.name && contact.name !== contact.email
                    ? `${contact.name} (${contact.email})`
                    : contact.email}
                </option>
              ))}
              <option value="__ADD_NEW__">+ Add a new person&apos;s email ID...</option>
            </select>

            {/* Inline Quick-Add New Email Contact (auto-saves to database!) */}
            {(showAddEmail || emailOptions.length === 0) && (
              <div className="p-3 rounded-xl bg-[#F7F8FC] dark:bg-slate-800/80 border border-[#ECEEF5] dark:border-slate-700 space-y-2">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                  Add Person to Email Dropdown (auto-saved to database)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newPersonName}
                    onChange={(e) => setNewPersonName(e.target.value)}
                    placeholder="Person Name (e.g. Dr. Ramesh)"
                    className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <input
                    type="email"
                    value={newPersonEmail}
                    onChange={(e) => setNewPersonEmail(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveNewEmail();
                      }
                    }}
                    placeholder="Email ID (e.g. ramesh@gmail.com)"
                    className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSaveNewEmail}
                  className="px-3 py-1.5 bg-[#6C47FF] hover:bg-[#5B38EE] text-white font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Save &amp; Select Email</span>
                </button>
              </div>
            )}
          </div>

          {/* Task Title */}
          <div className="space-y-1">
            <label className="font-semibold text-slate-700 dark:text-slate-200 block">
              Task / Calendar Event Title *
            </label>
            <input
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl"
            />
          </div>

          {/* Start Date, End Date, Start Time, Duration */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-200 block">
                Start Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setDueDate(next);
                  if (next && (!endDate || endDate < next)) {
                    setEndDate(next);
                  }
                }}
                className="w-full px-3 py-2 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-200 block">
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                min={dueDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl tabular-nums"
              />
            </div>

            {(!isMultiDay || multiDayMode === 'DAILY_TIMED') && (
              <>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Start Time
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl tabular-nums"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-200 block">
                    Duration
                  </label>
                  <select
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl"
                  >
                    <option value={15}>15 mins</option>
                    <option value={30}>30 mins</option>
                    <option value={45}>45 mins</option>
                    <option value={60}>1 hour</option>
                    <option value={90}>1.5 hours</option>
                  </select>
                </div>
              </>
            )}
          </div>

          {isMultiDay && (
            <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl bg-[#F7F8FC] dark:bg-slate-800/80 border border-[#ECEEF5] dark:border-slate-700 text-[11.5px]">
              <span className="font-semibold text-[#6C47FF] dark:text-indigo-300">
                {totalDays} continuous days:
              </span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="assignMultiDayMode"
                  checked={multiDayMode === 'ALL_DAY_SPAN'}
                  onChange={() => setMultiDayMode('ALL_DAY_SPAN')}
                />
                <span>Continuous All-Day Event</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="assignMultiDayMode"
                  checked={multiDayMode === 'DAILY_TIMED'}
                  onChange={() => setMultiDayMode('DAILY_TIMED')}
                />
                <span>Daily at {startTime}</span>
              </label>
            </div>
          )}

          {/* Notes */}
          <div className="space-y-1">
            <label className="font-semibold text-slate-700 dark:text-slate-200 block">
              Calendar Description &amp; Meeting Context
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl"
            />
          </div>

          {/* Also Create Task Option */}
          {!point.addedToTaskId && (
            <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={alsoCreateTask}
                onChange={(e) => setAlsoCreateTask(e.target.checked)}
                className="rounded border-slate-300 text-[#6C47FF] focus:ring-[#6C47FF]"
              />
              <span>Also add this point to my Tasks list (assigned to this person)</span>
            </label>
          )}

          {/* Mandatory Explicit Confirmation Summary */}
          {selectedEmail && (
            <div className="p-3 rounded-xl bg-[#EEEBFF]/60 dark:bg-indigo-950/40 border border-[#6C47FF]/20 text-[11.5px] text-slate-700 dark:text-slate-200 leading-relaxed space-y-1">
              <div>
                <strong className="text-[#6C47FF] dark:text-indigo-300">Confirmation:</strong> Clicking{' '}
                <strong>{token ? 'Confirm & Send to Calendar' : 'Connect Google & Send Invite'}</strong> will create a{' '}
                {isMultiDay ? (
                  <>
                    <strong>{totalDays}-day continuous Google Calendar event</strong> from{' '}
                    <strong>{dueDate}</strong> to <strong>{effectiveEndDate}</strong>
                    {multiDayMode === 'DAILY_TIMED' ? (
                      <> (daily at <strong>{startTime}</strong>)</>
                    ) : (
                      <> (all-day span)</>
                    )}
                  </>
                ) : (
                  <>
                    Google Calendar event on <strong>{dueDate}</strong> at <strong>{startTime}</strong>
                  </>
                )}{' '}
                and send a direct calendar invite to{' '}
                <strong className="font-mono">{selectedEmail}</strong>.
              </div>
              {!token && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  A Google sign-in popup will open first to authorize Google Calendar access, then send the invite automatically.
                </div>
              )}
            </div>
          )}

          {/* Error banner mirrored at bottom too so it is always visible near the Confirm button */}
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/70 dark:bg-slate-800/40 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 rounded-xl cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmAssign}
            disabled={isSubmitting || isConnecting || !selectedEmail.trim() || !taskTitle.trim()}
            className={`px-4 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors ${
              isSubmitting || isConnecting || !selectedEmail.trim() || !taskTitle.trim()
                ? 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'
                : 'bg-[#6C47FF] hover:bg-[#5B38EE] text-white cursor-pointer shadow-sm shadow-[#6C47FF]/25'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {isConnecting
                ? 'Connecting Google...'
                : isSubmitting
                ? 'Sending Invite...'
                : token
                ? 'Confirm & Send to Calendar'
                : 'Connect Google & Send Invite'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
