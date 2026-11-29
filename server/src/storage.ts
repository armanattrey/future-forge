import fs from 'fs';
import path from 'path';
import {
  Lesson,
  Exam,
  ExamSubmission,
  Assignment,
  AssignmentSubmission,
  StudentGradeRecord,
  CASFile,
  FileVersionRecord,
  AuditBlock,
  CRDTOperation,
  EduSyncCRDT,
  User,
  UserRole,
  UserPermissions,
  UserAccessibility,
  StoredUserAccount,
  EmailNotificationLog,
  GoogleEmailCheckResult,
  GmailRecoveryRequest,
  computeAuditHash,
  sha256
} from '@edusync/shared';
import { SEED_LESSONS, SEED_EXAMS, SEED_ASSIGNMENTS, INITIAL_COLLAB_DOC } from './seed';
import { postgresService } from './db/postgres';
import { redisService } from './db/redis';
import { mailService } from './services/mailService';

const DATA_FILE = path.join(process.cwd(), 'data/db.json');

interface OtpTokenRecord {
  purpose: 'GMAIL_VERIFY' | 'PASSWORD_RESET' | 'SELF_GMAIL_SHIFT';
  otpHash: string;
  targetEmail: string;
  expiresAt: number;
  createdAt: number;
}

interface DatabaseSchema {
  users: Record<string, StoredUserAccount>;
  lessons: Lesson[];
  exams: Exam[];
  assignments: Assignment[];
  submissions: Record<string, ExamSubmission>;
  assignmentSubmissions: Record<string, AssignmentSubmission>;
  casFiles: Record<string, CASFile>;
  idempotencyKeys: Record<string, { submissionId: string; processedAt: number; receiptId: string }>;
  documents: Record<string, any>;
  auditChain: AuditBlock[];
  otpTokens: Record<string, OtpTokenRecord>;
  emailNotifications: EmailNotificationLog[];
  gmailRecoveryRequests: GmailRecoveryRequest[];
  metrics: {
    totalSyncedOperations: number;
    duplicateSubmissionsPrevented: number;
    activeConnectedPeers: number;
    lastSyncTimestamp: number;
  };
}

export class EduSyncDatabase {
  private dataFile: string;
  private data: DatabaseSchema;
  private crdtInstances: Record<string, EduSyncCRDT> = {};

  constructor(dataFilePath?: string) {
    this.dataFile = dataFilePath || process.env.EDUSYNC_DB_FILE || DATA_FILE;
    this.data = this.loadFromDisk();
    this.initSeedData();
  }

  private loadFromDisk(): DatabaseSchema {
    try {
      if (fs.existsSync(this.dataFile)) {
        const raw = fs.readFileSync(this.dataFile, 'utf-8');
        const parsed = JSON.parse(raw);
        return {
          users: parsed.users || {},
          lessons: parsed.lessons || [],
          exams: parsed.exams || [],
          assignments: parsed.assignments || [],
          submissions: parsed.submissions || {},
          assignmentSubmissions: parsed.assignmentSubmissions || {},
          casFiles: parsed.casFiles || {},
          idempotencyKeys: parsed.idempotencyKeys || {},
          documents: parsed.documents || {},
          auditChain: parsed.auditChain || [],
          otpTokens: parsed.otpTokens || {},
          emailNotifications: parsed.emailNotifications || [],
          gmailRecoveryRequests: parsed.gmailRecoveryRequests || [],
          metrics: parsed.metrics || {
            totalSyncedOperations: 0,
            duplicateSubmissionsPrevented: 0,
            activeConnectedPeers: 0,
            lastSyncTimestamp: Date.now()
          }
        };
      }
    } catch (e) {
      console.warn('Could not read existing database file, initializing clean database.');
    }

    return {
      users: {},
      lessons: [],
      exams: [],
      assignments: [],
      submissions: {},
      assignmentSubmissions: {},
      casFiles: {},
      idempotencyKeys: {},
      documents: {},
      auditChain: [],
      otpTokens: {},
      emailNotifications: [],
      gmailRecoveryRequests: [],
      metrics: {
        totalSyncedOperations: 0,
        duplicateSubmissionsPrevented: 0,
        activeConnectedPeers: 0,
        lastSyncTimestamp: Date.now()
      }
    };
  }

