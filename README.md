# EduSync | Mirai Student Hub Offline-First Infrastructure

> **The Solo Hackathon: Future Forge 2026**  
> **Conducted by:** Tech Club • Mirai School of Technology • Jagannath University Sitapura Campus, Jaipur  
> **Theme:** EduTech  
> **Problem Statement:** EduSync — Offline-First Learning Infrastructure *(Rated "Very Hard")*  
> **Solo Builder:** Arman Sharma (B.Tech Computer Science & Engineering)  
> **Evaluation Panel:** Prof. Deepika Bhansali (Faculty of Web Development) & Prof. Nishant Singh (Faculty of DSA)  
> **Web UI Template:** Aligned with Mirai Student Hub (`hub.msot.org`)

---

## 🌟 Product Mission & Architecture

EduSync is a distributed, offline-first **Learning Management System (LMS)** designed to maintain continuity of education regardless of internet availability. Traditional web platforms crash or discard work the moment connectivity is lost; EduSync turns every student's browser and laptop into a fully autonomous, self-sufficient node.

### Core Modules:
1. **Mirai Student Hub Dashboard (`hub.msot.org` Layout):**
   - Left-hand deep navy navigation sidebar (`#1e3a8a` / `#172554`), user profile chip, active lecture schedules, and attendance metrics (81% Present).
   - Real-world automatic sync indicator: dynamically signals `🟢 Synced` or `🟡 Offline Outbox` with queue depths.
   - 1-click launcher for the strict **7-slide hackathon presentation deck**.

2. **Offline Course Curriculum (`LessonViewer`):**
   - Offline-capable course modules with 1-click **"Download for Offline"** caching into browser IndexedDB.
   - Clean, fully rendered typography (markdown, tables, LaTeX formulas, code snippets).
   - Immutable SHA-256 content checksums guarantee that cached study notes are cryptographically sound.

3. **Offline Assignment Submission & Version DAG (`AssignmentsPortal`):**
   - Students work on lab assignments (DSA, Distributed Systems, Web Development) completely offline.
   - Integrated solution workspace: structured analysis editor + code editor with draft autosave.
   - **Distributed Content-Addressed Storage (CAS):** File attachments are indexed by their SHA-256 hash `H = sha256(content)`, guaranteeing deduplication across all devices.
   - **Version DAG Management:** Revisions track parent pointers (`v1 -> v2 -> v3`), commit messages, and digital receipts.
   - **Cryptographic Submission Receipts:** Submitting offline generates a digital receipt `RCPT-ASGN-...` that is committed to local IndexedDB and automatically replayed to PostgreSQL and Redis upon reconnection.

4. **Real-Time Collaborative Notes (`GroupDocs`):**
   - Natural collaborative document editor powered by a **Replicated Growable Array (RGA) Sequence CRDT**.
   - **Solves the Hackathon Advanced Twist:** Two students editing disconnected branches offline converge deterministically upon reconnection with **zero silent work loss**.
   - Causal tree ordering using Lamport timestamps with deterministic tie-breaking.
   - Contributor attribution colors highlight edits by Arman Sharma, Priya Patel, and Prof. Nishant Singh.

5. **Proctored Offline Examinations (`ExamPortal`):**
   - High-security examination portal running 100% offline.
   - **Hardware Control Seizure:** Fullscreen kiosk lock, Chromium Keyboard Lock API (interception of Cmd+Tab, Esc, Tab, Cmd+W, DevTools), and context menu blocking.
   - **Lockdown Breach Emergency Overlay:** Triggers a Web Audio API buzzer alarm and a 15-second grace countdown if window focus or kiosk mode is lost.
   - Continuous keypress autosave and verifiable digital receipts.

---

## 🔬 Distributed Systems & DSA Implementation

### DSA & Algorithmic Rigor (Prof. Nishant Singh)
- **RGA Sequence CRDT:** Nodes are immutable tuples $\langle \text{id: client@clock},\, \text{lamport},\, \text{parent},\, \text{value},\, \text{tombstone} \rangle$.
- **Strong Eventual Consistency (SEC):** Guarantees commutativity ($\text{Merge}(A, B) \equiv \text{Merge}(B, A)$), associativity, and idempotence.
- **Merkle Tree Differential Sync:** $O(\log N)$ tree comparison detects divergent chunks between local and cloud nodes without transferring redundant data.
- **Content-Addressed Storage (CAS):** Hash-based storage engine with SHA-256 addressing and DAG version linking.

