import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  MessageCircle,
  CheckCircle2,
  Plus,
  Trash2,
  Send,
  Clock,
  Phone,
  User,
  Sparkles,
  ExternalLink,
  Loader2,
  AlertCircle,
  History
} from 'lucide-react';
import {
  ReminderItem,
  WhatsAppBirthdayConfig,
  WhatsAppBirthdayTemplate
} from '../types';
import {
  DEFAULT_WHATSAPP_BIRTHDAY_TEMPLATES,
  WhatsAppServerStatus,
  buildWhatsAppDirectUrl,
  formatWhatsAppDisplay,
  getEffectiveWhatsAppNumber,
  normalizeWhatsAppDigits,
  renderBirthdayMessage,
  sendWhatsAppBirthdayNowApi
} from '../utils/whatsappBirthdayUtils';
import { getReminderOccurrenceInfo } from '../utils/reminderUtils';

interface WhatsAppBirthdayModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: WhatsAppBirthdayConfig;
  reminders: ReminderItem[];
  serverStatus: WhatsAppServerStatus | null;
  onSaveConfig: (next: WhatsAppBirthdayConfig) => Promise<void>;
  onRecordSentWish: (
    reminder: ReminderItem,
    provider: 'WHATSAPP_CLOUD_API' | 'WA_ME_LINK',
    message: string,
    status: 'SENT' | 'OPENED_WEB' | 'FAILED',
    error?: string
  ) => Promise<void>;
  onShowToast: (message: string, type: 'success' | 'info' | 'error') => void;
}

const PLACEHOLDER_CHIPS = [
  { token: '{{name}}', label: 'Person Name' },
  { token: '{{relation}}', label: 'Relation' },
  { token: '{{age}}', label: 'Turning Age' },
  { token: '{{sender}}', label: 'Your Name' }
];