  public saveToDisk(): void {
    try {
      const dir = path.dirname(this.dataFile);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.dataFile, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (e) {
      console.error('Failed to persist database to disk:', e);
    }

    if (postgresService.isConnected()) {
      postgresService.saveStateSnapshot('primary_ledger', this.data).catch(console.error);
    }
  }

  public async hydrateFromPostgres(): Promise<boolean> {
    if (!postgresService.isConnected()) return false;
    const saved = await postgresService.loadStateSnapshot<DatabaseSchema>('primary_ledger');
    if (saved && saved.users && Object.keys(saved.users).length > 0) {
      this.data = {
        ...this.data,
        ...saved,
        users: { ...this.data.users, ...saved.users }
      };
      this.initSeedData();
      this.crdtInstances = {};
      console.log(
        `[PostgreSQL] Hydrated ${Object.keys(this.data.users).length} users and ${this.data.auditChain.length} audit blocks from cloud snapshot.`
      );
      return true;
    }
    // First-boot seed into PostgreSQL
    await postgresService.saveStateSnapshot('primary_ledger', this.data);
    for (const u of Object.values(this.data.users)) {
      await postgresService.saveUser(u);
    }
    return false;
  }

  private initSeedData(): void {
    if (!this.data.users) {
      this.data.users = {};
    }

    const defaultAccess: UserAccessibility = {
      highContrast: false,
      largeText: false,
      extraExamTimePercent: 0,
      screenReaderHints: false
    };

    const seedAccounts: Array<{ account: Omit<StoredUserAccount, 'passwordHash'>; rawPassword: string }> = [
      {
        account: {
          id: 'admin-central',
          uniqueId: 'EDU-ADM-0001',
          name: 'Central Administrator',
          email: 'admin@edusync.edu',
          emailVerified: true,
          emailVerificationMethod: 'ADMIN_TRUSTED',
          role: 'admin',
          department: 'Academic IT & Control Center',
          title: 'Central Account',
          salt: 'salt-admin-central',
          active: true,
          permissions: {
            curriculum: true,
            assignments: true,
            docs: true,
            exams: true,
            grading: true,
            createAssessments: true,
            diagnostics: true
          },
          accessibility: { ...defaultAccess },
          createdAt: 1794800000000,
          createdBy: 'SYSTEM'
        },
        rawPassword: 'Admin@2026'
      },
      {
        account: {
          id: 'faculty-nishant',
          uniqueId: 'EDU-FAC-1001',
          name: 'Prof. Nishant Singh',
          email: 'n.singh@msot.org',
          emailVerified: true,
          emailVerificationMethod: 'ADMIN_TRUSTED',
          role: 'instructor',
          department: 'Dept of CSE (DSA & Distributed Systems)',
          title: 'Faculty of DSA',
          salt: 'salt-faculty-nishant',
          active: true,
          permissions: {
            curriculum: true,
            assignments: true,
            docs: true,
            exams: true,
            grading: true,
            createAssessments: true,
            diagnostics: true
          },
          accessibility: { ...defaultAccess },
          createdAt: 1794800001000,
          createdBy: 'admin-central'
        },
        rawPassword: 'Faculty@2026'
      },
      {
        account: {
          id: 'faculty-deepika',
          uniqueId: 'EDU-FAC-1002',
          name: 'Prof. Deepika Bhansali',
          email: 'd.bhansali@msot.org',
          emailVerified: true,
          emailVerificationMethod: 'ADMIN_TRUSTED',
          role: 'instructor',
          department: 'Dept of CSE (Web Development)',
          title: 'Faculty of Web Development',
          salt: 'salt-faculty-deepika',
          active: true,
          permissions: {
            curriculum: true,
            assignments: true,
            docs: true,
            exams: true,
            grading: true,
            createAssessments: true,
            diagnostics: true
          },
          accessibility: { ...defaultAccess },
          createdAt: 1794800002000,
          createdBy: 'admin-central'
        },
        rawPassword: 'Faculty@2026'
      },
      {
        account: {
          id: 'student-arman',
          uniqueId: 'EDU-STU-2026-001',
          name: 'Arman Sharma',
          email: 'arman@msot.org',
          emailVerified: true,
          emailVerificationMethod: 'ADMIN_TRUSTED',
          role: 'student',
          batch: 'BTECH 2026-30',
          salt: 'salt-student-arman',
          active: true,
          permissions: {
            curriculum: true,
            assignments: true,
            docs: true,
            exams: true,
            diagnostics: false
          },
          accessibility: { ...defaultAccess },
          createdAt: 1794800003000,
          createdBy: 'admin-central'
        },
        rawPassword: 'Student@2026'
      },
      {
        account: {
          id: 'student-priya',
          uniqueId: 'EDU-STU-2026-002',
          name: 'Priya Patel',
          email: 'priya@msot.org',
          emailVerified: true,
          emailVerificationMethod: 'ADMIN_TRUSTED',
          role: 'student',
          batch: 'BTECH 2026-30',
          salt: 'salt-student-priya',
          active: true,
          permissions: { curriculum: true, assignments: true, docs: true, exams: true, diagnostics: false },
          accessibility: { ...defaultAccess },
          createdAt: 1794800004000,
          createdBy: 'admin-central'
        },
        rawPassword: 'Student@2026'
      },
      {
        account: {
          id: 'student-rohan',
          uniqueId: 'EDU-STU-2026-003',
          name: 'Rohan Mehta',
          email: 'rohan@msot.org',
          emailVerified: true,
          emailVerificationMethod: 'ADMIN_TRUSTED',
          role: 'student',
          batch: 'BTECH 2026-30',
          salt: 'salt-student-rohan',
          active: true,
          permissions: { curriculum: true, assignments: true, docs: true, exams: true, diagnostics: false },
          accessibility: { ...defaultAccess },
          createdAt: 1794800005000,
          createdBy: 'admin-central'
        },
        rawPassword: 'Student@2026'
      },
      {
        account: {
          id: 'student-ananya',
          uniqueId: 'EDU-STU-2026-004',
          name: 'Ananya Gupta',
          email: 'ananya@msot.org',
          emailVerified: true,
          emailVerificationMethod: 'ADMIN_TRUSTED',
          role: 'student',
          batch: 'BTECH 2026-30',
          salt: 'salt-student-ananya',
          active: true,
          permissions: { curriculum: true, assignments: true, docs: true, exams: true, diagnostics: false },
          accessibility: { ...defaultAccess },
          createdAt: 1794800006000,
          createdBy: 'admin-central'
        },
        rawPassword: 'Student@2026'
      },
      {
        account: {
          id: 'student-siddharth',
          uniqueId: 'EDU-STU-2026-005',
          name: 'Siddharth Verma',
          email: 'siddharth@msot.org',
          emailVerified: true,
          emailVerificationMethod: 'ADMIN_TRUSTED',
          role: 'student',
          batch: 'BTECH 2026-30',
          salt: 'salt-student-siddharth',
          active: true,
          permissions: { curriculum: true, assignments: true, docs: true, exams: true, diagnostics: false },
          accessibility: { ...defaultAccess },
          createdAt: 1794800007000,
          createdBy: 'admin-central'
        },
        rawPassword: 'Student@2026'
      }
    ];

    for (const item of seedAccounts) {
      const existing = this.data.users[item.account.id];
      if (!existing) {
        this.data.users[item.account.id] = {
          ...item.account,
          passwordHash: sha256(`${item.account.salt}:${item.rawPassword}`)
        };
      } else {
        if (!existing.uniqueId) {
          existing.uniqueId = item.account.uniqueId;
        }
        if (existing.emailVerified === undefined) {
          existing.emailVerified = item.account.emailVerified;
          existing.emailVerificationMethod = item.account.emailVerificationMethod;
        }
      }
    }

    // Backfill uniqueId on any pre-existing custom users
    for (const u of Object.values(this.data.users)) {
      if (!u.uniqueId) {
        u.uniqueId = this.generateUniqueId(u.role);
      }
    }
    if (!this.data.otpTokens) this.data.otpTokens = {};
    if (!this.data.emailNotifications) this.data.emailNotifications = [];

    if (this.data.lessons.length === 0 || !this.data.lessons[0]?.resources[0]?.content) {
      this.data.lessons = [...SEED_LESSONS];
    }
    if (this.data.exams.length === 0) {
      this.data.exams = [...SEED_EXAMS];
    } else {
      // Ensure practice test prac-101 is present if db.json pre-existed
      for (const seedExam of SEED_EXAMS) {
        if (!this.data.exams.some(e => e.id === seedExam.id)) {
          this.data.exams.push(seedExam);
        }
      }
    }
    if (!this.data.assignments || this.data.assignments.length === 0) {
      this.data.assignments = [...SEED_ASSIGNMENTS];
    }

    // Seed baseline student submissions for faculty evaluation if empty
    if (!this.data.assignmentSubmissions || Object.keys(this.data.assignmentSubmissions).length === 0) {
      this.data.assignmentSubmissions = {};
      const now = Date.now();
      const seedSubs: AssignmentSubmission[] = [
        {
          id: 'sub-seed-priya-101',
          assignmentId: 'asgn-101',
          studentId: 'student-priya',
          studentName: 'Priya Patel',
          idempotencyKey: 'seed-idemp-priya-101',
          submittedAt: now - 86400000 * 2,
          solutionText: 'Implemented deterministic RGA causal tree with Lamport timestamp + lexicographical client ID tie-breaker.',
          solutionCode: `export function mergeNodes(local: CRDTNode[], remote: CRDTNode[]): CRDTNode[] {\n  const map = new Map<string, CRDTNode>();\n  for (const n of [...local, ...remote]) map.set(n.id, n);\n  return Array.from(map.values()).sort((a, b) => a.lamport !== b.lamport ? a.lamport - b.lamport : a.client.localeCompare(b.client));\n}`,
          files: [],
          version: 1,
          versionHistory: [],
          receiptHash: sha256('seed-priya-101'),
          status: 'ACCEPTED',
          serverReceiptId: 'RCPT-ASGN-101-PRIYA01',
          marksAwarded: 96,
          gradeFeedback: 'Clean O(N log N) deterministic merge with zero silent data loss.',
          gradedAt: now - 86400000,
          gradedBy: 'Prof. Nishant Singh'
        },
        {
          id: 'sub-seed-ananya-101',
          assignmentId: 'asgn-101',
          studentId: 'student-ananya',
          studentName: 'Ananya Gupta',
          idempotencyKey: 'seed-idemp-ananya-101',
          submittedAt: now - 86400000 * 1.5,
          solutionText: 'Handled tombstone anchoring so concurrent deletes never break causal parent references.',
          solutionCode: `export function deleteNode(nodes: CRDTNode[], id: string): CRDTNode[] {\n  return nodes.map(n => n.id === id ? { ...n, tombstone: true } : n);\n}`,
          files: [],
          version: 1,
          versionHistory: [],
          receiptHash: sha256('seed-ananya-101'),
          status: 'ACCEPTED',
          serverReceiptId: 'RCPT-ASGN-101-ANANYA01',
          marksAwarded: 92,
          gradeFeedback: 'Solid tombstone preservation logic.',
          gradedAt: now - 43200000,
          gradedBy: 'Prof. Nishant Singh'
        },
        {
          id: 'sub-seed-rohan-102',
          assignmentId: 'asgn-102',
          studentId: 'student-rohan',
          studentName: 'Rohan Mehta',
          idempotencyKey: 'seed-idemp-rohan-102',
          submittedAt: now - 3600000 * 6,
          solutionText: 'Implemented binary Merkle Tree builder and subtree diff finder in Python.',
          solutionCode: `import hashlib\n\ndef sha256_hex(data: str) -> str:\n    return hashlib.sha256(data.encode('utf-8')).hexdigest()\n\ndef diff_roots(local_root, remote_root):\n    return local_root != remote_root`,
          files: [],
          version: 1,
          versionHistory: [],
          receiptHash: sha256('seed-rohan-102'),
          status: 'ACCEPTED',
          serverReceiptId: 'RCPT-ASGN-102-ROHAN01'
        }
      ];
      for (const s of seedSubs) {
        this.data.assignmentSubmissions[s.id] = s;
      }
    }

    // Seed baseline exam/practice submissions for live cohort score dashboard if empty
    if (!this.data.submissions || Object.keys(this.data.submissions).length === 0) {
      this.data.submissions = {};
      const now = Date.now();
      const seedExamSubs: ExamSubmission[] = [
        {
          id: 'exam-sub-priya-final',
          examId: 'exam-final-2026',
          studentId: 'student-priya',
          studentName: 'Priya Patel',
          idempotencyKey: 'seed-exam-priya-final',
          startedAt: now - 7200000,
          submittedAt: now - 6400000,
          answers: {
            q1: 1,
            q2: 2,
            q3: 1,
            q4: 'The Outbox pattern commits mutations to IndexedDB locally before transmission and tags each request with a UUIDv7 idempotency key so retries never create duplicate database rows.'
          },
          proctorEvents: [],
          clientSignature: sha256('priya-exam-sig'),
          serverReceiptId: 'RCPT-EXAM-PRIYA01',
          status: 'ACCEPTED',
          score: 29,
          totalMarks: 30,
          gradedAt: now - 3600000,
          gradedBy: 'Prof. Nishant Singh',
          gradeFeedback: 'Comprehensive explanation of idempotency keys.',
          integrityProof: { prevHash: '0'.repeat(64), payloadHash: sha256('priya'), chainHash: sha256('priya-chain') }
        },
        {
          id: 'exam-sub-ananya-final',
          examId: 'exam-final-2026',
          studentId: 'student-ananya',
          studentName: 'Ananya Gupta',
          idempotencyKey: 'seed-exam-ananya-final',
          startedAt: now - 7000000,
          submittedAt: now - 6100000,
          answers: {
            q1: 1,
            q2: 2,
            q3: 1,
            q4: 'Offline mutations enter an IndexedDB outbox queue with exponential backoff retries; the server stores processed idempotency keys in Redis SETNX.'
          },
          proctorEvents: [{ timestamp: now - 6500000, type: 'TAB_BLUR', details: 'Notification popup focus loss (1.2s)', eventHash: sha256('ev1') }],
          clientSignature: sha256('ananya-exam-sig'),
          serverReceiptId: 'RCPT-EXAM-ANANYA01',
          status: 'ACCEPTED',
          score: 27,
          totalMarks: 30,
          gradedAt: now - 3200000,
          gradedBy: 'Prof. Nishant Singh',
          integrityProof: { prevHash: '0'.repeat(64), payloadHash: sha256('ananya'), chainHash: sha256('ananya-chain') }
        },
        {
          id: 'exam-sub-rohan-prac',
          examId: 'prac-101',
          studentId: 'student-rohan',
          studentName: 'Rohan Mehta',
          idempotencyKey: 'seed-exam-rohan-prac',
          startedAt: now - 3600000,
          submittedAt: now - 2900000,
          answers: { pq1: 1, pq2: 2, pq3: 1, pq4: 0 },
          proctorEvents: [],
          clientSignature: sha256('rohan-prac-sig'),
          serverReceiptId: 'RCPT-PRAC-ROHAN01',
          status: 'ACCEPTED',
          score: 15,
          totalMarks: 20,
          integrityProof: { prevHash: '0'.repeat(64), payloadHash: sha256('rohan'), chainHash: sha256('rohan-chain') }
        }
      ];
      for (const es of seedExamSubs) {
        this.data.submissions[es.id] = es;
      }
    }

    if (!this.data.documents[INITIAL_COLLAB_DOC.id]) {
      const initialCrdt = new EduSyncCRDT(
        INITIAL_COLLAB_DOC.id,
        INITIAL_COLLAB_DOC.title,
        'Server_Genesis',
        INITIAL_COLLAB_DOC.initialContent
      );
      this.data.documents[INITIAL_COLLAB_DOC.id] = initialCrdt.getDocument();
      this.crdtInstances[INITIAL_COLLAB_DOC.id] = initialCrdt;
    } else {
      this.crdtInstances[INITIAL_COLLAB_DOC.id] = EduSyncCRDT.fromState(
        this.data.documents[INITIAL_COLLAB_DOC.id],
        'Server_Genesis'
      );
    }

    // Initialize Genesis block in audit chain if empty
    if (this.data.auditChain.length === 0) {
      const now = Date.now();
      const genesisProof = computeAuditHash(
        '0000000000000000000000000000000000000000000000000000000000000000',
        0,
        'GENESIS',
        'SYSTEM',
        { msg: 'EduSync Distributed Ledger Genesis' },
        now
      );
      this.data.auditChain.push({
        blockIndex: 0,
        timestamp: now,
        action: 'GENESIS',
        entityId: 'SYSTEM',
        authorId: 'root',
        prevHash: '0000000000000000000000000000000000000000000000000000000000000000',
        payloadHash: genesisProof.payloadHash,
        hash: genesisProof.hash
      });
    }

    this.saveToDisk();
  }

  // --- Lessons & Exams ---
  public getLessons(): Lesson[] {
    return this.data.lessons;
  }

  public getExams(): Exam[] {
    return this.data.exams;
  }

  public getExamById(id: string): Exam | undefined {
    return this.data.exams.find(e => e.id === id);
  }

  public getSubmissions(): ExamSubmission[] {
    return Object.values(this.data.submissions);
  }

  public getSubmissionById(id: string): ExamSubmission | undefined {
    return this.data.submissions[id];
  }

  // --- Assignments ---
  public getAssignments(): Assignment[] {
    return this.data.assignments || [];
  }

  public getAssignmentById(id: string): Assignment | undefined {
    return (this.data.assignments || []).find(a => a.id === id);
  }

  public getAssignmentSubmissions(assignmentId?: string, studentId?: string): AssignmentSubmission[] {
    let list = Object.values(this.data.assignmentSubmissions || {});
    if (assignmentId) {
      list = list.filter(s => s.assignmentId === assignmentId);
    }
    if (studentId) {
      list = list.filter(s => s.studentId === studentId);
    }
    return list;
  }

  // --- Teacher Operations: Assignments ---
  public createAssignment(data: Partial<Assignment>): Assignment {
    const id = data.id || `asgn-${Date.now()}`;
    const newAssignment: Assignment = {
      id,
      courseCode: data.courseCode || 'CS-401',
      courseTitle: data.courseTitle || 'Distributed Systems & Web Architecture',
      title: data.title || 'New Coursework Assignment',
      description: data.description || 'Complete the designated lab assignment.',
      dueDate: data.dueDate || new Date(Date.now() + 7 * 86400000).toISOString(),
      totalMarks: data.totalMarks || 100,
      instructions: data.instructions && data.instructions.length > 0 ? data.instructions : ['Submit tested solution with comments.'],
      starterCode: data.starterCode || '// Write solution here\n',
      starterFilename: data.starterFilename || 'solution.ts',
      referenceFiles: data.referenceFiles || [],
      version: 1,
      checksum: sha256((data.title || '') + (data.description || ''))
    };

    if (!this.data.assignments) this.data.assignments = [];
    this.data.assignments.unshift(newAssignment);
    this.saveToDisk();

    // Persist to Postgres
    postgresService.saveAssignment(newAssignment).catch(console.error);
    return newAssignment;
  }

  public updateAssignmentDeadline(id: string, newDueDate: string): Assignment | undefined {
    const asgn = (this.data.assignments || []).find(a => a.id === id);
    if (!asgn) return undefined;

    asgn.dueDate = newDueDate;
    asgn.version = (asgn.version || 1) + 1;
    this.saveToDisk();

    postgresService.saveAssignment(asgn).catch(console.error);
    return asgn;
  }

  // --- Teacher Operations: Exams & Practice Tests ---
  public createExam(data: Partial<Exam>): Exam {
    const id = data.id || (data.isPractice ? `prac-${Date.now()}` : `exam-${Date.now()}`);
    const newExam: Exam = {
      id,
      title: data.title || 'Distributed Systems Practice Test',
      subject: data.subject || 'Computer Science & Engineering',
      durationMinutes: data.durationMinutes || 45,
      totalMarks: data.totalMarks || 50,
      instructions: data.instructions && data.instructions.length > 0 ? data.instructions : [
        data.isPractice ? 'Practice test: Self-paced assessment without fullscreen lockdown.' : 'Proctored examination: Fullscreen lockdown active.'
      ],
      questions: data.questions || [],
      isLocked: data.isPractice ? false : (data.isLocked ?? true),
      isPractice: !!data.isPractice,
      passingMarks: data.passingMarks || 25,
      createdBy: data.createdBy || 'faculty-nishant',
      version: 1,
      checksum: sha256(data.title || id)
    };

    if (!this.data.exams) this.data.exams = [];
    this.data.exams.unshift(newExam);
    this.saveToDisk();
    return newExam;
  }

  // --- Teacher Operations: Grading ---
  public gradeAssignmentSubmission(
    subId: string,
    marks: number,
    feedback: string,
    grader: string
  ): AssignmentSubmission | undefined {
    if (!this.data.assignmentSubmissions) return undefined;
    const sub = this.data.assignmentSubmissions[subId];
    if (!sub) return undefined;

    sub.marksAwarded = marks;
    sub.gradeFeedback = feedback;
    sub.gradedAt = Date.now();
    sub.gradedBy = grader;
    this.saveToDisk();

    // Update in Postgres
    postgresService.saveSubmission(sub).catch(console.error);
    return sub;
  }

  public gradeExamSubmission(
    subId: string,
    score: number,
    feedback: string,
    grader: string
  ): ExamSubmission | undefined {
    const sub = this.data.submissions[subId];
    if (!sub) return undefined;

    sub.score = score;
    sub.gradeFeedback = feedback;
    sub.gradedAt = Date.now();
    sub.gradedBy = grader;
    this.saveToDisk();
    return sub;
  }

  public reviewExamProctorEvent(
    subId: string,
    status: 'WAIVED_FALSE_POSITIVE' | 'CONFIRMED_VIOLATION',
    note: string,
    reviewer: string
  ): ExamSubmission | undefined {
    const sub = this.data.submissions[subId];
    if (!sub) return undefined;

    sub.proctorReviewStatus = status;
    sub.proctorReviewNote = note;
    sub.proctorReviewedBy = reviewer;
    sub.proctorReviewedAt = Date.now();
    this.saveToDisk();
    return sub;
  }

  public getAllAssignmentSubmissions(): AssignmentSubmission[] {
    return Object.values(this.data.assignmentSubmissions || {});
  }

  // --- Central Admin Account, Authentication, Unique IDs, Google Verification & Password Recovery ---
  private sanitizeUser(stored: StoredUserAccount): User {
    const { passwordHash: _ph, salt: _s, ...safeUser } = stored;
    return safeUser;
  }

  private generateUniqueId(role: UserRole): string {
    const existing = new Set(Object.values(this.data.users || {}).map(u => (u.uniqueId || '').toUpperCase()));
    const prefix = role === 'admin' ? 'EDU-ADM-' : role === 'instructor' ? 'EDU-FAC-' : 'EDU-STU-2026-';
    let counter = role === 'admin' ? 1 : role === 'instructor' ? 1001 : 1;
    while (true) {
      const padded = role === 'student' ? String(counter).padStart(3, '0') : String(counter).padStart(4, '0');
      const candidate = `${prefix}${padded}`;
      if (!existing.has(candidate.toUpperCase())) return candidate;
      counter++;
    }
  }

  private appendAuditBlock(action: string, entityId: string, authorId: string, payload: any): void {
    const lastBlock = this.data.auditChain[this.data.auditChain.length - 1];
    const newBlockIndex = this.data.auditChain.length;
    const prevHash = lastBlock
      ? lastBlock.hash
      : '0000000000000000000000000000000000000000000000000000000000000000';
    const timestamp = Date.now();
    const proof = computeAuditHash(prevHash, newBlockIndex, action, entityId, payload, timestamp);
    const block: AuditBlock = {
      blockIndex: newBlockIndex,
      timestamp,
      action,
      entityId,
      authorId,
      prevHash,
      payloadHash: proof.payloadHash,
      hash: proof.hash
    };
    this.data.auditChain.push(block);
    postgresService.appendAuditBlock(block).catch(console.error);
  }

  private recordMailNotification(log: EmailNotificationLog): void {
    if (!this.data.emailNotifications) this.data.emailNotifications = [];
    this.data.emailNotifications.unshift(log);
    if (this.data.emailNotifications.length > 200) {
      this.data.emailNotifications = this.data.emailNotifications.slice(0, 200);
    }
    this.saveToDisk();
  }

  public getEmailNotifications(filter?: { recipientUniqueId?: string; includeOtp?: boolean }): EmailNotificationLog[] {
    const logs = this.data.emailNotifications || [];
    const filtered = filter?.recipientUniqueId
      ? logs.filter(l => l.recipientUniqueId.toLowerCase() === filter.recipientUniqueId!.toLowerCase())
      : logs;
    if (filter?.includeOtp) return filtered;
    return filtered.map(({ otpCode: _otp, ...rest }) => rest);
  }

  private findRawUser(identifier: string): StoredUserAccount | undefined {
    const target = (identifier || '').trim().toLowerCase();
    if (!target) return undefined;
    return Object.values(this.data.users || {}).find(
      u =>
        u.id.toLowerCase() === target ||
        (u.uniqueId || '').toLowerCase() === target ||
        u.email.toLowerCase() === target
    );
  }

  public getUsers(): User[] {
    return Object.values(this.data.users || {}).map(u => this.sanitizeUser(u));
  }

  public getUserById(idOrUniqueId: string): User | undefined {
    const direct = this.data.users?.[idOrUniqueId];
    if (direct) return this.sanitizeUser(direct);
    const byUnique = Object.values(this.data.users || {}).find(
      u => (u.uniqueId || '').toLowerCase() === idOrUniqueId.trim().toLowerCase()
    );
    return byUnique ? this.sanitizeUser(byUnique) : undefined;
  }

  public getOfflineAuthDirectory(): StoredUserAccount[] {
    return Object.values(this.data.users || {});
  }

  public authenticateUser(
    emailOrUniqueId: string,
    password: string
  ): { success: boolean; user?: User; error?: string; offlineVerifiers?: StoredUserAccount[] } {
    const account = this.findRawUser(emailOrUniqueId);

    if (!account) {
      return { success: false, error: 'Invalid login credentials. Account not found for that Email or Unique ID.' };
    }

    if (account.active === false) {
      return { success: false, error: 'This account has been suspended by Central Administration.' };
    }

    const candidateHash = sha256(`${account.salt}:${password}`);
    if (candidateHash !== account.passwordHash) {
      return { success: false, error: 'Invalid password. Please verify and try again.' };
    }

    return {
      success: true,
      user: this.sanitizeUser(account),
      offlineVerifiers: account.role === 'admin' ? this.getOfflineAuthDirectory() : [account]
    };
  }

  public createUserAccount(input: {
    id?: string;
    uniqueId?: string;
    name: string;
    email: string;
    password: string;
    role: UserRole;
    batch?: string;
    department?: string;
    title?: string;
    emailVerified?: boolean;
    permissions?: Partial<UserPermissions>;
    accessibility?: Partial<UserAccessibility>;
    createdBy?: string;
  }): { success: boolean; user?: User; verifier?: StoredUserAccount; error?: string } {
    const normalizedEmail = (input.email || '').trim().toLowerCase();
    if (!input.name?.trim() || !normalizedEmail || !input.password) {
      return { success: false, error: 'Name, Gmail/email, and password are required.' };
    }

    const emailExists = Object.values(this.data.users || {}).some(
      u => u.email.toLowerCase() === normalizedEmail
    );
    if (emailExists) {
      return { success: false, error: `An account with email "${normalizedEmail}" already exists.` };
    }

    const customUniqueId = input.uniqueId?.trim().toUpperCase();
    if (customUniqueId) {
      const uidExists = Object.values(this.data.users || {}).some(
        u => (u.uniqueId || '').toUpperCase() === customUniqueId
      );
      if (uidExists) {
        return { success: false, error: `Unique ID "${customUniqueId}" is already assigned to another person.` };
      }
    }

    const rolePrefix = input.role === 'instructor' ? 'faculty' : input.role === 'admin' ? 'admin' : 'student';
    const id = input.id || `${rolePrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const uniqueId = customUniqueId || this.generateUniqueId(input.role);
    const salt = `salt-${id}`;
    const passwordHash = sha256(`${salt}:${input.password}`);

    const defaultPermissions: UserPermissions =
      input.role === 'instructor'
        ? {
            curriculum: true,
            assignments: true,
            docs: true,
            exams: true,
            grading: true,
            createAssessments: true,
            diagnostics: true
          }
        : input.role === 'admin'
        ? {
            curriculum: true,
            assignments: true,
            docs: true,
            exams: true,
            grading: true,
            createAssessments: true,
            diagnostics: true
          }
        : {
            curriculum: true,
            assignments: true,
            docs: true,
            exams: true,
            diagnostics: false
          };

    const stored: StoredUserAccount = {
      id,
      uniqueId,
      name: input.name.trim(),
      email: normalizedEmail,
      emailVerified: Boolean(input.emailVerified),
      emailVerificationMethod: input.emailVerified ? 'ADMIN_TRUSTED' : 'PENDING',
      emailVerifiedAt: input.emailVerified ? Date.now() : undefined,
      role: input.role,
      batch: input.role === 'student' ? input.batch || 'BTECH 2026-30' : undefined,
      department: input.role !== 'student' ? input.department || 'Dept of CSE' : undefined,
      title: input.role === 'instructor' ? input.title || 'Faculty Evaluator' : undefined,
      salt,
      passwordHash,
      active: true,
      permissions: { ...defaultPermissions, ...(input.permissions || {}) },
      accessibility: {
        highContrast: false,
        largeText: false,
        extraExamTimePercent: 0,
        screenReaderHints: false,
        ...(input.accessibility || {})
      },
      createdAt: Date.now(),
      createdBy: input.createdBy || 'admin-central'
    };

    if (!this.data.users) this.data.users = {};
    this.data.users[id] = stored;
    this.appendAuditBlock('ACCOUNT_CREATED', id, stored.createdBy || 'admin-central', {
      uniqueId,
      email: normalizedEmail,
      role: input.role
    });
    this.saveToDisk();

    postgresService.saveUser(stored).catch(console.error);

    return {
      success: true,
      user: this.sanitizeUser(stored),
      verifier: stored
    };
  }

  public updateUserAccount(
    idOrUniqueId: string,
    updates: {
      name?: string;
      email?: string;
      emailVerified?: boolean;
      emailVerificationMethod?: User['emailVerificationMethod'];
      role?: UserRole;
      batch?: string;
      department?: string;
      title?: string;
      active?: boolean;
      permissions?: Partial<UserPermissions>;
      accessibility?: Partial<UserAccessibility>;
      password?: string;
    }
  ): { user?: User; verifier?: StoredUserAccount; error?: string } | undefined {
    const existing = this.findRawUser(idOrUniqueId);
    if (!existing) return undefined;

    if (updates.email !== undefined) {
      const nextEmail = updates.email.trim().toLowerCase();
      if (!nextEmail) {
        return { error: 'Connected email cannot be empty.' };
      }
      const conflict = Object.values(this.data.users || {}).some(
        u => u.id !== existing.id && u.email.toLowerCase() === nextEmail
      );
      if (conflict) {
        return { error: `Email "${nextEmail}" is already connected to another person.` };
      }
      if (nextEmail !== existing.email.toLowerCase()) {
        existing.email = nextEmail;
        existing.emailVerified = Boolean(updates.emailVerified);
        existing.emailVerificationMethod = updates.emailVerified ? 'ADMIN_TRUSTED' : 'PENDING';
        existing.emailVerifiedAt = updates.emailVerified ? Date.now() : undefined;
        existing.googleSub = undefined;
        existing.lastEmailUpdatedAt = Date.now();
      }
    }

    if (updates.emailVerified !== undefined && updates.email === undefined) {
      existing.emailVerified = updates.emailVerified;
      existing.emailVerificationMethod =
        updates.emailVerificationMethod || (updates.emailVerified ? 'ADMIN_TRUSTED' : 'PENDING');
      existing.emailVerifiedAt = updates.emailVerified ? Date.now() : undefined;
    }

    if (updates.name !== undefined) existing.name = updates.name.trim() || existing.name;
    if (updates.role !== undefined) existing.role = updates.role;
    if (updates.batch !== undefined) existing.batch = updates.batch;
    if (updates.department !== undefined) existing.department = updates.department;
    if (updates.title !== undefined) existing.title = updates.title;
    if (updates.active !== undefined) existing.active = updates.active;
    if (updates.permissions) {
      existing.permissions = {
        curriculum: true,
        assignments: true,
        docs: true,
        exams: true,
        diagnostics: existing.role !== 'student',
        ...(existing.permissions || {}),
        ...updates.permissions
      };
    }
    if (updates.accessibility) {
      existing.accessibility = {
        highContrast: false,
        largeText: false,
        extraExamTimePercent: 0,
        screenReaderHints: false,
        ...(existing.accessibility || {}),
        ...updates.accessibility
      };
    }
    if (updates.password && updates.password.trim().length > 0) {
      existing.passwordHash = sha256(`${existing.salt}:${updates.password}`);
    }

    this.saveToDisk();
    postgresService.saveUser(existing).catch(console.error);

    return {
      user: this.sanitizeUser(existing),
      verifier: existing
    };
  }

  private generateAndStoreOtp(user: StoredUserAccount, purpose: 'GMAIL_VERIFY' | 'PASSWORD_RESET'): string {
    if (!this.data.otpTokens) this.data.otpTokens = {};
    const code = String(Math.floor(100000 + Math.random() * 900000));
    this.data.otpTokens[`${user.id}:${purpose}`] = {
      purpose,
      otpHash: sha256(`${user.salt}:${code}`),
      targetEmail: user.email,
      createdAt: Date.now(),
      expiresAt: Date.now() + 15 * 60 * 1000
    };
    this.saveToDisk();
    return code;
  }

  public async adminChangeConnectedGmail(params: {
    identifier: string;
    newEmail: string;
    actorId: string;
    skipNetworkMx?: boolean;
  }): Promise<{
    success: boolean;
    user?: User;
    verifier?: StoredUserAccount;
    googleCheck?: GoogleEmailCheckResult;
    notification?: EmailNotificationLog;
    error?: string;
  }> {
    const user = this.findRawUser(params.identifier);
    if (!user) {
      return { success: false, error: `No account found matching Unique ID or identifier "${params.identifier}".` };
    }

    const cleanEmail = (params.newEmail || '').trim().toLowerCase();
    const googleCheck = await mailService.verifyGoogleEmailDomain(cleanEmail, {
      skipNetworkMx: params.skipNetworkMx
    });

    if (!googleCheck.validFormat || !googleCheck.isGoogleDomain) {
      return {
        success: false,
        googleCheck,
        error: googleCheck.reason
      };
    }

    const duplicate = Object.values(this.data.users || {}).some(
      u => u.id !== user.id && u.email.toLowerCase() === cleanEmail
    );
    if (duplicate) {
      return {
        success: false,
        googleCheck,
        error: `Gmail "${cleanEmail}" is already linked to another Unique ID.`
      };
    }

    const previousEmail = user.email;
    user.email = cleanEmail;
    user.emailVerified = false;
    user.emailVerificationMethod = 'PENDING';
    user.emailVerifiedAt = undefined;
    user.googleSub = undefined;
    user.lastEmailUpdatedAt = Date.now();

    const otp = this.generateAndStoreOtp(user, 'GMAIL_VERIFY');

    this.appendAuditBlock('ADMIN_GMAIL_CHANGED', user.id, params.actorId, {
      uniqueId: user.uniqueId,
      previousEmail,
      newEmail: cleanEmail,
      provider: googleCheck.provider
    });

    const notification = await mailService.sendNotification({
      recipientUniqueId: user.uniqueId,
      recipientEmail: cleanEmail,
      recipientName: user.name,
      kind: 'GMAIL_CHANGED_NOTICE',
      subject: `EduSync: Verify your connected Gmail (${user.uniqueId})`,
      otpCode: otp,
      textBody: `Hello ${user.name},\n\nCentral Administration linked ${cleanEmail} to your EduSync Unique ID (${user.uniqueId}).\nYour Google Email Verification Code is: ${otp} (valid for 15 minutes).`
    });
    this.recordMailNotification(notification);
    this.saveToDisk();
    postgresService.saveUser(user).catch(console.error);

    return {
      success: true,
      user: this.sanitizeUser(user),
      verifier: user,
      googleCheck,
      notification
    };
  }

  /**
   * Self-service Gmail shift (when user HAS access to their current Gmail).
   * Dispatches a 6-digit authorization OTP to the user's CURRENT Gmail first.
   */
  public async requestSelfGmailShift(params: {
    userId: string;
    newEmail: string;
    skipNetworkMx?: boolean;
  }): Promise<{
    success: boolean;
    currentEmail?: string;
    targetEmail?: string;
    googleCheck?: GoogleEmailCheckResult;
    notification?: EmailNotificationLog;
    error?: string;
  }> {
    const user = this.findRawUser(params.userId);
    if (!user) return { success: false, error: 'Account not found.' };
    if (user.active === false) return { success: false, error: 'Account is suspended.' };

    const cleanNew = (params.newEmail || '').trim().toLowerCase();
    if (cleanNew === user.email.toLowerCase()) {
      return { success: false, error: 'New Gmail must be different from your current connected Gmail.' };
    }

    const googleCheck = await mailService.verifyGoogleEmailDomain(cleanNew, {
      skipNetworkMx: params.skipNetworkMx
    });
    if (!googleCheck.validFormat || !googleCheck.isGoogleDomain) {
      return { success: false, googleCheck, error: googleCheck.reason };
    }

    const conflict = Object.values(this.data.users || {}).some(
      u => u.id !== user.id && u.email.toLowerCase() === cleanNew
    );
    if (conflict) {
      return { success: false, googleCheck, error: `Gmail "${cleanNew}" is already linked to another Unique ID.` };
    }

    if (!this.data.otpTokens) this.data.otpTokens = {};
    const code = String(Math.floor(100000 + Math.random() * 900000));
    this.data.otpTokens[`${user.id}:SELF_GMAIL_SHIFT`] = {
      purpose: 'SELF_GMAIL_SHIFT',
      otpHash: sha256(`${user.salt}:${code}`),
      targetEmail: cleanNew,
      createdAt: Date.now(),
      expiresAt: Date.now() + 15 * 60 * 1000
    };
    this.saveToDisk();

    const notification = await mailService.sendNotification({
      recipientUniqueId: user.uniqueId,
      recipientEmail: user.email,
      recipientName: user.name,
      kind: 'GMAIL_VERIFICATION',
      subject: `Authorize Gmail Shift for EduSync ID ${user.uniqueId}`,
      otpCode: code,
      textBody: `Hello ${user.name},\n\nYou requested to shift your connected EduSync Gmail from ${user.email} to ${cleanNew}.\nEnter this 6-digit authorization code from your current Gmail: ${code}\n\nIf you do not have access to ${user.email}, contact Central Administration.`
    });
    this.recordMailNotification(notification);

    return {
      success: true,
      currentEmail: user.email,
      targetEmail: cleanNew,
      googleCheck,
      notification
    };
  }

  public async confirmSelfGmailShift(params: {
    userId: string;
    otp: string;
  }): Promise<{
    success: boolean;
    user?: User;
    offlineVerifiers?: StoredUserAccount[];
    notification?: EmailNotificationLog;
    error?: string;
  }> {
    const user = this.findRawUser(params.userId);
    if (!user) return { success: false, error: 'Account not found.' };

    const record = this.data.otpTokens?.[`${user.id}:SELF_GMAIL_SHIFT`];
    if (!record) {
      return { success: false, error: 'No pending Gmail shift request found. Request a shift code first.' };
    }
    if (Date.now() > record.expiresAt) {
      delete this.data.otpTokens[`${user.id}:SELF_GMAIL_SHIFT`];
      this.saveToDisk();
      return { success: false, error: 'Authorization code expired. Please request a fresh code.' };
    }
    if (sha256(`${user.salt}:${params.otp.trim()}`) !== record.otpHash) {
      return { success: false, error: 'Invalid authorization code.' };
    }

    const conflict = Object.values(this.data.users || {}).some(
      u => u.id !== user.id && u.email.toLowerCase() === record.targetEmail.toLowerCase()
    );
    if (conflict) {
      return { success: false, error: `Gmail "${record.targetEmail}" was claimed by another account.` };
    }

    const previousEmail = user.email;
    const nextEmail = record.targetEmail.toLowerCase();
    delete this.data.otpTokens[`${user.id}:SELF_GMAIL_SHIFT`];

    user.email = nextEmail;
    user.emailVerified = false;
    user.emailVerificationMethod = 'PENDING';
    user.emailVerifiedAt = undefined;
    user.googleSub = undefined;
    user.lastEmailUpdatedAt = Date.now();

    this.appendAuditBlock('SELF_GMAIL_SHIFTED', user.id, user.id, {
      uniqueId: user.uniqueId,
      previousEmail,
      newEmail: nextEmail
    });

    const alertOld = await mailService.sendNotification({
      recipientUniqueId: user.uniqueId,
      recipientEmail: previousEmail,
      recipientName: user.name,
      kind: 'GMAIL_CHANGED_NOTICE',
      subject: `EduSync Security Notice: Gmail Shifted for ${user.uniqueId}`,
      textBody: `Hello ${user.name},\n\nYour EduSync account (${user.uniqueId}) was shifted from ${previousEmail} to ${nextEmail}. If you did not authorize this, contact Central Administration immediately.`
    });
    this.recordMailNotification(alertOld);

    const newVerifyOtp = this.generateAndStoreOtp(user, 'GMAIL_VERIFY');
    const notifyNew = await mailService.sendNotification({
      recipientUniqueId: user.uniqueId,
      recipientEmail: nextEmail,
      recipientName: user.name,
      kind: 'GMAIL_VERIFICATION',
      subject: `EduSync: Verify your new connected Gmail (${user.uniqueId})`,
      otpCode: newVerifyOtp,
      textBody: `Hello ${user.name},\n\nYour EduSync ID (${user.uniqueId}) is now linked to ${nextEmail}. Verify it with code: ${newVerifyOtp}`
    });
    this.recordMailNotification(notifyNew);

    this.saveToDisk();
    postgresService.saveUser(user).catch(console.error);

    return {
      success: true,
      user: this.sanitizeUser(user),
      offlineVerifiers: user.role === 'admin' ? this.getOfflineAuthDirectory() : [user],
      notification: notifyNew
    };
  }

  /**
   * "Don't have email access -> Central Admin" recovery request queue
   */
  public submitGmailRecoveryRequest(params: {
    identifier: string;
    requestedNewEmail?: string;
    reason?: string;
  }): { success: boolean; request?: GmailRecoveryRequest; error?: string } {
    const user = this.findRawUser(params.identifier);
    if (!user) {
      return { success: false, error: `No account found for Unique ID or Email "${params.identifier}".` };
    }
    if (!this.data.gmailRecoveryRequests) this.data.gmailRecoveryRequests = [];

    const reqItem: GmailRecoveryRequest = {
      id: `grec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: user.id,
      uniqueId: user.uniqueId,
      userName: user.name,
      role: user.role,
      currentEmail: user.email,
      requestedNewEmail: params.requestedNewEmail?.trim().toLowerCase() || undefined,
      reason: (params.reason || 'Lost access to current Gmail account; requesting Central Admin re-binding.').trim(),
      status: 'PENDING',
      createdAt: Date.now()
    };

    this.data.gmailRecoveryRequests.unshift(reqItem);
    this.appendAuditBlock('GMAIL_RECOVERY_REQUESTED', user.id, user.id, {
      uniqueId: user.uniqueId,
      requestId: reqItem.id,
      requestedNewEmail: reqItem.requestedNewEmail
    });
    this.saveToDisk();

    return { success: true, request: reqItem };
  }

