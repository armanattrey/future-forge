/**
 * Comprehensive Browser Kiosk & Control Seizure Engine for Proctored Examinations
 * Enforces strict control of keyboard, fullscreen, mouse pointer, and system shortcuts
 */

export class LockdownController {
  private isLocked: boolean = false;
  private audioCtx: AudioContext | null = null;
  private onViolationCallback: ((reason: string) => void) | null = null;

  constructor() {
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleContextMenu = this.handleContextMenu.bind(this);
    this.handleFullscreenChange = this.handleFullscreenChange.bind(this);
    this.handleMouseLeave = this.handleMouseLeave.bind(this);
  }

  public setViolationHandler(handler: (reason: string) => void) {
    this.onViolationCallback = handler;
  }

  /**
   * Seizes browser control and enters secure exam lockdown
   */
  public async seizeControl(): Promise<{ success: boolean; message: string }> {
    try {
      this.isLocked = true;

      // 1. Enter Native Fullscreen
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen().catch(err => {
          console.warn('Fullscreen request rejected or requires user gesture:', err);
        });
      }

      // 2. Request Keyboard Lock (Supported on Chromium browsers: Chrome, Edge, Brave, Arc)
      // Locks all keys including Escape, Tab, Window keys
      if ('keyboard' in navigator && (navigator as any).keyboard?.lock) {
        try {
          await (navigator as any).keyboard.lock([
            'Escape',
            'Tab',
            'AltLeft',
            'AltRight',
            'MetaLeft',
            'MetaRight',
            'ContextMenu',
            'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12'
          ]);
        } catch (kbErr) {
          console.warn('Keyboard lock partial support:', kbErr);
        }
      }

      // 3. Attach strict event interceptors
      window.addEventListener('keydown', this.handleKeyDown, true);
      window.addEventListener('contextmenu', this.handleContextMenu, true);
      document.addEventListener('fullscreenchange', this.handleFullscreenChange);
      document.addEventListener('mouseleave', this.handleMouseLeave);

      // Prevent Copy / Cut / Paste / Selection
      document.body.style.userSelect = 'none';

      return { success: true, message: 'Lockdown active: Fullscreen and keyboard seized.' };
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }

  /**
   * Releases lockdown
   */
  public releaseControl() {
    this.isLocked = false;

    window.removeEventListener('keydown', this.handleKeyDown, true);
    window.removeEventListener('contextmenu', this.handleContextMenu, true);
    document.removeEventListener('fullscreenchange', this.handleFullscreenChange);
    document.removeEventListener('mouseleave', this.handleMouseLeave);

    document.body.style.userSelect = 'auto';

    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }

    if ('keyboard' in navigator && (navigator as any).keyboard?.unlock) {
      try {
        (navigator as any).keyboard.unlock();
      } catch (e) {}
    }

    this.stopAlarmSound();
  }

  /**
   * Intercepts and destroys destructive shortcut keys
   */
  private handleKeyDown(e: KeyboardEvent) {
    if (!this.isLocked) return;

    const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
    const modifier = isMac ? e.metaKey : e.ctrlKey;

    // Suppress Esc
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.triggerViolation('SECURITY ALERT: Escape key intercepted.');
      return;
    }

    // Suppress DevTools (F12, Cmd+Option+I, Ctrl+Shift+I, Ctrl+Shift+J)
    if (
      e.key === 'F12' ||
      (modifier && e.altKey && (e.key === 'i' || e.key === 'I' || e.key === 'j' || e.key === 'J')) ||
      (modifier && e.shiftKey && (e.key === 'i' || e.key === 'I' || e.key === 'c' || e.key === 'C'))
    ) {
      e.preventDefault();
      e.stopPropagation();
      this.triggerViolation('SECURITY BREACH: Developer inspection tools blocked.');
      return;
    }

    // Suppress Reload (Cmd+R, Ctrl+R, F5)
    if ((modifier && (e.key === 'r' || e.key === 'R')) || e.key === 'F5') {
      e.preventDefault();
      e.stopPropagation();
      this.triggerViolation('SECURITY ALERT: Window reload attempt suppressed.');
      return;
    }

    // Suppress Tab Navigation & App Switch (Alt+Tab, Cmd+Tab)
    if (e.key === 'Tab' && (e.altKey || modifier)) {
      e.preventDefault();
      e.stopPropagation();
      this.triggerViolation('SECURITY ALERT: Window switching intercepted.');
      return;
    }

    // Suppress Copy / Paste / Cut (Cmd+C, Cmd+V, Cmd+X)
    if (modifier && ['c', 'v', 'x', 'a', 'p', 's', 'u'].includes(e.key.toLowerCase())) {
      // Allow select all within inputs, but block clipboard copy/paste
      if (['c', 'v', 'x'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        e.stopPropagation();
        this.triggerViolation(`SECURITY ALERT: Clipboard mutation (Cmd+${e.key.toUpperCase()}) blocked.`);
        return;
      }
    }
  }

  private handleContextMenu(e: MouseEvent) {
    if (!this.isLocked) return;
    e.preventDefault();
    e.stopPropagation();
    this.triggerViolation('SECURITY ALERT: Context menu / inspect element disabled during exam.');
  }

  private handleFullscreenChange() {
    if (!this.isLocked) return;
    if (!document.fullscreenElement) {
      this.playAlarmSound();
      this.triggerViolation('CRITICAL VIOLATION: Fullscreen Kiosk was exited! Re-enter immediately.');
    } else {
      this.stopAlarmSound();
    }
  }

  private handleMouseLeave() {
    if (!this.isLocked) return;
    this.triggerViolation('PROCTOR WARNING: Cursor moved outside examination display window.');
  }

  private triggerViolation(reason: string) {
    if (this.onViolationCallback) {
      this.onViolationCallback(reason);
    }
  }

  /**
   * Synthesizes audio warning beeps via Web Audio API (zero external assets required)
   */
  public playAlarmSound() {
    try {
      if (!this.audioCtx) {
        this.audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }

      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(660, this.audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, this.audioCtx.currentTime + 0.15);

      gain.gain.setValueAtTime(0.15, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, this.audioCtx.currentTime + 0.3);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc.start();
      osc.stop(this.audioCtx.currentTime + 0.35);
    } catch (e) {
      // Audio autoplay policy
    }
  }

  public stopAlarmSound() {
    // sound is pulse-based
  }
}

export const lockdown = new LockdownController();
