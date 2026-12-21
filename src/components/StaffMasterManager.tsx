import React, { useMemo, useRef, useState } from 'react';
import {
  Users,
  UserPlus,
  Edit3,
  Trash2,
  Phone,
  Mail,
  Building2,
  MessageCircle,
  Search,
  Check,
  X,
  FileText,
  RotateCcw
} from 'lucide-react';
import { AssigneeContact, WhatsAppBirthdayConfig } from '../types';
import {
  DEFAULT_FOLLOWUP_WHATSAPP_TEMPLATE,
  DEFAULT_TASK_ASSIGN_WHATSAPP_TEMPLATE,
  DEFAULT_WHATSAPP_BIRTHDAY_CONFIG,
  buildWhatsAppShareUrl,
  formatWhatsAppDisplay
} from '../utils/whatsappBirthdayUtils';

interface StaffMasterManagerProps {
  staffList: AssigneeContact[];
  whatsappConfig?: WhatsAppBirthdayConfig;
  onAddStaff: (contact: Omit<AssigneeContact, 'id'>) => Promise<AssigneeContact> | AssigneeContact;
  onUpdateStaff?: (contact: AssigneeContact) => Promise<void> | void;
  onRemoveStaff?: (contactId: string) => Promise<void> | void;
  onSaveWhatsAppConfig?: (next: WhatsAppBirthdayConfig) => Promise<void> | void;
  onShowToast?: (message: string, type: 'success' | 'info' | 'error') => void;
  compact?: boolean;
}

