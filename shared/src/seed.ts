import { Lesson, Exam, Assignment } from './types.js';
import { sha256 } from './crypto.js';
import { createCASFile } from './cas.js';

export const SEED_LESSONS: Lesson[] = [
  {
    id: 'lesson-101',
    moduleId: 'mod-1',
    moduleTitle: 'Module 1: Distributed Foundations',
    title: 'Logical Time, Lamport Timestamps & Vector Clocks',
    description: 'Master causal ordering in distributed systems without relying on synchronized physical wall clocks.',
    estimatedMinutes: 25,
    checksum: sha256('Logical Time, Lamport Timestamps & Vector Clocks content v2'),
    offlineAvailable: true,
    lastUpdated: '2026-11-16T12:00:00Z',
    resources: [
      {
        id: 'res-1',
        title: 'Lamport Timestamps Specification Sheet (PDF)',
        type: 'pdf',
        url: '/resources/lamport_spec.pdf',
        sizeBytes: 248000,
        sha256Checksum: sha256('spec_sheet_bytes_v1'),
        pages: 3,
        content: `# Leslie Lamport: Time, Clocks, and the Ordering of Events in a Distributed System

**Standard Technical Specification & Academic Reference**
*Mirai School of Technology • Distributed Systems Research Series*

## 1. Abstract
The concept of one event happening before another in a distributed system is examined, and is shown to define a partial ordering of the events. A distributed algorithm is presented for synchronizing a system of logical clocks which can be used to totally order the events.

## 2. The Partial Ordering
A distributed system consists of a collection of distinct processes which are spatially separated, and which communicate with one another by exchanging messages. A system is distributed if the message transmission delay is not negligible compared to the time between events in a single process.

We define the **"happened before"** relation (denoted by $\\to$) on the set of events of a system:
1. If $a$ and $b$ are events in the same process, and $a$ comes before $b$, then $a \\to b$.
2. If $a$ is the sending of a message by one process and $b$ is its receipt by another process, then $a \\to b$.
3. If $a \\to b$ and $b \\to c$ then $a \\to c$.

Two distinct events $a$ and $b$ are said to be **concurrent** ($a \\parallel b$) if neither $a \\to b$ nor $b \\to a$.

## 3. Logical Clocks Condition
We define a clock $C_i$ for each process $P_i$ to be a function which assigns a number $C_i(a)$ to any event $a$ in that process.

**Clock Condition:** For any events $a, b$:
$$\\text{if } a \\to b \\implies C(a) < C(b)$$

To satisfy this condition:
- **Rule 1 (IR1):** Each process $P_i$ increments $C_i$ between any two successive events:
  $$C_i = C_i + 1$$
- **Rule 2 (IR2):** If event $a$ is the sending of a message $m$ with timestamp $T_m = C_i(a)$, then the receiving process $P_j$ upon receiving $m$ sets:
  $$C_j = \\max(C_j, T_m) + 1$$

## 4. Implementation Notes for Disconnected Replicas
In offline environments where student devices make mutations while isolated, each edit is tagged with its local logical clock. When reconnected, events are partially ordered without requiring synchronized physical clocks.`
      },
      {
        id: 'res-2',
        title: 'Vector Clock Matrix Algorithm (Python Code)',
        type: 'code',
        url: '/resources/vector_clock.py',
        sizeBytes: 14500,
        sha256Checksum: sha256('vector_code_bytes_v1'),
        content: `"""
Vector Clock Implementation for Distributed Systems
Mirai School of Technology • CS-302 Distributed Systems Lab
"""
from typing import List, Dict, Optional

class VectorClock:
    def __init__(self, process_id: str, num_nodes: int = 3):
        self.process_id = process_id
        self.clock: Dict[str, int] = {f"node_{i}": 0 for i in range(num_nodes)}
        if process_id not in self.clock:
            self.clock[process_id] = 0

    def local_event(self) -> Dict[str, int]:
        """Advance local logical clock on mutation."""
        self.clock[self.process_id] += 1
        return dict(self.clock)

    def send_message(self) -> Dict[str, int]:
        """Increment local clock and attach timestamp vector to message."""
        self.clock[self.process_id] += 1
        return dict(self.clock)

    def receive_message(self, remote_vector: Dict[str, int]) -> Dict[str, int]:
        """Merge incoming vector clock using pairwise maximum."""
        for node_id, remote_val in remote_vector.items():
            current_val = self.clock.get(node_id, 0)
            self.clock[node_id] = max(current_val, remote_val)
        self.clock[self.process_id] += 1
        return dict(self.clock)

    @staticmethod
    def compare(v1: Dict[str, int], v2: Dict[str, int]) -> str:
        """Returns: 'BEFORE', 'AFTER', 'EQUAL', or 'CONCURRENT'."""
        less = False
        greater = False
        all_keys = set(v1.keys()).union(set(v2.keys()))
        for k in all_keys:
            c1 = v1.get(k, 0)
            c2 = v2.get(k, 0)
            if c1 < c2:
                less = True
            elif c1 > c2:
                greater = True
        
        if less and not greater:
            return "BEFORE"
        elif greater and not less:
            return "AFTER"
        elif not less and not greater:
            return "EQUAL"
        return "CONCURRENT"

# Example Unit Tests
if __name__ == "__main__":
    node_a = VectorClock("node_0")
    node_b = VectorClock("node_1")
    
    # Event on node A
    node_a.local_event()
    msg = node_a.send_message()
    
    # Node B receives message from Node A
    node_b.receive_message(msg)
    
    assert VectorClock.compare(msg, node_b.clock) == "BEFORE"
    print("Vector clock comparison verified successfully!")
`
      }
    ],
    contentMarkdown: `## 1. Physical Time vs Logical Time

In distributed educational environments where student devices intermittently disconnect from the internet, physical clock time cannot be trusted. Clock drift, NTP synchronization delays, leap seconds, and network latency prevent nodes from agreeing on a physical event order.

---

## 2. The Happened-Before Relation (a → b)

Leslie Lamport formulated the fundamental causal ordering rules:

- **Local Sequencing:** If event $a$ and event $b$ occur within the same local node and $a$ occurs prior to $b$, then $a \\to b$.
- **Message Causality:** If event $a$ is the sending of a message and event $b$ is the arrival of that message, then $a \\to b$.
- **Transitivity:** If $a \\to b$ and $b \\to c$, then $a \\to c$.

If neither $a \\to b$ nor $b \\to a$ holds, then $a$ and $b$ are mathematically **concurrent** ($a \\parallel b$).

---

## 3. Vector Clocks Algorithm

For a system of $N$ participating nodes, each node $i$ maintains a clock vector $V_i$ of length $N$:

1. **Local Mutation:** On node $i$, advance local clock:
   $$V_i[i] = V_i[i] + 1$$
2. **Message Attachment:** When sending message $m$, node $i$ includes its vector $V_i$.
3. **Reconciliation on Receipt:** Upon receiving vector $V_{msg}$:
   $$V_i[k] = \\max(V_i[k], V_{msg}[k]) \\quad \\forall k$$
   $$V_i[i] = V_i[i] + 1$$

---

## 4. Offline Implication for Collaborative Learning

When two students edit shared course documents while offline, their vector clocks are **concurrent** ($V_A \\parallel V_B$). Because neither edit causally precedes the other, a traditional database write would overwrite one with Last-Write-Wins. EduSync avoids this through Conflict-Free Replicated Data Types (CRDTs).`
  },
  {
    id: 'lesson-102',
    moduleId: 'mod-1',
    moduleTitle: 'Module 1: Distributed Foundations',
    title: 'Conflict-Free Replicated Data Types (CRDTs)',
    description: 'Explore state-based (CvRDT) and operation-based (CmRDT) structures that guarantee Strong Eventual Consistency.',
    estimatedMinutes: 30,
    checksum: sha256('Conflict-Free Replicated Data Types (CRDTs) content v2'),
    offlineAvailable: true,
    lastUpdated: '2026-11-16T12:00:00Z',
    resources: [
      {
        id: 'res-3',
        title: 'RGA Tree Linearization Flowchart & Specification (PDF)',
        type: 'pdf',
        url: '/resources/crdt_rga.pdf',
        sizeBytes: 512000,
        sha256Checksum: sha256('crdt_flowchart_v1'),
        pages: 2,
        content: `# Replicated Growable Array (RGA) Sequence CRDT

**Conflict-Free Replicated Data Type for Collaborative Offline Text**

## 1. Overview
The Replicated Growable Array (RGA) is an operation-based sequence CRDT that guarantees **Strong Eventual Consistency (SEC)** across distributed replicas with zero central coordination.

## 2. Node Data Structure
Each character or block is an immutable node:
- **id:** Formatted as \`client@clock\` (e.g. \`studentA@4\`)
- **lamport:** Logical timestamp integer
- **client:** Unique client identifier
- **parent:** Pointer to the causal predecessor node (\`null\` for root)
- **value:** The character or block string payload
- **tombstone:** Boolean flag indicating whether the character is soft-deleted

## 3. Sibling Tie-Breaking Protocol
When two concurrent offline edits share the same parent node:
1. Compare Lamport Timestamps: The node with the higher Lamport clock is ordered first.
2. If Lamport clocks are equal, compare Client Identifiers lexicographically.
3. This total ordering ensures every offline replica arrives at identical visible text upon synchronization.

## 4. Tombstone Deletion Guarantee
When a student deletes text offline, the node's \`tombstone\` flag is marked \`true\`. The node remains in the causal DAG tree to anchor other students' concurrent edits, preventing broken pointer exceptions.`
      }
    ],
    contentMarkdown: `## 1. Why Traditional Sync Destroys Student Work

Traditional web applications rely on pessimistic locking (impossible while offline) or destructive **Last-Write-Wins (LWW)**.

> **Scenario:** Student 1 spends 45 minutes offline drafting an algorithm. Student 2 corrects a minor punctuation typo on another line. When both reconnect, the second submission overwrites the file—silently deleting 45 minutes of student work!

---

## 2. Strong Eventual Consistency (SEC)

CRDTs satisfy three essential algebraic properties:

- **Commutativity:** Operations can arrive in any order:
  $$\\text{Merge}(A, B) = \\text{Merge}(B, A)$$
- **Associativity:** Partition merges are order-independent:
  $$(A + B) + C = A + (B + C)$$
- **Idempotence:** Replaying network retries produces zero side-effects:
  $$\\text{Apply}(op) + \\text{Apply}(op) = \\text{Apply}(op)$$

---

## 3. Replicated Growable Array (RGA) Implementation

EduSync linearizes document sequences using an RGA causal tree:

- Every character or block is an immutable node:
  $$\\text{Node} = \\langle \\text{id: client@clock},\\, \\text{lamport},\\, \\text{parent},\\, \\text{value},\\, \\text{tombstone} \\rangle$$
- Deterministic total ordering: Higher Lamport clock wins; on tie, lexicographical client ID breaks the tie.
- Deletions set \`tombstone = true\` without destroying causal predecessor links.`
  },
  {
    id: 'lesson-103',
    moduleId: 'mod-2',
    moduleTitle: 'Module 2: Resilient Client Architectures',
    title: 'The Outbox Pattern, IndexedDB & Idempotent Sync',
    description: 'Designing rock-solid client architectures that survive airplane mode, flaky 2G, and sudden device restarts.',
    estimatedMinutes: 20,
    checksum: sha256('The Outbox Pattern, IndexedDB & Idempotent Sync content v2'),
    offlineAvailable: true,
    lastUpdated: '2026-11-16T12:00:00Z',
    resources: [],
    contentMarkdown: `## 1. The Offline-First Storage Contract

In an offline-first learning system, network connectivity is treated as an opportunistic enhancement, not a prerequisite.

1. **Local Write First:** Every user action (exam answers, document edits) commits to **IndexedDB** before acknowledging the UI.
2. **Durable Outbox Queue:** Mutations enter an outbox queue with status \`QUEUED\`.
3. **Automatic Background Sync:** As soon as connectivity is detected, the outbox flushes automatically.

---

## 2. Idempotency Keys (UUIDv7 + Hash)

Network flakiness causes dropped response packets even when a request successfully reached the server. To avoid duplicate grading:

- The client generates an immutable **Idempotency Key**:
  $$\\text{IDEMP}-\\text{studentId}-\\text{examId}-\\text{timestamp}$$
- If a reconnecting client retransmits the submission, the server recognizes the key, suppresses duplicate writes, and serves the original receipt.

---

## 3. Cryptographic Tamper-Evidence

To prevent offline students from altering exams post-deadline:
$$H_i = \\text{SHA-256}(H_{i-1} \\parallel \\text{index} \\parallel \\text{answers} \\parallel \\text{timestamp})$$
Every submission generates a verifiable digital receipt stored in an immutable audit ledger.`
  }
];

