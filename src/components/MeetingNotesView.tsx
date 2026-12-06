import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  FileText,
  Plus,
  Printer,
  Download,
  Copy,
  Check,
  Trash2,
  Edit3,
  CheckSquare,
  Users,
  Settings,
  Search,
  Calendar,
  CalendarPlus,
  Mail,
  UserPlus,
  MapPin,
  UserCheck,
  ArrowRight,
  CheckCircle2,
  Send,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import {
  AssigneeContact,
  MeetingNote,
  MeetingPoint,
  MeetingPointType,
  MomTemplateConfig,
  Priority,
  Task
} from '../types';
import { getTodayFormatted } from '../utils/taskUtils';
import { formatTime12h } from './DailyWorkingView';
import {
  generateStandaloneMomWordHtml,
  renderCustomMomTemplate,
  sanitizeMomHtml
} from '../utils/momUtils';
import { AssignCalendarModal } from './AssignCalendarModal';

interface MeetingNotesViewProps {
  meetings: MeetingNote[];
  tasks?: Task[];
  assigneeDirectory?: AssigneeContact[];
  momTemplate: MomTemplateConfig;
  onSaveMeeting: (meeting: MeetingNote, options?: { silent?: boolean }) => Promise<void> | void;
  onDeleteMeeting: (meetingId: string) => Promise<void> | void;
  onConvertPointToTask: (meeting: MeetingNote, point: MeetingPoint) => Promise<string | undefined>;
  onConvertPointToFollowUp: (meeting: MeetingNote, point: MeetingPoint) => Promise<string | undefined>;
  onAddAssigneeContact: (contact: Omit<AssigneeContact, 'id'>) => Promise<AssigneeContact> | AssigneeContact;
  onCalendarAssigned: (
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
  ) => Promise<{ taskId?: string } | void>;
  onSelectTaskById: (taskId: string) => void;
  onOpenMomSettings: () => void;
  onShowToast?: (message: string, type: 'success' | 'info' | 'error') => void;
}

function generateMeetingId(existing: MeetingNote[]): string {
  const year = new Date().getFullYear();
  let maxNum = 0;
  existing.forEach(m => {
    const match = (m.refNumber || m.id).match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (!isNaN(n) && n > maxNum) maxNum = n;
    }
  });
  return `MOM-${year}-${String(maxNum + 1).padStart(3, '0')}`;
}

