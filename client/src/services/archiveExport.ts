/**
 * Portable Semester Archive Export
 * Bundles all IndexedDB lessons, assignments, submissions, and collaborative docs
 * into a self-contained offline HTML report or JSON backup.
 */

import { EduSyncCRDT } from '@edusync/shared';
import { localDB } from './db';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function exportSemesterArchive(format: 'html' | 'json'): Promise<{ filename: string; itemCount: number }> {
  const [lessons, assignments, submissions, exams, crdtDoc] = await Promise.all([
    localDB.getLessons(),
    localDB.getAssignments(),
    localDB.getAssignmentSubmissions(),
    localDB.getExams(),
    localDB.getCRDTDocument('doc-dist-sys-research')
  ]);

  const exportedAt = new Date().toISOString();
  const itemCount = lessons.length + assignments.length + submissions.length + exams.length + (crdtDoc ? 1 : 0);

  if (format === 'json') {
    const payload = JSON.stringify({
      exportedAt,
      platform: 'EduSync Offline-First Archive',
      lessons,
      assignments,
      submissions,
      exams,
      crdtDoc
    }, null, 2);

    const filename = `edusync-archive-${exportedAt.slice(0, 10)}.json`;
    triggerDownload(filename, payload, 'application/json');
    return { filename, itemCount };
  }

  const docText = crdtDoc
    ? EduSyncCRDT.fromState(crdtDoc, 'Local Author').getText()
    : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>EduSync Portable Archive (${exportedAt.slice(0, 10)})</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 900px; margin: 40px auto; padding: 0 24px; color: #0f172a; line-height: 1.6; background: #f8fafc; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px; margin-bottom: 20px; }
    h1 { font-size: 24px; margin-bottom: 4px; }
    h2 { font-size: 16px; text-transform: uppercase; letter-spacing: 0.05em; color: #475569; margin-top: 32px; }
    h3 { font-size: 16px; margin: 0 0 8px; }
    .meta { font-size: 12px; color: #64748b; }
    pre { background: #0f172a; color: #f1f5f9; padding: 14px; border-radius: 10px; overflow-x: auto; font-size: 12px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>EduSync Portable Offline Archive</h1>
    <div class="meta">Exported: ${escapeHtml(exportedAt)} · ${lessons.length} Modules · ${assignments.length} Assignments · ${submissions.length} Submissions</div>
  </div>

  <h2>Course Curriculum (${lessons.length})</h2>
  ${lessons.map(l => `
    <div class="card">
      <div class="meta">${escapeHtml(l.moduleTitle)} · ${l.estimatedMinutes} mins</div>
      <h3>${escapeHtml(l.title)}</h3>
      <p>${escapeHtml(l.description)}</p>
      <pre>${escapeHtml(l.contentMarkdown)}</pre>
    </div>
  `).join('')}

  <h2>Assignments & Submissions (${assignments.length})</h2>
  ${assignments.map(a => `
    <div class="card">
      <div class="meta">${escapeHtml(a.courseCode)} · Marks: ${a.totalMarks}</div>
      <h3>${escapeHtml(a.title)}</h3>
      <p>${escapeHtml(a.description)}</p>
    </div>
  `).join('')}

  ${submissions.map(s => `
    <div class="card">
      <div class="meta">Version ${s.version} · Receipt: ${escapeHtml(s.serverReceiptId || s.receiptHash)}</div>
      <h3>Submission (${escapeHtml(s.assignmentId)})</h3>
      <p>${escapeHtml(s.solutionText || '')}</p>
      <pre>${escapeHtml(s.solutionCode || '')}</pre>
    </div>
  `).join('')}

  ${crdtDoc ? `
    <h2>Collaborative Document</h2>
    <div class="card">
      <h3>${escapeHtml(crdtDoc.title)} (v${crdtDoc.version})</h3>
      <pre>${escapeHtml(docText)}</pre>
    </div>
  ` : ''}
</body>
</html>`;

  const filename = `edusync-archive-${exportedAt.slice(0, 10)}.html`;
  triggerDownload(filename, html, 'text/html');
  return { filename, itemCount };
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