### Web Architecture & Databases (Prof. Deepika Bhansali)
- **PostgreSQL 16 & Redis 7 Layer:**
  - `schema.sql`: Full ACID relational schema for users, coursework, assignments, CAS files, and audit ledgers.
  - Redis: Atomic `SETNX` idempotency filter ($O(1)$ duplicate suppression) and Pub/Sub channel distribution.
  - Graceful fallback: If PostgreSQL or Redis are not running on the local host, the system automatically uses an in-memory & durable file ledger so it never crashes!
- **9-Store IndexedDB Schema:** `lessons`, `exams`, `assignments`, `assignmentDrafts`, `assignmentSubmissions`, `filesCAS`, `crdtDocs`, `examDrafts`, `outbox`.
- **Transactional Outbox Engine:** Background exponential backoff with randomized jitter:
  $$t_{\text{backoff}} = \min(30000,\, 1000 \times 2^{\text{attempts}}) + \text{random}(0, 500\text{ms})$$
- **Tamper-Evident SHA-256 Audit Chain:**
  $$H_i = \text{SHA-256}(H_{i-1} \parallel \text{index} \parallel \text{action} \parallel \text{entityId} \parallel \text{payloadHash} \parallel \text{timestamp})$$

---

## 🧪 Empirical Verification Suite (19 / 19 Tests Passed)

To verify all claims mathematically:

```bash
cd server && npm test
```

```
======================================================
🧪 EDUSYNC VERIFIABLE PROOF SUITE
Rigorous algorithmic & distributed systems validation
======================================================

🔬 TEST 1: Advanced Twist - Two Offline Students Reconciling Without Loss
  ✅ PASS: Student A has independent offline state without Student B data
  ✅ PASS: Student B has independent offline state without Student A data
  ✅ PASS: Strong Eventual Consistency (SEC): Replicas converged to exact identical state
  ✅ PASS: Zero Silent Work Loss: Both offline students work is fully preserved
  ✅ PASS: Commutativity: Order of operation arrival does not change output
  ✅ PASS: Idempotence: Replaying already-applied operations does not duplicate characters

🔬 TEST 2: Network Flakiness & Idempotent Submission Deduplication
  ✅ PASS: First submission accepted into cryptographic ledger
  ✅ PASS: All 4 duplicate network retries detected and served identical receipt without double-submission

🔬 TEST 3: Cryptographic Audit Hash-Chain Integrity Verification
  ✅ PASS: Audit chain contains Genesis block + submission block
  ✅ PASS: Every block in the distributed audit ledger cryptographically validates its predecessor
  ✅ PASS: Tamper Detection: Changing any historical field invalidates SHA-256 seal immediately

🔬 TEST 4: Distributed Content-Addressed Storage (CAS) & Version DAG Management
  ✅ PASS: CAS file SHA-256 integrity strictly matches raw content
  ✅ PASS: CAS file successfully persisted and retrieved by content hash
  ✅ PASS: CAS De-duplication: Identical content produces identical address regardless of filename
  ✅ PASS: Version DAG: v2 links to parent hash of v1
  ✅ PASS: Version incrementation tracked correctly

🔬 TEST 5: Offline Assignment Submission & Multi-Version Receipts
  ✅ PASS: Assignment submission processed into ledger with verifiable receipt
  ✅ PASS: Receipt format follows cryptographic standard
  ✅ PASS: Duplicate assignment submission safely deduplicated without state mutation

======================================================
🏁 TEST RESULTS: 19 PASSED, 0 FAILED
======================================================
```

---

## 🚀 Running the Project

### Standalone (Zero Configuration):
```bash
# 1. Install dependencies
npm install

# 2. Build shared, client, and server
cd shared && npm run build
cd ../client && npm run build
cd ../server && npm run build

# 3. Start production server
node server/dist/index.js
```
Open **`http://localhost:4000`** in any browser.

### Docker Compose (Full Stack with PostgreSQL 16 & Redis 7):
```bash
docker compose up --build
```
Open **`http://localhost:4000`**.