  public getGmailRecoveryRequests(): GmailRecoveryRequest[] {
    return this.data.gmailRecoveryRequests || [];
  }

  public async resolveGmailRecoveryRequest(params: {
    requestId: string;
    action: 'RESOLVE' | 'DISMISS';
    newEmail?: string;
    actorId: string;
    skipNetworkMx?: boolean;
  }): Promise<{
    success: boolean;
    request?: GmailRecoveryRequest;
    user?: User;
    notification?: EmailNotificationLog;
    error?: string;
  }> {
    const list = this.data.gmailRecoveryRequests || [];
    const reqItem = list.find(r => r.id === params.requestId);
    if (!reqItem) return { success: false, error: 'Recovery request not found.' };

    if (params.action === 'DISMISS') {
      reqItem.status = 'DISMISSED';
      reqItem.resolvedAt = Date.now();
      reqItem.resolvedBy = params.actorId;
      this.saveToDisk();
      return { success: true, request: reqItem };
    }

    const targetEmail = (params.newEmail || reqItem.requestedNewEmail || '').trim().toLowerCase();
    if (!targetEmail) {
      return { success: false, error: 'Provide the new Gmail address to re-bind this Unique ID.' };
    }

    const bindRes = await this.adminChangeConnectedGmail({
      identifier: reqItem.uniqueId,
      newEmail: targetEmail,
      actorId: params.actorId,
      skipNetworkMx: params.skipNetworkMx
    });
    if (!bindRes.success) {
      return { success: false, error: bindRes.error };
    }

    reqItem.status = 'RESOLVED';
    reqItem.requestedNewEmail = targetEmail;
    reqItem.resolvedAt = Date.now();
    reqItem.resolvedBy = params.actorId;
    this.saveToDisk();

    return {
      success: true,
      request: reqItem,
      user: bindRes.user,
      notification: bindRes.notification
    };
  }