export const SEED_EXAMS: Exam[] = [
  {
    id: 'exam-final-2026',
    title: 'CS-402: Distributed Systems & Algorithmic Engineering',
    subject: 'Computer Science & Engineering',
    durationMinutes: 15,
    totalMarks: 30,
    instructions: [
      'This examination runs 100% offline using EduSync Local Engine.',
      'All answers are locally persisted to IndexedDB with automatic integrity seals.',
      'Tab switches, window focus loss, and developer console events are logged into the tamper-proof proctor chain.',
      'Upon reconnection, your submission will sync idempotently with zero duplicate submission risk.'
    ],
    checksum: sha256('CS-402 Distributed Systems Exam 2026 spec'),
    isLocked: false,
    isPractice: false,
    passingMarks: 15,
    version: 1,
    questions: [
      {
        id: 'q1',
        prompt: 'In a distributed system, why is physical clock synchronization (e.g., NTP) insufficient for establishing causal event order across disconnected mobile devices?',
        type: 'multiple_choice',
        options: [
          'NTP packets are too large for mobile bandwidth.',
          'Clock drift, network latency jitter, and leap seconds prevent a reliable total causal ordering without logical clocks.',
          'Mobile devices lack internal hardware oscillators.',
          'TCP protocol prevents timestamp inspection.'
        ],
        correctOptionIndex: 1,
        marks: 5
      },
      {
        id: 'q2',
        prompt: 'Consider two concurrent offline edits on an educational document. Edit A has Lamport clock 4, Client ID "Student_A". Edit B has Lamport clock 4, Client ID "Student_B". How does EduSync RGA CRDT guarantee deterministic total ordering without a central server?',
        type: 'multiple_choice',
        options: [
          'It drops Edit B silently (First-Write-Wins).',
          'It prompts both students to manually resolve the diff with git merge conflicts.',
          'It applies a deterministic tie-breaker (comparing Lamport clock first, then lexicographical client ID), ensuring identical order on all replicas.',
          'It randomizes the order on each device.'
        ],
        correctOptionIndex: 2,
        marks: 5
      },
      {
        id: 'q3',
        prompt: 'Which mathematical properties must a Conflict-Free Replicated Data Type (CRDT) merge operation satisfy to guarantee Strong Eventual Consistency (SEC)?',
        type: 'multiple_choice',
        options: [
          'Linearity, Homogeneity, and Differentiability.',
          'Commutativity (A + B = B + A), Associativity ((A + B) + C = A + (B + C)), and Idempotence (A + A = A).',
          'Transitivity, Symmetry, and Reflexivity only.',
          'Asynchrony and Zero-Knowledge proofs.'
        ],
        correctOptionIndex: 1,
        marks: 5
      },
      {
        id: 'q4',
        prompt: 'Explain the mechanism of the Outbox Pattern and Idempotency Keys in preventing duplicate assignment submissions when an offline student reconnects on a flaky network connection.',
        type: 'short_answer',
        marks: 15
      }
    ]
  },
  {
    id: 'prac-101',
    title: 'Practice Test: Distributed Consensus & Fault Tolerance',
    subject: 'Computer Science (Self-Paced Practice)',
    durationMinutes: 20,
    totalMarks: 20,
    instructions: [
      'Self-paced practice assessment: Take anytime to benchmark your understanding.',
      'No kiosk lockdown or keyboard seizure enforced.',
      'Instant grading and explanatory answer feedback available upon completion.'
    ],
    checksum: sha256('Practice Test Distributed Consensus spec v1'),
    isLocked: false,
    isPractice: true,
    passingMarks: 10,
    version: 1,
    questions: [
      {
        id: 'pq1',
        prompt: 'In Content-Addressed Storage (CAS), what serves as the unique identifier for a file payload?',
        type: 'multiple_choice',
        options: [
          'The hierarchical Unix folder path (/var/data/...)',
          'The cryptographic SHA-256 hash of its byte content',
          'A sequentially incrementing auto-increment integer ID',
          'The client IP address and port number'
        ],
        correctOptionIndex: 1,
        marks: 5
      },
      {
        id: 'pq2',
        prompt: 'What time complexity does a binary Merkle Tree provide for detecting differential changes between two replicas of size N?',
        type: 'multiple_choice',
        options: [
          'O(N^2)',
          'O(N)',
          'O(log N)',
          'O(1) in all cases'
        ],
        correctOptionIndex: 2,
        marks: 5
      },
      {
        id: 'pq3',
        prompt: 'Why do sequence CRDTs like RGA use tombstones instead of immediately deleting nodes from memory?',
        type: 'multiple_choice',
        options: [
          'To increase memory consumption deliberately.',
          'To serve as causal parent anchors for concurrent offline edits arriving later from peers.',
          'Because JavaScript arrays cannot resize dynamically.',
          'Tombstones are required by the HTTP 1.1 specification.'
        ],
        correctOptionIndex: 1,
        marks: 5
      },
      {
        id: 'pq4',
        prompt: 'What is the role of an Idempotency Key in an offline-first learning system?',
        type: 'multiple_choice',
        options: [
          'Encrypts student passwords in transit.',
          'Ensures that retried submissions over flaky networks execute at most once on the server.',
          'Speeds up GPU shader rendering.',
          'Allocates memory buffers in WebAssembly.'
        ],
        correctOptionIndex: 1,
        marks: 5
      }
    ]
  }
];

