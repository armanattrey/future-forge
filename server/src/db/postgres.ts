import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { Assignment, AssignmentSubmission, CASFile, AuditBlock, StoredUserAccount } from '@edusync/shared';

const { Pool } = pg;

export class PostgresService {
  private pool: pg.Pool | null = null;
  private connected: boolean = false;
  private connectionError: string | null = null;

  constructor() {
    const connectionString =
      process.env.DATABASE_URL ||
      `postgresql://${process.env.PGUSER || 'postgres'}:${process.env.PGPASSWORD || 'postgres'}@${process.env.PGHOST || 'localhost'}:${process.env.PGPORT || '5432'}/${process.env.PGDATABASE || 'edusync'}`;

    const useSsl =
      connectionString.includes('sslmode=require') ||
      connectionString.includes('render.com') ||
      process.env.PGSSL === 'true';

    try {
      this.pool = new Pool({
        connectionString,
        ssl: useSsl ? { rejectUnauthorized: false } : undefined,
        connectionTimeoutMillis: 3000,
        idleTimeoutMillis: 10000,
        max: 10
      });
    } catch (err: any) {
      this.connectionError = err.message;
    }
  }

  async init(): Promise<boolean> {
    if (!this.pool) return false;

    try {
      const client = await this.pool.connect();
      const res = await client.query('SELECT NOW() as current_time');
      client.release();
      this.connected = true;
      console.log(`[PostgreSQL] Connected successfully to database at ${res.rows[0].current_time}`);

      // Run schema migrations
      await this.runMigrations();
      return true;
    } catch (err: any) {
      this.connected = false;
      this.connectionError = err.message;
      console.log(`[PostgreSQL] Standalone/Offline mode: PostgreSQL not detected on host (${err.message}). Using local ledger & durable JSON fallback.`);
      return false;
    }
  }

  isConnected(): boolean {
    return this.connected;
  }

  getStatus(): { connected: boolean; error: string | null } {
    return { connected: this.connected, error: this.connectionError };
  }

  private async runMigrations(): Promise<void> {
    if (!this.pool || !this.connected) return;

    try {
      const schemaPath = path.join(__dirname, 'schema.sql');
      if (fs.existsSync(schemaPath)) {
        const sql = fs.readFileSync(schemaPath, 'utf8');
        await this.pool.query(sql);
        console.log('[PostgreSQL] Database schema tables initialized/verified.');
      }
    } catch (err: any) {
      console.error('[PostgreSQL] Schema migration warning:', err.message);
    }
  }

  // --- Users ---
  async saveUser(user: StoredUserAccount): Promise<void> {
    if (!this.pool || !this.connected) return;

    const query = `
      INSERT INTO users (
        id, unique_id, name, email, email_verified, email_verification_method,
        email_verified_at, google_sub, role, batch, department, title, salt, password_hash,
        active, permissions, accessibility, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
      ON CONFLICT (id) DO UPDATE SET
        unique_id = EXCLUDED.unique_id,
        name = EXCLUDED.name,
        email = EXCLUDED.email,
        email_verified = EXCLUDED.email_verified,
        email_verification_method = EXCLUDED.email_verification_method,
        email_verified_at = EXCLUDED.email_verified_at,
        google_sub = EXCLUDED.google_sub,
        role = EXCLUDED.role,
        batch = EXCLUDED.batch,
        department = EXCLUDED.department,
        title = EXCLUDED.title,
        salt = EXCLUDED.salt,
        password_hash = EXCLUDED.password_hash,
        active = EXCLUDED.active,
        permissions = EXCLUDED.permissions,
        accessibility = EXCLUDED.accessibility;
    `;

    try {
      await this.pool.query(query, [
        user.id,
        user.uniqueId,
        user.name,
        user.email,
        Boolean(user.emailVerified),
        user.emailVerificationMethod || 'PENDING',
        user.emailVerifiedAt || null,
        user.googleSub || null,
        user.role,
        user.batch || null,
        user.department || null,
        user.title || null,
        user.salt,
        user.passwordHash,
        user.active !== false,
        JSON.stringify(user.permissions || {}),
        JSON.stringify(user.accessibility || {}),
        user.createdBy || 'admin-central'
      ]);
    } catch (err: any) {
      console.error('[PostgreSQL] Error saving user:', err.message);
    }
  }

  // --- Submissions ---
  async saveAssignment(asgn: Assignment): Promise<void> {
    if (!this.pool || !this.connected) return;

    const query = `
      INSERT INTO assignments (
        id, course_code, course_title, title, description,
        due_date, total_marks, instructions, starter_code, starter_filename,
        version, checksum
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      ON CONFLICT (id) DO UPDATE SET
        due_date = EXCLUDED.due_date,
        version = EXCLUDED.version,
        title = EXCLUDED.title,
        description = EXCLUDED.description;
    `;

    try {
      await this.pool.query(query, [
        asgn.id,
        asgn.courseCode,
        asgn.courseTitle,
        asgn.title,
        asgn.description,
        asgn.dueDate,
        asgn.totalMarks,
        JSON.stringify(asgn.instructions),
        asgn.starterCode || null,
        asgn.starterFilename || null,
        asgn.version || 1,
        asgn.checksum || ''
      ]);
    } catch (err: any) {
      console.error('[PostgreSQL] Error saving assignment:', err.message);
    }
  }

