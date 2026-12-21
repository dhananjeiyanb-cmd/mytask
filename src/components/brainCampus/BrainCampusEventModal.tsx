import React, { useEffect, useState } from 'react';
import {
  X,
  Calendar,
  Clock,
  MapPin,
  Building2,
  Users,
  FileText,
  Paperclip,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Sparkles
} from 'lucide-react';
import {
  AssigneeContact,
  BrainCampusEvent,
  BrainCampusEventCategory,
  EventDocumentRecord
} from '../../types';
import {
  EVENT_CATEGORIES,
  EVENT_WORKFLOW_TEMPLATES,
  EventFormInput,
  calculateEventTaskDueDate
} from '../../utils/brainCampusEventUtils';
import { formatReminderFullDate, getLocalTodayDateStr } from '../../utils/reminderUtils';

interface BrainCampusEventModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingEvent?: BrainCampusEvent | null;
  staffMaster?: AssigneeContact[];
  onSave: (input: EventFormInput, existing?: BrainCampusEvent | null) => Promise<void>;
}

const DEFAULT_TIME = '09:30';

export const BrainCampusEventModal: React.FC<BrainCampusEventModalProps> = ({
  isOpen,
  onClose,
  editingEvent,
  staffMaster = [],
  onSave
}) => {
  const today = getLocalTodayDateStr();

  const [eventName, setEventName] = useState('');
  const [category, setCategory] = useState<BrainCampusEventCategory>('Workshop');
  const [eventDate, setEventDate] = useState(today);
  const [eventTime, setEventTime] = useState(DEFAULT_TIME);
  const [venue, setVenue] = useState('');
  const [organisingDepartment, setOrganisingDepartment] = useState('');
  const [coordinatorName, setCoordinatorName] = useState('');
  const [coordinatorEmail, setCoordinatorEmail] = useState('');
  const [coordinatorPhone, setCoordinatorPhone] = useState('');
  const [facultyInCharge, setFacultyInCharge] = useState('');
  const [facultyEmail, setFacultyEmail] = useState('');
  const [facultyPhone, setFacultyPhone] = useState('');
  const [expectedParticipants, setExpectedParticipants] = useState('60');
  const [description, setDescription] = useState('');
  const [agenda, setAgenda] = useState('');
  const [documents, setDocuments] = useState<EventDocumentRecord[]>([]);

  // Supporting document metadata inputs
  const [docNameDraft, setDocNameDraft] = useState('');
  const [docUrlDraft, setDocUrlDraft] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setDocNameDraft('');
    setDocUrlDraft('');

    if (editingEvent) {
      setEventName(editingEvent.eventName);
      setCategory(editingEvent.category);
      setEventDate(editingEvent.eventDate);
      setEventTime(editingEvent.eventTime || DEFAULT_TIME);
      setVenue(editingEvent.venue);
      setOrganisingDepartment(editingEvent.organisingDepartment);
      setCoordinatorName(editingEvent.coordinatorName);
      setCoordinatorEmail(editingEvent.coordinatorEmail || '');
      setCoordinatorPhone(editingEvent.coordinatorPhone || '');
      setFacultyInCharge(editingEvent.facultyInCharge);
      setFacultyEmail(editingEvent.facultyEmail || '');
      setFacultyPhone(editingEvent.facultyPhone || '');
      setExpectedParticipants(String(editingEvent.expectedParticipants ?? 0));
      setDescription(editingEvent.description || '');
      setAgenda(editingEvent.agenda || '');
      setDocuments(editingEvent.documents || []);
    } else {
      setEventName('');
      setCategory('Workshop');
      // Default to 10 days from today so Event Date - 4 Days is nicely upcoming
      const defaultDate = new Date();
      defaultDate.setDate(defaultDate.getDate() + 10);
      const y = defaultDate.getFullYear();
      const m = String(defaultDate.getMonth() + 1).padStart(2, '0');
      const d = String(defaultDate.getDate()).padStart(2, '0');
      setEventDate(`${y}-${m}-${d}`);
      setEventTime(DEFAULT_TIME);
      setVenue('');
      setOrganisingDepartment('');
      setCoordinatorName('');
      setCoordinatorEmail('');
      setCoordinatorPhone('');
      setFacultyInCharge('');
      setFacultyEmail('');
      setFacultyPhone('');
      setExpectedParticipants('60');
      setDescription('');
      setAgenda('');
      setDocuments([]);
    }
  }, [isOpen, editingEvent]);

  if (!isOpen) return null;

  const autoDueDate = eventDate ? calculateEventTaskDueDate(eventDate) : '';
  const dateChanged = Boolean(editingEvent && eventDate && eventDate !== editingEvent.eventDate);

  const handleSelectCoordinatorFromStaff = (staffId: string) => {
    const member = staffMaster.find((s) => s.id === staffId);
    if (!member) return;
    setCoordinatorName(member.name);
    setCoordinatorEmail(member.email || '');
    setCoordinatorPhone(member.phone || '');
    if (!organisingDepartment && member.department) {
      setOrganisingDepartment(member.department);
    }
  };

  const handleSelectFacultyFromStaff = (staffId: string) => {
    const member = staffMaster.find((s) => s.id === staffId);
    if (!member) return;
    setFacultyInCharge(member.name);
    setFacultyEmail(member.email || '');
    setFacultyPhone(member.phone || '');
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    if (!files.length) return;
    const nowIso = new Date().toISOString();
    const added: EventDocumentRecord[] = files.map((file, idx) => ({
      id: `DOC_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      name: file.name,
      size: file.size < 1024 ? `${file.size} B` : file.size < 1048576 ? `${(file.size / 1024).toFixed(1)} KB` : `${(file.size / 1048576).toFixed(1)} MB`,
      type: file.type || 'document',
      note: 'Reference file recorded (upload original in Drive/BNCAT portal if needed)',
      uploadedAtIso: nowIso,
      uploadedBy: coordinatorName || 'Coordinator'
    }));
    setDocuments((prev) => [...prev, ...added].slice(0, 50));
    e.target.value = '';
  };

  const handleAddDocumentLink = () => {
    const name = docNameDraft.trim();
    if (!name) return;
    const url = docUrlDraft.trim();
    const nextDoc: EventDocumentRecord = {
      id: `DOC_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name,
      size: url ? 'Link' : 'Reference',
      type: url ? 'url' : 'document',
      ...(url ? { url } : {}),
      uploadedAtIso: new Date().toISOString(),
      uploadedBy: coordinatorName || 'Coordinator'
    };
    setDocuments((prev) => [...prev, nextDoc].slice(0, 50));
    setDocNameDraft('');
    setDocUrlDraft('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!eventName.trim()) {
      setError('Event Name is required.');
      return;
    }
    if (!eventDate) {
      setError('Event Date is required to calculate the automated task due date.');
      return;
    }
    if (!venue.trim()) {
      setError('Venue is required.');
      return;
    }
    if (!organisingDepartment.trim()) {
      setError('Organising Department is required.');
      return;
    }
    if (!coordinatorName.trim()) {
      setError('Event Coordinator is required.');
      return;
    }
    if (!facultyInCharge.trim()) {
      setError('Faculty In-charge is required.');
      return;
    }

    setIsSaving(true);
    try {
      await onSave(
        {
          id: editingEvent?.id,
          eventName: eventName.trim(),
          category,
          eventDate,
          eventTime: eventTime || DEFAULT_TIME,
          venue: venue.trim(),
          organisingDepartment: organisingDepartment.trim(),
          coordinatorName: coordinatorName.trim(),
          coordinatorEmail: coordinatorEmail.trim() || undefined,
          coordinatorPhone: coordinatorPhone.trim() || undefined,
          facultyInCharge: facultyInCharge.trim(),
          facultyEmail: facultyEmail.trim() || undefined,
          facultyPhone: facultyPhone.trim() || undefined,
          expectedParticipants: Math.max(0, Math.round(Number(expectedParticipants) || 0)),
          description: description.trim(),
          agenda: agenda.trim(),
          documents
        },
        editingEvent
      );
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save event. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-5">
      <div className="w-full max-w-4xl max-h-[92vh] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 bg-slate-50/70 dark:bg-slate-900">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#6C47FF]" />
              {editingEvent ? 'Edit Brain Campus Event' : 'Create Brain Campus Event'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {editingEvent
                ? 'Modifying the Event Date automatically recalculates all 7 workflow task due dates while preserving completed checklist history.'
                : 'Saving automatically generates 7 institutional approval tasks, checklists, and reminders due 4 days before the Event Date.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-5 custom-scrollbar">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Auto Due-Date Calculation Banner */}
          <div className="rounded-xl border border-[#6C47FF]/25 bg-[#F5F2FF] dark:bg-indigo-950/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-indigo-200">
              <Calendar className="w-4 h-4 text-[#6C47FF] shrink-0" />
              <div>
                <span className="font-bold text-slate-900 dark:text-white">
                  Auto-calculated Task Due Date:
                </span>{' '}
                <span className="font-mono font-bold text-[#6C47FF] dark:text-indigo-300">
                  {autoDueDate ? formatReminderFullDate(autoDueDate) : 'Select Event Date'}
                </span>{' '}
                <span className="text-slate-500 dark:text-indigo-300/80">
                  (Event Date – 4 calendar days · locked for all 7 tasks)
                </span>
              </div>
            </div>
            {dateChanged && (
              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap">
                Due dates will recalculate · History preserved
              </span>
            )}
          </div>

          {/* Core Event Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Event Name *
              </label>
              <input
                type="text"
                required
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                placeholder="e.g., National Level AI & Robotics Workshop 2026"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Event Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as BrainCampusEventCategory)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
              >
                {EVENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Organising Department *
              </label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={organisingDepartment}
                  onChange={(e) => setOrganisingDepartment(e.target.value)}
                  placeholder="e.g., CSE / AI & DS / Brain Campus"
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Event Date *
              </label>
              <input
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Event Time
                </label>
                <div className="relative">
                  <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3" />
                  <input
                    type="time"
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                    className="w-full pl-8 pr-2 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Expected Participants
                </label>
                <div className="relative">
                  <Users className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3" />
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    value={expectedParticipants}
                    onChange={(e) => setExpectedParticipants(e.target.value)}
                    className="w-full pl-8 pr-2 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                  />
                </div>
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Venue *
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="e.g., Main Auditorium / Innovation Lab / Off-Campus Trip Destination"
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF]"
                />
              </div>
            </div>
          </div>

          {/* Coordinator & Faculty In-charge */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200/80 dark:border-slate-800">
            <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Event Coordinator *
                </span>
                {staffMaster.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      handleSelectCoordinatorFromStaff(e.target.value);
                      e.target.value = '';
                    }}
                    className="text-[11px] px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    <option value="">Pick from Staff Master</option>
                    {staffMaster.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <input
                type="text"
                required
                value={coordinatorName}
                onChange={(e) => setCoordinatorName(e.target.value)}
                placeholder="Full Name"
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="email"
                  value={coordinatorEmail}
                  onChange={(e) => setCoordinatorEmail(e.target.value)}
                  placeholder="Email (optional)"
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <input
                  type="tel"
                  value={coordinatorPhone}
                  onChange={(e) => setCoordinatorPhone(e.target.value)}
                  placeholder="WhatsApp / Phone"
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Faculty In-charge *
                </span>
                {staffMaster.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      handleSelectFacultyFromStaff(e.target.value);
                      e.target.value = '';
                    }}
                    className="text-[11px] px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    <option value="">Pick from Staff Master</option>
                    {staffMaster.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <input
                type="text"
                required
                value={facultyInCharge}
                onChange={(e) => setFacultyInCharge(e.target.value)}
                placeholder="Full Name"
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="email"
                  value={facultyEmail}
                  onChange={(e) => setFacultyEmail(e.target.value)}
                  placeholder="Email (optional)"
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <input
                  type="tel"
                  value={facultyPhone}
                  onChange={(e) => setFacultyPhone(e.target.value)}
                  placeholder="WhatsApp / Phone"
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          {/* Description & Agenda */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200/80 dark:border-slate-800">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                Event Description
              </label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Objectives, target audience, expected outcomes..."
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF] resize-y"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                Event Agenda
              </label>
              <textarea
                rows={4}
                value={agenda}
                onChange={(e) => setAgenda(e.target.value)}
                placeholder="09:30 AM - Inauguration&#10;10:15 AM - Keynote Session&#10;01:00 PM - Lunch..."
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#6C47FF] resize-y"
              />
            </div>
          </div>

          {/* Supporting Documents (metadata / links) */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-[#6C47FF]" />
                Supporting Documents ({documents.length})
              </span>
              <label className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#6C47FF] cursor-pointer">
                + Record File(s)
                <input type="file" multiple className="hidden" onChange={handleFilePick} />
              </label>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={docNameDraft}
                onChange={(e) => setDocNameDraft(e.target.value)}
                placeholder="Document title (e.g., Draft Proposal PDF)"
                className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <input
                type="url"
                value={docUrlDraft}
                onChange={(e) => setDocUrlDraft(e.target.value)}
                placeholder="Drive / Cloud link (optional)"
                className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleAddDocumentLink}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>

            {documents.length > 0 && (
              <div className="space-y-1.5">
                {documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 text-xs"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {doc.name}
                      </span>
                      <span className="text-slate-400 ml-2 text-[11px]">{doc.size}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDocuments((prev) => prev.filter((d) => d.id !== doc.id))}
                      className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Workflow Preview (New Events Only) */}
          {!editingEvent && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  7 Workflow Tasks Auto-Generated on Save
                </span>
                <span className="text-[11px] font-mono text-[#6C47FF]">
                  All due {autoDueDate || 'Event – 4d'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {EVENT_WORKFLOW_TEMPLATES.map((tpl) => (
                  <div
                    key={tpl.stageNumber}
                    className="px-2.5 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 text-[11px]"
                  >
                    <div className="font-bold text-slate-800 dark:text-slate-200 truncate">
                      {tpl.stageNumber}. {tpl.shortTitle}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      {tpl.checklist.length} checklist items
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 rounded-xl bg-[#6C47FF] hover:bg-[#5B38EE] disabled:opacity-60 text-white text-xs font-bold shadow-sm cursor-pointer"
            >
              {isSaving
                ? 'Saving...'
                : editingEvent
                ? 'Save Changes & Recalculate'
                : 'Create Event & Generate 7 Tasks'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
