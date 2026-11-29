export type AppTheme = 'dark' | 'terminal' | 'light';

export class ThemeManager {
  private currentTheme: AppTheme = 'dark';
  private listeners: Set<(theme: AppTheme) => void> = new Set();

  constructor() {
    const saved = localStorage.getItem('edusync_theme') as AppTheme;
    if (saved && ['dark', 'terminal', 'light'].includes(saved)) {
      this.currentTheme = saved;
    }
  }

  public getTheme(): AppTheme {
    return this.currentTheme;
  }

  public setTheme(theme: AppTheme) {
    this.currentTheme = theme;
    localStorage.setItem('edusync_theme', theme);
    this.notify();
  }

  public subscribe(fn: (theme: AppTheme) => void): () => void {
    this.listeners.add(fn);
    fn(this.currentTheme);
    return () => this.listeners.delete(fn);
  }

  private notify() {
    this.listeners.forEach(fn => fn(this.currentTheme));
  }
}

export const themeManager = new ThemeManager();
