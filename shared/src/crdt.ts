import { CRDTDocument, CRDTNode, CRDTOperation } from './types.js';
import { VectorClock, VectorClockOps } from './vectorClock.js';

/**
 * Replicated Growable Array (RGA) / Causal Tree CRDT
 * Guarantees Strong Eventual Consistency (SEC) across offline-first peers.
 *
 * Mathematical invariants satisfied:
 * 1. Commutativity: op1 + op2 = op2 + op1
 * 2. Associativity: (op1 + op2) + op3 = op1 + (op2 + op3)
 * 3. Idempotence: op + op = op
 */
export class EduSyncCRDT {
  private doc: CRDTDocument;
  private clientId: string;
  private lamportClock: number;

  constructor(docId: string, title: string, clientId: string, initialText: string = '') {
    this.clientId = clientId;
    this.lamportClock = 0;
    this.doc = {
      id: docId,
      title,
      nodes: {},
      rootOrder: [],
      vectorClock: {},
      lastModified: Date.now(),
      version: 1
    };

    if (initialText.length > 0) {
      let prevId: string | null = null;
      for (const char of initialText) {
        const op = this.localInsert(char, prevId, 'System');
        prevId = op.node.id;
      }
    }
  }

  static fromState(doc: CRDTDocument, clientId: string): EduSyncCRDT {
    const instance = new EduSyncCRDT(doc.id, doc.title, clientId);
    instance.doc = JSON.parse(JSON.stringify(doc));
    // Determine max lamport from existing nodes
    let maxClock = 0;
    for (const node of Object.values(instance.doc.nodes)) {
      if (node.lamport > maxClock) {
        maxClock = node.lamport;
      }
    }
    instance.lamportClock = maxClock;
    return instance;
  }

  getDocument(): CRDTDocument {
    return this.doc;
  }

  getClientId(): string {
    return this.clientId;
  }

  getLamportClock(): number {
    return this.lamportClock;
  }

  getVectorClock(): VectorClock {
    return this.doc.vectorClock;
  }

  /**
   * Deterministically orders children of a node:
   * Higher Lamport clock wins; on tie, larger clientId string wins.
   */
  private compareNodes(a: CRDTNode, b: CRDTNode): number {
    if (a.lamport !== b.lamport) {
      return b.lamport - a.lamport; // Higher lamport comes earlier
    }
    return b.client.localeCompare(a.client); // Deterministic tie-break
  }

  /**
   * Linearizes the causal tree into an ordered array of node IDs (RGA depth-first traversal)
   */
  public linearize(): string[] {
    const childrenMap: Record<string, CRDTNode[]> = {};

    for (const node of Object.values(this.doc.nodes)) {
      const parentKey = node.parent === null ? '__ROOT__' : node.parent;
      if (!childrenMap[parentKey]) {
        childrenMap[parentKey] = [];
      }
      childrenMap[parentKey].push(node);
    }

    // Sort all sibling lists by deterministic order
    for (const key of Object.keys(childrenMap)) {
      childrenMap[key].sort((a, b) => this.compareNodes(a, b));
    }

    const order: string[] = [];

    const traverse = (parentId: string | null) => {
      const key = parentId === null ? '__ROOT__' : parentId;
      const children = childrenMap[key];
      if (!children) return;

      for (const child of children) {
        order.push(child.id);
        traverse(child.id);
      }
    };

    traverse(null);
    this.doc.rootOrder = order;
    return order;
  }

  /**
   * Returns current visible document text (excluding tombstones)
   */
  public getText(): string {
    const order = this.linearize();
    let text = '';
    for (const id of order) {
      const node = this.doc.nodes[id];
      if (node && !node.tombstone) {
        text += node.value;
      }
    }
    return text;
  }

  /**
   * Returns visible nodes with author metadata (for visual conflict inspection)
   */
  public getVisibleNodes(): (CRDTNode & { index: number })[] {
    const order = this.linearize();
    const result: (CRDTNode & { index: number })[] = [];
    let visibleIndex = 0;
    for (const id of order) {
      const node = this.doc.nodes[id];
      if (node && !node.tombstone) {
        result.push({ ...node, index: visibleIndex++ });
      }
    }
    return result;
  }

