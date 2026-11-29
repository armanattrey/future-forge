/**
 * On-Device Voice Dictation
 * Uses the browser's SpeechRecognition API when available for live transcription,
 * with graceful unsupported-browser reporting.
 */

export interface DictationSession {
  stop: () => void;
}

export function isDictationSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
}

export function startVoiceDictation(
  onTranscript: (text: string, isFinal: boolean) => void,
  onError: (err: string) => void,
  onEnd: () => void
): DictationSession | null {
  if (!isDictationSupported()) {
    onError('Speech recognition is not supported in this browser.');
    return null;
  }

  const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  const recognition = new SpeechRec();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = 'en-US';

  recognition.onresult = (event: any) => {
    let finalChunk = '';
    let interimChunk = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalChunk += transcript;
      } else {
        interimChunk += transcript;
      }
    }
    if (finalChunk) onTranscript(finalChunk.trim(), true);
    else if (interimChunk) onTranscript(interimChunk.trim(), false);
  };

  recognition.onerror = (event: any) => {
    onError(event.error || 'Voice dictation error');
  };

  recognition.onend = () => {
    onEnd();
  };

  try {
    recognition.start();
  } catch (e: any) {
    onError(e?.message || 'Could not start microphone');
    return null;
  }

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // already stopped
      }
    }
  };
}
