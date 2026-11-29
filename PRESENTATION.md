# 🎤 Future Forge Hackathon: 15-Minute Presentation Script & Slide Guide

**Event:** The Solo Hackathon — Future Forge 2026  
**Venue:** Block D, Mirai School of Technology, Jagannath University Sitapura Campus, Jaipur  
**Student:** Arman Sharma  
**Evaluation Panel:**  
- Prof. Deepika Bhansali (Faculty of Web Development)  
- Prof. Nishant Singh (Faculty of Data Structures & Algorithms)  
**Slot Length:** 15 Minutes (5 Min Slides • 5 Min Live Demo • 5 Min Q&A)  
**Slide Limit:** Strictly 7 Slides  

---

## ⏱️ Recommended Timing Breakdown

| Section | Duration | Key Focus |
| :--- | :--- | :--- |
| **Slides 1–3: Introduction & Architecture** | 2.5 mins | Context, offline failures, 3-tier architecture |
| **Slides 4–6: Persistence & CRDT Algorithms** | 2.5 mins | IndexedDB, RGA Tree CRDT, Lamport Clocks, Web stack |
| **Slide 7 & Live Demo** | 5 mins | Offline twist simulation, exam submission, receipt verification |
| **Panel Q&A & Code Inspection** | 5 mins | Rigorous proofs, 11/11 tests, mathematical invariants |

---

## 📑 Slide-by-Slide Presentation Guide

### Slide 1: Project Introduction & Team Details
- **Spoken Talking Points:**
  > *"Respected faculty members, Prof. Deepika Bhansali and Prof. Nishant Singh, good afternoon. I am Arman Sharma, a solo participant in Future Forge 2026.*  
  > *Today, I present **EduSync: Offline-First Distributed Learning Infrastructure**, tackling the 'Very Hard' problem statement under the EduTech track.*  
  > *Our mission is simple yet critical: enable students in disconnected, rural, or low-bandwidth environments to access courses, take exams, and collaborate in real-time without losing a single character of work when internet connectivity vanishes."*

---

### Slide 2: Problem Understanding & Proposed Solution
- **Spoken Talking Points:**
  > *"Conventional Web 2.0 applications rely on an active TCP connection. When internet fails:*  
  > *1. In-progress exams crash, losing typed answers.*  
  > *2. Document collaboration relies on **Last-Write-Wins (LWW)**, which silently destroys hours of work when two students save concurrently.*  
  > *3. Flaky 2G connections trigger duplicate submissions and double-grading errors.*  
  > ***EduSync's Solution:*** *We shift from centralized server authority to a local-first decentralized model. The application executes 100% locally in browser IndexedDB, queues mutations in a durable outbox with exponential backoff, and resolves multi-student concurrent edits through commutative CRDT mathematics."*

---

### Slide 3: System Architecture Diagram
- **Spoken Talking Points:**
  > *"Our architecture consists of three decoupled layers:*  
  > *1. **Client Storage Layer:** Powered by IndexedDB and Service Worker caching, providing instant sub-millisecond local reads and writes.*  
  > *2. **Resilient Outbox Sync Engine:** Decouples user actions from network availability. Every action is assigned an immutable UUIDv7 idempotency token.*  
  > *3. **Server Convergence Engine:** Built on Node.js and WebSockets with an immutable SHA-256 hash-chain ledger that guarantees idempotency and tamper-evident audit trails."*

---

### Slide 4: Offline-First Functionality & Local Persistence
*(Key slide for Prof. Deepika Bhansali — Web Development)*
- **Spoken Talking Points:**
  > *"Prof. Deepika, looking at the web engineering side:*  
  > *We designed a 5-store IndexedDB schema (`lessons`, `exams`, `outbox`, `examDrafts`, and `crdtDocs`).*  
  > *During exams, our system performs continuous keypress autosaves to IndexedDB, surviving sudden laptop shutdowns.*  
  > *We also engineered a client-side anti-cheat proctor that monitors window focus blur and visibility change events, signing every anomaly locally with SHA-256.*  
  > *Network retries use exponential backoff with randomized jitter to prevent thundering herd problems when power or connectivity returns."*

---

### Slide 5: Synchronisation & Conflict-Resolution Mechanism
*(Key slide for Prof. Nishant Singh — DSA & Algorithms)*
- **Spoken Talking Points:**
  > *"Prof. Nishant, this addresses the hackathon's **Advanced Twist**: two students editing offline concurrently.*  
  > *We rejected naive text diffing and implemented a **Replicated Growable Array (RGA) CRDT**.*  
  > *Each character insertion is an atomic node with a unique ID `client@clock`, referencing its causal parent.*  
  > *When two offline students insert text at the same position, our deterministic tie-breaker orders nodes by **Lamport Timestamp**, then by **Client ID**.*  
  > *This guarantees the fundamental algebraic monoid properties:*  
  > *1. **Commutativity:** Merge(A, B) = Merge(B, A).*  
  > *2. **Associativity:** Arbitrary multi-peer network partitions reconcile identically.*  
  > *3. **Idempotence:** Replayed packets cause zero side-effects.*  
  > *Furthermore, curriculum sync utilizes a **Merkle Tree**, comparing root hashes in $O(\log N)$ time so only divergent chapters are transferred over 2G."*

