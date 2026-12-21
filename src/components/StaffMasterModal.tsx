import React from 'react';
import { X, Users } from 'lucide-react';
import { AssigneeContact, WhatsAppBirthdayConfig } from '../types';
import { StaffMasterManager } from './StaffMasterManager';

interface StaffMasterModalProps {
  isOpen: boolean;
  onClose: () => void;
  staffList: AssigneeContact[];
  whatsappConfig?: WhatsAppBirthdayConfig;
  onAddStaff: (contact: Omit<AssigneeContact, 'id'>) => Promise<AssigneeContact> | AssigneeContact;
  onUpdateStaff?: (contact: AssigneeContact) => Promise<void> | void;
  onRemoveStaff?: (contactId: string) => Promise<void> | void;
  onSaveWhatsAppConfig?: (next: WhatsAppBirthdayConfig) => Promise<void> | void;
  onShowToast?: (message: string, type: 'success' | 'info' | 'error') => void;
}

export const StaffMasterModal: React.FC<StaffMasterModalProps> = ({
  isOpen,
  onClose,
  staffList,
  whatsappConfig,
  onAddStaff,
  onUpdateStaff,
  onRemoveStaff,
  onSaveWhatsAppConfig,
  onShowToast
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-[#EEEBFF] dark:bg-indigo-950 text-[#6C47FF] dark:text-indigo-300">
              <Users className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Staff Master &amp; WhatsApp Contacts
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Faculty, HOD, and staff contact details for Task Assign &amp; Follow-up reminders
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
            aria-label="Close Staff Master"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto custom-scrollbar flex-1">
          <StaffMasterManager
            staffList={staffList}
            whatsappConfig={whatsappConfig}
            onAddStaff={onAddStaff}
            onUpdateStaff={onUpdateStaff}
            onRemoveStaff={onRemoveStaff}
            onSaveWhatsAppConfig={onSaveWhatsAppConfig}
            onShowToast={onShowToast}
          />
        </div>

        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
