import {
  Lesson,
  Exam,
  ExamSubmission,
  Assignment,
  AssignmentSubmission,
  StudentGradeRecord,
  CASFile,
  SyncQueueItem,
  CRDTDocument,
  ProctorEvent,
  StoredUserAccount
} from '@edusync/shared';

const DB_NAME = 'EduSyncOfflineDB';
const DB_VERSION = 4;

export class EduSyncIDB {
  private dbPromise: Promise<IDBDatabase>;

  constructor() {
    this.dbPromise = this.openDB();
  }

  private openDB(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event: any) => {
        const db: IDBDatabase = event.target.result;

        if (!db.objectStoreNames.contains('lessons')) {
          db.createObjectStore('lessons', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('exams')) {
          db.createObjectStore('exams', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('assignments')) {
          db.createObjectStore('assignments', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('outbox')) {
          const outboxStore = db.createObjectStore('outbox', { keyPath: 'id' });
          outboxStore.createIndex('status', 'status', { unique: false });
          outboxStore.createIndex('idempotencyKey', 'idempotencyKey', { unique: true });
        }
        if (!db.objectStoreNames.contains('examDrafts')) {
          db.createObjectStore('examDrafts', { keyPath: 'examId' });
        }
        if (!db.objectStoreNames.contains('assignmentDrafts')) {
          db.createObjectStore('assignmentDrafts', { keyPath: 'assignmentId' });
        }
        if (!db.objectStoreNames.contains('assignmentSubmissions')) {
          const subStore = db.createObjectStore('assignmentSubmissions', { keyPath: 'id' });
          subStore.createIndex('assignmentId', 'assignmentId', { unique: false });
        }
        if (!db.objectStoreNames.contains('filesCAS')) {
          db.createObjectStore('filesCAS', { keyPath: 'hash' });
        }
        if (!db.objectStoreNames.contains('crdtDocs')) {
          db.createObjectStore('crdtDocs', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('proctorLogs')) {
          db.createObjectStore('proctorLogs', { autoIncrement: true });
        }
        if (!db.objectStoreNames.contains('examSubmissions')) {
          db.createObjectStore('examSubmissions', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('rankings')) {
          db.createObjectStore('rankings', { keyPath: 'studentId' });
        }
        if (!db.objectStoreNames.contains('users')) {
          db.createObjectStore('users', { keyPath: 'id' });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  // --- Lessons ---
  async saveLessons(lessons: Lesson[]): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction('lessons', 'readwrite');
    const store = tx.objectStore('lessons');
    for (const lesson of lessons) {
      store.put(lesson);
    }
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async getLessons(): Promise<Lesson[]> {
    const db = await this.dbPromise;
    const tx = db.transaction('lessons', 'readonly');
    const store = tx.objectStore('lessons');
    const req = store.getAll();
    return new Promise((res, rej) => {
      req.onsuccess = () => res(req.result || []);
      req.onerror = () => rej(req.error);
    });
  }

  // --- Exams ---
  async saveExams(exams: Exam[]): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction('exams', 'readwrite');
    const store = tx.objectStore('exams');
    for (const exam of exams) {
      store.put(exam);
    }
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async getExams(): Promise<Exam[]> {
    const db = await this.dbPromise;
    const tx = db.transaction('exams', 'readonly');
    const store = tx.objectStore('exams');
    const req = store.getAll();
    return new Promise((res, rej) => {
      req.onsuccess = () => res(req.result || []);
      req.onerror = () => rej(req.error);
    });
  }

  // --- Assignments ---
  async saveAssignments(assignments: Assignment[]): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction('assignments', 'readwrite');
    const store = tx.objectStore('assignments');
    for (const a of assignments) {
      store.put(a);
    }
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async getAssignments(): Promise<Assignment[]> {
    const db = await this.dbPromise;
    const tx = db.transaction('assignments', 'readonly');
    const store = tx.objectStore('assignments');
    const req = store.getAll();
    return new Promise((res, rej) => {
      req.onsuccess = () => res(req.result || []);
      req.onerror = () => rej(req.error);
    });
  }

  async saveAssignmentDraft(
    assignmentId: string,
    solutionText: string,
    solutionCode: string,
    files: CASFile[]
  ): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction('assignmentDrafts', 'readwrite');
    const store = tx.objectStore('assignmentDrafts');
    store.put({
      assignmentId,
      solutionText,
      solutionCode,
      files,
      lastSaved: Date.now()
    });
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async getAssignmentDraft(assignmentId: string): Promise<{
    assignmentId: string;
    solutionText: string;
    solutionCode: string;
    files: CASFile[];
    lastSaved: number;
  } | null> {
    const db = await this.dbPromise;
    const tx = db.transaction('assignmentDrafts', 'readonly');
    const store = tx.objectStore('assignmentDrafts');
    const req = store.get(assignmentId);
    return new Promise((res, rej) => {
      req.onsuccess = () => res(req.result || null);
      req.onerror = () => rej(req.error);
    });
  }

  async saveAssignmentSubmission(sub: AssignmentSubmission): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction('assignmentSubmissions', 'readwrite');
    const store = tx.objectStore('assignmentSubmissions');
    store.put(sub);
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async getAssignmentSubmissions(assignmentId?: string): Promise<AssignmentSubmission[]> {
    const db = await this.dbPromise;
    const tx = db.transaction('assignmentSubmissions', 'readonly');
    const store = tx.objectStore('assignmentSubmissions');
    const req = store.getAll();
    return new Promise((res, rej) => {
      req.onsuccess = () => {
        let subs: AssignmentSubmission[] = req.result || [];
        if (assignmentId) {
          subs = subs.filter(s => s.assignmentId === assignmentId);
        }
        res(subs);
      };
      req.onerror = () => rej(req.error);
    });
  }

  async getAllAssignmentSubmissions(): Promise<AssignmentSubmission[]> {
    return this.getAssignmentSubmissions();
  }

  async saveAssignment(asgn: Assignment): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction('assignments', 'readwrite');
    const store = tx.objectStore('assignments');
    store.put(asgn);
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async updateAssignmentDeadline(id: string, newDueDate: string): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction('assignments', 'readwrite');
    const store = tx.objectStore('assignments');
    const req = store.get(id);
    return new Promise((res, rej) => {
      req.onsuccess = () => {
        const asgn: Assignment | undefined = req.result;
        if (asgn) {
          asgn.dueDate = newDueDate;
          asgn.version = (asgn.version || 1) + 1;
          store.put(asgn);
        }
        res();
      };
      req.onerror = () => rej(req.error);
    });
  }

  async saveExam(exam: Exam): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction('exams', 'readwrite');
    const store = tx.objectStore('exams');
    store.put(exam);
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async gradeAssignmentSubmission(
    subId: string,
    marks: number,
    feedback: string,
    grader: string
  ): Promise<AssignmentSubmission | null> {
    const db = await this.dbPromise;
    const tx = db.transaction('assignmentSubmissions', 'readwrite');
    const store = tx.objectStore('assignmentSubmissions');
    const req = store.get(subId);
    return new Promise((res, rej) => {
      req.onsuccess = () => {
        const sub: AssignmentSubmission | undefined = req.result;
        if (sub) {
          sub.marksAwarded = marks;
          sub.gradeFeedback = feedback;
          sub.gradedAt = Date.now();
          sub.gradedBy = grader;
          store.put(sub);
          res(sub);
        } else {
          res(null);
        }
      };
      req.onerror = () => rej(req.error);
    });
  }

  // --- Content-Addressed Storage (CAS) ---
  async saveCASFile(file: CASFile): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction('filesCAS', 'readwrite');
    const store = tx.objectStore('filesCAS');
    store.put(file);
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async getCASFile(hash: string): Promise<CASFile | null> {
    const db = await this.dbPromise;
    const tx = db.transaction('filesCAS', 'readonly');
    const store = tx.objectStore('filesCAS');
    const req = store.get(hash);
    return new Promise((res, rej) => {
      req.onsuccess = () => res(req.result || null);
      req.onerror = () => rej(req.error);
    });
  }

  async getAllCASFiles(): Promise<CASFile[]> {
    const db = await this.dbPromise;
    const tx = db.transaction('filesCAS', 'readonly');
    const store = tx.objectStore('filesCAS');
    const req = store.getAll();
    return new Promise((res, rej) => {
      req.onsuccess = () => res(req.result || []);
      req.onerror = () => rej(req.error);
    });
  }

  // --- Outbox Sync Queue ---
  async enqueueOutbox(item: SyncQueueItem): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction('outbox', 'readwrite');
    const store = tx.objectStore('outbox');
    store.put(item);
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async getOutboxItems(): Promise<SyncQueueItem[]> {
    const db = await this.dbPromise;
    const tx = db.transaction('outbox', 'readonly');
    const store = tx.objectStore('outbox');
    const req = store.getAll();
    return new Promise((res, rej) => {
      req.onsuccess = () => res(req.result || []);
      req.onerror = () => rej(req.error);
    });
  }

  async updateOutboxItem(item: SyncQueueItem): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction('outbox', 'readwrite');
    const store = tx.objectStore('outbox');
    store.put(item);
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async deleteOutboxItem(id: string): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction('outbox', 'readwrite');
    const store = tx.objectStore('outbox');
    store.delete(id);
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  // --- Exam Drafts ---
  async saveExamDraft(examId: string, answers: Record<string, any>, proctorEvents: ProctorEvent[]): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction('examDrafts', 'readwrite');
    const store = tx.objectStore('examDrafts');
    store.put({ examId, answers, proctorEvents, lastSaved: Date.now() });
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async getExamDraft(examId: string): Promise<{ examId: string; answers: Record<string, any>; proctorEvents: ProctorEvent[] } | null> {
    const db = await this.dbPromise;
    const tx = db.transaction('examDrafts', 'readonly');
    const store = tx.objectStore('examDrafts');
    const req = store.get(examId);
    return new Promise((res, rej) => {
      req.onsuccess = () => res(req.result || null);
      req.onerror = () => rej(req.error);
    });
  }

  // --- CRDT Documents ---
  async saveCRDTDocument(doc: CRDTDocument): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction('crdtDocs', 'readwrite');
    const store = tx.objectStore('crdtDocs');
    store.put(doc);
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async getCRDTDocument(id: string): Promise<CRDTDocument | null> {
    const db = await this.dbPromise;
    const tx = db.transaction('crdtDocs', 'readonly');
    const store = tx.objectStore('crdtDocs');
    const req = store.get(id);
    return new Promise((res, rej) => {
      req.onsuccess = () => res(req.result || null);
      req.onerror = () => rej(req.error);
    });
  }

  // --- Assignment Submissions Bulk ---
  async saveAssignmentSubmissions(subs: AssignmentSubmission[]): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction('assignmentSubmissions', 'readwrite');
    const store = tx.objectStore('assignmentSubmissions');
    for (const sub of subs) {
      store.put(sub);
    }
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  // --- Exam Submissions ---
  async saveExamSubmissions(subs: ExamSubmission[]): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction('examSubmissions', 'readwrite');
    const store = tx.objectStore('examSubmissions');
    for (const sub of subs) {
      store.put(sub);
    }
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async getExamSubmissions(): Promise<ExamSubmission[]> {
    const db = await this.dbPromise;
    const tx = db.transaction('examSubmissions', 'readonly');
    const store = tx.objectStore('examSubmissions');
    const req = store.getAll();
    return new Promise((res, rej) => {
      req.onsuccess = () => res(req.result || []);
      req.onerror = () => rej(req.error);
    });
  }

  // --- Student Cohort Rankings ---
  async saveRankings(rankings: StudentGradeRecord[]): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction('rankings', 'readwrite');
    const store = tx.objectStore('rankings');
    store.clear();
    for (const r of rankings) {
      store.put(r);
    }
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async getRankings(): Promise<StudentGradeRecord[]> {
    const db = await this.dbPromise;
    const tx = db.transaction('rankings', 'readonly');
    const store = tx.objectStore('rankings');
    const req = store.getAll();
    return new Promise((res, rej) => {
      req.onsuccess = () => {
        const list: StudentGradeRecord[] = req.result || [];
        list.sort((a, b) => a.rank - b.rank);
        res(list);
      };
      req.onerror = () => rej(req.error);
    });
  }
  // --- Offline User Directory & Verifiers ---
  async saveUsers(users: StoredUserAccount[]): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction('users', 'readwrite');
    const store = tx.objectStore('users');
    for (const u of users) {
      store.put(u);
    }
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async saveUser(user: StoredUserAccount): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction('users', 'readwrite');
    const store = tx.objectStore('users');
    store.put(user);
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async getUsers(): Promise<StoredUserAccount[]> {
    const db = await this.dbPromise;
    const tx = db.transaction('users', 'readonly');
    const store = tx.objectStore('users');
    const req = store.getAll();
    return new Promise((res, rej) => {
      req.onsuccess = () => res(req.result || []);
      req.onerror = () => rej(req.error);
    });
  }
}

export const localDB = new EduSyncIDB();
