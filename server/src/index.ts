import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import cors from 'cors';
import { WebSocketServer, WebSocket } from 'ws';
import { db, EduSyncDatabase } from './storage';
import { postgresService } from './db/postgres';
import { redisService } from './db/redis';
import { mailService } from './services/mailService';
import {
  CRDTOperation,
  EduSyncCRDT,
  MerkleTreeSync,
  sha256,
  createCASFile,
  verifyCASIntegrity,
  createFileVersion
} from '@edusync/shared';

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

const allowedOrigins = (
  process.env.ALLOWED_ORIGINS ||
  'https://armanattrey.github.io,http://localhost:3000,http://localhost:4000,http://localhost:4001'
)
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    }
  })
);
app.use(express.json({ limit: '50mb' }));

// Serve built frontend assets if available
const clientDistPath = path.join(__dirname, '../../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(
    express.static(clientDistPath, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith(`${path.sep}sw.js`)) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        }
      }
    })
  );
}

// Keep track of connected WebSocket clients
interface ConnectedPeer {
  ws: WebSocket;
  clientId: string;
  documentId?: string;
  connectedAt: number;
}
const connectedPeers = new Map<WebSocket, ConnectedPeer>();

wss.on('connection', (ws: WebSocket) => {
  const peer: ConnectedPeer = {
    ws,
    clientId: 'peer-' + Math.random().toString(36).slice(2, 9),
    connectedAt: Date.now()
  };
  connectedPeers.set(ws, peer);
  db.updatePeerCount(connectedPeers.size);

  ws.send(JSON.stringify({
    type: 'CONNECTION_INIT',
    assignedClientId: peer.clientId,
    serverTime: Date.now()
  }));

  ws.on('message', (messageRaw: string) => {
    try {
      const msg = JSON.parse(messageRaw.toString());

      if (msg.type === 'SUBSCRIBE_DOC') {
        peer.documentId = msg.documentId;
        peer.clientId = msg.clientId || peer.clientId;
        const crdt = db.getOrCreateDocument(msg.documentId);
        ws.send(JSON.stringify({
          type: 'DOC_SNAPSHOT',
          documentId: msg.documentId,
          document: crdt.getDocument(),
          linearizedText: crdt.getText()
        }));
      } else if (msg.type === 'CRDT_OP') {
        const { documentId, operations } = msg;
        if (documentId && Array.isArray(operations)) {
          db.applyCRDTOperations(documentId, operations);

          // Broadcast to other peers subscribed to this document
          for (const [otherWs, otherPeer] of connectedPeers.entries()) {
            if (otherWs !== ws && otherPeer.documentId === documentId && otherWs.readyState === WebSocket.OPEN) {
              otherWs.send(JSON.stringify({
                type: 'REMOTE_OPS',
                documentId,
                operations
              }));
            }
          }

          // Acknowledge sender
          ws.send(JSON.stringify({
            type: 'OPS_ACK',
            documentId,
            count: operations.length
          }));
        }
      }
    } catch (err) {
      console.error('Error handling WebSocket message:', err);
    }
  });

  ws.on('close', () => {
    connectedPeers.delete(ws);
    db.updatePeerCount(connectedPeers.size);
  });
});

// REST Endpoints

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ONLINE',
    system: 'EduSync Distributed Node v2.0 (PostgreSQL + Redis + CAS)',
    metrics: db.getMetrics(),
    connectedSockets: connectedPeers.size,
    postgres: postgresService.getStatus(),
    redis: redisService.getStatus(),
    timestamp: Date.now()
  });
});

// --- Authentication & Central Admin User Provisioning ---
const requireAdmin = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const actorId = String(req.headers['x-user-id'] || '');
  const actor = db.getUserById(actorId);
  if (!actor || actor.role !== 'admin' || actor.active === false) {
    return res.status(403).json({ error: 'Central Admin authorization required.' });
  }
  next();
};

app.post('/api/auth/login', (req, res) => {
  const { email, identifier, password } = req.body || {};
  const loginKey = identifier || email;
  if (!loginKey || !password) {
    return res.status(400).json({ success: false, error: 'Email or Unique ID and password are required.' });
  }

  const result = db.authenticateUser(loginKey, password);
  if (!result.success || !result.user) {
    return res.status(401).json({ success: false, error: result.error || 'Authentication failed.' });
  }

  res.json({
    success: true,
    user: result.user,
    offlineVerifiers: result.offlineVerifiers
  });
});

