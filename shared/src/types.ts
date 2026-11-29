export type UserRole = 'admin' | 'student' | 'instructor' | 'evaluator';

export interface UserPermissions {
  curriculum: boolean;
  assignments: boolean;
  docs: boolean;
  exams: boolean;
  grading?: boolean;
  createAssessments?: boolean;
  diagnostics: boolean;
}

export interface UserAccessibility {
  highContrast: boolean;
  largeText: boolean;
  extraExamTimePercent: 0 | 25 | 50;
  screenReaderHints: boolean;
}

export interface User {
  id: string;
  uniqueId: string;
  name: string;
  email: string;
  emailVerified?: boolean;
  emailVerificationMethod?: 'GOOGLE_OAUTH' | 'GMAIL_OTP' | 'ADMIN_TRUSTED' | 'PENDING';
  emailVerifiedAt?: number;
  googleSub?: string;
  lastEmailUpdatedAt?: number;
  role: UserRole;
  avatar?: string;
  batch?: string;
  department?: string;
  title?: string;
  active?: boolean;
  permissions?: UserPermissions;
  accessibility?: UserAccessibility;
  createdAt?: number;
  createdBy?: string;
}

export interface StoredUserAccount extends User {
  salt: string;
  passwordHash: string;
}

export interface GoogleEmailCheckResult {
  validFormat: boolean;
  isGoogleDomain: boolean;
  mxValid: boolean;
  mxHost?: string;
  provider: 'GMAIL' | 'GOOGLE_WORKSPACE' | 'NON_GOOGLE' | 'OFFLINE_CHECK';
  reason: string;
}

export interface EmailNotificationLog {
  id: string;
  recipientUniqueId: string;
  recipientEmail: string;
  recipientName: string;
  kind: 'GMAIL_VERIFICATION' | 'PASSWORD_RESET_OTP' | 'PASSWORD_CHANGED_NOTICE' | 'GMAIL_CHANGED_NOTICE';
  subject: string;
  bodyPreview: string;
  otpCode?: string;
  deliveryMode: 'LIVE_GMAIL_SMTP' | 'SANDBOX_OUTBOX';
  sentAt: number;
  delivered: boolean;
  error?: string;
}

export interface MailGatewayStatus {
  configured: boolean;
  provider: 'GMAIL_SMTP' | 'CUSTOM_SMTP' | 'SANDBOX_FALLBACK';
  fromEmail?: string;
  googleClientIdConfigured: boolean;
}

export interface GmailRecoveryRequest {
  id: string;
  userId: string;
  uniqueId: string;
  userName: string;
  role: UserRole;
  currentEmail: string;
  requestedNewEmail?: string;
  reason: string;
  status: 'PENDING' | 'RESOLVED' | 'DISMISSED';
  createdAt: number;
  resolvedAt?: number;
  resolvedBy?: string;
}

export interface LessonResource {
  id: string;
  title: string;
  type: 'pdf' | 'video' | 'notes' | 'code';
  url: string;
  sizeBytes: number;
  sha256Checksum: string;
  content?: string;
  pages?: number;
}

export interface Lesson {
  id: string;
  moduleId: string;
  moduleTitle: string;
  title: string;
  description: string;
  contentMarkdown: string;
  estimatedMinutes: number;
  resources: LessonResource[];
  offlineAvailable: boolean;
  checksum: string;
  lastUpdated: string;
}

export interface ExamQuestion {
  id: string;
  prompt: string;
  type: 'multiple_choice' | 'code' | 'short_answer';
  options?: string[];
  correctOptionIndex?: number;
  marks: number;
}

export interface Exam {
  id: string;
  title: string;
  subject: string;
  durationMinutes: number;
  totalMarks: number;
  instructions: string[];
  questions: ExamQuestion[];
  isLocked: boolean;
  isPractice?: boolean;
  passingMarks?: number;
  createdBy?: string;
  version: number;
  checksum: string;
}

export interface ProctorEvent {
  timestamp: number;
  type: 'TAB_BLUR' | 'TAB_FOCUS' | 'WINDOW_HIDDEN' | 'WINDOW_VISIBLE' | 'OFFLINE_MODE_ACTIVE' | 'INTEGRITY_PULSE';
  details: string;
  eventHash: string;
}