  async saveSubmission(sub: AssignmentSubmission): Promise<void> {
    if (!this.pool || !this.connected) return;

    const query = `
      INSERT INTO assignment_submissions (
        id, assignment_id, student_id, student_name, idempotency_key,
        submitted_at, solution_text, solution_code, files, version,
        version_history, receipt_hash, status, server_receipt_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      ON CONFLICT (idempotency_key) DO NOTHING;
    `;

    try {
      await this.pool.query(query, [
        sub.id,
        sub.assignmentId,
        sub.studentId,
        sub.studentName,
        sub.idempotencyKey,
        sub.submittedAt,
        sub.solutionText,
        sub.solutionCode || null,
        JSON.stringify(sub.files),
        sub.version,
        JSON.stringify(sub.versionHistory),
        sub.receiptHash,
        sub.status,
        sub.serverReceiptId || sub.id
      ]);
    } catch (err: any) {
      console.error('[PostgreSQL] Error saving submission:', err.message);
    }
  }

  async getSubmissionByIdempotencyKey(key: string): Promise<AssignmentSubmission | null> {
    if (!this.pool || !this.connected) return null;

    try {
      const res = await this.pool.query(
        'SELECT * FROM assignment_submissions WHERE idempotency_key = $1 LIMIT 1',
        [key]
      );
      if (res.rows.length === 0) return null;
      const row = res.rows[0];
      return {
        id: row.id,
        assignmentId: row.assignment_id,
        studentId: row.student_id,
        studentName: row.student_name,
        idempotencyKey: row.idempotency_key,
        submittedAt: Number(row.submitted_at),
        solutionText: row.solution_text,
        solutionCode: row.solution_code,
        files: typeof row.files === 'string' ? JSON.parse(row.files) : row.files,
        version: row.version,
        versionHistory: typeof row.version_history === 'string' ? JSON.parse(row.version_history) : row.version_history,
        receiptHash: row.receipt_hash,
        status: row.status,
        serverReceiptId: row.server_receipt_id
      };
    } catch (err: any) {
      console.error('[PostgreSQL] Error checking submission by key:', err.message);
      return null;
    }
  }

  // --- CAS Files ---
  async saveCASFile(file: CASFile): Promise<void> {
    if (!this.pool || !this.connected) return;

    const query = `
      INSERT INTO cas_files (hash, name, mime_type, size_bytes, author_id, data_uri, uploaded_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (hash) DO NOTHING;
    `;

    try {
      await this.pool.query(query, [
        file.hash,
        file.name,
        file.mimeType,
        file.sizeBytes,
        file.authorId,
        file.dataUri || null,
        file.uploadedAt
      ]);
    } catch (err: any) {
      console.error('[PostgreSQL] Error saving CAS file:', err.message);
    }
  }

  async getCASFile(hash: string): Promise<CASFile | null> {
    if (!this.pool || !this.connected) return null;

    try {
      const res = await this.pool.query('SELECT * FROM cas_files WHERE hash = $1 LIMIT 1', [hash]);
      if (res.rows.length === 0) return null;
      const row = res.rows[0];
      return {
        hash: row.hash,
        name: row.name,
        mimeType: row.mime_type,
        sizeBytes: row.size_bytes,
        uploadedAt: Number(row.uploaded_at),
        authorId: row.author_id,
        dataUri: row.data_uri
      };
    } catch (err: any) {
      console.error('[PostgreSQL] Error fetching CAS file:', err.message);
      return null;
    }
  }

  // --- Audit Ledger ---
  async appendAuditBlock(block: AuditBlock): Promise<void> {
    if (!this.pool || !this.connected) return;

    const query = `
      INSERT INTO audit_ledger (block_index, timestamp, action, entity_id, author_id, prev_hash, payload_hash, hash)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (block_index) DO NOTHING;
    `;

    try {
      await this.pool.query(query, [
        block.blockIndex,
        block.timestamp,
        block.action,
        block.entityId,
        block.authorId,
        block.prevHash,
        block.payloadHash,
        block.hash
      ]);
    } catch (err: any) {
      console.error('[PostgreSQL] Error recording audit block:', err.message);
    }
  }

  // --- Durable Full-State Snapshot Sync ---
  async saveStateSnapshot(key: string, payload: unknown): Promise<void> {
    if (!this.pool || !this.connected) return;
    try {
      await this.pool.query(
        `INSERT INTO edusync_state_snapshots (key, payload, updated_at)
         VALUES ($1, $2::jsonb, $3)
         ON CONFLICT (key) DO UPDATE SET
           payload = EXCLUDED.payload,
           updated_at = EXCLUDED.updated_at`,
        [key, JSON.stringify(payload), Date.now()]
      );
    } catch (err: any) {
      console.error('[PostgreSQL] Error saving state snapshot:', err.message);
    }
  }

  async loadStateSnapshot<T = any>(key: string): Promise<T | null> {
    if (!this.pool || !this.connected) return null;
    try {
      const res = await this.pool.query(
        'SELECT payload FROM edusync_state_snapshots WHERE key = $1 LIMIT 1',
        [key]
      );
      if (res.rows.length === 0) return null;
      const raw = res.rows[0].payload;
      return (typeof raw === 'string' ? JSON.parse(raw) : raw) as T;
    } catch (err: any) {
      console.error('[PostgreSQL] Error loading state snapshot:', err.message);
      return null;
    }
  }

  async close(): Promise<void> {
    if (this.pool) {
      await this.pool.end();
    }
  }
}

export const postgresService = new PostgresService();