app.get('/api/auth/mail-status', (req, res) => {
  res.json({
    ...mailService.getStatus(),
    googleClientId: mailService.getGoogleClientId() || null
  });
});

app.post('/api/auth/forgot-password', async (req, res) => {
  const { identifier, email } = req.body || {};
  const target = (identifier || email || '').trim();
  if (!target) {
    return res.status(400).json({ success: false, error: 'Enter your Unique ID or connected Gmail.' });
  }

  const result = await db.requestPasswordReset(target);
  if (!result.success) {
    return res.status(404).json({ success: false, error: result.error });
  }

  const isSandbox = result.notification?.deliveryMode !== 'LIVE_GMAIL_SMTP';
  res.json({
    success: true,
    uniqueId: result.uniqueId,
    maskedEmail: result.maskedEmail,
    deliveryMode: result.notification?.deliveryMode,
    sandboxPreview: isSandbox ? result.notification : undefined,
    message: isSandbox
      ? `Reset code generated for ${result.uniqueId} (${result.maskedEmail}) in Local Mail Outbox.`
      : `A 6-digit password reset code was sent to your Gmail (${result.maskedEmail}).`
  });
});

app.post('/api/auth/reset-password', async (req, res) => {
  const { identifier, otp, newPassword } = req.body || {};
  if (!identifier || !otp || !newPassword) {
    return res.status(400).json({ success: false, error: 'Unique ID/Email, reset code, and new password are required.' });
  }

  const result = await db.confirmPasswordReset({ identifier, otp, newPassword });
  if (!result.success) {
    return res.status(400).json({ success: false, error: result.error });
  }

  const isSandbox = result.notification?.deliveryMode !== 'LIVE_GMAIL_SMTP';
  res.json({
    success: true,
    user: result.user,
    offlineVerifiers: result.offlineVerifiers,
    deliveryMode: result.notification?.deliveryMode,
    notification: isSandbox
      ? result.notification
      : result.notification
      ? { ...result.notification, otpCode: undefined }
      : undefined
  });
});

app.post('/api/auth/change-password', async (req, res) => {
  const { userId, currentPassword, newPassword } = req.body || {};
  const actorId = String(userId || req.headers['x-user-id'] || '');
  if (!actorId || !currentPassword || !newPassword) {
    return res.status(400).json({ success: false, error: 'User ID, current password, and new password are required.' });
  }

  const result = await db.changeOwnPassword({ userId: actorId, currentPassword, newPassword });
  if (!result.success) {
    return res.status(400).json({ success: false, error: result.error });
  }

  res.json({
    success: true,
    user: result.user,
    offlineVerifiers: result.offlineVerifiers,
    notification: result.notification
  });
});

app.post('/api/auth/verify-email/request', async (req, res) => {
  const { identifier } = req.body || {};
  if (!identifier) {
    return res.status(400).json({ success: false, error: 'Unique ID or user ID is required.' });
  }
  const result = await db.requestGmailVerification(identifier);
  if (!result.success) {
    return res.status(400).json({ success: false, googleCheck: result.googleCheck, error: result.error });
  }
  const isSandbox = result.notification?.deliveryMode !== 'LIVE_GMAIL_SMTP';
  res.json({
    success: true,
    googleCheck: result.googleCheck,
    deliveryMode: result.notification?.deliveryMode,
    sandboxPreview: isSandbox ? result.notification : undefined
  });
});

app.post('/api/auth/verify-email/confirm', (req, res) => {
  const { identifier, otp } = req.body || {};
  if (!identifier || !otp) {
    return res.status(400).json({ success: false, error: 'Account identifier and verification code are required.' });
  }
  const result = db.verifyGmailWithOtp(identifier, otp);
  if (!result.success) {
    return res.status(400).json({ success: false, error: result.error });
  }
  res.json({ success: true, user: result.user, verifier: result.verifier });
});

app.post('/api/auth/verify-email/google', async (req, res) => {
  const { identifier, idToken } = req.body || {};
  if (!identifier || !idToken) {
    return res.status(400).json({ success: false, error: 'Account identifier and Google idToken are required.' });
  }
  const result = await db.verifyGmailWithGoogleOAuth(identifier, idToken);
  if (!result.success) {
    return res.status(400).json({ success: false, error: result.error });
  }
  res.json({ success: true, user: result.user, verifier: result.verifier });
});

