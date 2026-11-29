import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

export interface NeuralVoiceOption {
  id: string;
  name: string;
  gender: 'Female' | 'Male';
  accent: string;
  style: string;
}

export const NEURAL_VOICES: NeuralVoiceOption[] = [
  {
    id: 'en-US-AvaMultilingualNeural',
    name: 'Ava (Natural Expressive)',
    gender: 'Female',
    accent: 'US English',
    style: 'Warm, expressive, natural conversational flow'
  },
  {
    id: 'en-US-AndrewMultilingualNeural',
    name: 'Andrew (Warm Conversational)',
    gender: 'Male',
    accent: 'US English',
    style: 'Calm, articulate, human cadence'
  },
  {
    id: 'en-US-EmmaMultilingualNeural',
    name: 'Emma (Clear & Friendly)',
    gender: 'Female',
    accent: 'US English',
    style: 'Fluid, empathetic, balanced tone'
  },
  {
    id: 'en-US-BrianMultilingualNeural',
    name: 'Brian (Deep & Grounded)',
    gender: 'Male',
    accent: 'US English',
    style: 'Steady, confident, natural phrasing'
  },
  {
    id: 'en-GB-SoniaNeural',
    name: 'Sonia (British Expressive)',
    gender: 'Female',
    accent: 'UK English',
    style: 'Crisp, poised, natural intonation'
  },
  {
    id: 'en-IN-NeerjaExpressiveNeural',
    name: 'Neerja (Indian Expressive)',
    gender: 'Female',
    accent: 'Indian English',
    style: 'Warm, lively, expressive cadence'
  }
];

/**
 * Strips markdown syntax and code fences so spoken text flows naturally
 * without reading out asterisks, hashes, or raw symbols.
 */
export function prepareSpeechText(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' I have prepared the code block on screen. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1800);
}

/**
 * Synthesizes natural neural speech using Microsoft Edge Neural TTS (free, $0.00).
 * Falls back to local macOS `say` (AIFF) if offline.
 */
export async function synthesizeNeuralSpeech(
  text: string,
  voiceId: string = 'en-US-AvaMultilingualNeural',
  rate: string = '+0%',
  pitch: string = '+0Hz'
): Promise<{ buffer: Buffer; contentType: string; engine: 'neural' | 'macos-fallback' }> {
  const cleanText = prepareSpeechText(text);
  if (!cleanText) {
    throw new Error('Empty text for speech synthesis');
  }

  const validVoice = NEURAL_VOICES.some(v => v.id === voiceId)
    ? voiceId
    : 'en-US-AvaMultilingualNeural';

  try {
    const tts = new MsEdgeTTS({ connectionTimeoutMs: 8000, synthesisTimeoutMs: 25000 });
    await tts.setMetadata(validVoice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(cleanText, { rate, pitch });

    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      audioStream.on('data', (chunk: Buffer) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
      audioStream.on('end', () => resolve());
      audioStream.on('error', (err: Error) => reject(err));
    });

    tts.close();
    const audioBuffer = Buffer.concat(chunks);
    if (audioBuffer.length > 0) {
      return {
        buffer: audioBuffer,
        contentType: 'audio/mpeg',
        engine: 'neural'
      };
    }
    throw new Error('Empty neural TTS stream');
  } catch {
    // Offline local fallback using macOS native `say`
    const tmpFile = path.join(os.tmpdir(), `nova-tts-${Date.now()}.aiff`);
    const macVoice = validVoice.includes('Andrew') || validVoice.includes('Brian') ? 'Daniel' : 'Samantha';

    return new Promise((resolve, reject) => {
      execFile('/usr/bin/say', ['-v', macVoice, '-o', tmpFile, cleanText], { timeout: 15000 }, (err) => {
        if (err) {
          reject(new Error(`Speech synthesis unavailable: ${err.message}`));
          return;
        }
        try {
          const buffer = fs.readFileSync(tmpFile);
          fs.unlinkSync(tmpFile);
          resolve({
            buffer,
            contentType: 'audio/aiff',
            engine: 'macos-fallback'
          });
        } catch (readErr) {
          reject(readErr);
        }
      });
    });
  }
}