  public async requestGmailVerification(
    identifier: string,
    options?: { skipNetworkMx?: boolean }
  ): Promise<{
    success: boolean;
    googleCheck?: GoogleEmailCheckResult;
    notification?: EmailNotificationLog;
    error?: string;
  }> {
    const user = this.findRawUser(identifier);
    if (!user) return { success: false, error: 'Account not found.' };

    const googleCheck = await mailService.verifyGoogleEmailDomain(user.email, options);
    if (!googleCheck.validFormat || !googleCheck.isGoogleDomain) {
      return { success: false, googleCheck, error: googleCheck.reason };
    }

    const otp = this.generateAndStoreOtp(user, 'GMAIL_VERIFY');
    const notification = await mailService.sendNotification({
      recipientUniqueId: user.uniqueId,
      recipientEmail: user.email,
      recipientName: user.name,
      kind: 'GMAIL_VERIFICATION',
      subject: `EduSync: Google Email Verification Code (${user.uniqueId})`,
      otpCode: otp,
      textBody: `Hello ${user.name},\n\nUse verification code ${otp} to verify ${user.email} for Unique ID ${user.uniqueId}. This code expires in 15 minutes.`
    });
    this.recordMailNotification(notification);

    return { success: true, googleCheck, notification };
  }

  public verifyGmailWithOtp(
    identifier: string,
    otp: string
  ): { success: boolean; user?: User; verifier?: StoredUserAccount; error?: string } {
    const user = this.findRawUser(identifier);
    if (!user) return { success: false, error: 'Account not found.' };

    const record = this.data.otpTokens?.[`${user.id}:GMAIL_VERIFY`];
    if (!record) {
      return { success: false, error: 'No active Gmail verification code found. Request a new code first.' };
    }
    if (Date.now() > record.expiresAt) {
      delete this.data.otpTokens[`${user.id}:GMAIL_VERIFY`];
      this.saveToDisk();
      return { success: false, error: 'Verification code expired. Please request a fresh code.' };
    }
    if (record.targetEmail.toLowerCase() !== user.email.toLowerCase()) {
      return { success: false, error: 'Connected email changed after OTP was issued. Request a new code.' };
    }
    if (sha256(`${user.salt}:${otp.trim()}`) !== record.otpHash) {
      return { success: false, error: 'Invalid verification code.' };
    }

    delete this.data.otpTokens[`${user.id}:GMAIL_VERIFY`];
    user.emailVerified = true;
    user.emailVerificationMethod = 'GMAIL_OTP';
    user.emailVerifiedAt = Date.now();

    this.appendAuditBlock('GMAIL_VERIFIED', user.id, user.id, {
      uniqueId: user.uniqueId,
      email: user.email,
      method: 'GMAIL_OTP'
    });
    this.saveToDisk();
    postgresService.saveUser(user).catch(console.error);

    return { success: true, user: this.sanitizeUser(user), verifier: user };
  }