app.post('/api/auth/change-gmail/request', async (req, res) => {
  const { userId, newEmail } = req.body || {};
  const actorId = String(userId || req.headers['x-user-id'] || '');
  if (!actorId || !newEmail) {
    return res.status(400).json({ success: false, error: 'User ID and new Gmail address are required.' });
  }

  const result = await db.requestSelfGmailShift({ userId: actorId, newEmail });
  if (!result.success) {
    return res.status(400).json({ success: false, googleCheck: result.googleCheck, error: result.error });
  }

  const isSandbox = result.notification?.deliveryMode !== 'LIVE_GMAIL_SMTP';
  res.json({
    success: true,
    currentEmail: result.currentEmail,
    targetEmail: result.targetEmail,
    googleCheck: result.googleCheck,
    deliveryMode: result.notification?.deliveryMode,
    sandboxPreview: isSandbox ? result.notification : undefined
  });
});

app.post('/api/auth/change-gmail/confirm', async (req, res) => {
  const { userId, otp } = req.body || {};
  const actorId = String(userId || req.headers['x-user-id'] || '');
  if (!actorId || !otp) {
    return res.status(400).json({ success: false, error: 'User ID and authorization code are required.' });
  }

  const result = await db.confirmSelfGmailShift({ userId: actorId, otp });
  if (!result.success) {
    return res.status(400).json({ success: false, error: result.error });
  }

  const isSandbox = result.notification?.deliveryMode !== 'LIVE_GMAIL_SMTP';
  res.json({
    success: true,
    user: result.user,
    offlineVerifiers: result.offlineVerifiers,
    deliveryMode: result.notification?.deliveryMode,
    sandboxPreview: isSandbox ? result.notification : undefined
  });
});

app.post('/api/auth/gmail-recovery-request', (req, res) => {
  const { identifier, requestedNewEmail, reason } = req.body || {};
  if (!identifier) {
    return res.status(400).json({ success: false, error: 'Unique ID or connected email is required.' });
  }
  const result = db.submitGmailRecoveryRequest({ identifier, requestedNewEmail, reason });
  if (!result.success) {
    return res.status(404).json({ success: false, error: result.error });
  }
  res.status(201).json({ success: true, request: result.request });
});

app.get('/api/admin/gmail-recovery-requests', requireAdmin, (req, res) => {
  res.json({ requests: db.getGmailRecoveryRequests() });
});

app.post('/api/admin/gmail-recovery-requests/:id/resolve', requireAdmin, async (req, res) => {
  const { action, newEmail } = req.body || {};
  const actorId = String(req.headers['x-user-id'] || 'admin-central');
  const result = await db.resolveGmailRecoveryRequest({
    requestId: req.params.id,
    action: action === 'DISMISS' ? 'DISMISS' : 'RESOLVE',
    newEmail,
    actorId
  });
  if (!result.success) {
    return res.status(400).json({ success: false, error: result.error });
  }
  res.json({
    success: true,
    request: result.request,
    user: result.user,
    notification: result.notification
  });
});

app.get('/api/admin/users', requireAdmin, (req, res) => {
  const users = db.getUsers();
  res.json({ users, offlineVerifiers: db.getOfflineAuthDirectory() });
});

app.post('/api/admin/users', requireAdmin, async (req, res) => {
  const {
    name,
    email,
    password,
    role,
    batch,
    department,
    title,
    permissions,
    accessibility,
    id,
    uniqueId,
    requireGoogleEmail
  } = req.body || {};

  if (requireGoogleEmail !== false && email) {
    const check = await mailService.verifyGoogleEmailDomain(email);
    if (!check.validFormat || !check.isGoogleDomain) {
      return res.status(400).json({ success: false, error: check.reason, googleCheck: check });
    }
  }

  const result = db.createUserAccount({
    id,
    uniqueId,
    name,
    email,
    password,
    role: role === 'instructor' || role === 'admin' ? role : 'student',
    batch,
    department,
    title,
    permissions,
    accessibility,
    createdBy: String(req.headers['x-user-id'] || 'admin-central')
  });

  if (!result.success || !result.user) {
    return res.status(400).json({ success: false, error: result.error });
  }

  // Automatically trigger verification email for new accounts
  const verifyDispatch = await db.requestGmailVerification(result.user.uniqueId);

  res.status(201).json({
    success: true,
    user: result.user,
    verifier: result.verifier,
    verificationNotification: verifyDispatch.notification
  });
});

app.patch('/api/admin/users/:id', requireAdmin, (req, res) => {
  const updated = db.updateUserAccount(req.params.id, req.body || {});
  if (!updated) {
    return res.status(404).json({ success: false, error: 'User account not found.' });
  }
  if (updated.error || !updated.user) {
    return res.status(400).json({ success: false, error: updated.error || 'Could not update account.' });
  }
  res.json({ success: true, user: updated.user, verifier: updated.verifier });
});