export interface ExamSubmission {
  id: string;
  examId: string;
  studentId: string;
  studentName: string;
  idempotencyKey: string;
  startedAt: number;
  submittedAt: number;
  answers: Record<string, string | number>;
  proctorEvents: ProctorEvent[];
  clientSignature: string;
  serverReceiptId?: string;
  status: 'PENDING_OFFLINE' | 'SYNCING' | 'ACCEPTED' | 'DUPLICATE_REJECTED';
  score?: number;
  totalMarks?: number;
  gradedAt?: number;
  gradedBy?: string;
  gradeFeedback?: string;
  proctorReviewStatus?: 'PENDING' | 'WAIVED_FALSE_POSITIVE' | 'CONFIRMED_VIOLATION';
  proctorReviewNote?: string;
  proctorReviewedBy?: string;
  proctorReviewedAt?: number;
  integrityProof: {
    prevHash: string;
    payloadHash: string;
    chainHash: string;
  };
}

/**
 * Distributed File Storage (CAS) & Version Management Types
 */
export interface CASFile {
  hash: string;             // SHA-256 of raw contents
  name: string;             // Original filename
  mimeType: string;
  sizeBytes: number;
  uploadedAt: number;
  authorId: string;
  dataUri?: string;         // Base64/utf-8 data for offline portability
}

export interface FileVersionRecord {
  version: number;
  fileHash: string;
  fileName: string;
  sizeBytes: number;
  timestamp: number;
  author: string;
  commitMessage: string;
  parentHash: string | null; // DAG parent pointer
}

export interface Assignment {
  id: string;
  courseCode: string;
  courseTitle: string;
  title: string;
  description: string;
  dueDate: string;
  totalMarks: number;
  instructions: string[];
  starterCode?: string;
  starterFilename?: string;
  referenceFiles: CASFile[];
  version: number;
  checksum: string;
}

export interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  studentId: string;
  studentName: string;
  idempotencyKey: string;
  submittedAt: number;
  solutionText: string;
  solutionCode?: string;
  files: CASFile[];
  version: number;
  versionHistory: FileVersionRecord[];
  receiptHash: string;
  status: 'PENDING_OFFLINE' | 'SYNCING' | 'ACCEPTED' | 'DUPLICATE_REJECTED';
  serverReceiptId?: string;
  marksAwarded?: number;
  gradeFeedback?: string;
  gradedAt?: number;
  gradedBy?: string;
  integrityProof?: {
    prevHash: string;
    payloadHash: string;
    chainHash: string;
  };
}

export interface StudentGradeRecord {
  studentId: string;
  studentName: string;
  email: string;
  batch: string;
  assignmentScores: Record<string, number>;
  examScores: Record<string, number>;
  totalEarned: number;
  totalPossible: number;
  percentage: number;
  rank: number;
  status: 'Distinction' | 'First Class' | 'Passing' | 'Needs Attention';
}

/**
 * CRDT Data Types
 * Block-based / Node-based sequence CRDT (RGA/LSEQ hybrid with Lamport clocks & Vector clocks)
 */
export interface CRDTIdentifier {
  client: string;
  clock: number; // Lamport timestamp
}

export interface CRDTNode {
  id: string;           // Formatted as client@clock
  lamport: number;
  client: string;
  parent: string | null; // Causal predecessor id, null if root
  value: string;
  tombstone: boolean;    // Soft delete
  createdAt: number;
}

export interface CRDTOperation {
  type: 'INSERT' | 'DELETE' | 'BATCH';
  node: CRDTNode;
  vectorClock: Record<string, number>;
  documentId: string;
  authorName: string;
  timestamp: number;
}

export interface CRDTDocument {
  id: string;
  title: string;
  nodes: Record<string, CRDTNode>;
  rootOrder: string[]; // Deterministic linearized order
  vectorClock: Record<string, number>;
  lastModified: number;
  version: number;
}

export interface SyncQueueItem {
  id: string;
  idempotencyKey: string;
  action: 'EXAM_SUBMISSION' | 'ASSIGNMENT_SUBMISSION' | 'CRDT_OP' | 'LESSON_PROGRESS' | 'FILE_CAS_SYNC' | 'ADMIN_USER_SYNC';
  payload: any;
  createdAt: number;
  attempts: number;
  nextRetryAt: number;
  status: 'QUEUED' | 'IN_FLIGHT' | 'COMPLETED' | 'CONFLICT';
  errorMessage?: string;
}

export interface AuditBlock {
  blockIndex: number;
  timestamp: number;
  action: string;
  entityId: string;
  authorId: string;
  prevHash: string;
  payloadHash: string;
  hash: string;
}