export const StaffMasterManager: React.FC<StaffMasterManagerProps> = ({
  staffList = [],
  whatsappConfig = DEFAULT_WHATSAPP_BIRTHDAY_CONFIG,
  onAddStaff,
  onUpdateStaff,
  onRemoveStaff,
  onSaveWhatsAppConfig,
  onShowToast,
  compact = false
}) => {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [designation, setDesignation] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const [showTemplates, setShowTemplates] = useState(false);
  const [assignTpl, setAssignTpl] = useState(
    whatsappConfig.taskReminderTemplate || DEFAULT_TASK_ASSIGN_WHATSAPP_TEMPLATE
  );
  const [followUpTpl, setFollowUpTpl] = useState(
    whatsappConfig.followUpReminderTemplate || DEFAULT_FOLLOWUP_WHATSAPP_TEMPLATE
  );

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = [...staffList].sort((a, b) => a.name.localeCompare(b.name));
    if (!q) return list;
    return list.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q) ||
        (s.department || '').toLowerCase().includes(q) ||
        (s.designation || '').toLowerCase().includes(q)
    );
  }, [staffList, search]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDepartment('');
    setDesignation('');
    setEmail('');
    setPhone('');
  };

  const handleEdit = (staff: AssigneeContact) => {
    setEditingId(staff.id);
    setName(staff.name || '');
    setDepartment(staff.department || '');
    setDesignation(staff.designation || '');
    setEmail(staff.email || '');
    setPhone(staff.phone || '');
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      nameInputRef.current?.focus();
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();

    if (!cleanName) {
      onShowToast?.('Please enter staff / faculty name.', 'error');
      return;
    }
    if (!cleanEmail && !cleanPhone) {
      onShowToast?.('Please enter at least a Phone / WhatsApp number or Email ID.', 'error');
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      onShowToast?.('Please enter a valid email address.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const payload: Omit<AssigneeContact, 'id'> = {
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone || undefined,
        department: department.trim() || undefined,
        designation: designation.trim() || undefined,
        whatsappEnabled: Boolean(cleanPhone)
      };

      if (editingId && onUpdateStaff) {
        await onUpdateStaff({ id: editingId, ...payload });
        onShowToast?.(`Updated "${cleanName}" in Staff Master.`, 'success');
      } else {
        await onAddStaff(payload);
      }
      resetForm();
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveTemplates = async () => {
    if (!onSaveWhatsAppConfig) return;
    await onSaveWhatsAppConfig({
      ...whatsappConfig,
      taskReminderTemplate: assignTpl.trim() || DEFAULT_TASK_ASSIGN_WHATSAPP_TEMPLATE,
      followUpReminderTemplate: followUpTpl.trim() || DEFAULT_FOLLOWUP_WHATSAPP_TEMPLATE,
      updatedAt: new Date().toISOString()
    });
    onShowToast?.('Saved Task & Follow-up WhatsApp message templates.', 'success');
    setShowTemplates(false);
  };

  const defaultCC = whatsappConfig.defaultCountryCode || '91';

  return (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#6C47FF]" />
            Staff Master Directory ({staffList.length})
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Save faculty &amp; staff email and WhatsApp number once to auto-fill Task Assign, Follow-ups, and Meeting Notes.
          </p>
        </div>

        {onSaveWhatsAppConfig && (
          <button
            type="button"
            onClick={() => {
              setAssignTpl(whatsappConfig.taskReminderTemplate || DEFAULT_TASK_ASSIGN_WHATSAPP_TEMPLATE);
              setFollowUpTpl(
                whatsappConfig.followUpReminderTemplate || DEFAULT_FOLLOWUP_WHATSAPP_TEMPLATE
              );
              setShowTemplates((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold hover:bg-emerald-100 cursor-pointer transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{showTemplates ? 'Hide Templates' : 'WhatsApp Templates'}</span>
          </button>
        )}
      </div>

      {/* Collapsible WhatsApp Message Templates */}
      {showTemplates && onSaveWhatsAppConfig && (
        <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/25 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-emerald-900 dark:text-emerald-200">
              Task Assign &amp; Follow-up WhatsApp Templates
            </span>
            <button
              type="button"
              onClick={() => {
                setAssignTpl(DEFAULT_TASK_ASSIGN_WHATSAPP_TEMPLATE);
                setFollowUpTpl(DEFAULT_FOLLOWUP_WHATSAPP_TEMPLATE);
              }}
              className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset defaults
            </button>
          </div>
          <p className="text-[10.5px] text-slate-600 dark:text-slate-400">
            Placeholders: <code className="font-mono">{'{{name}}'}</code>,{' '}
            <code className="font-mono">{'{{title}}'}</code>,{' '}
            <code className="font-mono">{'{{dueDate}}'}</code>,{' '}
            <code className="font-mono">{'{{followUpDate}}'}</code>,{' '}
            <code className="font-mono">{'{{priority}}'}</code>,{' '}
            <code className="font-mono">{'{{status}}'}</code>,{' '}
            <code className="font-mono">{'{{notesLine}}'}</code>,{' '}
            <code className="font-mono">{'{{sender}}'}</code>
          </p>
          <div className="grid grid-cols-1 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Task Assigned Message
              </label>
              <textarea
                rows={4}
                value={assignTpl}
                onChange={(e) => setAssignTpl(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11.5px] font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Faculty / Staff Follow-up Message
              </label>
              <textarea
                rows={4}
                value={followUpTpl}
                onChange={(e) => setFollowUpTpl(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11.5px] font-mono"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowTemplates(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSaveTemplates()}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Save Templates
            </button>
          </div>
        </div>
      )}

      {/* Add / Edit Staff Form */}
      <form
        ref={formRef}
        onSubmit={(e) => void handleSubmit(e)}
        className={`p-3.5 rounded-xl border space-y-2.5 transition-all ${
          editingId
            ? 'border-[#6C47FF] ring-2 ring-[#6C47FF]/25 bg-indigo-50/50 dark:bg-indigo-950/30'
            : 'border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60'
        }`}
      >
        <div className="flex items-center justify-between">
          <span className={`text-[11px] font-bold uppercase tracking-wide ${
            editingId ? 'text-[#6C47FF] dark:text-indigo-300' : 'text-slate-600 dark:text-slate-300'
          }`}>
            {editingId ? 'Editing Staff Member — Update Details & Save' : 'Add Faculty / Staff'}
          </span>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
              Cancel edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          <input
            ref={nameInputRef}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full Name (e.g. Dr. Ramesh Kumar) *"
            className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
          />
          <input
            type="text"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            placeholder="Department (e.g. CSE, ECE, Placement)"
            className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
          />
          <input
            type="text"
            value={designation}
            onChange={(e) => setDesignation(e.target.value)}
            placeholder="Role / Designation (e.g. HOD, AP)"
            className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
          />
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="WhatsApp / Phone (e.g. 9876543210)"
            className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email ID (e.g. ramesh@college.edu)"
            className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
          />
          <button
            type="submit"
            disabled={isSaving}
            className="py-2 px-3 bg-[#6C47FF] hover:bg-[#5B38EE] disabled:opacity-60 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            {editingId ? <Check className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
            <span>{editingId ? 'Save Changes' : 'Add to Staff Master'}</span>
          </button>
        </div>
      </form>

      {/* Search */}
      {staffList.length > 0 && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search staff by name, department, email, or phone..."
            className="w-full pl-8 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
          />
        </div>
      )}

      {/* Staff Master List */}
      {filteredStaff.length === 0 ? (
        <div className="p-5 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400">
          {staffList.length === 0
            ? 'No staff members added yet. Add faculty name, WhatsApp number, and email above.'
            : 'No staff match your search.'}
        </div>
      ) : (
        <div
          className={`divide-y divide-slate-200/70 dark:divide-slate-700/70 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 overflow-y-auto custom-scrollbar ${
            compact ? 'max-h-56' : 'max-h-80'
          }`}
        >
          {filteredStaff.map((staff) => {
            const waTestUrl = staff.phone
              ? buildWhatsAppShareUrl(
                  staff.phone,
                  `Hello ${staff.name}, this is a quick reminder test from ${whatsappConfig.senderName || 'WorkManager'}.`,
                  defaultCC
                )
              : null;
            return (
              <div
                key={staff.id}
                className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {staff.name}
                    </span>
                    {(staff.designation || staff.department) && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-medium">
                        <Building2 className="w-2.5 h-2.5" />
                        {[staff.designation, staff.department].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {staff.phone && (
                      <span className="inline-flex items-center gap-1 font-mono text-emerald-700 dark:text-emerald-400">
                        <Phone className="w-3 h-3" />
                        {formatWhatsAppDisplay(staff.phone, defaultCC)}
                      </span>
                    )}
                    {staff.email && (
                      <span className="inline-flex items-center gap-1 font-mono truncate max-w-[220px]">
                        <Mail className="w-3 h-3" />
                        {staff.email}
                      </span>
                    )}
                    {!staff.phone && !staff.email && (
                      <span className="text-amber-600">Add phone or email</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {waTestUrl && (
                    <a
                      href={waTestUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open WhatsApp chat"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-semibold hover:bg-emerald-100 transition-colors"
                    >
                      <MessageCircle className="w-3 h-3" />
                      WhatsApp
                    </a>
                  )}
                  {onUpdateStaff && (
                    <button
                      type="button"
                      onClick={() => handleEdit(staff)}
                      title="Edit staff details"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-[#6C47FF] dark:text-indigo-300 text-[10.5px] font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-950/70 cursor-pointer transition-colors"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                  )}
                  {onRemoveStaff && (
                    <button
                      type="button"
                      onClick={() => void onRemoveStaff(staff.id)}
                      title="Delete staff"
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