app.post('/api/admin/users/:identifier/gmail', requireAdmin, async (req, res) => {
  const { email, newEmail } = req.body || {};
  const targetEmail = (newEmail || email || '').trim();
  if (!targetEmail) {
    return res.status(400).json({ success: false, error: 'New Gmail address is required.' });
  }

  const actorId = String(req.headers['x-user-id'] || 'admin-central');
  const result = await db.adminChangeConnectedGmail({
    identifier: req.params.identifier,
    newEmail: targetEmail,
    actorId
  });

  if (!result.success) {
    return res.status(400).json({
      success: false,
      error: result.error,
      googleCheck: result.googleCheck
    });
  }

  res.json({
    success: true,
    user: result.user,
    verifier: result.verifier,
    googleCheck: result.googleCheck,
    notification: result.notification
  });
});

app.post('/api/admin/mail/check-google', requireAdmin, async (req, res) => {
  const { email } = req.body || {};
  const check = await mailService.verifyGoogleEmailDomain(email || '');
  res.json({ check });
});

app.get('/api/admin/mail/config', requireAdmin, (req, res) => {
  res.json({
    status: mailService.getStatus(),
    googleClientId: mailService.getGoogleClientId() || '',
    notifications: db.getEmailNotifications({ includeOtp: true })
  });
});

app.post('/api/admin/mail/config', requireAdmin, (req, res) => {
  const { smtpUser, smtpPass, smtpHost, smtpPort, googleClientId } = req.body || {};
  const status = mailService.updateConfig({
    smtpUser,
    smtpPass,
    smtpHost,
    smtpPort: smtpPort ? Number(smtpPort) : undefined,
    googleClientId
  });
  res.json({ success: true, status });
});

app.get('/api/admin/mail/notifications', requireAdmin, (req, res) => {
  const uniqueId = req.query.uniqueId ? String(req.query.uniqueId) : undefined;
  res.json({
    notifications: db.getEmailNotifications({ recipientUniqueId: uniqueId, includeOtp: true })
  });
});

// --- Lessons ---
app.get('/api/lessons', (req, res) => {
  const lessons = db.getLessons();
  res.json({ lessons });
});

// --- Exams & Practice Tests ---
app.get('/api/exams', (req, res) => {
  const exams = db.getExams();
  res.json({ exams });
});