  /**
   * Inserts text locally at a specific visible index or after a specific parent node
   */
  public localInsert(value: string, afterNodeId: string | null, authorName: string = 'Student'): CRDTOperation {
    this.lamportClock += 1;
    this.doc.vectorClock = VectorClockOps.increment(this.doc.vectorClock, this.clientId);

    const nodeId = `${this.clientId}@${this.lamportClock}`;
    const node: CRDTNode = {
      id: nodeId,
      lamport: this.lamportClock,
      client: this.clientId,
      parent: afterNodeId,
      value,
      tombstone: false,
      createdAt: Date.now()
    };

    this.doc.nodes[node.id] = node;
    this.linearize();
    this.doc.lastModified = Date.now();
    this.doc.version += 1;

    return {
      type: 'INSERT',
      node,
      vectorClock: VectorClockOps.clone(this.doc.vectorClock),
      documentId: this.doc.id,
      authorName,
      timestamp: Date.now()
    };
  }

  /**
   * Inserts a string at a visible character offset
   */
  public localInsertAtVisibleIndex(index: number, text: string, authorName: string = 'Student'): CRDTOperation[] {
    const visibleNodes = this.getVisibleNodes();
    let parentId: string | null = null;

    if (index > 0 && visibleNodes.length > 0) {
      const targetIndex = Math.min(index - 1, visibleNodes.length - 1);
      parentId = visibleNodes[targetIndex].id;
    }

    const ops: CRDTOperation[] = [];
    let currentParent = parentId;
    for (const char of text) {
      const op = this.localInsert(char, currentParent, authorName);
      currentParent = op.node.id;
      ops.push(op);
    }
    return ops;
  }

  /**
   * Deletes a node locally (marks as tombstone)
   */
  public localDelete(nodeId: string, authorName: string = 'Student'): CRDTOperation | null {
    const node = this.doc.nodes[nodeId];
    if (!node || node.tombstone) return null;

    this.lamportClock += 1;
    this.doc.vectorClock = VectorClockOps.increment(this.doc.vectorClock, this.clientId);

    node.tombstone = true;
    this.linearize();
    this.doc.lastModified = Date.now();
    this.doc.version += 1;

    return {
      type: 'DELETE',
      node: { ...node },
      vectorClock: VectorClockOps.clone(this.doc.vectorClock),
      documentId: this.doc.id,
      authorName,
      timestamp: Date.now()
    };
  }

  /**
   * Deletes character at visible index
   */
  public localDeleteAtVisibleIndex(index: number, authorName: string = 'Student'): CRDTOperation | null {
    const visibleNodes = this.getVisibleNodes();
    if (index < 0 || index >= visibleNodes.length) return null;
    const targetNode = visibleNodes[index];
    return this.localDelete(targetNode.id, authorName);
  }

  /**
   * Applies a remote operation received over the network / after reconnection
   */
  public applyRemoteOperation(op: CRDTOperation): boolean {
    // 1. Advance local Lamport clock: max(local, remote) + 1
    this.lamportClock = Math.max(this.lamportClock, op.node.lamport) + 1;

    // 2. Merge Vector Clock
    this.doc.vectorClock = VectorClockOps.merge(this.doc.vectorClock, op.vectorClock);

    const existing = this.doc.nodes[op.node.id];

    if (op.type === 'INSERT') {
      if (existing) {
        // Idempotency: Already applied
        return false;
      }
      this.doc.nodes[op.node.id] = { ...op.node };
    } else if (op.type === 'DELETE') {
      if (existing) {
        existing.tombstone = true;
      } else {
        // Tombstone inserted even if insert hasn't arrived yet (causal out-of-order tolerance)
        this.doc.nodes[op.node.id] = { ...op.node, tombstone: true };
      }
    }

    this.linearize();
    this.doc.lastModified = Date.now();
    this.doc.version += 1;
    return true;
  }

  /**
   * Merges an entire remote document state into this document
   */
  public mergeState(remoteDoc: CRDTDocument): number {
    let appliedCount = 0;
    for (const [id, node] of Object.entries(remoteDoc.nodes)) {
      const existing = this.doc.nodes[id];
      if (!existing) {
        this.doc.nodes[id] = { ...node };
        appliedCount++;
      } else if (!existing.tombstone && node.tombstone) {
        existing.tombstone = true;
        appliedCount++;
      }
    }

    this.lamportClock = Math.max(this.lamportClock, ...Object.values(this.doc.nodes).map(n => n.lamport), 0);
    this.doc.vectorClock = VectorClockOps.merge(this.doc.vectorClock, remoteDoc.vectorClock);
    this.linearize();
    this.doc.lastModified = Date.now();
    this.doc.version += 1;
    return appliedCount;
  }

  /**
   * Convenience helper to merge another EduSyncCRDT replica directly
   */
  public merge(other: EduSyncCRDT): number {
    return this.mergeState(other.getDocument());
  }
}