export const INITIAL_COLLAB_DOC = {
  id: 'doc-dist-sys-research',
  title: 'EduSync: Collaborative Research on Disconnected Learning',
  initialContent: 'EduSync Distributed Systems Research Group.\n\nAbstract: Rural and intermittent connectivity environments face severe challenges in delivering uninterrupted education. Traditional web architectures fail immediately when TCP connection terminates.'
};

export const SEED_ASSIGNMENTS: Assignment[] = [
  {
    id: 'asgn-101',
    courseCode: 'CS-302',
    courseTitle: 'Distributed Systems & Cloud Computing',
    title: 'Assignment 1: Distributed Vector Clocks & CRDT Sequence Reconciliation',
    description: 'Implement a causal tree / RGA sequence CRDT capable of offline concurrent edits across two disconnected student nodes. Your code must guarantee commutativity and convergence upon reconnection.',
    dueDate: '2026-11-20T23:59:59Z',
    totalMarks: 100,
    instructions: [
      'Download or inspect the starter TypeScript module crdt_reconcile.ts.',
      'Implement the merge function satisfying Commutativity, Associativity, and Idempotence.',
      'Generate a SHA-256 CAS hash for your solution code and submit before cutoff.',
      'Offline submission is fully supported: work disconnected, submit, and your cryptographic receipt will sync automatically when reconnected.'
    ],
    starterFilename: 'crdt_reconcile.ts',
    starterCode: `/**
 * EduSync Distributed Systems Lab: RGA CRDT Implementation
 * Evaluated by: Prof. Nishant Singh & Deepika Bhansali
 */

export interface CRDTNode {
  id: string; // client@clock
  lamport: number;
  client: string;
  parent: string | null;
  value: string;
  tombstone: boolean;
}

export function reconcileNodes(localNodes: CRDTNode[], remoteNodes: CRDTNode[]): CRDTNode[] {
  // TODO: Implement deterministic tie-breaking by Lamport clock and Client ID
  const map = new Map<string, CRDTNode>();
  for (const n of localNodes) map.set(n.id, n);
  for (const n of remoteNodes) {
    if (!map.has(n.id)) {
      map.set(n.id, n);
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    if (a.lamport !== b.lamport) return a.lamport - b.lamport;
    return a.client.localeCompare(b.client);
  });
}
`,
    referenceFiles: [
      createCASFile(
        'RGA_CRDT_Specification.pdf',
        `# Replicated Growable Array (RGA) Formal Specification

**Department of Computer Science & Engineering • Distributed Systems Lab**
*Course: CS-402 Distributed Systems*

---

## 1. Abstract
The Replicated Growable Array (RGA) is an operation-based sequence CRDT that guarantees **Strong Eventual Consistency (SEC)** without central consensus. This specification defines the node payload format, causal predecessor tracking, and deterministic sibling tie-breaking rules.

## 2. Formal Data Model
Every element in the linearized document is represented as an immutable vertex v:
- **id:** client@clock (e.g. studentA@4)
- **lamport:** Logical timestamp integer
- **parent:** Causal predecessor pointer (null for root)
- **value:** Character or block payload
- **tombstone:** Boolean flag indicating soft deletion

### Node Invariants:
1. **Uniqueness:** No two distinct nodes share the same id.
2. **Acyclicity:** The causal parent pointers form a directed tree rooted at root.
3. **Monotonicity:** For any node v with parent u, lamport(v) > lamport(u).

## 3. Sibling Tie-Breaking Protocol
When two concurrent operations v1 and v2 share the same parent:
1. **Primary Ordering:** If lamport(v1) > lamport(v2), then v1 precedes v2.
2. **Secondary Ordering:** If lamport(v1) == lamport(v2), order lexicographically by client ID.
3. This guarantees that all replicas linearize identical sequences regardless of arrival order.

## 4. Tombstone Deletion Guarantee
Deletions soft-delete nodes by setting tombstone = true. Tombstones remain in the causal tree to anchor concurrent edits from disconnected peers, preventing dangling pointer anomalies.`,
        'application/pdf',
        'faculty-nishant'
      )
    ],
    version: 1,
    checksum: sha256('Assignment 1: Distributed Vector Clocks & CRDT Sequence Reconciliation')
  },
  {
    id: 'asgn-102',
    courseCode: 'CS-301',
    courseTitle: 'Data Structures & Algorithms',
    title: 'Assignment 2: Content-Addressed Storage (CAS) & Merkle Diff Trees',
    description: 'Design an O(log N) Merkle Tree comparison algorithm that rapidly detects modified chunks between an offline client cache and a central repository without transferring redundant data.',
    dueDate: '2026-11-22T23:59:59Z',
    totalMarks: 100,
    instructions: [
      'Compute deterministic SHA-256 digests for each leaf data block.',
      'Form pairwise binary parent hashes up to the single Merkle Root.',
      'Write a differential sync function that compares tree levels and returns only differing subtrees.'
    ],
    starterFilename: 'merkle_sync.py',
    starterCode: `import hashlib

def sha256_hex(data: str) -> str:
    return hashlib.sha256(data.encode('utf-8')).hexdigest()

def build_merkle_tree(chunks):
    """Builds a binary Merkle tree over list of data string chunks"""
    current_level = [sha256_hex(c) for c in chunks]
    while len(current_level) > 1:
        next_level = []
        for i in range(0, len(current_level), 2):
            left = current_level[i]
            right = current_level[i + 1] if i + 1 < len(current_level) else left
            next_level.append(sha256_hex(left + right))
        current_level = next_level
    return current_level[0] if current_level else ""
`,
    referenceFiles: [
      createCASFile(
        'Merkle_DAG_Overview.txt',
        `# Content-Addressed Storage & Merkle DAG Properties

**EduSync Architectural Specification**
*Author: Prof. Nishant Singh (Faculty of DSA)*

## 1. Content-Addressed Storage (CAS)
In EduSync, every file chunk and submission artifact is indexed strictly by its cryptographic SHA-256 digest:

Address(data) = SHA-256(data)

### Key Properties:
- **Immutability:** Modifying a single bit of a document inherently creates a new cryptographic address.
- **Deduplication:** Two students submitting identical library code or unchanged files reference the same underlying CAS block.
- **Tamper Evidence:** Any on-disk bit rot or alteration immediately invalidates digest verification.

## 2. Merkle Tree Differential Synchronization
When synchronizing file versions between an offline student device and the cloud repository:
1. Divide the file into sequential chunks.
2. Hash each chunk to produce the leaf layer of the Merkle tree.
3. Compute pairwise hashes up to the single Merkle Root.
4. When comparing versions, the client and server exchange root hashes:
   - If roots match: The documents are identical (O(1) comparison).
   - If roots differ: Recursively descend only the child subtrees whose hashes diverge (O(log N) traversal).
5. Only differing chunks are transmitted over flaky network links, saving up to 98% bandwidth.`,
        'text/plain',
        'faculty-nishant'
      )
    ],
    version: 1,
    checksum: sha256('Assignment 2: Content-Addressed Storage (CAS) & Merkle Diff Trees')
  },
  {
    id: 'asgn-103',
    courseCode: 'CS-204',
    courseTitle: 'Advanced Web Development',
    title: 'Assignment 3: Offline-First Background Sync Queue & Idempotent Ledger',
    description: 'Construct a durable IndexedDB Outbox queue with exponential backoff and UUIDv7 idempotency keys to eliminate duplicate submission on flaky networks.',
    dueDate: '2026-11-25T23:59:59Z',
    totalMarks: 100,
    instructions: [
      'Persist uncommitted student actions into local browser IndexedDB.',
      'Implement an exponential backoff loop with jitter (1s, 2s, 4s, 8s).',
      'Ensure duplicate network transmissions return the existing receipt without duplicate state mutation.'
    ],
    starterFilename: 'sync_queue.ts',
    starterCode: `export class DurableOutboxQueue {
  private queue: any[] = [];

  enqueue(item: any): void {
    this.queue.push(item);
  }

  async processWithBackoff(retryCount: number): Promise<boolean> {
    const delay = Math.min(1000 * Math.pow(2, retryCount), 16000);
    console.log(\`Waiting \${delay}ms before retry...\`);
    return true;
  }
}
`,
    referenceFiles: [],
    version: 1,
    checksum: sha256('Assignment 3: Offline-First Background Sync Queue & Idempotent Ledger')
  }
];