---

### Slide 6: Technology Stack & Implementation
- **Spoken Talking Points:**
  > *"Our stack is built strictly with modern web standards:*  
  > *- **Frontend:** React 18, TypeScript, Tailwind CSS, Lucide icons, and native IndexedDB.*  
  > *- **Backend:** Node.js, Express REST APIs, and native WebSockets (`ws`).*  
  > *- **Cryptography:** Pure TypeScript deterministic SHA-256 hash chaining with zero external C-bindings.*  
  > *- **Deployment:** Fully containerized with Docker & Docker Compose.*  
  > *The codebase is organized as a clean monorepo with `@edusync/shared`, `@edusync/server`, and `@edusync/client`."*

---

### Slide 7: Demo, Testing Results & Future Scope
- **Spoken Talking Points:**
  > *"In accordance with the hackathon judging principle: 'Do not award points for claiming scale or security without evidence', we built an automated verification test suite.*  
  > *All **11 out of 11 rigorous distributed tests passed**—proving mathematical commutativity, zero silent work loss, duplicate submission prevention, and tamper detection.*  
  > *Let us now jump straight into the live interactive demonstration."*

---

## 🎬 5-Minute Live Demo Walkthrough Steps

1. **Step 1: The Network Fault Simulator (Top Bar)**
   - Click **"Simulate Disconnect (Go Offline)"**. Show the banner switch to amber with active IndexedDB indication.
   - Adjust the latency slider to 1000ms and packet loss to 25%.

2. **Step 2: The Hackathon Advanced Twist (Collaborative Editor Tab)**
   - Click **"Run Automated Twist Demo"** or manually type offline as Student 1 (Alice) and Student 2 (Bob).
   - Show how both offline states diverged locally.
   - Click **"Reconnect & Reconcile Now"**.
   - Show the merged document: Alice's additions in sky blue and Bob's additions in purple coexist with provenance chips and zero lost text!
   - Switch to the **"Causal DAG & Vector Clocks"** tab to show the vector clock matrix and node predecessor table to Prof. Nishant Singh.

3. **Step 3: Secure Offline Exam Portal (Exams Tab)**
   - Start the exam. Switch tabs or minimize the window twice.
   - Show the live **Proctor Flag counter** update.
   - Click **"Submit Exam"**. Show the generated **Digital Receipt** with SHA-256 client signature and outbox queue status.

4. **Step 4: Cryptographic Ledger Verification (Telemetry Tab)**
   - Copy the receipt ID and click **"Verify Seal"** in the Telemetry tab.
   - Show the instant cryptographic proof verifying block index, payload hash, and parent hash against the server ledger.

5. **Step 5: Run Terminal Test Suite (Proof on Demand)**
   - In terminal, run: `cd server && npm test`.
   - Show the green output: `🏁 TEST RESULTS: 11 PASSED, 0 FAILED`.

---

## 🎯 Anticipated Q&A Answers for the Panel

### Q1 (Prof. Nishant Singh): *"Why use an RGA CRDT tree instead of Operational Transformation (OT) like Google Docs?"*
**Answer:**
> *"OT requires a central, always-online server to transform operations against concurrent operation logs. In an offline-first architecture where multiple peers can remain disconnected for days, OT fails because there is no central sequencer. RGA CRDTs are operationally commutative and state-convergent by mathematical design, making them intrinsically suited for peer-to-peer and offline networks."*

### Q2 (Prof. Deepika Bhansali): *"How does IndexedDB handle quota limits or browser evictions during exams?"*
**Answer:**
> *"In modern browsers, IndexedDB storage allows up to 60-80% of available disk space and is persistent. For exams, our draft payloads are lightweight JSON structures (rarely exceeding 100 KB). Furthermore, our outbox pattern immediately frees completed items once the server issues an acknowledged receipt."*

### Q3 (Both): *"How does EduSync prevent an offline student from modifying their local clock to submit after the deadline?"*
**Answer:**
> *"Every exam submission records two timestamps: client timestamp and server receipt timestamp. More importantly, every answer mutation and proctor event is hash-chained with its predecessor ($H_i = \text{SHA256}(H_{i-1} \parallel \dots)$). When the batch reaches the server, the server verifies the internal continuity of the event chain and validates the total duration against the server's authoritative clock."*