  public async verifyGmailWithGoogleOAuth(
    identifier: string,
    idToken: string
  ): Promise<{ success: boolean; user?: User; verifier?: StoredUserAccount; error?: string }> {
    const user = this.findRawUser(identifier);
    if (!user) return { success: false, error: 'Account not found.' };

    const check = await mailService.verifyGoogleIdToken(idToken, user.email);
    if (!check.valid) {
      return { success: false, error: check.error || 'Google OAuth verification failed.' };
    }

    user.emailVerified = true;
    user.emailVerificationMethod = 'GOOGLE_OAUTH';
    user.emailVerifiedAt = Date.now();
    user.googleSub = check.sub;

    this.appendAuditBlock('GOOGLE_OAUTH_VERIFIED', user.id, user.id, {
      uniqueId: user.uniqueId,
      email: user.email,
      googleSub: check.sub
    });
    this.saveToDisk();
    postgresService.saveUser(user).catch(console.error);

    return { success: true, user: this.sanitizeUser(user), verifier: user };
  }

  public async requestPasswordReset(identifier: string): Promise<{
    success: boolean;
    uniqueId?: string;
    recipientEmail?: string;
    maskedEmail?: string;
    notification?: EmailNotificationLog;
    error?: string;
  }> {
    const user = this.findRawUser(identifier);
    if (!user) {
      return { success: false, error: `No account found for Unique ID or Email "${identifier}".` };
    }
    if (user.active === false) {
      return { success: false, error: 'This account is suspended. Contact Central Administration.' };
    }

    const otp = this.generateAndStoreOtp(user, 'PASSWORD_RESET');
    const [localPart, domain] = user.email.split('@');
    const maskedEmail =
      localPart.length > 2
        ? `${localPart.slice(0, 2)}***@${domain}`
        : `${localPart[0] || '*'}***@${domain}`;

    const notification = await mailService.sendNotification({
      recipientUniqueId: user.uniqueId,
      recipientEmail: user.email,
      recipientName: user.name,
      kind: 'PASSWORD_RESET_OTP',
      subject: `EduSync Password Reset Code for ${user.uniqueId}`,
      otpCode: otp,
      textBody: `Hello ${user.name},\n\nA Forgot Password request was submitted for your EduSync account (${user.uniqueId}).\nYour 6-digit password reset code is: ${otp}\n\nThis code expires in 15 minutes. If you did not request this, contact Central Administration.`
    });
    this.recordMailNotification(notification);

    return {
      success: true,
      uniqueId: user.uniqueId,
      recipientEmail: user.email,
      maskedEmail,
      notification
    };
  }