export const MeetingNotesView: React.FC<MeetingNotesViewProps> = ({
  meetings,
  tasks = [],
  assigneeDirectory = [],
  momTemplate,
  onSaveMeeting,
  onDeleteMeeting,
  onConvertPointToTask,
  onConvertPointToFollowUp,
  onAddAssigneeContact,
  onCalendarAssigned,
  onSelectTaskById,
  onOpenMomSettings,
  onShowToast
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'LIST' | 'EDITOR' | 'PRINT_REPORT'>('LIST');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [reportMeetingId, setReportMeetingId] = useState<string>('');
  const [copiedMom, setCopiedMom] = useState<boolean>(false);

  // Calendar Assignment Modal state
  const [calendarModalTarget, setCalendarModalTarget] = useState<{
    meeting: MeetingNote;
    point: MeetingPoint;
    fromEditor: boolean;
  } | null>(null);

  // Editor form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [refNumber, setRefNumber] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [date, setDate] = useState<string>(getTodayFormatted());
  const [startTime, setStartTime] = useState<string>('10:00');
  const [endTime, setEndTime] = useState<string>('11:00');
  const [venue, setVenue] = useState<string>('');
  const [chairperson, setChairperson] = useState<string>('');
  const [department, setDepartment] = useState<string>('');
  const [attendeesInput, setAttendeesInput] = useState<string>('');
  const [agenda, setAgenda] = useState<string>('');
  const [meetingNotes, setMeetingNotes] = useState<string>('');
  const [summary, setSummary] = useState<string>('');
  const [nextMeetingDate, setNextMeetingDate] = useState<string>('');
  const [preparedBy, setPreparedBy] = useState<string>('');
  const [approvedBy, setApprovedBy] = useState<string>('');
  const [points, setPoints] = useState<MeetingPoint[]>([]);
  const [showMeetingDetails, setShowMeetingDetails] = useState<boolean>(false);

  // Inline point composer state
  const [newPointText, setNewPointText] = useState<string>('');
  const [newPointType, setNewPointType] = useState<MeetingPointType>('ACTION_ITEM');
  const [newPointOwner, setNewPointOwner] = useState<string>('');
  const [newPointOwnerEmail, setNewPointOwnerEmail] = useState<string>('');
  const [showQuickAddEmail, setShowQuickAddEmail] = useState<boolean>(false);
  const [quickEmailName, setQuickEmailName] = useState<string>('');
  const [quickEmailAddress, setQuickEmailAddress] = useState<string>('');
  const [newPointDue, setNewPointDue] = useState<string>(getTodayFormatted());
  const [newPointPriority, setNewPointPriority] = useState<Priority>('MEDIUM');
  const [newPointRemarks, setNewPointRemarks] = useState<string>('');
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const baselineSnapshotRef = useRef<string>('');
  const skipNextBaselineResetRef = useRef<boolean>(false);

  // Combined deduplicated Email ID dropdown options (Saved directory + task contacts + meeting point emails)
  const allEmailOptions = useMemo<AssigneeContact[]>(() => {
    const map = new Map<string, AssigneeContact>();
    const addCandidate = (email?: string, name?: string, id?: string) => {
      if (!email) return;
      const clean = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return;
      if (!map.has(clean)) {
        map.set(clean, {
          id: id || `em_${clean}`,
          name: (name || '').trim() || clean.split('@')[0],
          email: clean
        });
      }
    };

    assigneeDirectory.forEach(c => addCandidate(c.email, c.name, c.id));
    tasks.forEach(t => {
      addCandidate(t.contact?.email, t.contact?.personName || t.assignedTo);
      addCandidate(t.googleSyncEmail, t.assignedTo);
    });
    meetings.forEach(m => {
      (m.points || []).forEach(p => {
        addCandidate(p.ownerEmail, p.owner);
        addCandidate(p.calendarAssignedEmail, p.owner);
      });
      (m.attendees || []).forEach(att => {
        const match = att.match(/[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]+/);
        if (match) addCandidate(match[0], att.replace(match[0], '').replace(/[<>()]/g, '').trim());
      });
    });

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [assigneeDirectory, tasks, meetings]);

  const editorSnapshot = useMemo(
    () =>
      JSON.stringify({
        refNumber,
        title,
        date,
        startTime,
        endTime,
        venue,
        chairperson,
        department,
        attendeesInput,
        agenda,
        meetingNotes,
        summary,
        nextMeetingDate,
        preparedBy,
        approvedBy,
        points
      }),
    [
      refNumber,
      title,
      date,
      startTime,
      endTime,
      venue,
      chairperson,
      department,
      attendeesInput,
      agenda,
      meetingNotes,
      summary,
      nextMeetingDate,
      preparedBy,
      approvedBy,
      points
    ]
  );

  const startNewMeeting = () => {
    const nextRef = generateMeetingId(meetings);
    setEditingId(null);
    setRefNumber(nextRef);
    setTitle('');
    setDate(getTodayFormatted());
    setStartTime('10:00');
    setEndTime('11:00');
    setVenue('');
    setChairperson('');
    setDepartment('');
    setAttendeesInput('');
    setAgenda('');
    setMeetingNotes('');
    setSummary('');
    setNextMeetingDate('');
    setPreparedBy('');
    setApprovedBy('');
    setPoints([]);
    setShowMeetingDetails(false);
    setAutoSaveStatus('idle');
    skipNextBaselineResetRef.current = true;
    setActiveSubTab('EDITOR');
  };

  const openMeetingForEdit = (meeting: MeetingNote) => {
    setEditingId(meeting.id);
    setRefNumber(meeting.refNumber || meeting.id);
    setTitle(meeting.title);
    setDate(meeting.date);
    setStartTime(meeting.startTime || '10:00');
    setEndTime(meeting.endTime || '11:00');
    setVenue(meeting.venue || '');
    setChairperson(meeting.chairperson || '');
    setDepartment(meeting.department || '');
    setAttendeesInput((meeting.attendees || []).join(', '));
    setAgenda(meeting.agenda || '');
    setMeetingNotes(meeting.notes || '');
    setSummary(meeting.summary || '');
    setNextMeetingDate(meeting.nextMeetingDate || '');
    setPreparedBy(meeting.preparedBy || '');
    setApprovedBy(meeting.approvedBy || '');
    setPoints(meeting.points || []);
    setShowMeetingDetails(false);
    setAutoSaveStatus('idle');
    skipNextBaselineResetRef.current = true;
    setActiveSubTab('EDITOR');
  };

  const openMeetingReport = (meeting: MeetingNote) => {
    setReportMeetingId(meeting.id);
    setActiveSubTab('PRINT_REPORT');
  };

  // Capture baseline right after opening an existing or new meeting in the editor
  useEffect(() => {
    if (activeSubTab === 'EDITOR' && skipNextBaselineResetRef.current) {
      baselineSnapshotRef.current = editorSnapshot;
      skipNextBaselineResetRef.current = false;
    }
  }, [activeSubTab, editorSnapshot]);

  // Automatic debounced save to database while editing a meeting note
  useEffect(() => {
    if (activeSubTab !== 'EDITOR') return;
    if (skipNextBaselineResetRef.current) return;
    if (!baselineSnapshotRef.current || editorSnapshot === baselineSnapshotRef.current) return;
    if (!title.trim() && !meetingNotes.trim() && points.length === 0) return;

    const timer = window.setTimeout(async () => {
      const meetingObj = buildMeetingFromDraft();
      setAutoSaveStatus('saving');
      try {
        await onSaveMeeting(meetingObj, { silent: true });
        setEditingId(meetingObj.id);
        setReportMeetingId(meetingObj.id);
        baselineSnapshotRef.current = editorSnapshot;
        setAutoSaveStatus('saved');
      } catch {
        setAutoSaveStatus('idle');
      }
    }, 750);

    return () => window.clearTimeout(timer);
  }, [activeSubTab, editorSnapshot, title, meetingNotes, points.length]);

  const handleAddPointToDraft = () => {
    if (!newPointText.trim()) {
      onShowToast?.('Enter a discussion or action point first.', 'info');
      return;
    }
    const matchedContact = allEmailOptions.find(
      c => c.email.toLowerCase() === newPointOwnerEmail.trim().toLowerCase()
    );
    const pt: MeetingPoint = {
      id: `pt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      text: newPointText.trim(),
      type: newPointType,
      owner: newPointOwner.trim() || matchedContact?.name || undefined,
      ownerEmail: newPointOwnerEmail.trim() || undefined,
      dueDate: newPointDue || undefined,
      priority: newPointPriority,
      remarks: newPointRemarks.trim() || undefined
    };
    const nextPoints = [...points, pt];
    setPoints(nextPoints);
    setNewPointText('');
    setNewPointRemarks('');

    // Auto-save immediately when adding a meeting point so it is never lost
    const meetingObj = { ...buildMeetingFromDraft(), points: nextPoints };
    setEditingId(meetingObj.id);
    setReportMeetingId(meetingObj.id);
    setAutoSaveStatus('saving');
    Promise.resolve(onSaveMeeting(meetingObj, { silent: true }))
      .then(() => setAutoSaveStatus('saved'))
      .catch(() => setAutoSaveStatus('idle'));
  };

  const handleQuickSaveComposerEmail = async () => {
    const cleanEmail = quickEmailAddress.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      onShowToast?.('Please enter a valid email address.', 'error');
      return;
    }
    const name = quickEmailName.trim() || cleanEmail.split('@')[0];
    const saved = await onAddAssigneeContact({ name, email: cleanEmail });
    setNewPointOwnerEmail(saved.email);
    if (!newPointOwner.trim()) {
      setNewPointOwner(saved.name);
    }
    setQuickEmailName('');
    setQuickEmailAddress('');
    setShowQuickAddEmail(false);
  };

  const handleRemoveDraftPoint = (pointId: string) => {
    const nextPoints = points.filter(p => p.id !== pointId);
    setPoints(nextPoints);
    if (editingId || title.trim()) {
      const meetingObj = { ...buildMeetingFromDraft(), points: nextPoints };
      setAutoSaveStatus('saving');
      Promise.resolve(onSaveMeeting(meetingObj, { silent: true }))
        .then(() => setAutoSaveStatus('saved'))
        .catch(() => setAutoSaveStatus('idle'));
    }
  };

  const buildMeetingFromDraft = (): MeetingNote => {
    const id = editingId || refNumber || generateMeetingId(meetings);
    const nowIso = new Date().toISOString();
    const existing = meetings.find(m => m.id === id);
    return {
      id,
      refNumber: refNumber.trim() || id,
      title: title.trim() || 'Untitled Meeting',
      date: date || getTodayFormatted(),
      startTime: startTime || '10:00',
      endTime: endTime || '11:00',
      venue: venue.trim(),
      chairperson: chairperson.trim(),
      department: department.trim(),
      attendees: attendeesInput
        .split(',')
        .map(s => s.trim())
        .filter(Boolean),
      agenda: agenda.trim(),
      notes: meetingNotes.trim(),
      summary: summary.trim(),
      points,
      nextMeetingDate: nextMeetingDate || undefined,
      preparedBy: preparedBy.trim() || undefined,
      approvedBy: approvedBy.trim() || undefined,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso
    };
  };

  const handleSaveDraft = async (openReportAfter = false) => {
    if (!title.trim()) {
      onShowToast?.('Please enter a Meeting Title.', 'error');
      return;
    }
    const meetingObj = buildMeetingFromDraft();
    await onSaveMeeting(meetingObj);
    setEditingId(meetingObj.id);
    setReportMeetingId(meetingObj.id);
    if (openReportAfter) {
      setActiveSubTab('PRINT_REPORT');
    } else {
      setActiveSubTab('LIST');
    }
  };

  // Convert single point inside editor (auto-saves meeting first so links persist cleanly)
  const handlePointToTask = async (meeting: MeetingNote, point: MeetingPoint, fromEditor = false) => {
    const createdTaskId = await onConvertPointToTask(meeting, point);
    if (createdTaskId && fromEditor) {
      setPoints(prev =>
        prev.map(p => (p.id === point.id ? { ...p, addedToTaskId: createdTaskId } : p))
      );
      setEditingId(meeting.id);
    }
  };

  const handlePointToFollowUp = async (meeting: MeetingNote, point: MeetingPoint, fromEditor = false) => {
    const createdFollowUpId = await onConvertPointToFollowUp(meeting, point);
    if (createdFollowUpId && fromEditor) {
      setPoints(prev =>
        prev.map(p => (p.id === point.id ? { ...p, addedToFollowUpId: createdFollowUpId } : p))
      );
      setEditingId(meeting.id);
    }
  };

  const handlePushAllUnlinkedPoints = async (meeting: MeetingNote, fromEditor = false) => {
    let workingMeeting = { ...meeting, points: [...meeting.points] };
    let addedTasks = 0;
    let addedFollowUps = 0;

    for (let i = 0; i < workingMeeting.points.length; i++) {
      const pt = workingMeeting.points[i];
      if (pt.type === 'ACTION_ITEM' && !pt.addedToTaskId) {
        const taskId = await onConvertPointToTask(workingMeeting, pt);
        if (taskId) {
          workingMeeting.points[i] = { ...pt, addedToTaskId: taskId };
          addedTasks++;
        }
      } else if (pt.type === 'FOLLOW_UP' && !pt.addedToFollowUpId) {
        const fuId = await onConvertPointToFollowUp(workingMeeting, pt);
        if (fuId) {
          workingMeeting.points[i] = { ...pt, addedToFollowUpId: fuId };
          addedFollowUps++;
        }
      }
    }

    if (fromEditor) {
      setPoints(workingMeeting.points);
      setEditingId(workingMeeting.id);
    }

    if (addedTasks === 0 && addedFollowUps === 0) {
      onShowToast?.('All Action Items and Follow-up points are already linked!', 'info');
    } else {
      onShowToast?.(
        `Added ${addedTasks} task(s) and ${addedFollowUps} follow-up(s) automatically to the database!`,
        'success'
      );
    }
  };

  const filteredMeetings = useMemo(() => {
    if (!searchQuery.trim()) return meetings;
    const q = searchQuery.toLowerCase();
    return meetings.filter(
      m =>
        m.title.toLowerCase().includes(q) ||
        m.refNumber?.toLowerCase().includes(q) ||
        m.chairperson?.toLowerCase().includes(q) ||
        m.department?.toLowerCase().includes(q) ||
        m.agenda?.toLowerCase().includes(q) ||
        m.notes?.toLowerCase().includes(q) ||
        m.points?.some(p => p.text.toLowerCase().includes(q) || p.owner?.toLowerCase().includes(q))
    );
  }, [meetings, searchQuery]);

  const activeReportMeeting = useMemo(() => {
    if (reportMeetingId) {
      const found = meetings.find(m => m.id === reportMeetingId);
      if (found) return found;
    }
    return meetings[0] || null;
  }, [meetings, reportMeetingId]);

  const handleDownloadWordDoc = (meeting: MeetingNote) => {
    const html = generateStandaloneMomWordHtml(meeting, momTemplate);
    const blob = new Blob([html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(meeting.refNumber || meeting.id).replace(/[^a-zA-Z0-9_-]/g, '_')}_MoM.doc`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onShowToast?.('Downloaded MoM Word document (.doc)!', 'success');
  };

  const handleCopyMomText = (meeting: MeetingNote) => {
    const lines = [
      `${momTemplate.organizationName}`,
      `${momTemplate.documentTitle}`,
      `Ref: ${meeting.refNumber || meeting.id} | Date: ${meeting.date} | Time: ${formatTime12h(meeting.startTime)} - ${formatTime12h(meeting.endTime)}`,
      `Title: ${meeting.title}`,
      `Venue: ${meeting.venue || '—'} | Chairperson: ${meeting.chairperson || '—'}`,
      `Attendees: ${(meeting.attendees || []).join(', ') || '—'}`,
      `Agenda: ${meeting.agenda || '—'}`,
      meeting.notes ? `NOTES:\n${meeting.notes}` : '',
      '------------------------------------------------------------',
      'DISCUSSION POINTS, ACTION ITEMS & FOLLOW-UPS:',
      ...(meeting.points || []).map(
        (p, idx) =>
          `${idx + 1}. [${p.type.replace('_', ' ')}] ${p.text}${p.owner ? ` — Owner: ${p.owner}` : ''}${p.dueDate ? ` (Due: ${p.dueDate})` : ''}${p.remarks ? ` | Remarks: ${p.remarks}` : ''}`
      ),
      '------------------------------------------------------------',
      meeting.summary ? `Closing Notes / Summary: ${meeting.summary}` : '',
      meeting.nextMeetingDate ? `Next Meeting: ${meeting.nextMeetingDate}` : ''
    ].filter(Boolean);

    navigator.clipboard.writeText(lines.join('\n'));
    setCopiedMom(true);
    setTimeout(() => setCopiedMom(false), 2500);
    onShowToast?.('Formatted MoM copied to clipboard!', 'success');
  };

  const getPointTypeBadge = (type: MeetingPointType) => {
    switch (type) {
      case 'ACTION_ITEM':
        return 'bg-[#EEEBFF] text-[#6C47FF] dark:bg-indigo-950/70 dark:text-indigo-300';
      case 'FOLLOW_UP':
        return 'bg-[#FDE2E2] text-[#BE123C] dark:bg-rose-950/70 dark:text-rose-300';
      case 'DECISION':
        return 'bg-[#D9FCEB] text-[#0E9F6E] dark:bg-emerald-950/70 dark:text-emerald-300';
      case 'DISCUSSION':
      default:
        return 'bg-[#F1F3F9] text-slate-600 dark:bg-slate-800 dark:text-slate-300';
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header & Sub-Tabs (Hidden in Print) */}
      <div className="space-y-4 no-print">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#1A1D2B] dark:text-white">
              Meeting Notes &amp; MoM
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Record meeting minutes, convert discussion points directly into Tasks &amp; Follow-ups, and print formatted MoM reports.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onOpenMomSettings}
              className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5 text-[#6C47FF]" />
              <span>MoM Header &amp; Format</span>
            </button>

            <button
              onClick={startNewMeeting}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#6C47FF] hover:bg-[#5B38EE] text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>New Meeting Note</span>
            </button>
          </div>
        </div>

        {/* Underline Tabs */}
        <div className="flex items-center gap-7 border-b border-[#ECEEF5] dark:border-slate-800 text-sm overflow-x-auto">
          <button
            onClick={() => setActiveSubTab('LIST')}
            className={`pb-3 px-1 font-semibold flex items-center gap-2 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'LIST'
                ? 'border-[#6C47FF] text-[#1A1D2B] dark:text-white'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-[#EEEBFF] dark:bg-indigo-950 text-[#6C47FF] dark:text-indigo-300 tabular-nums">
              {meetings.length}
            </span>
            <span>All Meetings</span>
          </button>

          <button
            onClick={() => {
              if (!editingId && !refNumber) startNewMeeting();
              else setActiveSubTab('EDITOR');
            }}
            className={`pb-3 px-1 font-semibold flex items-center gap-2 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'EDITOR'
                ? 'border-[#6C47FF] text-[#1A1D2B] dark:text-white'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{editingId ? 'Edit Meeting Note' : 'New Meeting Note'}</span>
          </button>

          <button
            onClick={() => setActiveSubTab('PRINT_REPORT')}
            className={`pb-3 px-1 font-semibold flex items-center gap-2 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'PRINT_REPORT'
                ? 'border-[#6C47FF] text-[#1A1D2B] dark:text-white'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Printer className="w-3.5 h-3.5" />
            <span>MoM Report &amp; Print</span>
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: ALL MEETING NOTES LIST                                     */}
      {/* ================================================================= */}
      {activeSubTab === 'LIST' && (
        <div className="space-y-4">
          {meetings.length > 0 && (
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search meetings, chairperson, agenda, or points..."
                className="w-full pl-10 pr-4 py-2 text-xs bg-[#F7F8FC] dark:bg-slate-900 border border-[#ECEEF5] dark:border-slate-800 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]/40"
              />
            </div>
          )}

          {filteredMeetings.length === 0 ? (
            <div className="py-16 px-6 text-center rounded-2xl border border-dashed border-[#DCE0EE] dark:border-slate-800 space-y-4">
              <FileText className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[#1A1D2B] dark:text-white">
                  No meeting notes recorded yet
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Create your first Meeting Note to capture discussion points, send action items straight to Tasks &amp; Follow-ups, and print an official MoM using your uploaded letterhead.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  onClick={startNewMeeting}
                  className="px-4 py-2.5 bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create First Meeting Note</span>
                </button>
                <button
                  onClick={onOpenMomSettings}
                  className="px-4 py-2.5 bg-[#F7F8FC] dark:bg-slate-800 text-[#1A1D2B] dark:text-slate-200 text-xs font-semibold rounded-xl border border-[#ECEEF5] dark:border-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-[#6C47FF]" />
                  <span>Upload MoM Header &amp; Format</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredMeetings.map(meeting => {
                const totalPts = meeting.points?.length || 0;
                const linkedTasksCount = (meeting.points || []).filter(p => p.addedToTaskId).length;
                const linkedFollowUpsCount = (meeting.points || []).filter(p => p.addedToFollowUpId).length;

                return (
                  <div
                    key={meeting.id}
                    className="bg-white dark:bg-slate-900 border border-[#ECEEF5] dark:border-slate-800 rounded-2xl p-5 space-y-4"
                  >
                    {/* Top Row */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-slate-500">
                          <span className="font-mono font-semibold text-[#6C47FF] dark:text-indigo-400">
                            {meeting.refNumber || meeting.id}
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Calendar className="w-3 h-3" /> {meeting.date} ({formatTime12h(meeting.startTime)} – {formatTime12h(meeting.endTime)})
                          </span>
                          {meeting.venue && (
                            <>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3 h-3" /> {meeting.venue}
                              </span>
                            </>
                          )}
                          {meeting.chairperson && (
                            <>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1">
                                <UserCheck className="w-3 h-3" /> {meeting.chairperson}
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-[#1A1D2B] dark:text-white">
                          {meeting.title}
                        </h3>
                        {meeting.agenda && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                            {meeting.agenda}
                          </p>
                        )}
                        {meeting.notes && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 bg-[#F7F8FC] dark:bg-slate-800/70 border border-[#ECEEF5] dark:border-slate-700/70 rounded-xl px-3 py-2 mt-1.5 whitespace-pre-wrap line-clamp-3">
                            {meeting.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => openMeetingReport(meeting)}
                          className="px-3 py-1.5 text-xs font-semibold bg-[#EEEBFF] dark:bg-indigo-950/70 text-[#6C47FF] dark:text-indigo-300 hover:opacity-90 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>MoM Report / Print</span>
                        </button>
                        <button
                          onClick={() => openMeetingForEdit(meeting)}
                          className="p-2 text-slate-500 hover:text-[#1A1D2B] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
                          title="Edit Meeting Note"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onDeleteMeeting(meeting.id)}
                          className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-xl cursor-pointer"
                          title="Delete Meeting Note"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Discussion Points & Quick Convert to Tasks / Follow-ups */}
                    {totalPts > 0 && (
                      <div className="border-t border-[#ECEEF5] dark:border-slate-800 pt-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">
                            Meeting Points ({totalPts}) · {linkedTasksCount} in Tasks · {linkedFollowUpsCount} in Follow-ups
                          </span>
                          <button
                            onClick={() => handlePushAllUnlinkedPoints(meeting, false)}
                            className="text-[11.5px] font-semibold text-[#6C47FF] hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            <span>Auto-Push Action &amp; Follow-up Points</span>
                          </button>
                        </div>

                        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                          {meeting.points.map((pt, idx) => (
                            <div
                              key={pt.id}
                              className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                            >
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                                    {idx + 1}.
                                  </span>
                                  <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${getPointTypeBadge(pt.type)}`}>
                                    {pt.type.replace('_', ' ')}
                                  </span>
                                  <span className="font-medium text-[#1A1D2B] dark:text-slate-100">
                                    {pt.text}
                                  </span>
                                </div>
                                {(pt.owner || pt.ownerEmail || pt.dueDate || pt.remarks) && (
                                  <div className="pl-5 text-[11px] text-slate-400 flex flex-wrap items-center gap-2">
                                    {pt.owner && <span>Owner: {pt.owner}</span>}
                                    {pt.ownerEmail && (
                                      <span className="font-mono text-slate-500">({pt.ownerEmail})</span>
                                    )}
                                    {pt.dueDate && <span>· Due {pt.dueDate}</span>}
                                    {pt.remarks && <span>· {pt.remarks}</span>}
                                  </div>
                                )}
                              </div>

                              {/* Direct Convert & Google Calendar Assign Buttons */}
                              <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-5 sm:pl-0">
                                {pt.calendarAssignedEmail ? (
                                  <button
                                    onClick={() =>
                                      setCalendarModalTarget({
                                        meeting,
                                        point: pt,
                                        fromEditor: false
                                      })
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                    title={`Sent to ${pt.calendarAssignedEmail}'s Google Calendar`}
                                  >
                                    <Calendar className="w-3 h-3" />
                                    <span className="max-w-[140px] truncate">{pt.calendarAssignedEmail}</span>
                                  </button>
                                ) : (
                                  <button
                                    onClick={() =>
                                      setCalendarModalTarget({
                                        meeting,
                                        point: pt,
                                        fromEditor: false
                                      })
                                    }
                                    className="px-2.5 py-1 rounded-lg border border-sky-200 dark:border-sky-800/60 bg-sky-50/70 dark:bg-sky-950/30 hover:border-sky-500 text-sky-700 dark:text-sky-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                    title="Assign this meeting point to someone's Google Calendar"
                                  >
                                    <CalendarPlus className="w-3 h-3" />
                                    <span>Assign Calendar</span>
                                  </button>
                                )}

                                {pt.addedToTaskId ? (
                                  <button
                                    onClick={() => onSelectTaskById(pt.addedToTaskId!)}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>Task {pt.addedToTaskId}</span>
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => handlePointToTask(meeting, pt, false)}
                                    className="px-2.5 py-1 rounded-lg border border-[#ECEEF5] dark:border-slate-700 bg-[#F7F8FC] dark:bg-slate-800 hover:border-[#6C47FF] hover:text-[#6C47FF] text-slate-600 dark:text-slate-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <CheckSquare className="w-3 h-3" />
                                    <span>+ Task</span>
                                  </button>
                                )}

                                {pt.addedToFollowUpId ? (
                                  <button
                                    onClick={() => onSelectTaskById(pt.addedToFollowUpId!)}
                                    className="px-2.5 py-1 rounded-lg bg-[#EEEBFF] dark:bg-indigo-950/70 text-[#6C47FF] dark:text-indigo-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>Follow-up {pt.addedToFollowUpId}</span>
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => handlePointToFollowUp(meeting, pt, false)}
                                    className="px-2.5 py-1 rounded-lg border border-[#ECEEF5] dark:border-slate-700 bg-[#F7F8FC] dark:bg-slate-800 hover:border-rose-400 hover:text-rose-600 text-slate-600 dark:text-slate-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <Users className="w-3 h-3" />
                                    <span>+ Follow-up</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: CREATE / EDIT MEETING NOTE & POINTS                        */}
      {/* Order: 1. Notes -> 2. Discussion Points, Action Items & Follow-ups -> 3. Closing Notes & Signatories */}
      {/* ================================================================= */}
      {activeSubTab === 'EDITOR' && (
        <div className="space-y-6">
          {/* 1. MEETING NOTES (First) */}
          <div className="bg-white dark:bg-slate-900 border border-[#ECEEF5] dark:border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-[#EEEBFF] dark:bg-indigo-950 text-[#6C47FF] dark:text-indigo-300 text-xs font-bold inline-flex items-center justify-center">
                  1
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#1A1D2B] dark:text-white">
                    Meeting Notes
                  </h2>
                  <p className="text-[11.5px] text-slate-500">
                    Start by writing your meeting notes, then capture Discussion Points &amp; Closing Notes below.
                  </p>
                </div>
              </div>
              {autoSaveStatus === 'saving' && (
                <span className="text-[11px] font-medium text-slate-400">
                  Saving to database...
                </span>
              )}
              {autoSaveStatus === 'saved' && (
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Auto-saved to database
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
              <div className="md:col-span-9 space-y-1">
                <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                  Meeting Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Department Weekly Review & Accreditation Planning"
                  className="w-full px-3.5 py-2.5 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]"
                />
              </div>

              <div className="md:col-span-3 space-y-1">
                <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                  Meeting Date
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl tabular-nums"
                />
              </div>

              <div className="md:col-span-12 space-y-1.5">
                <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                  Notes
                </label>
                <textarea
                  rows={6}
                  value={meetingNotes}
                  onChange={(e) => setMeetingNotes(e.target.value)}
                  placeholder="Write your meeting notes, key points discussed, observations, or raw minutes here..."
                  className="w-full px-4 py-3 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF] leading-relaxed"
                />
              </div>
            </div>

            {/* Collapsible MoM Header Details (Ref, Time, Venue, Chairperson, Department, Attendees, Agenda) */}
            <div className="pt-2 border-t border-[#ECEEF5] dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowMeetingDetails(prev => !prev)}
                className="w-full flex items-center justify-between gap-2 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#6C47FF] dark:hover:text-indigo-400 transition-colors cursor-pointer"
              >
                <span className="flex flex-wrap items-center gap-2">
                  <span>MoM Details (Ref, Time, Venue, Chairperson, Attendees, Agenda)</span>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                    {refNumber || 'Auto Ref'} · {formatTime12h(startTime)} – {formatTime12h(endTime)}
                  </span>
                </span>
                {showMeetingDetails ? (
                  <ChevronUp className="w-4 h-4 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0" />
                )}
              </button>

              {showMeetingDetails && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 text-xs pt-4">
                  <div className="md:col-span-4 space-y-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                      MoM Ref Number
                    </label>
                    <input
                      type="text"
                      value={refNumber}
                      onChange={(e) => setRefNumber(e.target.value)}
                      placeholder="MOM-2026-001"
                      className="w-full px-3.5 py-2.5 font-mono bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl"
                    />
                  </div>

                  <div className="md:col-span-4 space-y-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                      Start Time
                    </label>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full px-3 py-2.5 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl tabular-nums"
                    />
                  </div>

                  <div className="md:col-span-4 space-y-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                      End Time
                    </label>
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full px-3 py-2.5 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl tabular-nums"
                    />
                  </div>

                  <div className="md:col-span-4 space-y-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                      Venue / Online Link
                    </label>
                    <input
                      type="text"
                      value={venue}
                      onChange={(e) => setVenue(e.target.value)}
                      placeholder="Conference Hall / Google Meet"
                      className="w-full px-3.5 py-2.5 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl"
                    />
                  </div>

                  <div className="md:col-span-4 space-y-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                      Chairperson / Host
                    </label>
                    <input
                      type="text"
                      value={chairperson}
                      onChange={(e) => setChairperson(e.target.value)}
                      placeholder="Name & designation"
                      className="w-full px-3.5 py-2.5 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl"
                    />
                  </div>

                  <div className="md:col-span-4 space-y-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                      Department / Team
                    </label>
                    <input
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="Department or committee name"
                      className="w-full px-3.5 py-2.5 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl"
                    />
                  </div>

                  <div className="md:col-span-6 space-y-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                      Attendees (comma separated)
                    </label>
                    <input
                      type="text"
                      value={attendeesInput}
                      onChange={(e) => setAttendeesInput(e.target.value)}
                      placeholder="Member 1, Member 2, Member 3..."
                      className="w-full px-3.5 py-2.5 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl"
                    />
                  </div>

                  <div className="md:col-span-6 space-y-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                      Meeting Agenda / Objective
                    </label>
                    <input
                      type="text"
                      value={agenda}
                      onChange={(e) => setAgenda(e.target.value)}
                      placeholder="Main purpose and topics to cover in this meeting..."
                      className="w-full px-3.5 py-2.5 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 2. Discussion Points, Action Items & Follow-ups */}
          <div className="bg-white dark:bg-slate-900 border border-[#ECEEF5] dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-[#EEEBFF] dark:bg-indigo-950 text-[#6C47FF] dark:text-indigo-300 text-xs font-bold inline-flex items-center justify-center">
                  2
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#1A1D2B] dark:text-white">
                    Discussion Points, Action Items &amp; Follow-ups ({points.length})
                  </h2>
                  <p className="text-[11.5px] text-slate-500">
                    Add meeting points below — you can send any point straight to Tasks or Follow-ups with one click.
                  </p>
                </div>
              </div>
              {points.length > 0 && title.trim() && (
                <button
                  type="button"
                  onClick={async () => {
                    const draft = buildMeetingFromDraft();
                    await onSaveMeeting(draft);
                    await handlePushAllUnlinkedPoints(draft, true);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold bg-[#EEEBFF] dark:bg-indigo-950/70 text-[#6C47FF] dark:text-indigo-300 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Push All Action &amp; Follow-ups</span>
                </button>
              )}
            </div>

            {/* Add Point Row */}
            <div className="p-4 rounded-xl bg-[#F7F8FC] dark:bg-slate-800/70 border border-[#ECEEF5] dark:border-slate-700 space-y-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                <div className="md:col-span-6">
                  <input
                    type="text"
                    value={newPointText}
                    onChange={(e) => setNewPointText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddPointToDraft();
                      }
                    }}
                    placeholder="Write discussion point, decision, or action item..."
                    className="w-full px-3.5 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]"
                  />
                </div>

                <div className="md:col-span-2">
                  <select
                    value={newPointType}
                    onChange={(e) => setNewPointType(e.target.value as MeetingPointType)}
                    className="w-full px-2.5 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold"
                  >
                    <option value="ACTION_ITEM">Action Item</option>
                    <option value="FOLLOW_UP">Follow-up</option>
                    <option value="DECISION">Decision</option>
                    <option value="DISCUSSION">Discussion</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <input
                    type="text"
                    value={newPointOwner}
                    onChange={(e) => setNewPointOwner(e.target.value)}
                    placeholder="Owner / Person"
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>

                <div className="md:col-span-2">
                  <input
                    type="date"
                    value={newPointDue}
                    onChange={(e) => setNewPointDue(e.target.value)}
                    className="w-full px-2.5 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                <div className="md:col-span-4">
                  <div className="relative flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <select
                      value={newPointOwnerEmail}
                      onChange={(e) => {
                        if (e.target.value === '__ADD_NEW__') {
                          setShowQuickAddEmail(true);
                          return;
                        }
                        const val = e.target.value;
                        setNewPointOwnerEmail(val);
                        const found = allEmailOptions.find(c => c.email === val);
                        if (found && !newPointOwner.trim()) {
                          setNewPointOwner(found.name);
                        }
                      }}
                      className="w-full px-2.5 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-medium"
                    >
                      <option value="">Assignee Email ID (Dropdown)</option>
                      {allEmailOptions.map(c => (
                        <option key={c.email} value={c.email}>
                          {c.name && c.name !== c.email ? `${c.name} (${c.email})` : c.email}
                        </option>
                      ))}
                      <option value="__ADD_NEW__">+ Add New Email ID...</option>
                    </select>
                  </div>
                </div>

                <div className="md:col-span-2">
                  <select
                    value={newPointPriority}
                    onChange={(e) => setNewPointPriority(e.target.value as Priority)}
                    className="w-full px-2.5 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-medium"
                  >
                    <option value="CRITICAL">Critical</option>
                    <option value="HIGH">High</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="LOW">Low</option>
                  </select>
                </div>

                <div className="md:col-span-4">
                  <input
                    type="text"
                    value={newPointRemarks}
                    onChange={(e) => setNewPointRemarks(e.target.value)}
                    placeholder="Optional remarks / follow-up note..."
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>

                <div className="md:col-span-2">
                  <button
                    type="button"
                    onClick={handleAddPointToDraft}
                    className="w-full py-2 px-3 bg-[#6C47FF] hover:bg-[#5B38EE] text-white font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Point</span>
                  </button>
                </div>
              </div>

              {/* Inline quick-add email bar inside composer */}
              {showQuickAddEmail && (
                <div className="p-3 bg-white dark:bg-slate-900 border border-[#6C47FF]/30 rounded-xl flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={quickEmailName}
                    onChange={(e) => setQuickEmailName(e.target.value)}
                    placeholder="Person Name"
                    className="flex-1 min-w-[140px] px-3 py-1.5 bg-[#F7F8FC] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <input
                    type="email"
                    value={quickEmailAddress}
                    onChange={(e) => setQuickEmailAddress(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleQuickSaveComposerEmail();
                      }
                    }}
                    placeholder="person@gmail.com"
                    className="flex-1 min-w-[180px] px-3 py-1.5 bg-[#F7F8FC] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={handleQuickSaveComposerEmail}
                    className="px-3 py-1.5 bg-[#6C47FF] hover:bg-[#5B38EE] text-white font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Save Email</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowQuickAddEmail(false)}
                    className="px-2.5 py-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            {/* Draft Points List */}
            {points.length > 0 && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {points.map((pt, idx) => (
                  <div
                    key={pt.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-slate-400 tabular-nums">{idx + 1}.</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${getPointTypeBadge(pt.type)}`}>
                          {pt.type.replace('_', ' ')}
                        </span>
                        <span className="font-semibold text-[#1A1D2B] dark:text-slate-100">{pt.text}</span>
                      </div>
                      <div className="pl-5 text-[11px] text-slate-400 flex flex-wrap items-center gap-2">
                        {pt.owner && <span>Owner: {pt.owner}</span>}
                        {pt.ownerEmail && (
                          <span className="font-mono text-slate-500">({pt.ownerEmail})</span>
                        )}
                        {pt.dueDate && <span>· Due {pt.dueDate}</span>}
                        {pt.priority && <span>· {pt.priority}</span>}
                        {pt.remarks && <span>· {pt.remarks}</span>}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          const draft = buildMeetingFromDraft();
                          await onSaveMeeting(draft, { silent: true });
                          setEditingId(draft.id);
                          setCalendarModalTarget({
                            meeting: draft,
                            point: pt,
                            fromEditor: true
                          });
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                          pt.calendarAssignedEmail
                            ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                            : 'border border-sky-200 dark:border-sky-800/60 bg-sky-50/70 dark:bg-sky-950/30 hover:border-sky-500 text-sky-700 dark:text-sky-300'
                        }`}
                      >
                        {pt.calendarAssignedEmail ? (
                          <>
                            <Calendar className="w-3 h-3" />
                            <span className="max-w-[130px] truncate">{pt.calendarAssignedEmail}</span>
                          </>
                        ) : (
                          <>
                            <CalendarPlus className="w-3 h-3" />
                            <span>Assign Calendar</span>
                          </>
                        )}
                      </button>

                      {pt.addedToTaskId ? (
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                          Task {pt.addedToTaskId}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!title.trim()) {
                              onShowToast?.('Enter a Meeting Title before adding points to Tasks.', 'info');
                              return;
                            }
                            const draft = buildMeetingFromDraft();
                            await onSaveMeeting(draft);
                            await handlePointToTask(draft, pt, true);
                          }}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#6C47FF] hover:text-[#6C47FF] text-[11px] font-semibold cursor-pointer"
                        >
                          + Add to Tasks
                        </button>
                      )}

                      {pt.addedToFollowUpId ? (
                        <span className="px-2.5 py-1 rounded-lg bg-[#EEEBFF] dark:bg-indigo-950/70 text-[#6C47FF] dark:text-indigo-300 text-[11px] font-semibold">
                          Follow-up {pt.addedToFollowUpId}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!title.trim()) {
                              onShowToast?.('Enter a Meeting Title before adding points to Follow-ups.', 'info');
                              return;
                            }
                            const draft = buildMeetingFromDraft();
                            await onSaveMeeting(draft);
                            await handlePointToFollowUp(draft, pt, true);
                          }}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-rose-400 hover:text-rose-600 text-[11px] font-semibold cursor-pointer"
                        >
                          + Add to Follow-ups
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleRemoveDraftPoint(pt.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                        title="Remove point"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3. Closing Notes & Signatories */}
          <div className="bg-white dark:bg-slate-900 border border-[#ECEEF5] dark:border-slate-800 rounded-2xl p-6 space-y-4 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-[#EEEBFF] dark:bg-indigo-950 text-[#6C47FF] dark:text-indigo-300 text-xs font-bold inline-flex items-center justify-center">
                3
              </span>
              <h2 className="text-sm font-bold text-[#1A1D2B] dark:text-white">
                Closing Notes &amp; Signatories
              </h2>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                General Summary / Closing Remarks
              </label>
              <textarea
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Overall outcome of the meeting, key resolutions, or closing note..."
                className="w-full px-3.5 py-2.5 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                  Next Meeting Date
                </label>
                <input
                  type="date"
                  value={nextMeetingDate}
                  onChange={(e) => setNextMeetingDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                  {momTemplate.preparedByLabel || 'Prepared By'}
                </label>
                <input
                  type="text"
                  value={preparedBy}
                  onChange={(e) => setPreparedBy(e.target.value)}
                  placeholder="Your name / Coordinator"
                  className="w-full px-3.5 py-2.5 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-600 dark:text-slate-300 block">
                  {momTemplate.approvedByLabel || 'Approved By'}
                </label>
                <input
                  type="text"
                  value={approvedBy}
                  onChange={(e) => setApprovedBy(e.target.value)}
                  placeholder="HOD / Principal / Lead"
                  className="w-full px-3.5 py-2.5 bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl"
                />
              </div>
            </div>

            {/* Save Bar */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[#ECEEF5] dark:border-slate-800">
              <button
                type="button"
                onClick={() => setActiveSubTab('LIST')}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleSaveDraft(false)}
                className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white font-semibold cursor-pointer"
              >
                Save Meeting Note
              </button>
              <button
                type="button"
                onClick={() => handleSaveDraft(true)}
                className="px-5 py-2.5 rounded-xl bg-[#6C47FF] hover:bg-[#5B38EE] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>Save &amp; Print MoM</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: MoM REPORT & OFFICIAL PRINTABLE DOCUMENT                   */}
      {/* ================================================================= */}
      {activeSubTab === 'PRINT_REPORT' && (
        <div className="space-y-5">
          {/* Print Controls Toolbar */}
          <div className="bg-white dark:bg-slate-900 border border-[#ECEEF5] dark:border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
            <div className="flex-1 max-w-md">
              <select
                value={activeReportMeeting?.id || ''}
                onChange={(e) => setReportMeetingId(e.target.value)}
                className="w-full px-3.5 py-2 text-xs font-semibold bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl"
              >
                {meetings.length === 0 && <option value="">No saved meetings yet</option>}
                {meetings.map(m => (
                  <option key={m.id} value={m.id}>
                    {m.refNumber || m.id} — {m.title} ({m.date})
                  </option>
                ))}
              </select>
            </div>

            {activeReportMeeting && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  onClick={onOpenMomSettings}
                  className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5 text-[#6C47FF]" />
                  <span>Header / Format</span>
                </button>
                <button
                  onClick={() => handleCopyMomText(activeReportMeeting)}
                  className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedMom ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>Copy Text</span>
                </button>
                <button
                  onClick={() => handleDownloadWordDoc(activeReportMeeting)}
                  className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download .doc</span>
                </button>
                <button
                  onClick={() => window.print()}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#6C47FF] hover:bg-[#5B38EE] text-white inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save PDF</span>
                </button>
              </div>
            )}
          </div>

          {!activeReportMeeting ? (
            <div className="bg-white dark:bg-slate-900 border border-[#ECEEF5] dark:border-slate-800 rounded-2xl p-12 text-center text-sm text-slate-500">
              Create a Meeting Note first to preview and print the official MoM report.
            </div>
          ) : (
            /* Official A4 Crisp White Printable Sheet */
            <div className="mom-printable-sheet bg-white text-[#1A1D2B] border border-slate-200 rounded-2xl p-8 sm:p-10 shadow-xs max-w-4xl mx-auto">
              {momTemplate.layoutPreset === 'CUSTOM_TEMPLATE' && momTemplate.customFormatContent?.trim() ? (
                <div
                  dangerouslySetInnerHTML={{
                    __html: renderCustomMomTemplate(
                      momTemplate.customFormatContent,
                      activeReportMeeting,
                      momTemplate
                    )
                  }}
                />
              ) : (
                <div className="space-y-6">
                  {/* Official Header: Uploaded HTML Header OR Uploaded Image Header + Institutional Title */}
                  {momTemplate.headerHtmlContent?.trim() ? (
                    <div
                      className="pb-4 border-b-2 border-slate-900"
                      dangerouslySetInnerHTML={{
                        __html: sanitizeMomHtml(momTemplate.headerHtmlContent)
                      }}
                    />
                  ) : (
                    <div
                      className={`pb-4 border-b-2 border-slate-900 space-y-1.5 ${
                        momTemplate.headerAlignment === 'center' ? 'text-center' : 'text-left'
                      }`}
                    >
                      {momTemplate.headerImageDataUrl && (
                        <img
                          src={momTemplate.headerImageDataUrl}
                          alt="Uploaded Official Letterhead Header"
                          className={`max-h-28 max-w-full object-contain mb-2 ${
                            momTemplate.headerAlignment === 'center' ? 'mx-auto' : ''
                          }`}
                        />
                      )}
                      <h2 className="text-xl font-bold text-slate-950 tracking-tight">
                        {momTemplate.organizationName}
                      </h2>
                      {momTemplate.departmentLine && (
                        <p className="text-xs font-medium text-slate-600">
                          {momTemplate.departmentLine}
                        </p>
                      )}
                      <div className="pt-2">
                        <span className="text-sm font-bold tracking-wider uppercase text-slate-900">
                          {momTemplate.documentTitle}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Meeting Metadata Table */}
                  <table className="w-full border-collapse text-xs">
                    <tbody>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-bold w-1/6">
                          MoM Ref No
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-mono w-2/6">
                          {activeReportMeeting.refNumber || activeReportMeeting.id}
                        </td>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-bold w-1/6">
                          Date
                        </td>
                        <td className="border border-slate-300 px-3 py-2 tabular-nums w-2/6">
                          {activeReportMeeting.date}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-bold">
                          Meeting Title
                        </td>
                        <td className="border border-slate-300 px-3 py-2 font-semibold">
                          {activeReportMeeting.title}
                        </td>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-bold">
                          Time
                        </td>
                        <td className="border border-slate-300 px-3 py-2 tabular-nums">
                          {formatTime12h(activeReportMeeting.startTime)} – {formatTime12h(activeReportMeeting.endTime)}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-bold">
                          Venue / Mode
                        </td>
                        <td className="border border-slate-300 px-3 py-2">
                          {activeReportMeeting.venue || '—'}
                        </td>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-bold">
                          Chairperson
                        </td>
                        <td className="border border-slate-300 px-3 py-2">
                          {activeReportMeeting.chairperson || '—'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-bold">
                          Department
                        </td>
                        <td className="border border-slate-300 px-3 py-2">
                          {activeReportMeeting.department || '—'}
                        </td>
                        <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-bold">
                          Next Meeting
                        </td>
                        <td className="border border-slate-300 px-3 py-2 tabular-nums">
                          {activeReportMeeting.nextMeetingDate || 'To be decided'}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Attendees & Agenda */}
                  {momTemplate.showAttendeeList && (
                    <div className="text-xs space-y-1">
                      <span className="font-bold text-slate-900">Attendees: </span>
                      <span className="text-slate-700">
                        {(activeReportMeeting.attendees || []).join(', ') || 'Not specified'}
                      </span>
                    </div>
                  )}

                  {activeReportMeeting.agenda && (
                    <div className="text-xs space-y-1">
                      <span className="font-bold text-slate-900">Agenda: </span>
                      <span className="text-slate-700">{activeReportMeeting.agenda}</span>
                    </div>
                  )}

                  {/* 1. Meeting Notes */}
                  {activeReportMeeting.notes && (
                    <div className="text-xs space-y-1">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                        Meeting Notes
                      </h3>
                      <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">
                        {activeReportMeeting.notes}
                      </p>
                    </div>
                  )}

                  {/* 2. Discussion Points, Action Items & Follow-ups */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                      Discussion Points, Action Items &amp; Follow-ups
                    </h3>

                    {momTemplate.layoutPreset === 'EXECUTIVE_BRIEF' ? (
                      <ol className="list-decimal list-inside space-y-2.5 text-xs text-slate-800">
                        {(activeReportMeeting.points || []).map(pt => (
                          <li key={pt.id} className="leading-relaxed">
                            <span className="font-semibold">[{pt.type.replace('_', ' ')}]</span> {pt.text}
                            {(pt.owner || pt.dueDate) && (
                              <span className="text-slate-600">
                                {' '}— Responsible: <strong>{pt.owner || 'TBD'}</strong>
                                {pt.dueDate ? `, Target: ${pt.dueDate}` : ''}
                              </span>
                            )}
                            {pt.remarks && <div className="pl-5 text-slate-500">Remarks: {pt.remarks}</div>}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <table className="w-full border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-100 text-slate-900">
                            <th className="border border-slate-300 px-2.5 py-2 w-10 text-center">#</th>
                            <th className="border border-slate-300 px-3 py-2 text-left">Discussion / Action Point</th>
                            <th className="border border-slate-300 px-2.5 py-2 text-left w-28">Type</th>
                            <th className="border border-slate-300 px-2.5 py-2 text-left w-32">Responsible</th>
                            <th className="border border-slate-300 px-2.5 py-2 text-left w-24">Target Date</th>
                            <th className="border border-slate-300 px-2.5 py-2 text-left w-36">Remarks / Ref</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(activeReportMeeting.points || []).length === 0 ? (
                            <tr>
                              <td colSpan={6} className="border border-slate-300 px-3 py-4 text-center text-slate-500">
                                No discussion points recorded.
                              </td>
                            </tr>
                          ) : (
                            activeReportMeeting.points.map((pt, idx) => {
                              const refs = [
                                pt.addedToTaskId ? `Task: ${pt.addedToTaskId}` : '',
                                pt.addedToFollowUpId ? `Follow-up: ${pt.addedToFollowUpId}` : ''
                              ]
                                .filter(Boolean)
                                .join(' / ');
                              return (
                                <tr key={pt.id}>
                                  <td className="border border-slate-300 px-2.5 py-2 text-center tabular-nums">
                                    {idx + 1}
                                  </td>
                                  <td className="border border-slate-300 px-3 py-2 font-medium">
                                    {pt.text}
                                  </td>
                                  <td className="border border-slate-300 px-2.5 py-2">
                                    {pt.type.replace('_', ' ')}
                                  </td>
                                  <td className="border border-slate-300 px-2.5 py-2">
                                    {pt.owner || '—'}
                                  </td>
                                  <td className="border border-slate-300 px-2.5 py-2 tabular-nums">
                                    {pt.dueDate || '—'}
                                  </td>
                                  <td className="border border-slate-300 px-2.5 py-2 text-slate-600">
                                    {pt.remarks || refs || '—'}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    )}
                  </div>

                  {/* Summary */}
                  {momTemplate.showSummarySection && activeReportMeeting.summary && (
                    <div className="text-xs space-y-1 pt-2">
                      <span className="font-bold text-slate-900 block">Summary / Closing Notes:</span>
                      <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">
                        {activeReportMeeting.summary}
                      </p>
                    </div>
                  )}

                  {/* Signatories */}
                  {momTemplate.showSignatories && (
                    <div className="grid grid-cols-2 gap-8 pt-12 text-xs">
                      <div>
                        <div className="border-t border-slate-700 pt-2 w-52">
                          <div className="font-bold text-slate-900">{momTemplate.preparedByLabel}</div>
                          <div className="text-slate-600">{activeReportMeeting.preparedBy || ''}</div>
                        </div>
                      </div>
                      <div className="flex justify-end">
                        <div className="border-t border-slate-700 pt-2 w-52">
                          <div className="font-bold text-slate-900">{momTemplate.approvedByLabel}</div>
                          <div className="text-slate-600">
                            {activeReportMeeting.approvedBy || activeReportMeeting.chairperson || ''}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Footer Note */}
                  {momTemplate.footerNote && (
                    <div className="pt-4 border-t border-slate-200 text-center text-[10.5px] text-slate-500">
                      {momTemplate.footerNote}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Assign Meeting Point to Another Person's Google Calendar Modal */}
      <AssignCalendarModal
        isOpen={Boolean(calendarModalTarget)}
        onClose={() => setCalendarModalTarget(null)}
        meeting={calendarModalTarget?.meeting || null}
        point={calendarModalTarget?.point || null}
        emailOptions={allEmailOptions}
        onAddAssigneeContact={onAddAssigneeContact}
        onAssignedSuccess={async (meeting, point, info) => {
          const result = await onCalendarAssigned(meeting, point, info);
          if (calendarModalTarget?.fromEditor) {
            setPoints(prev =>
              prev.map(p =>
                p.id === point.id
                  ? {
                      ...p,
                      owner: p.owner || info.assigneeName,
                      ownerEmail: info.email,
                      calendarEventId: info.eventId,
                      calendarEventLink: info.htmlLink,
                      calendarAssignedEmail: info.email,
                      addedToTaskId: result?.taskId || p.addedToTaskId
                    }
                  : p
              )
            );
          }
        }}
        onShowToast={onShowToast}
      />
    </div>
  );
};
