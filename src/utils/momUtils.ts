import { MeetingNote, MomTemplateConfig } from '../types';
import { formatTime12h } from '../components/DailyWorkingView';

export const DEFAULT_MOM_TEMPLATE: MomTemplateConfig = {
  organizationName: 'Institution / Organization Name',
  departmentLine: 'Department / Administration Office',
  documentTitle: 'MINUTES OF MEETING (MoM)',
  headerAlignment: 'center',
  layoutPreset: 'FORMAL_TABLE',
  footerNote: 'This is a computer-generated Minutes of Meeting document.',
  preparedByLabel: 'Prepared By',
  approvedByLabel: 'Approved By / Chairperson',
  showAttendeeList: true,
  showSummarySection: true,
  showSignatories: true,
};

export const SAMPLE_MOM_FORMAT_HTML = `<div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; color: #1a1d2b; line-height: 1.5;">
  <div style="text-align: center; border-bottom: 2px solid #1a1d2b; padding-bottom: 12px; margin-bottom: 16px;">
    {{HEADER_IMAGE}}
    <h1 style="margin: 6px 0 2px; font-size: 20px; font-weight: 700;">{{ORG_NAME}}</h1>
    <div style="font-size: 13px; color: #475569;">{{DEPT_LINE}}</div>
    <h2 style="margin: 10px 0 0; font-size: 15px; letter-spacing: 0.08em; text-transform: uppercase;">MINUTES OF MEETING</h2>
  </div>

  <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12px;">
    <tr>
      <td style="padding: 6px 8px; border: 1px solid #cbd5e1; width: 18%;"><strong>MoM Ref No:</strong></td>
      <td style="padding: 6px 8px; border: 1px solid #cbd5e1; width: 32%;">{{MOM_REF}}</td>
      <td style="padding: 6px 8px; border: 1px solid #cbd5e1; width: 18%;"><strong>Date:</strong></td>
      <td style="padding: 6px 8px; border: 1px solid #cbd5e1; width: 32%;">{{DATE}}</td>
    </tr>
    <tr>
      <td style="padding: 6px 8px; border: 1px solid #cbd5e1;"><strong>Meeting Title:</strong></td>
      <td style="padding: 6px 8px; border: 1px solid #cbd5e1;">{{MEETING_TITLE}}</td>
      <td style="padding: 6px 8px; border: 1px solid #cbd5e1;"><strong>Time:</strong></td>
      <td style="padding: 6px 8px; border: 1px solid #cbd5e1;">{{TIME}}</td>
    </tr>
    <tr>
      <td style="padding: 6px 8px; border: 1px solid #cbd5e1;"><strong>Venue / Mode:</strong></td>
      <td style="padding: 6px 8px; border: 1px solid #cbd5e1;">{{VENUE}}</td>
      <td style="padding: 6px 8px; border: 1px solid #cbd5e1;"><strong>Chairperson:</strong></td>
      <td style="padding: 6px 8px; border: 1px solid #cbd5e1;">{{CHAIRPERSON}}</td>
    </tr>
  </table>

  <p style="font-size: 12px; margin: 0 0 8px;"><strong>Attendees:</strong> {{ATTENDEES}}</p>
  <p style="font-size: 12px; margin: 0 0 12px;"><strong>Agenda:</strong> {{AGENDA}}</p>

  <h3 style="font-size: 13px; margin: 14px 0 8px;">Discussion Points & Action Items</h3>
  {{POINTS_TABLE}}

  <p style="font-size: 12px; margin: 14px 0 0;"><strong>Summary:</strong> {{SUMMARY}}</p>
  <p style="font-size: 12px; margin: 8px 0 24px;"><strong>Next Meeting:</strong> {{NEXT_MEETING}}</p>

  <table style="width: 100%; margin-top: 32px; font-size: 12px;">
    <tr>
      <td style="width: 50%; text-align: left;">
        <div style="border-top: 1px solid #475569; width: 180px; padding-top: 6px;">
          <strong>Prepared By:</strong> {{PREPARED_BY}}
        </div>
      </td>
      <td style="width: 50%; text-align: right;">
        <div style="border-top: 1px solid #475569; width: 180px; margin-left: auto; padding-top: 6px; text-align: left;">
          <strong>Approved By:</strong> {{APPROVED_BY}}
        </div>
      </td>
    </tr>
  </table>
</div>`;