  public async confirmPasswordReset(params: {
    identifier: string;
    otp: string;
    newPassword: string;
  }): Promise<{
    success: boolean;
    user?: User;
    offlineVerifiers?: StoredUserAccount[];
    notification?: EmailNotificationLog;
    error?: string;
  }> {
    const user = this.findRawUser(params.identifier);
    if (!user) return { success: false, error: 'Account not found.' };
    if (user.active === false) {
      return { success: false, error: 'Account is suspended by Central Administration.' };
    }
    if (!params.newPassword || params.newPassword.trim().length < 6) {
      return { success: false, error: 'New password must be at least 6 characters long.' };
    }

    const record = this.data.otpTokens?.[`${user.id}:PASSWORD_RESET`];
    if (!record) {
      return { success: false, error: 'No active password reset request found. Request a reset code first.' };
    }
    if (Date.now() > record.expiresAt) {
      delete this.data.otpTokens[`${user.id}:PASSWORD_RESET`];
      this.saveToDisk();
      return { success: false, error: 'Reset code expired. Please request a new reset code.' };
    }
    if (sha256(`${user.salt}:${params.otp.trim()}`) !== record.otpHash) {
      return { success: false, error: 'Invalid password reset code.' };
    }

    delete this.data.otpTokens[`${user.id}:PASSWORD_RESET`];
    user.passwordHash = sha256(`${user.salt}:${params.newPassword}`);

    this.appendAuditBlock('PASSWORD_RESET_COMPLETED', user.id, user.id, {
      uniqueId: user.uniqueId,
      email: user.email,
      method: 'FORGOT_PASSWORD_OTP'
    });

    const changedAtStr = new Date().toISOString();
    const notification = await mailService.sendNotification({
      recipientUniqueId: user.uniqueId,
      recipientEmail: user.email,
      recipientName: user.name,
      kind: 'PASSWORD_CHANGED_NOTICE',
      subject: `Security Alert: Password Changed for EduSync ID ${user.uniqueId}`,
      textBody: `Hello ${user.name},\n\nYour password for EduSync Unique ID ${user.uniqueId} (${user.role === 'instructor' ? 'Teacher' : user.role}) was successfully changed at ${changedAtStr}.\n\nIf you did not perform this change, notify Central Administration immediately.`
    });
    this.recordMailNotification(notification);
    this.saveToDisk();
    postgresService.saveUser(user).catch(console.error);

    return {
      success: true,
      user: this.sanitizeUser(user),
      offlineVerifiers: this.getOfflineAuthDirectory(),
      notification
    };
  }

