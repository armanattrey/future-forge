import { EduSyncCRDT } from '@edusync/shared';
import { localDB } from './db';

export type SearchResultType = 'LESSON' | 'ASSIGNMENT' | 'EXAM' | 'DOC';

export interface SearchResult {
  id: string;
  type: SearchResultType;
  title: string;
  subtitle: string;
  snippet: string;
  score: number;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length >= 2);
}

function makeSnippet(text: string, queryTerms: string[]): string {
  const clean = text.replace(/[#*`>\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const lower = clean.toLowerCase();
  let bestIdx = -1;
  for (const term of queryTerms) {
    const idx = lower.indexOf(term);
    if (idx !== -1) {
      bestIdx = idx;
      break;
    }
  }
  if (bestIdx === -1) return clean.slice(0, 120) + (clean.length > 120 ? '...' : '');
  const start = Math.max(0, bestIdx - 40);
  const end = Math.min(clean.length, bestIdx + 100);
  return (start > 0 ? '...' : '') + clean.slice(start, end) + (end < clean.length ? '...' : '');
}

export async function searchOfflineWorkspace(query: string): Promise<SearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const terms = tokenize(trimmed);
  if (terms.length === 0) return [];

  const [lessons, assignments, exams, doc] = await Promise.all([
    localDB.getLessons(),
    localDB.getAssignments(),
    localDB.getExams(),
    localDB.getCRDTDocument('doc-dist-sys-research')
  ]);

  const results: SearchResult[] = [];

  const scoreFields = (title: string, body: string): number => {
    const titleLower = title.toLowerCase();
    const bodyLower = body.toLowerCase();
    let score = 0;
    for (const term of terms) {
      if (titleLower.includes(term)) score += 10;
      if (titleLower.startsWith(term)) score += 5;
      let idx = bodyLower.indexOf(term);
      let hits = 0;
      while (idx !== -1 && hits < 5) {
        hits++;
        idx = bodyLower.indexOf(term, idx + term.length);
      }
      score += hits * 2;
    }
    return score;
  };

  for (const l of lessons) {
    const body = `${l.moduleTitle} ${l.description} ${l.contentMarkdown}`;
    const score = scoreFields(l.title, body);
    if (score > 0) {
      results.push({
        id: l.id,
        type: 'LESSON',
        title: l.title,
        subtitle: l.moduleTitle,
        snippet: makeSnippet(`${l.description} ${l.contentMarkdown}`, terms),
        score
      });
    }
  }

  for (const a of assignments) {
    const body = `${a.courseCode} ${a.courseTitle} ${a.description} ${a.instructions.join(' ')}`;
    const score = scoreFields(a.title, body);
    if (score > 0) {
      results.push({
        id: a.id,
        type: 'ASSIGNMENT',
        title: a.title,
        subtitle: `${a.courseCode} · ${a.totalMarks} Marks`,
        snippet: makeSnippet(a.description, terms),
        score
      });
    }
  }

  for (const e of exams) {
    const qText = e.questions.map(q => q.prompt).join(' ');
    const body = `${e.subject} ${e.instructions.join(' ')} ${qText}`;
    const score = scoreFields(e.title, body);
    if (score > 0) {
      results.push({
        id: e.id,
        type: 'EXAM',
        title: e.title,
        subtitle: `${e.subject} · ${e.durationMinutes} mins`,
        snippet: makeSnippet(qText || e.instructions.join(' '), terms),
        score
      });
    }
  }

  if (doc) {
    const docText = EduSyncCRDT.fromState(doc, 'Local Author').getText();
    const score = scoreFields(doc.title, docText);
    if (score > 0) {
      results.push({
        id: doc.id,
        type: 'DOC',
        title: doc.title,
        subtitle: `Collaborative CRDT · v${doc.version}`,
        snippet: makeSnippet(docText, terms),
        score
      });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}
