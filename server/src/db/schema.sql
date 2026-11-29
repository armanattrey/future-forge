-- ====================================================================
-- EduSync Offline-First Learning Infrastructure: PostgreSQL Schema
-- Theme: EduTech (Mirai School of Technology)
-- Guarantees ACID durability, cryptographic auditability, and CAS storage
-- ====================================================================

-- 1. Users & Role Access Control
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  unique_id VARCHAR(64) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  email_verified BOOLEAN NOT NULL DEFAULT false,
  email_verification_method VARCHAR(32) DEFAULT 'PENDING',
  email_verified_at BIGINT,
  google_sub VARCHAR(128),
  role VARCHAR(32) NOT NULL DEFAULT 'student',
  batch VARCHAR(64) DEFAULT 'BTECH · 2026–30',
  department VARCHAR(255),
  title VARCHAR(255),
  salt VARCHAR(64),
  password_hash VARCHAR(128),
  active BOOLEAN NOT NULL DEFAULT true,
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  accessibility JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by VARCHAR(64),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS unique_id VARCHAR(64);
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verification_method VARCHAR(32) DEFAULT 'PENDING';
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at BIGINT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub VARCHAR(128);
ALTER TABLE users ADD COLUMN IF NOT EXISTS department VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS title VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS salt VARCHAR(64);
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(128);
ALTER TABLE users ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS permissions JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS accessibility JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS created_by VARCHAR(64);

-- 2. Courses & Lessons
CREATE TABLE IF NOT EXISTS courses (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(32) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS lessons (
  id VARCHAR(64) PRIMARY KEY,
  course_id VARCHAR(64) REFERENCES courses(id) ON DELETE CASCADE,
  module_id VARCHAR(64) NOT NULL,
  module_title VARCHAR(255) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  content_markdown TEXT NOT NULL,
  estimated_minutes INT DEFAULT 30,
  checksum VARCHAR(64) NOT NULL,
  last_updated TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Assignments
CREATE TABLE IF NOT EXISTS assignments (
  id VARCHAR(64) PRIMARY KEY,
  course_code VARCHAR(32) NOT NULL,
  course_title VARCHAR(255) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  due_date VARCHAR(64) NOT NULL,
  total_marks INT NOT NULL DEFAULT 100,
  instructions JSONB NOT NULL DEFAULT '[]'::jsonb,
  starter_code TEXT,
  starter_filename VARCHAR(128),
  reference_files JSONB NOT NULL DEFAULT '[]'::jsonb,
  version INT NOT NULL DEFAULT 1,
  checksum VARCHAR(64) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Content-Addressed Storage (CAS)
CREATE TABLE IF NOT EXISTS cas_files (
  hash VARCHAR(64) PRIMARY KEY, -- SHA-256 content address
  name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(128) NOT NULL,
  size_bytes INT NOT NULL,
  author_id VARCHAR(64) NOT NULL,
  data_uri TEXT,
  uploaded_at BIGINT NOT NULL
);

-- 5. Assignment Submissions (with Version History and Idempotency)
CREATE TABLE IF NOT EXISTS assignment_submissions (
  id VARCHAR(64) PRIMARY KEY,
  assignment_id VARCHAR(64) NOT NULL REFERENCES assignments(id),
  student_id VARCHAR(64) NOT NULL,
  student_name VARCHAR(255) NOT NULL,
  idempotency_key VARCHAR(128) UNIQUE NOT NULL,
  submitted_at BIGINT NOT NULL,
  solution_text TEXT NOT NULL,
  solution_code TEXT,
  files JSONB NOT NULL DEFAULT '[]'::jsonb,
  version INT NOT NULL DEFAULT 1,
  version_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  receipt_hash VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'ACCEPTED',
  server_receipt_id VARCHAR(128) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_submissions_assignment_student 
ON assignment_submissions (assignment_id, student_id);

CREATE INDEX IF NOT EXISTS idx_submissions_idempotency 
ON assignment_submissions (idempotency_key);

-- 6. Cryptographic Audit Ledger (Tamper-Evident SHA-256 Hash Chain)
CREATE TABLE IF NOT EXISTS audit_ledger (
  block_index INT PRIMARY KEY,
  timestamp BIGINT NOT NULL,
  action VARCHAR(64) NOT NULL,
  entity_id VARCHAR(128) NOT NULL,
  author_id VARCHAR(64) NOT NULL,
  prev_hash VARCHAR(64) NOT NULL,
  payload_hash VARCHAR(64) NOT NULL,
  hash VARCHAR(64) NOT NULL
);

-- 7. Full Durable Ledger Snapshot (for seamless Render / cloud restarts)
CREATE TABLE IF NOT EXISTS edusync_state_snapshots (
  key VARCHAR(64) PRIMARY KEY,
  payload JSONB NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ledger_action 
ON audit_ledger (action);

-- 7. CRDT Documents & State
CREATE TABLE IF NOT EXISTS crdt_documents (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  vector_clock JSONB NOT NULL DEFAULT '{}'::jsonb,
  version INT NOT NULL DEFAULT 1,
  nodes JSONB NOT NULL DEFAULT '{}'::jsonb,
  root_order JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_modified BIGINT NOT NULL
);