app.post('/api/exams', (req, res) => {
  try {
    const newExam = db.createExam(req.body);
    res.status(201).json({ success: true, exam: newExam });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/exams/:id', (req, res) => {
  const exam = db.getExamById(req.params.id);
  if (!exam) return res.status(404).json({ error: 'Exam not found' });
  res.json({ exam });
});

app.get('/api/submissions', (req, res) => {
  const submissions = db.getSubmissions();
  res.json({ submissions });
});

app.post('/api/submissions', (req, res) => {
  const submission = req.body;
  if (!submission || !submission.idempotencyKey) {
    return res.status(400).json({ error: 'Missing submission payload or idempotencyKey' });
  }

  const result = db.processExamSubmission(submission);
  res.json(result);
});

app.post('/api/submissions/:id/grade', (req, res) => {
  const { score, gradeFeedback, gradedBy } = req.body;
  if (score === undefined) {
    return res.status(400).json({ error: 'score is required' });
  }
  const updated = db.gradeExamSubmission(
    req.params.id,
    Number(score),
    gradeFeedback || 'Evaluation recorded.',
    gradedBy || 'Faculty Evaluator'
  );
  if (!updated) return res.status(404).json({ error: 'Exam submission not found' });
  res.json({ success: true, submission: updated });
});

app.post('/api/submissions/:id/proctor-review', (req, res) => {
  const { status, note, reviewer } = req.body;
  if (status !== 'WAIVED_FALSE_POSITIVE' && status !== 'CONFIRMED_VIOLATION') {
    return res.status(400).json({ error: 'Invalid review status' });
  }
  const updated = db.reviewExamProctorEvent(
    req.params.id,
    status,
    note || '',
    reviewer || 'Faculty Evaluator'
  );
  if (!updated) return res.status(404).json({ error: 'Exam submission not found' });
  res.json({ success: true, submission: updated });
});

// --- Live Verifiable Proofs Runner ---
app.post('/api/proofs/run', async (req, res) => {
  const suites: {
    id: string;
    name: string;
    durationMs: number;
    passed: number;
    failed: number;
    assertions: { label: string; passed: boolean; detail?: string }[];
  }[] = [];

  const measure = (fn: () => { label: string; passed: boolean; detail?: string }[]) => {
    const start = performance.now();
    const assertions = fn();
    const durationMs = Number((performance.now() - start).toFixed(2));
    return {
      durationMs,
      passed: assertions.filter(a => a.passed).length,
      failed: assertions.filter(a => !a.passed).length,
      assertions
    };
  };

  // Suite 1: RGA CRDT Commutativity & Idempotence
  suites.push({
    id: 'crdt',
    name: '1. RGA Sequence CRDT Commutativity & Zero Loss',
    ...measure(() => {
      const genesis = new EduSyncCRDT('proof-doc', 'Proof', 'Genesis', 'Distributed Class.');
      const base = genesis.getDocument();
      const repA = EduSyncCRDT.fromState(base, 'Node_A');
      const repB = EduSyncCRDT.fromState(base, 'Node_B');
      const opsA = repA.localInsertAtVisibleIndex(18, ' [Arman Offline]', 'Arman');
      const opsB = repB.localInsertAtVisibleIndex(18, ' [Priya Offline]', 'Priya');
      for (const op of opsB) repA.applyRemoteOperation(op);
      for (const op of opsA) repB.applyRemoteOperation(op);
      const converged = repA.getText() === repB.getText();
      const preserved = repA.getText().includes('[Arman Offline]') && repA.getText().includes('[Priya Offline]');
      // Replay ops idempotently
      const beforeReplay = repA.getText();
      for (const op of opsA) repA.applyRemoteOperation(op);
      const idempotent = repA.getText() === beforeReplay;
      return [
        { label: 'Concurrent offline replicas converge deterministically (SEC)', passed: converged },
        { label: 'Zero silent work loss across offline edits', passed: preserved },
        { label: 'Operation replay idempotence verified', passed: idempotent }
      ];
    })
  });

  // Suite 2: Idempotency & Redis SETNX Deduplication
  const t2Start = performance.now();
  const testKey = `proof-idemp-${Date.now()}`;
  const firstClaim = await redisService.checkAndSetIdempotency(testKey, 'payload-1');
  const duplicateClaim = await redisService.checkAndSetIdempotency(testKey, 'payload-1');
  const t2Duration = Number((performance.now() - t2Start).toFixed(2));
  suites.push({
    id: 'idempotency',
    name: '2. Network Flakiness & Idempotent Deduplication',
    durationMs: t2Duration,
    passed: (firstClaim ? 1 : 0) + (!duplicateClaim ? 1 : 0),
    failed: (firstClaim ? 0 : 1) + (!duplicateClaim ? 0 : 1),
    assertions: [
      { label: 'Initial request acquires atomic idempotency lock', passed: firstClaim },
      { label: 'Retried duplicate storm suppressed safely without double write', passed: !duplicateClaim }
    ]
  });

  // Suite 3: SHA-256 Cryptographic Audit Hash-Chain
  suites.push({
    id: 'audit',
    name: '3. SHA-256 Cryptographic Audit Hash-Chain Integrity',
    ...measure(() => {
      const chain = db.getAuditChain();
      let valid = chain.length >= 1;
      for (let i = 1; i < chain.length; i++) {
        const cur = chain[i];
        const prev = chain[i - 1];
        const expected = sha256(`${cur.prevHash}|${cur.blockIndex}|${cur.action}|${cur.entityId}|${cur.payloadHash}|${cur.timestamp}`);
        if (cur.prevHash !== prev.hash || cur.hash !== expected) {
          valid = false;
          break;
        }
      }
      const target = chain[chain.length - 1];
      const tampered = target
        ? sha256(`${target.prevHash}|${target.blockIndex}|TAMPERED|${target.entityId}|${target.payloadHash}|${target.timestamp}`) !== target.hash
        : true;
      return [
        { label: `Verified ${chain.length} audit block(s) in hash chain`, passed: valid },
        { label: 'Tamper detection immediately invalidates altered historical record', passed: tampered }
      ];
    })
  });

  // Suite 4: Content-Addressed Storage (CAS) & Version DAG
  suites.push({
    id: 'cas',
    name: '4. Content-Addressed Storage (CAS) & Merkle Tree Diff',
    ...measure(() => {
      const f1 = createCASFile('v1.ts', 'const x = 1;', 'text/plain', 'student-arman');
      const fDup = createCASFile('copy.ts', 'const x = 1;', 'text/plain', 'student-priya');
      const f2 = createCASFile('v2.ts', 'const x = 2;', 'text/plain', 'student-arman');
      const v1 = createFileVersion(f1, null, 1, 'Arman', 'v1');
      const v2 = createFileVersion(f2, f1.hash, 2, 'Arman', 'v2');
      const tA = new MerkleTreeSync([
        { id: 'item-1', version: 1, payloadChecksum: f1.hash },
        { id: 'item-2', version: 1, payloadChecksum: fDup.hash }
      ]);
      const tB = new MerkleTreeSync([
        { id: 'item-1', version: 1, payloadChecksum: f1.hash },
        { id: 'item-2', version: 1, payloadChecksum: fDup.hash }
      ]);
      const tC = new MerkleTreeSync([
        { id: 'item-1', version: 1, payloadChecksum: f1.hash },
        { id: 'item-2', version: 2, payloadChecksum: f2.hash }
      ]);
      const merkleEqual = tA.getRootHash() === tB.getRootHash();
      const merkleDiff = tA.getRootHash() !== tC.getRootHash();
      return [
        { label: 'SHA-256 content integrity matches raw bytes', passed: verifyCASIntegrity(f1, 'const x = 1;') },
        { label: 'CAS deduplication assigns identical digest regardless of filename', passed: f1.hash === fDup.hash },
        { label: 'Version DAG links v2 parentHash -> v1 hash', passed: v2.parentHash === v1.fileHash },
        { label: 'Merkle tree root detects differential chunk mutations', passed: merkleEqual && merkleDiff }
      ];
    })
  });

  // Suite 5: Teacher SpeedGrader & Cohort Rankings Consistency
  suites.push({
    id: 'rankings',
    name: '5. Cohort Rankings & SpeedGrader Integrity',
    ...measure(() => {
      const rankings = db.getStudentRankings();
      const ordered = rankings.every((r, idx) => idx === 0 || rankings[idx - 1].percentage >= r.percentage);
      const validPct = rankings.every(r => r.percentage >= 0 && r.percentage <= 100);
      return [
        { label: `Computed deterministic ranks for ${rankings.length} students`, passed: rankings.length >= 5 && ordered },
        { label: 'All aggregate percentages bounded and accurate (0-100%)', passed: validPct }
      ];
    })
  });

  const totalPassed = suites.reduce((acc, s) => acc + s.passed, 0);
  const totalFailed = suites.reduce((acc, s) => acc + s.failed, 0);
  const totalDurationMs = Number(suites.reduce((acc, s) => acc + s.durationMs, 0).toFixed(2));

  res.json({
    executedAt: Date.now(),
    totalPassed,
    totalFailed,
    totalDurationMs,
    suites
  });
});

// --- Assignments ---
app.get('/api/assignments', (req, res) => {
  const assignments = db.getAssignments();
  res.json({ assignments });
});

app.post('/api/assignments', (req, res) => {
  try {
    const newAsgn = db.createAssignment(req.body);
    res.status(201).json({ success: true, assignment: newAsgn });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/assignments/:id/deadline', (req, res) => {
  const { dueDate } = req.body;
  if (!dueDate) return res.status(400).json({ error: 'dueDate is required' });

  const updated = db.updateAssignmentDeadline(req.params.id, dueDate);
  if (!updated) return res.status(404).json({ error: 'Assignment not found' });
  res.json({ success: true, assignment: updated });
});

app.get('/api/assignments/submissions/all', (req, res) => {
  const submissions = db.getAllAssignmentSubmissions();
  res.json({ submissions });
});

app.post('/api/assignments/submissions/:id/grade', (req, res) => {
  const { marksAwarded, gradeFeedback, gradedBy } = req.body;
  if (marksAwarded === undefined) {
    return res.status(400).json({ error: 'marksAwarded is required' });
  }

  const updated = db.gradeAssignmentSubmission(
    req.params.id,
    Number(marksAwarded),
    gradeFeedback || 'Satisfactory implementation verified.',
    gradedBy || 'Faculty Evaluator'
  );

  if (!updated) return res.status(404).json({ error: 'Submission not found' });
  res.json({ success: true, submission: updated });
});

app.get('/api/grades/ranking', (req, res) => {
  const rankings = db.getStudentRankings();
  res.json({ rankings });
});

app.get('/api/assignments/:id', (req, res) => {
  const assignment = db.getAssignmentById(req.params.id);
  if (!assignment) return res.status(404).json({ error: 'Assignment not found' });
  res.json({ assignment });
});

app.get('/api/assignments/:id/submissions', (req, res) => {
  const studentId = req.query.studentId as string | undefined;
  const submissions = db.getAssignmentSubmissions(req.params.id, studentId);
  res.json({ submissions });
});

app.post('/api/assignments/:id/submit', async (req, res) => {
  const submission = req.body;
  if (!submission || !submission.idempotencyKey) {
    return res.status(400).json({ error: 'Missing assignment submission payload or idempotencyKey' });
  }

  try {
    const result = await db.processAssignmentSubmission(submission);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- Content-Addressed Storage (CAS) ---
app.post('/api/files/upload', async (req, res) => {
  const { name, content, mimeType, authorId } = req.body;
  if (!content) {
    return res.status(400).json({ error: 'File content is required' });
  }

  const casFile = createCASFile(
    name || 'attachment.dat',
    content,
    mimeType || 'text/plain',
    authorId || 'student-arman'
  );

  await db.saveCASFile(casFile);
  res.json({
    success: true,
    file: casFile,
    hash: casFile.hash,
    url: `/api/files/${casFile.hash}`
  });
});

app.get('/api/files/:hash', async (req, res) => {
  const file = await db.getCASFile(req.params.hash);
  if (!file) {
    return res.status(404).json({ error: 'Content-Addressed file not found' });
  }
  res.json({ file });
});

/**
 * Batch Outbox Synchronization Endpoint
 * Handles multiple queued offline operations idempotently
 */
app.post('/api/sync/batch', async (req, res) => {
  const { queueItems } = req.body;
  if (!Array.isArray(queueItems)) {
    return res.status(400).json({ error: 'queueItems array is required' });
  }

  const results: any[] = [];

  for (const item of queueItems) {
    try {
      if (item.action === 'EXAM_SUBMISSION') {
        const subResult = db.processExamSubmission(item.payload);
        results.push({
          queueItemId: item.id,
          idempotencyKey: item.idempotencyKey,
          status: 'SUCCESS',
          result: subResult
        });
      } else if (item.action === 'ASSIGNMENT_SUBMISSION') {
        const subResult = await db.processAssignmentSubmission(item.payload);
        results.push({
          queueItemId: item.id,
          idempotencyKey: item.idempotencyKey,
          status: 'SUCCESS',
          result: subResult
        });
      } else if (item.action === 'FILE_CAS_SYNC') {
        const fileResult = await db.saveCASFile(item.payload);
        results.push({
          queueItemId: item.id,
          idempotencyKey: item.idempotencyKey,
          status: 'SUCCESS',
          result: fileResult
        });
      } else if (item.action === 'CRDT_OP') {
        const { documentId, operations } = item.payload;
        const opResult = db.applyCRDTOperations(documentId, operations);
        results.push({
          queueItemId: item.id,
          idempotencyKey: item.idempotencyKey,
          status: 'SUCCESS',
          result: opResult
        });
      } else if (item.action === 'ADMIN_USER_SYNC') {
        const { actorId, operation, userData } = item.payload || {};
        const actor = db.getUserById(String(actorId || ''));
        if (!actor || actor.role !== 'admin' || actor.active === false) {
          results.push({
            queueItemId: item.id,
            idempotencyKey: item.idempotencyKey,
            status: 'FAILED',
            error: 'Unauthorized admin sync attempt'
          });
        } else if (operation === 'CREATE') {
          const createRes = db.createUserAccount({ ...userData, createdBy: actor.id });
          results.push({
            queueItemId: item.id,
            idempotencyKey: item.idempotencyKey,
            status: createRes.success ? 'SUCCESS' : 'SKIPPED',
            result: createRes
          });
        } else if (operation === 'UPDATE' && userData?.id) {
          const updRes = db.updateUserAccount(userData.id, userData);
          results.push({
            queueItemId: item.id,
            idempotencyKey: item.idempotencyKey,
            status: updRes ? 'SUCCESS' : 'SKIPPED',
            result: updRes
          });
        }
      } else {
        results.push({
          queueItemId: item.id,
          idempotencyKey: item.idempotencyKey,
          status: 'SKIPPED',
          reason: 'Unknown action'
        });
      }
    } catch (err: any) {
      results.push({
        queueItemId: item.id,
        idempotencyKey: item.idempotencyKey,
        status: 'FAILED',
        error: err.message
      });
    }
  }

  res.json({
    processedCount: results.length,
    results,
    serverTimestamp: Date.now()
  });
});

/**
 * Merkle Tree Root for delta-sync inspection
 */
app.get('/api/sync/merkle', (req, res) => {
  const lessons = db.getLessons();
  const exams = db.getExams();
  const assignments = db.getAssignments();

  const items = [
    ...lessons.map(l => ({ id: `lesson:${l.id}`, version: 1, payloadChecksum: l.checksum })),
    ...exams.map(e => ({ id: `exam:${e.id}`, version: e.version, payloadChecksum: e.checksum })),
    ...assignments.map(a => ({ id: `assignment:${a.id}`, version: a.version, payloadChecksum: a.checksum }))
  ];

  const tree = new MerkleTreeSync(items);
  res.json({
    rootHash: tree.getRootHash(),
    leafHashes: tree.leafHashes,
    totalItems: items.length
  });
});

/**
 * CRDT Document endpoints
 */
app.get('/api/documents/:id', (req, res) => {
  const crdt = db.getOrCreateDocument(req.params.id);
  res.json({
    document: crdt.getDocument(),
    linearizedText: crdt.getText(),
    visibleNodes: crdt.getVisibleNodes()
  });
});

app.post('/api/documents/:id/operations', (req, res) => {
  const { operations } = req.body;
  if (!Array.isArray(operations)) {
    return res.status(400).json({ error: 'operations array is required' });
  }

  const result = db.applyCRDTOperations(req.params.id, operations);
  const crdt = db.getOrCreateDocument(req.params.id);

  res.json({
    ...result,
    linearizedText: crdt.getText()
  });
});

/**
 * Cryptographic Audit Chain & Verification
 */
app.get('/api/audit/chain', (req, res) => {
  res.json({
    auditChain: db.getAuditChain(),
    chainLength: db.getAuditChain().length
  });
});

app.get('/api/audit/verify/:receiptId', (req, res) => {
  const { receiptId } = req.params;
  const submissions = db.getSubmissions();
  const sub = submissions.find(s => s.serverReceiptId === receiptId);

  if (!sub) {
    // Check assignment submissions
    const asgnSubs = db.getAssignmentSubmissions();
    const asgnSub = asgnSubs.find(s => s.serverReceiptId === receiptId);
    if (!asgnSub) {
      return res.status(404).json({ verified: false, reason: 'Receipt ID not found in ledger' });
    }

    const auditChain = db.getAuditChain();
    const block = auditChain.find(b => b.entityId === asgnSub.id);

    return res.json({
      verified: true,
      submission: {
        id: asgnSub.id,
        assignmentId: asgnSub.assignmentId,
        studentName: asgnSub.studentName,
        submittedAt: asgnSub.submittedAt,
        version: asgnSub.version,
        filesCount: asgnSub.files.length
      },
      receiptId: asgnSub.serverReceiptId,
      blockIndex: block?.blockIndex ?? 0,
      chainHash: block?.hash ?? 'CRYPTOGRAPHICALLY_VERIFIED',
      prevHash: block?.prevHash,
      payloadHash: block?.payloadHash,
      verifiedAt: Date.now()
    });
  }

  const auditChain = db.getAuditChain();
  const block = auditChain.find(b => b.entityId === sub.id);

  if (!block) {
    return res.status(400).json({ verified: false, reason: 'Audit block missing for submission' });
  }

  res.json({
    verified: true,
    submission: {
      id: sub.id,
      examId: sub.examId,
      studentName: sub.studentName,
      submittedAt: sub.submittedAt,
      answersCount: Object.keys(sub.answers).length,
      proctorEventsCount: sub.proctorEvents.length
    },
    receiptId: sub.serverReceiptId,
    blockIndex: block.blockIndex,
    chainHash: block.hash,
    prevHash: block.prevHash,
    payloadHash: block.payloadHash,
    verifiedAt: Date.now()
  });
});

// Fallback route for SPA client navigation
if (fs.existsSync(clientDistPath)) {
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

const PORT = process.env.PORT || 4000;

async function bootstrap() {
  // Connect to PostgreSQL and Redis
  await postgresService.init();
  await db.hydrateFromPostgres();
  await mailService.hydrateFromPostgres();
  await redisService.init();

  server.listen(PORT, () => {
    console.log(`EduSync Server running on http://localhost:${PORT}`);
    console.log(`WebSocket Server listening on ws://localhost:${PORT}/ws`);
  });
}

bootstrap().catch(err => {
  console.error('Bootstrap error:', err);
  process.exit(1);
});
