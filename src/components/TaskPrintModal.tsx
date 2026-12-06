import React, { useState } from 'react';
import { 
  Printer, 
  X, 
  FileText, 
  CheckCircle2, 
  Calendar, 
  Clock, 
  User, 
  Paperclip, 
  Building2, 
  Phone, 
  Mail, 
  Copy, 
  Check, 
  Sparkles,
  Tag,
  Briefcase,
  Layers,
  Award
} from 'lucide-react';
import { Task } from '../types';
import { getTodayFormatted } from '../utils/taskUtils';

interface TaskPrintModalProps {
  task: Task | null;
  isOpen: boolean;
  onClose: () => void;
}

export const TaskPrintModal: React.FC<TaskPrintModalProps> = ({
  task,
  isOpen,
  onClose
}) => {
  const [isCopied, setIsCopied] = useState(false);

  if (!isOpen || !task) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleCopySummary = () => {
    const lines = [
      `==================================================`,
      `TASK BRIEF: ${task.id} - ${task.title}`,
      `==================================================`,
      `Status: ${task.status.replace('_', ' ')} | Priority: ${task.priority} | Category: ${task.category.replace(/_/g, ' ')}`,
      `Subcategory: ${task.subcategory}`,
      `Assigned To: ${task.assignedTo || 'Unassigned'}`,
      `Due Date: ${task.dueDate || 'N/A'} | Created: ${task.createdDate} | Est. Hours: ${task.estimatedTimeHours || 0}h`,
      ``,
      `DESCRIPTION:`,
      task.description || 'None provided.',
      ``
    ];

    if (task.contact) {
      lines.push(
        `CONTACT / FOLLOW-UP:`,
        `Person: ${task.contact.personName} (${task.contact.departmentOrOrg})`,
        `Method: ${task.contact.contactType} | Phone: ${task.contact.phone || 'N/A'} | Email: ${task.contact.email || 'N/A'}`,
        `Next Follow-up: ${task.contact.nextFollowUpDate || 'N/A'}`,
        ``
      );
    }

    if (task.notes && task.notes.length > 0) {
      lines.push(
        `NOTES & CHECKPOINTS:`,
        ...task.notes.map((n, i) => `  ${i + 1}. ${n}`),
        ``
      );
    }

    if (task.attachments && task.attachments.length > 0) {
      lines.push(
        `ATTACHED DOCUMENTS (${task.attachments.length}):`,
        ...task.attachments.map((a, i) => `  ${i + 1}. ${a.name} (${a.size}, ${a.type}) - Uploaded ${a.uploadedAt}`),
        ``
      );
    }

    lines.push(
      `Generated from Executive Workspace on ${getTodayFormatted()}`,
      `==================================================`
    );

    navigator.clipboard.writeText(lines.join('\n'));
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 3000);
  };

  return (
    <div className="fixed inset-0 z-70 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:p-0 print:bg-white print:static">
      
      {/* Modal Container */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl max-h-[94vh] flex flex-col shadow-2xl overflow-hidden my-auto print:border-none print:shadow-none print:max-w-none print:w-full print:max-h-none print:overflow-visible print:rounded-none">
        
        {/* Modal Toolbar (Hidden during browser printing) */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/80 print:hidden shrink-0">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 rounded-lg">
              <Printer className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Printer-Friendly Task Document
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Ready for hardcopy printing, official departmental filing, or PDF export.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopySummary}
              className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all"
              title="Copy formatted text brief to clipboard"
            >
              {isCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="text-emerald-600 font-bold">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  <span>Copy Brief</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer transition-all"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Document Paper Body */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 bg-white text-slate-900 print:p-0 print:overflow-visible custom-scrollbar">
          
          {/* Document Header with Institutional Framing */}
          <div className="border-b-2 border-slate-800 pb-4 space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-slate-500 font-bold block mb-1">
                  OFFICIAL TASK & OPERATIONAL RECORD
                </span>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-snug">
                  {task.title}
                </h1>
              </div>

              <div className="text-right shrink-0">
                <div className="font-mono text-sm font-black text-indigo-700 bg-indigo-50 border border-indigo-200 px-3 py-1 rounded-md inline-block">
                  {task.id}
                </div>
                <div className="text-[10px] text-slate-500 mt-1 font-medium">
                  Printed on {getTodayFormatted()}
                </div>
              </div>
            </div>

            {/* Badges / Key Metadata Row */}
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <span className="px-2.5 py-0.5 rounded-md font-bold uppercase bg-slate-100 border border-slate-300 text-slate-800">
                Status: {task.status.replace('_', ' ')}
              </span>
              <span className="px-2.5 py-0.5 rounded-md font-bold uppercase bg-slate-100 border border-slate-300 text-slate-800">
                Priority: {task.priority}
              </span>
              <span className="px-2.5 py-0.5 rounded-md font-semibold bg-slate-100 border border-slate-300 text-slate-700">
                Category: {task.category.replace(/_/g, ' ')}
              </span>
              <span className="px-2.5 py-0.5 rounded-md font-semibold bg-slate-100 border border-slate-300 text-slate-700">
                Stream: {task.subcategory}
              </span>
            </div>
          </div>

          {/* Description Section */}
          <div className="space-y-1.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1">
              1. Task Scope & Objectives
            </h2>
            <p className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line pt-1">
              {task.description || 'No detailed description provided.'}
            </p>
          </div>

          {/* Key Attributes Grid */}
          <div className="space-y-1.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1">
              2. Operational Parameters
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-xs">
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <span className="text-[10px] text-slate-500 font-semibold block">Due Date</span>
                <span className="font-bold text-slate-900">{task.dueDate || 'N/A'}</span>
              </div>

              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <span className="text-[10px] text-slate-500 font-semibold block">Assigned Officer</span>
                <span className="font-bold text-slate-900">{task.assignedTo || 'Unassigned'}</span>
              </div>

              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <span className="text-[10px] text-slate-500 font-semibold block">Estimated Effort</span>
                <span className="font-bold text-slate-900">{task.estimatedTimeHours || 0} Hours</span>
              </div>

              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <span className="text-[10px] text-slate-500 font-semibold block">Creation Date</span>
                <span className="font-bold text-slate-900">{task.createdDate}</span>
              </div>

              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <span className="text-[10px] text-slate-500 font-semibold block">Recurrence Cycle</span>
                <span className="font-bold text-slate-900">{task.recurrence || 'None'}</span>
              </div>

              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <span className="text-[10px] text-slate-500 font-semibold block">Organization / Entity</span>
                <span className="font-bold text-slate-900">{task.relatedOrganization || 'N/A'}</span>
              </div>

              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <span className="text-[10px] text-slate-500 font-semibold block">Completion Date</span>
                <span className="font-bold text-slate-900">{task.completionDate || 'Pending'}</span>
              </div>

              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <span className="text-[10px] text-slate-500 font-semibold block">Google Workspace</span>
                <span className="font-bold text-slate-900">
                  {task.googleCalendarEventId || task.googleTaskId ? 'Synced' : 'Local'}
                </span>
              </div>
            </div>
          </div>

          {/* Contact / Follow-Up Section if available */}
          {task.contact && (
            <div className="space-y-1.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1">
                3. Key Contact & Follow-up Information
              </h2>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                <div><span className="text-slate-500">Contact Person:</span> <strong className="text-slate-900">{task.contact.personName}</strong></div>
                <div><span className="text-slate-500">Department / Org:</span> <strong className="text-slate-900">{task.contact.departmentOrOrg}</strong></div>
                <div><span className="text-slate-500">Channel:</span> <strong className="text-slate-900">{task.contact.contactType}</strong></div>
                <div><span className="text-slate-500">Phone:</span> <strong className="text-slate-900">{task.contact.phone || 'N/A'}</strong></div>
                <div><span className="text-slate-500">Email:</span> <strong className="text-slate-900">{task.contact.email || 'N/A'}</strong></div>
                <div><span className="text-slate-500">Next Scheduled Date:</span> <strong className="text-slate-900 font-bold">{task.contact.nextFollowUpDate || 'N/A'}</strong></div>
              </div>
            </div>
          )}

          {/* Innovation or Placement Info if available */}
          {task.innovation && task.innovation.eventName && (
            <div className="space-y-1.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1">
                4. Brain Campus &amp; Competition Details
              </h2>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                <div><span className="text-slate-500">Event:</span> <strong className="text-slate-900">{task.innovation.eventName}</strong></div>
                <div><span className="text-slate-500">Student/Team:</span> <strong className="text-slate-900">{task.innovation.studentOrTeam}</strong></div>
                <div><span className="text-slate-500">Level:</span> <strong className="text-slate-900">{task.innovation.level}</strong></div>
                <div><span className="text-slate-500">Result:</span> <strong className="text-slate-900">{task.innovation.result}</strong></div>
                <div><span className="text-slate-500">Certificate:</span> <strong className="text-slate-900">{task.innovation.certificateStatus}</strong></div>
                <div><span className="text-slate-500">Award/Prize:</span> <strong className="text-slate-900">{task.innovation.prize || 'N/A'}</strong></div>
              </div>
            </div>
          )}

          {task.placement && (
            <div className="space-y-1.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1">
                4. Placement & Drive Information
              </h2>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                <div><span className="text-slate-500">Company:</span> <strong className="text-slate-900">{task.placement.companyName}</strong></div>
                <div><span className="text-slate-500">HR Contact:</span> <strong className="text-slate-900">{task.placement.hrName || 'N/A'}</strong></div>
                <div><span className="text-slate-500">Drive Type:</span> <strong className="text-slate-900">{task.placement.placementType}</strong></div>
                <div><span className="text-slate-500">CTC Package:</span> <strong className="text-slate-900">{task.placement.ctcPackage || 'N/A'}</strong></div>
                <div><span className="text-slate-500">Eligible Batches:</span> <strong className="text-slate-900">{task.placement.eligibleBranches || 'All'}</strong></div>
                <div><span className="text-slate-500">Drive Date:</span> <strong className="text-slate-900">{task.placement.driveDate || 'N/A'}</strong></div>
                {task.placement.contactPhone && <div><span className="text-slate-500">Phone:</span> <strong className="text-slate-900">{task.placement.contactPhone}</strong></div>}
                {task.placement.contactEmail && <div><span className="text-slate-500">Email:</span> <strong className="text-slate-900">{task.placement.contactEmail}</strong></div>}
                {task.placement.studentsShortlisted && <div><span className="text-slate-500">Shortlisted:</span> <strong className="text-slate-900">{task.placement.studentsShortlisted}</strong></div>}
              </div>
              {task.placement.remarks && (
                <p className="text-xs text-slate-700 italic pt-1">
                  Remarks: {task.placement.remarks}
                </p>
              )}
            </div>
          )}

          {/* Notes & Checkpoints */}
          <div className="space-y-1.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1">
              5. Notes & Action Checkpoints ({task.notes?.length || 0})
            </h2>
            {task.notes && task.notes.length > 0 ? (
              <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-800 pt-1">
                {task.notes.map((note, idx) => (
                  <li key={idx} className="p-2 bg-slate-50 border border-slate-200/80 rounded-md">
                    <span className="font-medium">{note}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-xs text-slate-400 italic pt-1">No additional notes recorded.</p>
            )}
          </div>

          {/* Associated Documents & Attachments */}
          <div className="space-y-1.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1">
              6. Associated Project Documents & Attachments ({task.attachments?.length || 0})
            </h2>
            {task.attachments && task.attachments.length > 0 ? (
              <table className="w-full text-left text-xs border border-slate-200 rounded-lg overflow-hidden mt-1">
                <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-2">#</th>
                    <th className="p-2">Document Name</th>
                    <th className="p-2">Format</th>
                    <th className="p-2">File Size</th>
                    <th className="p-2">Uploaded Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {task.attachments.map((att, idx) => (
                    <tr key={att.id}>
                      <td className="p-2 text-slate-500">{idx + 1}</td>
                      <td className="p-2 font-bold text-slate-900">{att.name}</td>
                      <td className="p-2 font-mono text-[11px] uppercase text-slate-600">{att.type}</td>
                      <td className="p-2 text-slate-600">{att.size}</td>
                      <td className="p-2 text-slate-600">{att.uploadedAt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-xs text-slate-400 italic pt-1">No attached files or documents associated.</p>
            )}
          </div>

          {/* Activity Timeline Summary */}
          <div className="space-y-1.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1">
              7. Activity Log & Audit Trail ({task.activityLogs.length})
            </h2>
            <div className="space-y-1 text-xs pt-1">
              {task.activityLogs.slice(-5).map((log) => (
                <div key={log.id} className="flex items-center justify-between p-2 bg-slate-50 border border-slate-200/60 rounded-md">
                  <div>
                    <span className="font-bold text-slate-900">{log.action}: </span>
                    <span className="text-slate-700">{log.description}</span>
                  </div>
                  <span className="text-[10px] text-slate-500 shrink-0 font-mono ml-2">{log.timestamp}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Formal Sign-off and Verification Footer */}
          <div className="pt-6 mt-6 border-t-2 border-slate-800 grid grid-cols-3 gap-6 text-xs text-slate-700">
            <div className="space-y-8">
              <span className="block font-bold">Prepared / Initiated By:</span>
              <div className="border-b border-slate-400 pb-1"></div>
              <span className="text-[10px] text-slate-500 block">Name & Signature</span>
            </div>

            <div className="space-y-8">
              <span className="block font-bold">Department Reviewer:</span>
              <div className="border-b border-slate-400 pb-1"></div>
              <span className="text-[10px] text-slate-500 block">Verified By</span>
            </div>

            <div className="space-y-8">
              <span className="block font-bold">Executive Approval:</span>
              <div className="border-b border-slate-400 pb-1"></div>
              <span className="text-[10px] text-slate-500 block">Date & Seal</span>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
};
