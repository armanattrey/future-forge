/**
 * Local P2P Mesh Sync (Serverless WebRTC DataChannel)
 * Enables two devices on a local hotspot/LAN to exchange CRDT documents
 * and cached lessons directly via copy-paste SDP signaling without internet.
 */

import { localDB } from './db';

export type P2PState = 'IDLE' | 'CREATING_OFFER' | 'WAITING_FOR_ANSWER' | 'CONNECTED' | 'CLOSED' | 'ERROR';

export interface P2PSyncSummary {
  lessonsReceived: number;
  docsMerged: number;
  lastSyncAt: number;
}

type P2PListener = (state: P2PState, summary: P2PSyncSummary | null, error: string | null) => void;

export class LocalP2PMesh {
  private pc: RTCPeerConnection | null = null;
  private channel: RTCDataChannel | null = null;
  private state: P2PState = 'IDLE';
  private summary: P2PSyncSummary | null = null;
  private error: string | null = null;
  private listeners: Set<P2PListener> = new Set();

  public subscribe(fn: P2PListener): () => void {
    this.listeners.add(fn);
    fn(this.state, this.summary, this.error);
    return () => this.listeners.delete(fn);
  }

  private update(state: P2PState, error: string | null = null) {
    this.state = state;
    this.error = error;
    this.listeners.forEach(fn => fn(this.state, this.summary, this.error));
  }

  private createPeerConnection(): RTCPeerConnection {
    if (this.pc) {
      this.pc.close();
    }
    // Empty iceServers works for local LAN / mDNS host candidates without internet
    const pc = new RTCPeerConnection({ iceServers: [] });
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        this.update('CONNECTED');
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        this.update('CLOSED');
      }
    };
    this.pc = pc;
    return pc;
  }

  private setupChannel(channel: RTCDataChannel) {
    this.channel = channel;
    channel.onopen = () => {
      this.update('CONNECTED');
      this.sendWorkspaceSnapshot();
    };
    channel.onmessage = async (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'WORKSPACE_SNAPSHOT') {
          let lessonsReceived = 0;
          let docsMerged = 0;
          if (Array.isArray(msg.lessons) && msg.lessons.length > 0) {
            await localDB.saveLessons(msg.lessons);
            lessonsReceived = msg.lessons.length;
          }
          if (msg.crdtDoc) {
            await localDB.saveCRDTDocument(msg.crdtDoc);
            docsMerged = 1;
          }
          this.summary = {
            lessonsReceived,
            docsMerged,
            lastSyncAt: Date.now()
          };
          this.update('CONNECTED');
        }
      } catch (e: any) {
        this.update('ERROR', e?.message || 'Failed to parse peer payload');
      }
    };
    channel.onclose = () => {
      this.update('CLOSED');
    };
  }

  private waitForIceGathering(pc: RTCPeerConnection): Promise<void> {
    return new Promise(resolve => {
      if (pc.iceGatheringState === 'complete') {
        resolve();
        return;
      }
      const timeout = setTimeout(resolve, 1500);
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timeout);
          resolve();
        }
      };
    });
  }

  public async createOfferCode(): Promise<string> {
    this.update('CREATING_OFFER');
    const pc = this.createPeerConnection();
    const channel = pc.createDataChannel('edusync-mesh');
    this.setupChannel(channel);

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this.waitForIceGathering(pc);

    this.update('WAITING_FOR_ANSWER');
    return btoa(JSON.stringify(pc.localDescription));
  }

  public async acceptOfferAndCreateAnswer(offerCode: string): Promise<string> {
    const pc = this.createPeerConnection();
    pc.ondatachannel = (event) => {
      this.setupChannel(event.channel);
    };

    const offerDesc = JSON.parse(atob(offerCode.trim()));
    await pc.setRemoteDescription(new RTCSessionDescription(offerDesc));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await this.waitForIceGathering(pc);

    return btoa(JSON.stringify(pc.localDescription));
  }

  public async completeConnectionWithAnswer(answerCode: string): Promise<void> {
    if (!this.pc) throw new Error('No active offer session');
    const answerDesc = JSON.parse(atob(answerCode.trim()));
    await this.pc.setRemoteDescription(new RTCSessionDescription(answerDesc));
  }

  public async sendWorkspaceSnapshot(): Promise<void> {
    if (!this.channel || this.channel.readyState !== 'open') return;
    const [lessons, crdtDoc] = await Promise.all([
      localDB.getLessons(),
      localDB.getCRDTDocument('doc-dist-sys-research')
    ]);
    this.channel.send(JSON.stringify({
      type: 'WORKSPACE_SNAPSHOT',
      lessons,
      crdtDoc
    }));
  }

  public disconnect() {
    this.channel?.close();
    this.pc?.close();
    this.channel = null;
    this.pc = null;
    this.summary = null;
    this.update('IDLE');
  }
}

export const p2pMesh = new LocalP2PMesh();