export function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Strips script/iframe/object tags and inline event handlers so uploaded HTML
 * headers or MoM templates render safely without XSS risks.
 */
export function sanitizeMomHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return rawHtml
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/on\w+\s*=\s*["'][^"']*["']/gi, '');
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');
  const blockedTags = ['script', 'iframe', 'object', 'embed', 'form', 'link', 'meta', 'base'];
  blockedTags.forEach(tag => {
    doc.querySelectorAll(tag).forEach(el => el.remove());
  });
  doc.querySelectorAll('*').forEach(el => {
    Array.from(el.attributes).forEach(attr => {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith('on') || val.startsWith('javascript:') || val.startsWith('vbscript:')) {
        el.removeAttribute(attr.name);
      }
    });
  });
  return doc.body.innerHTML;
}

/**
 * Compresses and resizes an uploaded letterhead/header image so it prints crisply
 * while staying comfortably below Firestore's 1MB document limit.
 */
export function compressHeaderImage(file: File, maxWidth = 1400): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const result = reader.result as string;
      if (file.type === 'image/svg+xml') {
        resolve(result);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(result);
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL('image/jpeg', 0.86);
        resolve(compressed.length < result.length ? compressed : result);
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export function buildPointsTableHtml(meeting: MeetingNote): string {
  const rows = (meeting.points || [])
    .map((pt, idx) => {
      const linked = [
        pt.addedToTaskId ? `Task: ${pt.addedToTaskId}` : '',
        pt.addedToFollowUpId ? `Follow-up: ${pt.addedToFollowUpId}` : ''
      ]
        .filter(Boolean)
        .join(' / ');
      return `<tr>
        <td style="padding: 7px 8px; border: 1px solid #cbd5e1; text-align: center;">${idx + 1}</td>
        <td style="padding: 7px 8px; border: 1px solid #cbd5e1;">${escapeHtml(pt.text)}</td>
        <td style="padding: 7px 8px; border: 1px solid #cbd5e1;">${escapeHtml(pt.type.replace('_', ' '))}</td>
        <td style="padding: 7px 8px; border: 1px solid #cbd5e1;">${escapeHtml(pt.owner || '—')}</td>
        <td style="padding: 7px 8px; border: 1px solid #cbd5e1;">${escapeHtml(pt.dueDate || '—')}</td>
        <td style="padding: 7px 8px; border: 1px solid #cbd5e1;">${escapeHtml(pt.remarks || linked || '—')}</td>
      </tr>`;
    })
    .join('');

  return `<table style="width: 100%; border-collapse: collapse; font-size: 12px;">
    <thead>
      <tr style="background-color: #f1f5f9;">
        <th style="padding: 7px 8px; border: 1px solid #cbd5e1; width: 42px;">#</th>
        <th style="padding: 7px 8px; border: 1px solid #cbd5e1; text-align: left;">Discussion / Action Point</th>
        <th style="padding: 7px 8px; border: 1px solid #cbd5e1; text-align: left; width: 105px;">Type</th>
        <th style="padding: 7px 8px; border: 1px solid #cbd5e1; text-align: left; width: 125px;">Responsible</th>
        <th style="padding: 7px 8px; border: 1px solid #cbd5e1; text-align: left; width: 95px;">Target Date</th>
        <th style="padding: 7px 8px; border: 1px solid #cbd5e1; text-align: left; width: 140px;">Remarks / Ref</th>
      </tr>
    </thead>
    <tbody>
      ${rows || '<tr><td colspan="6" style="padding: 10px; border: 1px solid #cbd5e1; text-align: center; color: #64748b;">No discussion points recorded.</td></tr>'}
    </tbody>
  </table>`;
}

export function renderCustomMomTemplate(
  templateContent: string,
  meeting: MeetingNote,
  config: MomTemplateConfig
): string {
  const isHtml = /<[a-z][\s\S]*>/i.test(templateContent);
  let output = isHtml ? templateContent : `<div style="white-space: pre-wrap; font-family: inherit; font-size: 13px; line-height: 1.65;">${escapeHtml(templateContent)}</div>`;

  const headerImgTag = config.headerImageDataUrl
    ? `<img src="${config.headerImageDataUrl}" alt="Official Header" style="max-height: 110px; max-width: 100%; object-fit: contain; display: block; margin: ${config.headerAlignment === 'center' ? '0 auto 8px' : '0 0 8px'};" />`
    : '';

  const timeRange = `${formatTime12h(meeting.startTime)} – ${formatTime12h(meeting.endTime)}`;
  const actionItemsList = (meeting.points || [])
    .filter(p => p.type === 'ACTION_ITEM' || p.type === 'FOLLOW_UP')
    .map((p, i) => `<li><strong>${escapeHtml(p.text)}</strong> (${escapeHtml(p.owner || 'Unassigned')}${p.dueDate ? ` · Due ${escapeHtml(p.dueDate)}` : ''})</li>`)
    .join('');

  const replacements: Record<string, string> = {
    '{{HEADER_IMAGE}}': headerImgTag,
    '{{ORG_NAME}}': escapeHtml(config.organizationName),
    '{{DEPT_LINE}}': escapeHtml(config.departmentLine),
    '{{DOCUMENT_TITLE}}': escapeHtml(config.documentTitle),
    '{{MOM_REF}}': escapeHtml(meeting.refNumber || meeting.id),
    '{{MEETING_TITLE}}': escapeHtml(meeting.title),
    '{{DATE}}': escapeHtml(meeting.date),
    '{{TIME}}': escapeHtml(timeRange),
    '{{VENUE}}': escapeHtml(meeting.venue || '—'),
    '{{CHAIRPERSON}}': escapeHtml(meeting.chairperson || '—'),
    '{{DEPARTMENT}}': escapeHtml(meeting.department || '—'),
    '{{ATTENDEES}}': escapeHtml((meeting.attendees || []).join(', ') || '—'),
    '{{AGENDA}}': escapeHtml(meeting.agenda || '—'),
    '{{NOTES}}': escapeHtml(meeting.notes || '—'),
    '{{SUMMARY}}': escapeHtml(meeting.summary || '—'),
    '{{POINTS_TABLE}}': buildPointsTableHtml(meeting),
    '{{ACTION_ITEMS}}': actionItemsList ? `<ol style="margin: 4px 0 8px 18px;">${actionItemsList}</ol>` : '<span>None</span>',
    '{{NEXT_MEETING}}': escapeHtml(meeting.nextMeetingDate || 'To be announced'),
    '{{PREPARED_BY}}': escapeHtml(meeting.preparedBy || '—'),
    '{{APPROVED_BY}}': escapeHtml(meeting.approvedBy || meeting.chairperson || '—'),
    '{{FOOTER_NOTE}}': escapeHtml(config.footerNote || '')
  };

  Object.entries(replacements).forEach(([token, value]) => {
    output = output.split(token).join(value);
  });

  return sanitizeMomHtml(output);
}

export function generateStandaloneMomWordHtml(
  meeting: MeetingNote,
  config: MomTemplateConfig
): string {
  let bodyContent = '';
  if (config.layoutPreset === 'CUSTOM_TEMPLATE' && config.customFormatContent?.trim()) {
    bodyContent = renderCustomMomTemplate(config.customFormatContent, meeting, config);
  } else {
    const headerBlock = config.headerHtmlContent?.trim()
      ? sanitizeMomHtml(config.headerHtmlContent)
      : `<div style="text-align: ${config.headerAlignment}; border-bottom: 2px solid #1e293b; padding-bottom: 12px; margin-bottom: 18px;">
          ${config.headerImageDataUrl ? `<img src="${config.headerImageDataUrl}" alt="Header" style="max-height: 110px; max-width: 100%; margin-bottom: 8px;" />` : ''}
          <h1 style="margin: 0; font-size: 20px; color: #0f172a;">${escapeHtml(config.organizationName)}</h1>
          <div style="font-size: 13px; color: #475569; margin-top: 2px;">${escapeHtml(config.departmentLine)}</div>
          <h2 style="margin: 10px 0 0; font-size: 15px; letter-spacing: 0.06em; color: #0f172a;">${escapeHtml(config.documentTitle)}</h2>
        </div>`;

    const timeRange = `${formatTime12h(meeting.startTime)} – ${formatTime12h(meeting.endTime)}`;
    bodyContent = `
      ${headerBlock}
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12px;">
        <tr>
          <td style="padding: 6px 8px; border: 1px solid #cbd5e1; background: #f8fafc; width: 18%;"><strong>MoM Ref No</strong></td>
          <td style="padding: 6px 8px; border: 1px solid #cbd5e1; width: 32%;">${escapeHtml(meeting.refNumber || meeting.id)}</td>
          <td style="padding: 6px 8px; border: 1px solid #cbd5e1; background: #f8fafc; width: 18%;"><strong>Date</strong></td>
          <td style="padding: 6px 8px; border: 1px solid #cbd5e1; width: 32%;">${escapeHtml(meeting.date)}</td>
        </tr>
        <tr>
          <td style="padding: 6px 8px; border: 1px solid #cbd5e1; background: #f8fafc;"><strong>Meeting Title</strong></td>
          <td style="padding: 6px 8px; border: 1px solid #cbd5e1;">${escapeHtml(meeting.title)}</td>
          <td style="padding: 6px 8px; border: 1px solid #cbd5e1; background: #f8fafc;"><strong>Time</strong></td>
          <td style="padding: 6px 8px; border: 1px solid #cbd5e1;">${escapeHtml(timeRange)}</td>
        </tr>
        <tr>
          <td style="padding: 6px 8px; border: 1px solid #cbd5e1; background: #f8fafc;"><strong>Venue / Mode</strong></td>
          <td style="padding: 6px 8px; border: 1px solid #cbd5e1;">${escapeHtml(meeting.venue || '—')}</td>
          <td style="padding: 6px 8px; border: 1px solid #cbd5e1; background: #f8fafc;"><strong>Chairperson</strong></td>
          <td style="padding: 6px 8px; border: 1px solid #cbd5e1;">${escapeHtml(meeting.chairperson || '—')}</td>
        </tr>
        <tr>
          <td style="padding: 6px 8px; border: 1px solid #cbd5e1; background: #f8fafc;"><strong>Department</strong></td>
          <td style="padding: 6px 8px; border: 1px solid #cbd5e1;">${escapeHtml(meeting.department || '—')}</td>
          <td style="padding: 6px 8px; border: 1px solid #cbd5e1; background: #f8fafc;"><strong>Next Meeting</strong></td>
          <td style="padding: 6px 8px; border: 1px solid #cbd5e1;">${escapeHtml(meeting.nextMeetingDate || 'TBD')}</td>
        </tr>
      </table>
      ${config.showAttendeeList ? `<p style="font-size: 12px; margin: 0 0 10px;"><strong>Attendees:</strong> ${escapeHtml((meeting.attendees || []).join(', ') || '—')}</p>` : ''}
      ${meeting.agenda ? `<p style="font-size: 12px; margin: 0 0 12px;"><strong>Agenda:</strong> ${escapeHtml(meeting.agenda)}</p>` : ''}
      ${meeting.notes ? `<div style="font-size: 12px; margin: 0 0 14px;"><strong>Meeting Notes:</strong><div style="white-space: pre-wrap; margin-top: 4px;">${escapeHtml(meeting.notes)}</div></div>` : ''}
      <h3 style="font-size: 13px; margin: 14px 0 8px;">Discussion Points, Action Items &amp; Follow-ups</h3>
      ${buildPointsTableHtml(meeting)}
      ${config.showSummarySection && meeting.summary ? `<p style="font-size: 12px; margin: 14px 0 0;"><strong>Closing Notes / Summary:</strong> ${escapeHtml(meeting.summary)}</p>` : ''}
      ${config.showSignatories ? `
      <table style="width: 100%; margin-top: 38px; font-size: 12px;">
        <tr>
          <td style="width: 50%; vertical-align: bottom;">
            <div style="border-top: 1px solid #334155; width: 200px; padding-top: 6px;">
              <strong>${escapeHtml(config.preparedByLabel)}</strong><br/>
              <span>${escapeHtml(meeting.preparedBy || '')}</span>
            </div>
          </td>
          <td style="width: 50%; text-align: right; vertical-align: bottom;">
            <div style="border-top: 1px solid #334155; width: 200px; margin-left: auto; padding-top: 6px; text-align: left;">
              <strong>${escapeHtml(config.approvedByLabel)}</strong><br/>
              <span>${escapeHtml(meeting.approvedBy || meeting.chairperson || '')}</span>
            </div>
          </td>
        </tr>
      </table>` : ''}
      ${config.footerNote ? `<p style="margin-top: 24px; font-size: 10px; color: #64748b; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 8px;">${escapeHtml(config.footerNote)}</p>` : ''}
    `;
  }

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(meeting.title)} - MoM</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #1a1d2b; margin: 28px; line-height: 1.5; }
    table { border-collapse: collapse; }
  </style>
</head>
<body>
  ${bodyContent}
</body>
</html>`;
}