  public async changeOwnPassword(params: {
    userId: string;
    currentPassword: string;
    newPassword: string;
  }): Promise<{
    success: boolean;
    user?: User;
    offlineVerifiers?: StoredUserAccount[];
    notification?: EmailNotificationLog;
    error?: string;
  }> {
    const user = this.findRawUser(params.userId);
    if (!user) return { success: false, error: 'Account not found.' };
    if (sha256(`${user.salt}:${params.currentPassword}`) !== user.passwordHash) {
      return { success: false, error: 'Current password is incorrect.' };
    }
    if (!params.newPassword || params.newPassword.trim().length < 6) {
      return { success: false, error: 'New password must be at least 6 characters long.' };
    }

    user.passwordHash = sha256(`${user.salt}:${params.newPassword}`);
    this.appendAuditBlock('PASSWORD_CHANGED', user.id, user.id, {
      uniqueId: user.uniqueId,
      email: user.email
    });

    const notification = await mailService.sendNotification({
      recipientUniqueId: user.uniqueId,
      recipientEmail: user.email,
      recipientName: user.name,
      kind: 'PASSWORD_CHANGED_NOTICE',
      subject: `Security Alert: Password Updated for EduSync ID ${user.uniqueId}`,
      textBody: `Hello ${user.name},\n\nYour EduSync password for Unique ID ${user.uniqueId} was changed on ${new Date().toISOString()}.`
    });
    this.recordMailNotification(notification);
    this.saveToDisk();
    postgresService.saveUser(user).catch(console.error);

    return {
      success: true,
      user: this.sanitizeUser(user),
      offlineVerifiers: this.getOfflineAuthDirectory(),
      notification
    };
  }

  // --- Teacher Operations: Ranking & Gradebook ---
  public getStudentRankings(): StudentGradeRecord[] {
    const baseCohort = [
      { id: 'student-arman', name: 'Arman Sharma', email: 'arman@msot.org', batch: 'BTECH 2026-30' },
      { id: 'student-priya', name: 'Priya Patel', email: 'priya@msot.org', batch: 'BTECH 2026-30' },
      { id: 'student-rohan', name: 'Rohan Mehta', email: 'rohan@msot.org', batch: 'BTECH 2026-30' },
      { id: 'student-ananya', name: 'Ananya Gupta', email: 'ananya@msot.org', batch: 'BTECH 2026-30' },
      { id: 'student-siddharth', name: 'Siddharth Verma', email: 'siddharth@msot.org', batch: 'BTECH 2026-30' }
    ];

    const dynamicStudents = Object.values(this.data.users || {})
      .filter(u => u.role === 'student' && u.active !== false && !baseCohort.some(b => b.id === u.id))
      .map(u => ({
        id: u.id,
        name: u.name,
        email: u.email,
        batch: u.batch || 'BTECH 2026-30'
      }));

    const fullCohort = [...baseCohort, ...dynamicStudents];

    const defaultBenchmarkScores: Record<string, { asgn: Record<string, number>; exam: Record<string, number> }> = {
      'student-priya': {
        asgn: { 'asgn-101': 96, 'asgn-102': 94, 'asgn-103': 98 },
        exam: { 'exam-final-2026': 29, 'prac-101': 19 }
      },
      'student-rohan': {
        asgn: { 'asgn-101': 88, 'asgn-102': 86, 'asgn-103': 90 },
        exam: { 'exam-final-2026': 25, 'prac-101': 15 }
      },
      'student-ananya': {
        asgn: { 'asgn-101': 92, 'asgn-102': 90, 'asgn-103': 94 },
        exam: { 'exam-final-2026': 27, 'prac-101': 18 }
      },
      'student-siddharth': {
        asgn: { 'asgn-101': 78, 'asgn-102': 82, 'asgn-103': 80 },
        exam: { 'exam-final-2026': 22, 'prac-101': 14 }
      }
    };

    const subs = this.getAllAssignmentSubmissions();
    const examSubs = this.getSubmissions();

    const records: StudentGradeRecord[] = fullCohort.map(student => {
      const assignmentScores: Record<string, number> = {};
      const examScores: Record<string, number> = {};

      if (student.id === 'student-arman') {
        assignmentScores['asgn-101'] = 94;
        assignmentScores['asgn-102'] = 92;
        assignmentScores['asgn-103'] = 91;
        examScores['exam-final-2026'] = 28;
        examScores['prac-101'] = 18;

        const armanSubs = subs.filter(
          s => s.studentId === student.id || s.studentId.startsWith('student-arman')
        );
        for (const s of armanSubs) {
          if (s.marksAwarded !== undefined) {
            assignmentScores[s.assignmentId] = s.marksAwarded;
          }
        }

        const armanExams = examSubs.filter(
          e => e.studentId === student.id || e.studentId.startsWith('student-arman')
        );
        for (const e of armanExams) {
          if (e.score !== undefined) {
            examScores[e.examId] = e.score;
          }
        }
      } else {
        const benchmark = defaultBenchmarkScores[student.id];
        if (benchmark) {
          Object.assign(assignmentScores, benchmark.asgn);
          Object.assign(examScores, benchmark.exam);
        }
      }

      // Overlay any live assignment or exam submissions graded in storage
      for (const s of subs.filter(x => x.studentId === student.id)) {
        if (s.marksAwarded !== undefined) {
          assignmentScores[s.assignmentId] = s.marksAwarded;
        }
      }
      for (const e of examSubs.filter(x => x.studentId === student.id)) {
        if (e.score !== undefined) {
          examScores[e.examId] = e.score;
        }
      }

      const totalEarned =
        Object.values(assignmentScores).reduce((a, b) => a + b, 0) +
        Object.values(examScores).reduce((a, b) => a + b, 0);

      // Compute exact total possible across assignments & tracked exams
      let totalPossible = 0;
      for (const asgnId of Object.keys(assignmentScores)) {
        const asgnObj = this.getAssignmentById(asgnId);
        totalPossible += asgnObj?.totalMarks || 100;
      }
      for (const examId of Object.keys(examScores)) {
        const examObj = this.getExamById(examId);
        totalPossible += examObj?.totalMarks || (examId === 'prac-101' ? 20 : 30);
      }

      const percentage = Math.min(100, Math.round((totalEarned / Math.max(totalPossible, 1)) * 100));

      let status: 'Distinction' | 'First Class' | 'Passing' | 'Needs Attention' = 'Passing';
      if (percentage >= 90) status = 'Distinction';
      else if (percentage >= 75) status = 'First Class';
      else if (percentage >= 50) status = 'Passing';
      else status = 'Needs Attention';

      return {
        studentId: student.id,
        studentName: student.name,
        email: student.email,
        batch: student.batch,
        assignmentScores,
        examScores,
        totalEarned,
        totalPossible,
        percentage,
        rank: 1,
        status
      };
    });

    records.sort((a, b) => {
      if (b.percentage !== a.percentage) return b.percentage - a.percentage;
      return b.totalEarned - a.totalEarned;
    });

    records.forEach((rec, idx) => {
      rec.rank = idx + 1;
    });

    return records;
  }

  // --- Content-Addressed Storage (CAS) ---
  public async saveCASFile(file: CASFile): Promise<CASFile> {
    if (!this.data.casFiles) this.data.casFiles = {};
    this.data.casFiles[file.hash] = file;
    this.saveToDisk();

    // Mirror to Redis cache & PostgreSQL
    await redisService.cacheSet(`cas:${file.hash}`, JSON.stringify(file));
    await postgresService.saveCASFile(file);

    return file;
  }

