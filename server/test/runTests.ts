import fs from 'fs';
import os from 'os';
import path from 'path';
import { EduSyncDatabase } from '../src/storage';
import {
  EduSyncCRDT,
  VectorClockOps,
  sha256,
  computeAuditHash,
  createCASFile,
  verifyCASIntegrity,
  createFileVersion,
  AssignmentSubmission
} from '@edusync/shared';

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`  ✅ PASS: ${testName}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${testName} - ${detail || 'Condition not met'}`);
    failed++;
  }
}

async function runTestSuite() {
  console.log('\n======================================================');
  console.log('🧪 EDUSYNC VERIFIABLE PROOF SUITE');
  console.log('Rigorous algorithmic & distributed systems validation');
  console.log('======================================================\n');

  // TEST 1: The Hackathon "Advanced Twist" (Concurrent Offline Editing & Convergence)
  console.log('🔬 TEST 1: Advanced Twist - Two Offline Students Reconciling Without Loss');
  const docId = 'test-doc-collab';
  const initialText = 'Hello Distributed Class.';

  // Initial base state
  const genesis = new EduSyncCRDT(docId, 'Collab Research', 'Genesis', initialText);
  const baseState = genesis.getDocument();

  // Student A goes offline and branches
  const studentA = EduSyncCRDT.fromState(baseState, 'Student_A');
  // Student B goes offline and branches
  const studentB = EduSyncCRDT.fromState(baseState, 'Student_B');

  // Student A makes local offline edits at index 24 (end)
  const opsA = studentA.localInsertAtVisibleIndex(24, ' Student A adds CRDT proofs.', 'Student A');

  // Student B concurrently makes local offline edits at index 24 (end)
  const opsB = studentB.localInsertAtVisibleIndex(24, ' Student B adds Vector Clocks.', 'Student B');

  // Verify both states diverged while offline
  const textA_offline = studentA.getText();
  const textB_offline = studentB.getText();
  assert(textA_offline.includes('Student A adds CRDT proofs') && !textA_offline.includes('Student B'),
    'Student A has independent offline state without Student B data');
  assert(textB_offline.includes('Student B adds Vector Clocks') && !textB_offline.includes('Student A'),
    'Student B has independent offline state without Student A data');

  // Reconnection Phase: Student A receives opsB, Student B receives opsA
  for (const op of opsB) {
    studentA.applyRemoteOperation(op);
  }
  for (const op of opsA) {
    studentB.applyRemoteOperation(op);
  }

  const finalA = studentA.getText();
  const finalB = studentB.getText();

  assert(finalA === finalB, 'Strong Eventual Consistency (SEC): Replicas converged to exact identical state');
  assert(finalA.includes('Student A adds CRDT proofs') && finalA.includes('Student B adds Vector Clocks'),
    'Zero Silent Work Loss: Both offline students work is fully preserved');

  // Verify Mathematical Commutativity (Applying ops in reverse order on a fresh replica C)
  const studentC = EduSyncCRDT.fromState(baseState, 'Student_C');
  // Apply B first, then A
  for (const op of opsB) studentC.applyRemoteOperation(op);
  for (const op of opsA) studentC.applyRemoteOperation(op);
  assert(studentC.getText() === finalA, 'Commutativity: Order of operation arrival does not change output');

  // Verify Idempotence (Applying same ops multiple times)
  for (const op of opsA) studentA.applyRemoteOperation(op);
  assert(studentA.getText() === finalA, 'Idempotence: Replaying already-applied operations does not duplicate characters');

  // TEST 2: Duplicate-Submission & Idempotency Key Defense
  console.log('\n🔬 TEST 2: Network Flakiness & Idempotent Submission Deduplication');
  const tempDbPath = path.join(os.tmpdir(), `edusync-test-db-${Date.now()}.json`);
  const testDb = new EduSyncDatabase(tempDbPath);
  const testRunId = Date.now();
  const submissionPayload: any = {
    id: 'sub-test-' + testRunId,
    examId: 'exam-final-2026',
    studentId: 'student-rohit-' + testRunId,
    studentName: 'Rohit Sharma',
    idempotencyKey: 'idemp-key-unique-offline-token-' + testRunId,
    startedAt: testRunId - 60000,
    submittedAt: testRunId,
    answers: { q1: 1, q2: 2, q3: 1, q4: 'Outbox pattern stores locally first.' },
    proctorEvents: [
      { timestamp: testRunId - 30000, type: 'INTEGRITY_PULSE', details: 'Normal exam state', eventHash: 'hash1' }
    ],
    clientSignature: 'sig-offline-student-rohit',
    status: 'PENDING_OFFLINE',
    integrityProof: { prevHash: '', payloadHash: '', chainHash: '' }
  };

  const firstSubmission = testDb.processExamSubmission(submissionPayload);
  assert(firstSubmission.success && !firstSubmission.isDuplicate, 'First submission accepted into cryptographic ledger');

  // Simulating 4 network retries due to packet drop
  let duplicateCount = 0;
  for (let i = 0; i < 4; i++) {
    const retryRes = testDb.processExamSubmission(submissionPayload);
    if (retryRes.success && retryRes.isDuplicate && retryRes.receiptId === firstSubmission.receiptId) {
      duplicateCount++;
    }
  }
  assert(duplicateCount === 4, 'All 4 duplicate network retries detected and served identical receipt without double-submission');

  // TEST 3: Cryptographic Tamper-Evidence Audit Chain
  console.log('\n🔬 TEST 3: Cryptographic Audit Hash-Chain Integrity Verification');
  const chain = testDb.getAuditChain();
  assert(chain.length >= 2, 'Audit chain contains Genesis block + submission block');

  let chainValid = true;
  for (let i = 1; i < chain.length; i++) {
    const current = chain[i];
    const prev = chain[i - 1];
    if (current.prevHash !== prev.hash) {
      chainValid = false;
      break;
    }
    // Verify block hash formula
    const checkHeader = `${current.prevHash}|${current.blockIndex}|${current.action}|${current.entityId}|${current.payloadHash}|${current.timestamp}`;
    const expectedHash = sha256(checkHeader);
    if (current.hash !== expectedHash) {
      chainValid = false;
      break;
    }
  }
  assert(chainValid, 'Every block in the distributed audit ledger cryptographically validates its predecessor');

  // Tamper Simulation Test: Altering 1 character in history
  const tamperedBlock = { ...chain[1], entityId: 'HACKED_ENTITY_ID' };
  const tamperedHeader = `${tamperedBlock.prevHash}|${tamperedBlock.blockIndex}|${tamperedBlock.action}|${tamperedBlock.entityId}|${tamperedBlock.payloadHash}|${tamperedBlock.timestamp}`;
  const tamperedCalculatedHash = sha256(tamperedHeader);
  assert(tamperedCalculatedHash !== chain[1].hash, 'Tamper Detection: Changing any historical field invalidates SHA-256 seal immediately');

  // TEST 4: Content-Addressed Storage (CAS) & Version DAG
  console.log('\n🔬 TEST 4: Distributed Content-Addressed Storage (CAS) & Version DAG Management');
  const codeV1 = 'export function solve() { return 42; }';
  const casFileV1 = createCASFile('solution.ts', codeV1, 'application/typescript', 'student-arman');
  assert(verifyCASIntegrity(casFileV1, codeV1), 'CAS file SHA-256 integrity strictly matches raw content');

  await testDb.saveCASFile(casFileV1);
  const fetchedCAS = await testDb.getCASFile(casFileV1.hash);
  assert(fetchedCAS !== undefined && fetchedCAS.hash === casFileV1.hash, 'CAS file successfully persisted and retrieved by content hash');

  // De-duplication test: Re-saving identical content produces exact same hash
  const duplicateContentFile = createCASFile('solution_renamed.ts', codeV1, 'application/typescript', 'student-other');
  assert(duplicateContentFile.hash === casFileV1.hash, 'CAS De-duplication: Identical content produces identical address regardless of filename');

  // Version DAG creation: v1 -> v2
  const codeV2 = 'export function solve() { return 84; }';
  const casFileV2 = createCASFile('solution.ts', codeV2, 'application/typescript', 'student-arman');
  const version1Record = createFileVersion(casFileV1, null, 1, 'Arman', 'Initial offline draft');
  const version2Record = createFileVersion(casFileV2, casFileV1.hash, 2, 'Arman', 'Optimized CRDT algorithm');
  assert(version2Record.parentHash === casFileV1.hash, 'Version DAG: v2 links to parent hash of v1');
  assert(version2Record.version === 2, 'Version incrementation tracked correctly');

  // TEST 5: Offline Assignment Submission, Idempotency & Multi-Version History
  console.log('\n🔬 TEST 5: Offline Assignment Submission & Multi-Version Receipts');
  const asgnSubPayload: AssignmentSubmission = {
    id: 'asgn-sub-' + testRunId,
    assignmentId: 'asgn-101',
    studentId: 'student-arman-' + testRunId,
    studentName: 'Arman Sharma',
    idempotencyKey: 'idemp-asgn-key-' + testRunId,
    submittedAt: testRunId,
    solutionText: 'Implemented RGA sequence CRDT with causal tree tie-breaking.',
    solutionCode: codeV2,
    files: [casFileV2],
    version: 1,
    versionHistory: [version1Record, version2Record],
    receiptHash: sha256('submission_integrity_receipt'),
    status: 'PENDING_OFFLINE'
  };

  const asgnRes1 = await testDb.processAssignmentSubmission(asgnSubPayload);
  assert(asgnRes1.success && !asgnRes1.isDuplicate, 'Assignment submission processed into ledger with verifiable receipt');
  assert(asgnRes1.receiptId.startsWith('RCPT-ASGN-asgn-101'), 'Receipt format follows cryptographic standard');

  // Duplicate replay test (simulating reconnect network retry storm)
  const asgnResRetry = await testDb.processAssignmentSubmission(asgnSubPayload);
  assert(asgnResRetry.isDuplicate && asgnResRetry.receiptId === asgnRes1.receiptId, 'Duplicate assignment submission safely deduplicated without state mutation');

  // TEST 6: Teacher Assessment, Deadline Extension, Grading & Ranking Ledger
  console.log('\n🔬 TEST 6: Teacher Evaluation - Assignment Creation, Deadline Extension, Grading & Class Rankings');
  
  // 6.1 Teacher gives a new assignment
  const createdAsgn = testDb.createAssignment({
    courseCode: 'CS-402',
    courseTitle: 'Distributed Systems',
    title: 'Assignment 4: Paxos Consensus Engine',
    dueDate: new Date(Date.now() + 7 * 86400000).toISOString(),
    totalMarks: 100
  });
  assert(createdAsgn.id.startsWith('asgn-'), 'Teacher can create and publish new assignment');
  assert(createdAsgn.version === 1, 'Initial assignment version starts at 1');

  // 6.2 Teacher extends deadline
  const originalDue = createdAsgn.dueDate;
  const extendedDate = new Date(Date.now() + 14 * 86400000).toISOString();
  const updatedAsgn = testDb.updateAssignmentDeadline(createdAsgn.id, extendedDate);
  assert(updatedAsgn !== undefined && updatedAsgn.dueDate === extendedDate, 'Teacher can extend assignment submission deadline');
  assert(updatedAsgn!.version === 2, 'Deadline extension bumps assignment version for offline sync');

  // 6.3 Teacher creates a practice test
  const practiceTest = testDb.createExam({
    title: 'Self-Paced Practice: Paxos State Transitions',
    isPractice: true,
    totalMarks: 20,
    passingMarks: 10,
    durationMinutes: 15
  });
  assert(practiceTest.isPractice === true, 'Teacher can create self-paced practice tests without kiosk lockdown');

  // 6.4 Teacher grades student submission
  const gradedSub = testDb.gradeAssignmentSubmission(
    asgnSubPayload.id,
    96,
    'Excellent RGA CRDT implementation with complete commutativity.',
    'Prof. Nishant Singh'
  );
  assert(gradedSub !== undefined && gradedSub.marksAwarded === 96, 'Teacher can assign marks to submitted assignment');
  assert(gradedSub!.gradeFeedback!.includes('Excellent RGA'), 'Faculty feedback remarks recorded with submission');

  // 6.5 Student rankings computation
  const rankings = testDb.getStudentRankings();
  assert(rankings.length >= 5, 'Class ranking contains full cohort roster');
  assert(rankings[0].rank === 1 && rankings[0].percentage >= rankings[1].percentage, 'Rankings correctly sorted in descending academic performance order');
  assert(rankings.some(r => r.studentId === 'student-arman' && r.assignmentScores['asgn-101'] === 96), 'Arman Sharma ranking reflects teacher-awarded marks in real time');

  // TEST 7: Multi-Question Exam/Practice Studio, Auto-Grading & Proctor Review
  console.log('\n🔬 TEST 7: Multi-Question Practice Test Creation, Auto-Grading & Proctor Review');
  const multiQPractice = testDb.createExam({
    title: 'Multi-Question Distributed Systems Practice',
    subject: 'CS-402',
    isPractice: true,
    durationMinutes: 25,
    totalMarks: 25,
    passingMarks: 15,
    questions: [
      {
        id: 'q1',
        prompt: 'Which property ensures CRDT replay safety?',
        type: 'multiple_choice',
        options: ['Linearity', 'Idempotence', 'Pessimism', 'Volatility'],
        correctOptionIndex: 1,
        marks: 10
      },
      {
        id: 'q2',
        prompt: 'What is the complexity of Merkle tree subtree diff?',
        type: 'multiple_choice',
        options: ['O(1)', 'O(log N)', 'O(N^2)'],
        correctOptionIndex: 1,
        marks: 5
      },
      {
        id: 'q3',
        prompt: 'Implement a vector clock merge helper.',
        type: 'code',
        marks: 10
      }
    ]
  });
  assert(
    multiQPractice.questions.length === 3 && multiQPractice.totalMarks === 25,
    'Multi-question practice test preserves all question types and summed total marks'
  );
  assert(
    multiQPractice.questions[2].type === 'code',
    'Code prompt question type stored accurately on assessment'
  );

  const pracSubRes = testDb.processExamSubmission({
    id: `sub-prac-${testRunId}`,
    examId: multiQPractice.id,
    studentId: `student-practice-${testRunId}`,
    studentName: 'Arman Sharma',
    idempotencyKey: `idemp-prac-${testRunId}`,
    startedAt: testRunId - 30000,
    submittedAt: testRunId,
    answers: { q1: 1, q2: 0, q3: 'function merge(a, b) {}' },
    proctorEvents: [],
    clientSignature: 'sig-prac',
    status: 'PENDING_OFFLINE',
    integrityProof: { prevHash: '', payloadHash: '', chainHash: '' }
  });
  const storedPracSub = testDb.getSubmissionById(`sub-prac-${testRunId}`);
  assert(
    pracSubRes.success && storedPracSub?.score === 10 && storedPracSub?.totalMarks === 25,
    'Practice test server auto-grader awards exact MCQ marks (10/25)'
  );

  // Practice test retake with a new idempotencyKey should be allowed
  const pracRetakeRes = testDb.processExamSubmission({
    id: `sub-prac-retake-${testRunId}`,
    examId: multiQPractice.id,
    studentId: `student-practice-${testRunId}`,
    studentName: 'Arman Sharma',
    idempotencyKey: `idemp-prac-retake-${testRunId}`,
    startedAt: testRunId - 15000,
    submittedAt: testRunId + 1000,
    answers: { q1: 1, q2: 1, q3: 'function merge(a, b) { return a; }' },
    proctorEvents: [],
    clientSignature: 'sig-prac-2',
    status: 'PENDING_OFFLINE',
    integrityProof: { prevHash: '', payloadHash: '', chainHash: '' }
  });
  assert(
    pracRetakeRes.success && !pracRetakeRes.isDuplicate,
    'Practice tests allow student retakes with distinct idempotency keys'
  );

  const proctoredSubId = `sub-proc-${testRunId}`;
  testDb.processExamSubmission({
    id: proctoredSubId,
    examId: 'exam-final-2026',
    studentId: `student-proc-${testRunId}`,
    studentName: 'Priya Patel',
    idempotencyKey: `idemp-proc-${testRunId}`,
    startedAt: testRunId - 50000,
    submittedAt: testRunId,
    answers: { q1: 1, q2: 2, q3: 1, q4: 'Outbox pattern' },
    proctorEvents: [
      { timestamp: testRunId - 10000, type: 'TAB_BLUR', details: 'OS Notification', eventHash: 'ev-h1' }
    ],
    clientSignature: 'sig-proc',
    status: 'PENDING_OFFLINE',
    integrityProof: { prevHash: '', payloadHash: '', chainHash: '' }
  });
  const flaggedSub = testDb.getSubmissionById(proctoredSubId);
  assert(
    flaggedSub?.proctorReviewStatus === 'PENDING',
    'Proctored exam with focus-loss event enters PENDING human-in-the-loop review'
  );
  const waivedSub = testDb.reviewExamProctorEvent(
    proctoredSubId,
    'WAIVED_FALSE_POSITIVE',
    'Benign OS notification',
    'Prof. Nishant Singh'
  );
  assert(
    waivedSub?.proctorReviewStatus === 'WAIVED_FALSE_POSITIVE',
    'Faculty can waive false-positive proctor focus event'
  );

  // TEST 8: Central Admin Account, Authentication & Feature/Accessibility Provisioning
  console.log('\n🔬 TEST 8: Central Admin Account, Password Auth & Permissions/Accessibility');

  const adminAuth = testDb.authenticateUser('admin@edusync.edu', 'Admin@2026');
  assert(
    adminAuth.success && adminAuth.user?.role === 'admin',
    'Central Admin authenticates with email and password'
  );

  const badPass = testDb.authenticateUser('admin@edusync.edu', 'WrongPassword!');
  assert(!badPass.success, 'Invalid password strictly rejected during authentication');

  const newTeacherEmail = `meera.${testRunId}@msot.org`;
  const createdTeacher = testDb.createUserAccount({
    name: 'Prof. Meera Kapoor',
    email: newTeacherEmail,
    password: 'TeacherPass@123',
    role: 'instructor',
    title: 'Faculty of OS',
    permissions: { curriculum: true, assignments: true, docs: false, exams: true, grading: true, createAssessments: false, diagnostics: false },
    createdBy: adminAuth.user?.id
  });
  assert(
    createdTeacher.success && createdTeacher.user?.role === 'instructor' && createdTeacher.user?.permissions?.docs === false,
    'Central Admin creates teacher account with custom feature permissions'
  );

  const newStudentEmail = `kabir.${testRunId}@msot.org`;
  const createdStudent = testDb.createUserAccount({
    name: 'Kabir Sharma',
    email: newStudentEmail,
    password: 'StudentPass@123',
    role: 'student',
    batch: 'BTECH 2026-30',
    permissions: { curriculum: true, assignments: true, docs: true, exams: true, diagnostics: false },
    accessibility: { largeText: true, highContrast: true, extraExamTimePercent: 25, screenReaderHints: true },
    createdBy: adminAuth.user?.id
  });
  assert(
    createdStudent.success && createdStudent.user?.accessibility?.extraExamTimePercent === 25,
    'Central Admin provisions student account with +25% extended exam time accommodation'
  );

  const studentAuth = testDb.authenticateUser(newStudentEmail, 'StudentPass@123');
  assert(
    studentAuth.success && studentAuth.user?.accessibility?.largeText === true,
    'Newly created student authenticates and preserves accessibility flags'
  );

  testDb.updateUserAccount(createdStudent.user!.id, { active: false });
  const suspendedAuth = testDb.authenticateUser(newStudentEmail, 'StudentPass@123');
  assert(!suspendedAuth.success, 'Suspended accounts cannot log in');

  // ------------------------------------------------------------------
  // TEST 9: Individual Unique IDs, Admin Gmail Rebinding, Google Verification & Forgot Password
  // ------------------------------------------------------------------
  console.log('\n🔬 TEST 9: Unique ID Identity, Connected Gmail Rebinding & Forgot Password Notifications');
  const armanByUnique = testDb.getUserById('EDU-STU-2026-001');
  assert(
    armanByUnique?.id === 'student-arman' && armanByUnique.uniqueId === 'EDU-STU-2026-001',
    'Seeded student resolves by standardized Unique ID (EDU-STU-2026-001)'
  );

  const uniqueIdLogin = testDb.authenticateUser('EDU-FAC-1001', 'Faculty@2026');
  assert(
    uniqueIdLogin.success && uniqueIdLogin.user?.uniqueId === 'EDU-FAC-1001',
    'Teacher authenticates directly using Individual Unique ID'
  );

  // Reactivate test student and test Unique ID + Gmail rebinding
  testDb.updateUserAccount(createdStudent.user!.id, { active: true });
  const studentUniqueId = createdStudent.user!.uniqueId;
  assert(Boolean(studentUniqueId && studentUniqueId.startsWith('EDU-STU-')), 'New student received sequential Unique ID');

  const rejectNonGoogle = await testDb.adminChangeConnectedGmail({
    identifier: studentUniqueId,
    newEmail: 'user@notgoogle.invalid',
    actorId: 'admin-central',
    skipNetworkMx: true
  });
  assert(!rejectNonGoogle.success, 'Non-Google email rejected when rebinding Gmail for Unique ID');

  const gmailBindRes = await testDb.adminChangeConnectedGmail({
    identifier: studentUniqueId,
    newEmail: 'meera.verified@gmail.com',
    actorId: 'admin-central',
    skipNetworkMx: true
  });
  assert(
    gmailBindRes.success &&
      gmailBindRes.user?.email === 'meera.verified@gmail.com' &&
      gmailBindRes.user?.emailVerified === false &&
      Boolean(gmailBindRes.notification?.otpCode),
    'Central Admin rebinds connected Gmail by Unique ID, resets verification state, and sends verification OTP'
  );

  const verifyOtpRes = testDb.verifyGmailWithOtp(studentUniqueId, gmailBindRes.notification!.otpCode!);
  assert(
    verifyOtpRes.success &&
      verifyOtpRes.user?.emailVerified === true &&
      verifyOtpRes.user?.emailVerificationMethod === 'GMAIL_OTP',
    'Connected Gmail marks verified upon confirming Google verification OTP'
  );

  const resetReq = await testDb.requestPasswordReset(studentUniqueId);
  assert(
    resetReq.success &&
      resetReq.recipientEmail === 'meera.verified@gmail.com' &&
      Boolean(resetReq.notification?.otpCode),
    'Forgot Password dispatches 6-digit OTP to the respective connected Gmail'
  );

  const resetDone = await testDb.confirmPasswordReset({
    identifier: studentUniqueId,
    otp: resetReq.notification!.otpCode!,
    newPassword: 'NewSecurePassword@2026'
  });
  assert(
    resetDone.success &&
      resetDone.notification?.kind === 'PASSWORD_CHANGED_NOTICE' &&
      resetDone.notification?.recipientEmail === 'meera.verified@gmail.com',
    'Confirming Forgot Password OTP updates password and dispatches security notification to Gmail'
  );

  const oldPassCheck = testDb.authenticateUser(studentUniqueId, 'StudentPass@123');
  const newPassCheck = testDb.authenticateUser(studentUniqueId, 'NewSecurePassword@2026');
  assert(!oldPassCheck.success && newPassCheck.success, 'Old password invalidated and new password authenticates cleanly');

  // ------------------------------------------------------------------
  // TEST 10: Self-Service Gmail Shift (With Access) & Admin Recovery (No Email Access)
  // ------------------------------------------------------------------
  console.log('\n🔬 TEST 10: Self-Service Gmail Shift & No-Email-Access Central Admin Recovery');
  const shiftReq = await testDb.requestSelfGmailShift({
    userId: studentUniqueId,
    newEmail: 'meera.shifted@gmail.com',
    skipNetworkMx: true
  });
  assert(
    shiftReq.success &&
      shiftReq.currentEmail === 'meera.verified@gmail.com' &&
      Boolean(shiftReq.notification?.otpCode),
    'Self-service Gmail shift sends authorization OTP to current connected Gmail'
  );

  const shiftConfirm = await testDb.confirmSelfGmailShift({
    userId: studentUniqueId,
    otp: shiftReq.notification!.otpCode!
  });
  assert(
    shiftConfirm.success &&
      shiftConfirm.user?.email === 'meera.shifted@gmail.com' &&
      shiftConfirm.user?.emailVerified === false,
    'Confirming current Gmail OTP shifts account to new Gmail and resets verification status'
  );

  const noAccessReq = testDb.submitGmailRecoveryRequest({
    identifier: studentUniqueId,
    requestedNewEmail: 'meera.adminfixed@gmail.com',
    reason: 'Lost access to shifted Gmail'
  });
  assert(
    noAccessReq.success &&
      noAccessReq.request?.status === 'PENDING' &&
      noAccessReq.request?.uniqueId === studentUniqueId,
    'User without Gmail access submits recovery request queued for Central Admin'
  );

  const resolvedReq = await testDb.resolveGmailRecoveryRequest({
    requestId: noAccessReq.request!.id,
    action: 'RESOLVE',
    actorId: 'admin-central',
    skipNetworkMx: true
  });
  assert(
    resolvedReq.success &&
      resolvedReq.request?.status === 'RESOLVED' &&
      resolvedReq.user?.email === 'meera.adminfixed@gmail.com',
    'Central Admin resolves no-email-access request and re-binds new Gmail to Unique ID'
  );

  // Clean up isolated temp DB
  try {
    if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
  } catch {
    // ignore cleanup errors
  }

  console.log('\n======================================================');
  console.log(`🏁 TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('======================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite().catch(err => {
  console.error('Test execution error:', err);
  process.exit(1);
});