export const WhatsAppBirthdayModal: React.FC<WhatsAppBirthdayModalProps> = ({
  isOpen,
  onClose,
  config,
  reminders,
  serverStatus,
  onSaveConfig,
  onRecordSentWish,
  onShowToast
}) => {
  const [draft, setDraft] = useState<WhatsAppBirthdayConfig>(config);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(config.activeTemplateId);
  const [previewReminderId, setPreviewReminderId] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [activeSubView, setActiveSubView] = useState<'SETUP' | 'LOGS'>('SETUP');

  useEffect(() => {
    if (isOpen) {
      setDraft(config);
      setSelectedTemplateId(config.activeTemplateId || config.templates[0]?.id || 'tpl_warm_classic');
    }
  }, [isOpen, config]);

  const birthdayContacts = useMemo(
    () =>
      reminders
        .filter((r) => r.type === 'BIRTHDAY' && !r.isCompleted)
        .sort((a, b) => (a.personName || a.title).localeCompare(b.personName || b.title)),
    [reminders]
  );

  const contactsWithWhatsApp = useMemo(
    () =>
      birthdayContacts.filter((r) =>
        Boolean(normalizeWhatsAppDigits(getEffectiveWhatsAppNumber(r), draft.defaultCountryCode))
      ),
    [birthdayContacts, draft.defaultCountryCode]
  );

  const activeTemplate = useMemo(() => {
    return (
      draft.templates.find((t) => t.id === selectedTemplateId) ||
      draft.templates[0] ||
      DEFAULT_WHATSAPP_BIRTHDAY_TEMPLATES[0]
    );
  }, [draft.templates, selectedTemplateId]);

  const previewContact = useMemo(() => {
    if (previewReminderId) {
      const found = birthdayContacts.find((r) => r.id === previewReminderId);
      if (found) return found;
    }
    return contactsWithWhatsApp[0] || birthdayContacts[0] || null;
  }, [birthdayContacts, contactsWithWhatsApp, previewReminderId]);

  const previewRenderedText = useMemo(() => {
    if (previewContact) {
      const info = getReminderOccurrenceInfo(previewContact);
      const cleanName = (
        previewContact.personName ||
        previewContact.title.replace(/'s\s+birthday$/i, '').replace(/\s+birthday$/i, '')
      ).trim();
      return renderBirthdayMessage(activeTemplate.body, {
        name: cleanName || previewContact.title,
        relation: previewContact.relation,
        age: info.turningAge,
        sender: draft.senderName || 'Best Wishes'
      });
    }
    return renderBirthdayMessage(activeTemplate.body, {
      name: 'Shanmathi',
      relation: 'Wife',
      age: 32,
      sender: draft.senderName || 'Best Wishes'
    });
  }, [activeTemplate.body, previewContact, draft.senderName]);

  const previewWaLink = useMemo(() => {
    if (!previewContact) return null;
    const num = getEffectiveWhatsAppNumber(previewContact);
    if (!num) return null;
    return buildWhatsAppDirectUrl(num, previewRenderedText, draft.defaultCountryCode);
  }, [previewContact, previewRenderedText, draft.defaultCountryCode]);

  const mergedLogs = useMemo(() => {
    const map = new Map<string, NonNullable<WhatsAppBirthdayConfig['deliveryLogs']>[number]>();
    for (const log of serverStatus?.recentLogs || []) {
      map.set(log.id, log);
    }
    for (const log of draft.deliveryLogs || []) {
      if (!map.has(log.id)) map.set(log.id, log);
    }
    return Array.from(map.values()).sort((a, b) => b.sentAtIso.localeCompare(a.sentAtIso));
  }, [serverStatus?.recentLogs, draft.deliveryLogs]);

  const handleUpdateTemplate = (id: string, patch: Partial<WhatsAppBirthdayTemplate>) => {
    setDraft((prev) => ({
      ...prev,
      templates: prev.templates.map((t) => (t.id === id ? { ...t, ...patch } : t))
    }));
  };

  const handleInsertPlaceholder = (token: string) => {
    handleUpdateTemplate(activeTemplate.id, {
      body: `${activeTemplate.body}${activeTemplate.body.endsWith(' ') || !activeTemplate.body ? '' : ' '}${token}`
    });
  };

  const handleAddTemplate = () => {
    const newId = `tpl_custom_${Date.now()}`;
    const newTpl: WhatsAppBirthdayTemplate = {
      id: newId,
      name: `Custom Template ${draft.templates.length + 1}`,
      body: 'Happy Birthday {{name}}! Wishing you a joyful day and a wonderful year ahead. — {{sender}}'
    };
    setDraft((prev) => ({
      ...prev,
      activeTemplateId: newId,
      templates: [...prev.templates, newTpl]
    }));
    setSelectedTemplateId(newId);
  };

  const handleDeleteTemplate = (id: string) => {
    if (draft.templates.length <= 1) {
      onShowToast('At least one birthday message template is required.', 'error');
      return;
    }
    const nextList = draft.templates.filter((t) => t.id !== id);
    const nextActive = nextList[0].id;
    setDraft((prev) => ({
      ...prev,
      activeTemplateId: prev.activeTemplateId === id ? nextActive : prev.activeTemplateId,
      templates: nextList
    }));
    setSelectedTemplateId(nextActive);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const nextConfig: WhatsAppBirthdayConfig = {
        ...draft,
        activeTemplateId: selectedTemplateId,
        defaultCountryCode: draft.defaultCountryCode.replace(/\D/g, '') || '91',
        updatedAt: new Date().toISOString()
      };
      await onSaveConfig(nextConfig);
      onShowToast('WhatsApp Birthday Automation settings saved.', 'success');
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendTestViaServer = async () => {
    if (!previewContact) {
      onShowToast('Add a birthday reminder with a WhatsApp number to send a test wish.', 'info');
      return;
    }
    const recipient = getEffectiveWhatsAppNumber(previewContact);
    if (!normalizeWhatsAppDigits(recipient, draft.defaultCountryCode)) {
      onShowToast('The selected person does not have a valid WhatsApp number yet.', 'error');
      return;
    }
    setIsSendingTest(true);
    try {
      const personName = previewContact.personName || previewContact.title;
      const res = await sendWhatsAppBirthdayNowApi({
        reminderId: previewContact.id,
        personName,
        recipientNumber: recipient,
        message: previewRenderedText,
        defaultCountryCode: draft.defaultCountryCode
      });
      if (res.success) {
        await onRecordSentWish(
          previewContact,
          'WHATSAPP_CLOUD_API',
          previewRenderedText,
          'SENT'
        );
        onShowToast(`WhatsApp birthday message sent to ${personName}!`, 'success');
      } else {
        onShowToast(res.error || 'Could not send via WhatsApp Cloud API.', 'error');
      }
    } finally {
      setIsSendingTest(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-slate-900/55 backdrop-blur-xs"
        onClick={() => !isSaving && onClose()}
      />

      <div className="relative w-full max-w-3xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                WhatsApp Birthday Auto-Wish &amp; Templates
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Automatically send personalized birthday wishes using each person&apos;s name &amp; WhatsApp number from your database.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-Navigation */}
        <div className="px-5 pt-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-950/40">
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setActiveSubView('SETUP')}
              className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                activeSubView === 'SETUP'
                  ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
              }`}
            >
              Sender &amp; Templates
            </button>
            <button
              type="button"
              onClick={() => setActiveSubView('LOGS')}
              className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                activeSubView === 'LOGS'
                  ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Delivery History
              <span className="text-[11px] font-normal text-slate-400 tabular-nums">
                {mergedLogs.length}
              </span>
            </button>
          </div>

          <div className="pb-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              {contactsWithWhatsApp.length}
            </span>{' '}
            / {birthdayContacts.length} birthdays with WhatsApp no.
          </div>
        </div>

        {activeSubView === 'SETUP' ? (
          <form onSubmit={handleSave} className="overflow-y-auto p-5 space-y-5 custom-scrollbar flex-1">
            {/* Automatic Cloud API Connection Banner */}
            <div
              className={`rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                serverStatus?.cloudApiConfigured
                  ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30'
                  : 'border-amber-200 dark:border-amber-800/70 bg-amber-50/60 dark:bg-amber-950/25'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {serverStatus?.cloudApiConfigured ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="text-xs min-w-0">
                  {serverStatus?.cloudApiConfigured ? (
                    <>
                      <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                        Automatic Background WhatsApp Sending is Active
                      </p>
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-300/90 mt-0.5">
                        Meta WhatsApp Business Cloud API is configured on the server. Birthday wishes will send automatically at {draft.sendTime} ({draft.timezone}).
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-semibold text-amber-900 dark:text-amber-200">
                        1-Click WhatsApp Ready · Automatic Background API Optional
                      </p>
                      <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90 mt-0.5">
                        You can send pre-filled birthday wishes in 1 click right now. For 100% hands-free automatic sending from your fixed WhatsApp Business number, add <code className="font-mono px-1 py-0.5 rounded bg-amber-100/80 dark:bg-amber-900/40">WHATSAPP_ACCESS_TOKEN</code> and <code className="font-mono px-1 py-0.5 rounded bg-amber-100/80 dark:bg-amber-900/40">WHATSAPP_PHONE_NUMBER_ID</code> in platform Secrets.
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Fixed Sender & Auto-Schedule Controls */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  1. Fixed WhatsApp Sender &amp; Schedule
                </h3>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={draft.enabled}
                    onChange={(e) => setDraft((prev) => ({ ...prev, enabled: e.target.checked }))}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                  />
                  Auto-send on birthdays
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3 h-3 text-emerald-600" />
                      My Fixed WhatsApp Number
                    </span>
                  </label>
                  <input
                    type="tel"
                    value={draft.senderWhatsAppNumber}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, senderWhatsAppNumber: e.target.value }))
                    }
                    placeholder="e.g., +91 98765 43210"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600 tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3 h-3" />
                      Sender Name (&#123;&#123;sender&#125;&#125;)
                    </span>
                  </label>
                  <input
                    type="text"
                    value={draft.senderName}
                    onChange={(e) => setDraft((prev) => ({ ...prev, senderName: e.target.value }))}
                    placeholder="Your name"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        Send Time
                      </span>
                    </label>
                    <input
                      type="time"
                      value={draft.sendTime}
                      onChange={(e) => setDraft((prev) => ({ ...prev, sendTime: e.target.value }))}
                      className="w-full px-2 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Country Code
                    </label>
                    <input
                      type="text"
                      value={draft.defaultCountryCode}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          defaultCountryCode: e.target.value.replace(/\D/g, '').slice(0, 4)
                        }))
                      }
                      placeholder="91"
                      className="w-full px-2 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600 tabular-nums"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Birthday Message Templates */}
            <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  2. Birthday Wish Template
                </h3>
                <button
                  type="button"
                  onClick={handleAddTemplate}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Template
                </button>
              </div>

              {/* Template Selector Strip */}
              <div className="flex flex-wrap gap-1.5">
                {draft.templates.map((tpl) => {
                  const isActive = tpl.id === activeTemplate.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setSelectedTemplateId(tpl.id);
                        setDraft((prev) => ({ ...prev, activeTemplateId: tpl.id }));
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        isActive
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                      }`}
                    >
                      {tpl.name}
                    </button>
                  );
                })}
              </div>

              {/* Selected Template Editor */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3 bg-slate-50/40 dark:bg-slate-950/30">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={activeTemplate.name}
                    onChange={(e) => handleUpdateTemplate(activeTemplate.id, { name: e.target.value })}
                    className="flex-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                    placeholder="Template name"
                  />
                  {draft.templates.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteTemplate(activeTemplate.id)}
                      title="Delete template"
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div>
                  <textarea
                    rows={3}
                    value={activeTemplate.body}
                    onChange={(e) => handleUpdateTemplate(activeTemplate.id, { body: e.target.value })}
                    placeholder="Write your birthday wish template using {{name}}..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600 resize-y"
                  />
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">
                      Insert from DB:
                    </span>
                    {PLACEHOLDER_CHIPS.map((chip) => (
                      <button
                        key={chip.token}
                        type="button"
                        onClick={() => handleInsertPlaceholder(chip.token)}
                        className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300 text-[11px] font-mono text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        {chip.token}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Live Database Preview & Test Send */}
            <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  3. Live Preview from Your Database
                </h3>
                {birthdayContacts.length > 0 && (
                  <select
                    value={previewContact?.id || ''}
                    onChange={(e) => setPreviewReminderId(e.target.value)}
                    className="sm:w-60 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600"
                  >
                    {birthdayContacts.map((c) => {
                      const wa = getEffectiveWhatsAppNumber(c);
                      return (
                        <option key={c.id} value={c.id}>
                          {c.personName || c.title}
                          {wa ? ` (${formatWhatsAppDisplay(wa, draft.defaultCountryCode)})` : ' (No WhatsApp No.)'}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>

              <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    From:{' '}
                    <strong className="text-slate-800 dark:text-slate-200 tabular-nums">
                      {draft.senderWhatsAppNumber
                        ? formatWhatsAppDisplay(draft.senderWhatsAppNumber, draft.defaultCountryCode)
                        : 'Your Fixed WhatsApp Number'}
                    </strong>
                  </span>
                  <span>
                    To:{' '}
                    <strong className="text-slate-800 dark:text-slate-200 tabular-nums">
                      {previewContact
                        ? `${previewContact.personName || previewContact.title}${
                            getEffectiveWhatsAppNumber(previewContact)
                              ? ` (${formatWhatsAppDisplay(
                                  getEffectiveWhatsAppNumber(previewContact),
                                  draft.defaultCountryCode
                                )})`
                              : ' — Add WhatsApp number'
                          }`
                        : 'Shanmathi (+91 98765 43210)'}
                    </strong>
                  </span>
                </div>

                <div className="rounded-lg bg-white dark:bg-slate-900 border border-emerald-100 dark:border-emerald-900/50 px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                  {previewRenderedText}
                </div>

                {previewContact && getEffectiveWhatsAppNumber(previewContact) && (
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    {previewWaLink && (
                      <a
                        href={previewWaLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-xs font-semibold transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open in WhatsApp
                      </a>
                    )}
                    {serverStatus?.cloudApiConfigured && (
                      <button
                        type="button"
                        disabled={isSendingTest}
                        onClick={handleSendTestViaServer}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isSendingTest ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        Send Now via Auto API
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={isSaving}
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save WhatsApp Automation
              </button>
            </div>
          </form>
        ) : (
          /* Delivery Logs Tab */
          <div className="overflow-y-auto p-5 space-y-3 custom-scrollbar flex-1">
            {mergedLogs.length > 0 ? (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200/80 dark:divide-slate-800 overflow-hidden">
                {mergedLogs.map((log) => (
                  <div key={log.id} className="px-4 py-3 space-y-1 bg-white dark:bg-slate-900/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {log.personName}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {log.recipientNumber}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                            log.status === 'SENT'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                              : log.status === 'OPENED_WEB'
                              ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {log.status === 'SENT'
                            ? 'Sent Automatically'
                            : log.status === 'OPENED_WEB'
                            ? 'Opened in WhatsApp'
                            : 'Failed'}
                        </span>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {new Date(log.sentAtIso).toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                      {log.message}
                    </p>
                    {log.error && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400">{log.error}</p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl py-10 text-center">
                <MessageCircle className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  No WhatsApp birthday messages sent yet
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Delivery records will appear here once wishes are sent automatically or via 1-click WhatsApp.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