  public async getCASFile(hash: string): Promise<CASFile | undefined> {
    // 1. Memory / disk
    if (this.data.casFiles && this.data.casFiles[hash]) {
      return this.data.casFiles[hash];
    }
    // 2. Redis cache
    const cached = await redisService.cacheGet(`cas:${hash}`);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch (e) {}
    }
    // 3. PostgreSQL
    const pgFile = await postgresService.getCASFile(hash);
    if (pgFile) {
      this.data.casFiles[hash] = pgFile;
      return pgFile;
    }
    return undefined;
  }

  // --- Audit Ledger & Metrics ---
  public getAuditChain(): AuditBlock[] {
    return this.data.auditChain;
  }

  public getMetrics() {
    return {
      ...this.data.metrics,
      postgresConnected: postgresService.isConnected(),
      redisConnected: redisService.isConnected()
    };
  }

  public updatePeerCount(count: number): void {
    this.data.metrics.activeConnectedPeers = count;
  }

  /**
   * Idempotent Exam submission processing with duplicate-submission prevention & audit chaining
   */
  public processExamSubmission(sub: ExamSubmission): {
    success: boolean;
    receiptId: string;
    isDuplicate: boolean;
    chainHash: string;
    blockIndex: number;
  } {
    // 1. Idempotency check: Have we processed this key before?
    const existing = this.data.idempotencyKeys[sub.idempotencyKey];
    if (existing) {
      this.data.metrics.duplicateSubmissionsPrevented += 1;
      this.saveToDisk();
      const existingSub = this.data.submissions[existing.submissionId];
      return {
        success: true,
        receiptId: existing.receiptId,
        isDuplicate: true,
        chainHash: existingSub?.integrityProof?.chainHash || 'ALREADY_CHAINED',
        blockIndex: this.data.auditChain.length - 1
      };
    }

    const examObj = this.getExamById(sub.examId);

    // 2. For Proctored Exams, prevent duplicate attempts by the same student (Practice Tests allow retakes)
    if (!examObj?.isPractice) {
      const priorSubmission = Object.values(this.data.submissions).find(
        s => s.examId === sub.examId && s.studentId === sub.studentId
      );
      if (priorSubmission) {
        this.data.metrics.duplicateSubmissionsPrevented += 1;
        return {
          success: false,
          receiptId: priorSubmission.serverReceiptId || 'PREVIOUS_SUBMISSION_EXISTS',
          isDuplicate: true,
          chainHash: priorSubmission.integrityProof.chainHash,
          blockIndex: -1
        };
      }
    }

    // 3. Append to cryptographic audit chain
    const lastBlock = this.data.auditChain[this.data.auditChain.length - 1];
    const newBlockIndex = this.data.auditChain.length;
    const prevHash = lastBlock ? lastBlock.hash : '0000000000000000000000000000000000000000000000000000000000000000';
    const blockTimestamp = Date.now();
    const auditProof = computeAuditHash(
      prevHash,
      newBlockIndex,
      'EXAM_SUBMISSION',
      sub.id,
      {
        examId: sub.examId,
        studentId: sub.studentId,
        answers: sub.answers,
        submittedAt: sub.submittedAt,
        proctorCount: sub.proctorEvents.length
      },
      blockTimestamp
    );

    const auditBlock: AuditBlock = {
      blockIndex: newBlockIndex,
      timestamp: blockTimestamp,
      action: 'EXAM_SUBMISSION',
      entityId: sub.id,
      authorId: sub.studentId,
      prevHash,
      payloadHash: auditProof.payloadHash,
      hash: auditProof.hash
    };

    this.data.auditChain.push(auditBlock);

    // 4. Generate verifiable server receipt & auto-calculate MCQ score
    const receiptId = `RCPT-${sub.examId}-${Date.now()}-${sha256(sub.idempotencyKey).slice(0, 8).toUpperCase()}`;
    let autoScore = 0;
    if (examObj && sub.answers) {
      for (const q of examObj.questions) {
        if (q.type === 'multiple_choice' && q.correctOptionIndex !== undefined) {
          if (Number(sub.answers[q.id]) === q.correctOptionIndex) {
            autoScore += q.marks;
          }
        }
      }
    }

    const suspiciousEvents = (sub.proctorEvents || []).filter(
      e => e.type === 'TAB_BLUR' || e.type === 'WINDOW_HIDDEN'
    );

    const acceptedSubmission: ExamSubmission = {
      ...sub,
      status: 'ACCEPTED',
      serverReceiptId: receiptId,
      score: sub.score ?? autoScore,
      totalMarks: examObj?.totalMarks || sub.totalMarks || 30,
      proctorReviewStatus: sub.proctorReviewStatus || (suspiciousEvents.length > 0 ? 'PENDING' : undefined),
      integrityProof: {
        prevHash,
        payloadHash: auditProof.payloadHash,
        chainHash: auditProof.hash
      }
    };

    this.data.submissions[sub.id] = acceptedSubmission;
    this.data.idempotencyKeys[sub.idempotencyKey] = {
      submissionId: sub.id,
      processedAt: Date.now(),
      receiptId
    };
    this.data.metrics.totalSyncedOperations += 1;
    this.data.metrics.lastSyncTimestamp = Date.now();
    this.saveToDisk();

    // Async background persistence to PostgreSQL
    postgresService.appendAuditBlock(auditBlock).catch(console.error);

    return {
      success: true,
      receiptId,
      isDuplicate: false,
      chainHash: auditProof.hash,
      blockIndex: newBlockIndex
    };
  }

  /**
   * Idempotent Assignment submission processing with Content-Addressed Storage,
   * version tracking DAG, and duplicate prevention via Redis and PostgreSQL.
   */
  public async processAssignmentSubmission(sub: AssignmentSubmission): Promise<{
    success: boolean;
    receiptId: string;
    isDuplicate: boolean;
    chainHash: string;
    blockIndex: number;
    version: number;
  }> {
    if (!this.data.assignmentSubmissions) {
      this.data.assignmentSubmissions = {};
    }

    // 1. Atomic Redis check: has this idempotency key been processed?
    const isNewKey = await redisService.checkAndSetIdempotency(
      sub.idempotencyKey,
      JSON.stringify({ subId: sub.id, time: Date.now() })
    );

    const existingKey = this.data.idempotencyKeys[sub.idempotencyKey];
    if (!isNewKey || existingKey) {
      this.data.metrics.duplicateSubmissionsPrevented += 1;
      this.saveToDisk();
      const existingSub = this.data.assignmentSubmissions[sub.id] ||
        (existingKey ? this.data.assignmentSubmissions[existingKey.submissionId] : null);

      return {
        success: true,
        receiptId: existingKey ? existingKey.receiptId : (existingSub?.serverReceiptId || 'DUP-ACK'),
        isDuplicate: true,
        chainHash: existingSub?.integrityProof?.chainHash || 'ALREADY_CHAINED',
        blockIndex: existingSub?.integrityProof ? this.data.auditChain.length - 1 : 0,
        version: existingSub?.version || sub.version
      };
    }

    // 2. Persist any attached files into Content-Addressed Storage (CAS)
    if (sub.files && sub.files.length > 0) {
      for (const file of sub.files) {
        await this.saveCASFile(file);
      }
    }

    // 3. Resolve versioning & DAG history
    // Find prior versions by this student for this assignment
    const priorSubmissions = Object.values(this.data.assignmentSubmissions).filter(
      s => s.assignmentId === sub.assignmentId && s.studentId === sub.studentId
    );
    const calculatedVersion = Math.max(priorSubmissions.length + 1, sub.version || 1);

    // 4. Append to Cryptographic Audit Chain
    const lastBlock = this.data.auditChain[this.data.auditChain.length - 1];
    const newBlockIndex = this.data.auditChain.length;
    const prevHash = lastBlock ? lastBlock.hash : '0000000000000000000000000000000000000000000000000000000000000000';
    const blockTimestamp = Date.now();

    const auditProof = computeAuditHash(
      prevHash,
      newBlockIndex,
      'ASSIGNMENT_SUBMISSION',
      sub.id,
      {
        assignmentId: sub.assignmentId,
        studentId: sub.studentId,
        version: calculatedVersion,
        solutionHash: sha256(sub.solutionText + (sub.solutionCode || '')),
        fileCount: sub.files?.length || 0,
        submittedAt: sub.submittedAt
      },
      blockTimestamp
    );

    const auditBlock: AuditBlock = {
      blockIndex: newBlockIndex,
      timestamp: blockTimestamp,
      action: 'ASSIGNMENT_SUBMISSION',
      entityId: sub.id,
      authorId: sub.studentId,
      prevHash,
      payloadHash: auditProof.payloadHash,
      hash: auditProof.hash
    };

    this.data.auditChain.push(auditBlock);

    // 5. Generate verifiable server receipt
    const receiptId = `RCPT-ASGN-${sub.assignmentId}-${Date.now()}-${sha256(sub.idempotencyKey).slice(0, 8).toUpperCase()}`;

    const acceptedSub: AssignmentSubmission = {
      ...sub,
      version: calculatedVersion,
      status: 'ACCEPTED',
      serverReceiptId: receiptId,
      integrityProof: {
        prevHash,
        payloadHash: auditProof.payloadHash,
        chainHash: auditProof.hash
      }
    };

    this.data.assignmentSubmissions[sub.id] = acceptedSub;
    this.data.idempotencyKeys[sub.idempotencyKey] = {
      submissionId: sub.id,
      processedAt: Date.now(),
      receiptId
    };

    this.data.metrics.totalSyncedOperations += 1;
    this.data.metrics.lastSyncTimestamp = Date.now();
    this.saveToDisk();

    // 6. Asynchronous persistence to PostgreSQL
    postgresService.saveSubmission(acceptedSub).catch(console.error);
    postgresService.appendAuditBlock(auditBlock).catch(console.error);

    return {
      success: true,
      receiptId,
      isDuplicate: false,
      chainHash: auditProof.hash,
      blockIndex: newBlockIndex,
      version: calculatedVersion
    };
  }

  // --- CRDT Operations ---
  public getOrCreateDocument(docId: string): EduSyncCRDT {
    if (!this.crdtInstances[docId]) {
      const savedDoc = this.data.documents[docId];
      if (savedDoc) {
        this.crdtInstances[docId] = EduSyncCRDT.fromState(savedDoc, 'Server_Node');
      } else {
        const newCRDT = new EduSyncCRDT(docId, 'Untitled Document', 'Server_Node', '');
        this.crdtInstances[docId] = newCRDT;
        this.data.documents[docId] = newCRDT.getDocument();
        this.saveToDisk();
      }
    }
    return this.crdtInstances[docId];
  }

  public getCRDTDoc(docId: string): any {
    return this.getOrCreateDocument(docId).getDocument();
  }

  public applyCRDTOperations(docId: string, operations: CRDTOperation[]): {
    appliedCount: number;
    vectorClock: Record<string, number>;
    version: number;
  } {
    const crdt = this.getOrCreateDocument(docId);
    let count = 0;
    for (const op of operations) {
      crdt.applyRemoteOperation(op);
      count++;
    }
    this.data.documents[docId] = crdt.getDocument();
    this.data.metrics.totalSyncedOperations += count;
    this.data.metrics.lastSyncTimestamp = Date.now();
    this.saveToDisk();

    return {
      appliedCount: count,
      vectorClock: crdt.getDocument().vectorClock,
      version: crdt.getDocument().version
    };
  }

  public applyCRDTOperation(op: CRDTOperation): any {
    return this.applyCRDTOperations(op.documentId, [op]);
  }
}

export const db = new EduSyncDatabase();
