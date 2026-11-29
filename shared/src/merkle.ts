import { sha256 } from './crypto.js';

export interface MerkleNode {
  hash: string;
  left?: MerkleNode;
  right?: MerkleNode;
  dataId?: string;
}

export class MerkleTreeSync {
  public root: MerkleNode | null = null;
  public leafHashes: Record<string, string> = {};

  constructor(items: { id: string; version: number; payloadChecksum: string }[]) {
    this.build(items);
  }

  private build(items: { id: string; version: number; payloadChecksum: string }[]) {
    if (items.length === 0) {
      this.root = { hash: sha256('EMPTY_TREE') };
      return;
    }

    // Sort items deterministically by ID
    const sorted = [...items].sort((a, b) => a.id.localeCompare(b.id));

    let nodes: MerkleNode[] = sorted.map(item => {
      const itemHash = sha256(`${item.id}:${item.version}:${item.payloadChecksum}`);
      this.leafHashes[item.id] = itemHash;
      return {
        hash: itemHash,
        dataId: item.id
      };
    });

    while (nodes.length > 1) {
      const parentNodes: MerkleNode[] = [];
      for (let i = 0; i < nodes.length; i += 2) {
        const left = nodes[i];
        const right = i + 1 < nodes.length ? nodes[i + 1] : left;
        const parentHash = sha256(`${left.hash}:${right.hash}`);
        parentNodes.push({
          hash: parentHash,
          left,
          right
        });
      }
      nodes = parentNodes;
    }

    this.root = nodes[0] || null;
  }

  getRootHash(): string {
    return this.root ? this.root.hash : sha256('EMPTY_TREE');
  }

  /**
   * Identifies which keys differ between local and remote leaves
   */
  static findDiffKeys(localLeaves: Record<string, string>, remoteLeaves: Record<string, string>): {
    missingLocally: string[];
    missingRemotely: string[];
    modified: string[];
  } {
    const missingLocally: string[] = [];
    const missingRemotely: string[] = [];
    const modified: string[] = [];

    for (const [id, hash] of Object.entries(remoteLeaves)) {
      if (!localLeaves[id]) {
        missingLocally.push(id);
      } else if (localLeaves[id] !== hash) {
        modified.push(id);
      }
    }

    for (const id of Object.keys(localLeaves)) {
      if (!remoteLeaves[id]) {
        missingRemotely.push(id);
      }
    }

    return { missingLocally, missingRemotely, modified };
  }
}
