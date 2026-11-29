import {
  User,
  UserRole,
  UserPermissions,
  UserAccessibility,
  StoredUserAccount,
  EmailNotificationLog,
  GoogleEmailCheckResult,
  MailGatewayStatus,
  GmailRecoveryRequest,
  sha256
} from '@edusync/shared';
import { localDB } from './db';
import { networkManager } from './network';
import { syncEngine } from './syncEngine';

const SESSION_STORAGE_KEY = 'edusync_session_user_v1';

const DEFAULT_ACCESSIBILITY: UserAccessibility = {
  highContrast: false,
  largeText: false,
  extraExamTimePercent: 0,
  screenReaderHints: false
};

// Built-in offline fallback credentials matching seeded accounts on server
const BUILTIN_OFFLINE_FALLBACK: StoredUserAccount[] = [
  {
    id: 'admin-central',
    uniqueId: 'EDU-ADM-0001',
    name: 'Central Administrator',
    email: 'admin@edusync.edu',
    emailVerified: true,
    emailVerificationMethod: 'ADMIN_TRUSTED',
    role: 'admin',
    department: 'Academic IT & Control Center',
    title: 'Central Account',
    salt: 'salt-admin-central',
    passwordHash: sha256('salt-admin-central:Admin@2026'),
    active: true,
    permissions: {
      curriculum: true,
      assignments: true,
      docs: true,
      exams: true,
      grading: true,
      createAssessments: true,
      diagnostics: true
    },
    accessibility: { ...DEFAULT_ACCESSIBILITY }
  },
  {
    id: 'faculty-nishant',
    uniqueId: 'EDU-FAC-1001',
    name: 'Prof. Nishant Singh',
    email: 'n.singh@msot.org',
    emailVerified: true,
    emailVerificationMethod: 'ADMIN_TRUSTED',
    role: 'instructor',
    department: 'Dept of CSE (DSA & Distributed Systems)',
    title: 'Faculty of DSA',
    salt: 'salt-faculty-nishant',
    passwordHash: sha256('salt-faculty-nishant:Faculty@2026'),
    active: true,
    permissions: {
      curriculum: true,
      assignments: true,
      docs: true,
      exams: true,
      grading: true,
      createAssessments: true,
      diagnostics: true
    },
    accessibility: { ...DEFAULT_ACCESSIBILITY }
  },
  {
    id: 'faculty-deepika',
    uniqueId: 'EDU-FAC-1002',
    name: 'Prof. Deepika Bhansali',
    email: 'd.bhansali@msot.org',
    emailVerified: true,
    emailVerificationMethod: 'ADMIN_TRUSTED',
    role: 'instructor',
    department: 'Dept of CSE (Web Development)',
    title: 'Faculty of Web Development',
    salt: 'salt-faculty-deepika',
    passwordHash: sha256('salt-faculty-deepika:Faculty@2026'),
    active: true,
    permissions: {
      curriculum: true,
      assignments: true,
      docs: true,
      exams: true,
      grading: true,
      createAssessments: true,
      diagnostics: true
    },
    accessibility: { ...DEFAULT_ACCESSIBILITY }
  },
  {
    id: 'student-arman',
    uniqueId: 'EDU-STU-2026-001',
    name: 'Arman Sharma',
    email: 'arman@msot.org',
    emailVerified: true,
    emailVerificationMethod: 'ADMIN_TRUSTED',
    role: 'student',
    batch: 'BTECH 2026-30',
    salt: 'salt-student-arman',
    passwordHash: sha256('salt-student-arman:Student@2026'),
    active: true,
    permissions: {
      curriculum: true,
      assignments: true,
      docs: true,
      exams: true,
      diagnostics: false
    },
    accessibility: { ...DEFAULT_ACCESSIBILITY }
  }
];

function stripSecret(account: StoredUserAccount): User {
  const { passwordHash: _ph, salt: _s, ...user } = account;
  return user;
}

export class AuthService {
  public getStoredSessionUser(): User | null {
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as User;
    } catch {
      return null;
    }
  }

  public getPersistedSession(): User | null {
    return this.getStoredSessionUser();
  }

  public saveSessionUser(user: User | null): void {
    try {
      if (!user) {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      } else {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));
      }
    } catch {
      // Ignore storage access errors
    }
  }

  public async login(
    emailOrId: string,
    password: string
  ): Promise<{ success: boolean; user?: User; error?: string; mode?: 'ONLINE' | 'OFFLINE' }> {
    const cleanEmail = emailOrId.trim().toLowerCase();
    if (!cleanEmail || !password) {
      return { success: false, error: 'Please enter both login email/ID and password.' };
    }

    // 1. Try Online authentication first
    if (networkManager.isOnline()) {
      try {
        const res = await networkManager.fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, password })
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          return { success: false, error: data.error || 'Invalid credentials.' };
        }
        if (Array.isArray(data.offlineVerifiers)) {
          await localDB.saveUsers(data.offlineVerifiers);
        }
        this.saveSessionUser(data.user);
        return { success: true, user: data.user, mode: 'ONLINE' };
      } catch {
        // Fall through to offline verifier if network unexpectedly dropped mid-request
      }
    }

    // 2. Offline Password Verification via IndexedDB + Seeded Directory
    const localUsers = await localDB.getUsers();
    const combined = [...localUsers];
    for (const def of BUILTIN_OFFLINE_FALLBACK) {
      if (!combined.some(u => u.id === def.id)) {
        combined.push(def);
      }
    }

    const match = combined.find(
      u =>
        u.email.toLowerCase() === cleanEmail ||
        u.id.toLowerCase() === cleanEmail ||
        (u.uniqueId || '').toLowerCase() === cleanEmail
    );

    if (!match) {
      return {
        success: false,
        error: 'Account not found in local offline directory. Connect once or verify login ID.'
      };
    }

    if (match.active === false) {
      return { success: false, error: 'This account is suspended by Central Administration.' };
    }

    if (sha256(`${match.salt}:${password}`) !== match.passwordHash) {
      return { success: false, error: 'Invalid password.' };
    }

    const safeUser = stripSecret(match);
    this.saveSessionUser(safeUser);
    return { success: true, user: safeUser, mode: 'OFFLINE' };
  }

  public logout(): void {
    this.saveSessionUser(null);
  }

  public async fetchAdminUsers(adminId: string): Promise<User[]> {
    if (networkManager.isOnline()) {
      try {
        const res = await networkManager.fetch('/api/admin/users', {
          headers: { 'x-user-id': adminId }
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.offlineVerifiers)) {
            await localDB.saveUsers(data.offlineVerifiers);
          }
          return data.users || [];
        }
      } catch {
        // Fallback to local
      }
    }
    const local = await localDB.getUsers();
    return local.map(stripSecret);
  }

  public async createAccount(
    adminId: string,
    payload: {
      name: string;
      email: string;
      password: string;
      role: UserRole;
      uniqueId?: string;
      requireGoogleEmail?: boolean;
      batch?: string;
      department?: string;
      title?: string;
      permissions: UserPermissions;
      accessibility: UserAccessibility;
    }
  ): Promise<{
    success: boolean;
    user?: User;
    error?: string;
    verificationNotification?: EmailNotificationLog;
  }> {
    const normalizedEmail = payload.email.trim().toLowerCase();
    const rolePrefix = payload.role === 'instructor' ? 'faculty' : payload.role === 'admin' ? 'admin' : 'student';
    const generatedId = `${rolePrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    if (networkManager.isOnline()) {
      try {
        const res = await networkManager.fetch('/api/admin/users', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': adminId
          },
          body: JSON.stringify({ ...payload, id: generatedId, email: normalizedEmail })
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          return { success: false, error: data.error || 'Could not create account.' };
        }
        if (data.verifier) {
          await localDB.saveUser(data.verifier);
        }
        return {
          success: true,
          user: data.user,
          verificationNotification: data.verificationNotification
        };
      } catch {
        // Fall through to offline creation via Outbox
      }
    }

    // Offline Creation + Transactional Outbox Queue
    const existing = await localDB.getUsers();
    if (existing.some(u => u.email.toLowerCase() === normalizedEmail)) {
      return { success: false, error: `Account "${normalizedEmail}" already exists locally.` };
    }

    if (payload.requireGoogleEmail !== false && !normalizedEmail.endsWith('@gmail.com') && !normalizedEmail.endsWith('@googlemail.com')) {
      return { success: false, error: 'Offline strict Google email check requires @gmail.com (connect online for Google Workspace MX checks).' };
    }

    const customUniqueId =
      payload.uniqueId?.trim().toUpperCase() ||
      `EDU-${payload.role === 'instructor' ? 'FAC' : 'STU'}-${Math.floor(1000 + Math.random() * 8999)}`;

    const salt = `salt-${generatedId}`;
    const stored: StoredUserAccount = {
      id: generatedId,
      uniqueId: customUniqueId,
      name: payload.name.trim(),
      email: normalizedEmail,
      emailVerified: false,
      emailVerificationMethod: 'PENDING',
      role: payload.role,
      batch: payload.role === 'student' ? payload.batch || 'BTECH 2026-30' : undefined,
      department: payload.role !== 'student' ? payload.department || 'Dept of CSE' : undefined,
      title: payload.role === 'instructor' ? payload.title || 'Faculty Evaluator' : undefined,
      salt,
      passwordHash: sha256(`${salt}:${payload.password}`),
      active: true,
      permissions: payload.permissions,
      accessibility: payload.accessibility,
      createdAt: Date.now(),
      createdBy: adminId
    };

    await localDB.saveUser(stored);
    await syncEngine.enqueue(
      'ADMIN_USER_SYNC',
      {
        actorId: adminId,
        operation: 'CREATE',
        userData: { ...payload, id: generatedId, uniqueId: customUniqueId, email: normalizedEmail }
      },
      `idemp-admin-create-${generatedId}`
    );

    return { success: true, user: stripSecret(stored) };
  }

  public async updateAccount(
    adminId: string,
    targetUserId: string,
    updates: Partial<User> & { password?: string }
  ): Promise<{ success: boolean; user?: User; error?: string }> {
    if (networkManager.isOnline()) {
      try {
        const res = await networkManager.fetch(`/api/admin/users/${targetUserId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': adminId
          },
          body: JSON.stringify(updates)
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          return { success: false, error: data.error || 'Could not update account.' };
        }
        if (data.verifier) {
          await localDB.saveUser(data.verifier);
        }
        return { success: true, user: data.user };
      } catch {
        // Offline fallback
      }
    }

    const all = await localDB.getUsers();
    const target = all.find(u => u.id === targetUserId);
    if (!target) return { success: false, error: 'User not found in offline directory.' };

    const updated: StoredUserAccount = {
      ...target,
      ...updates,
      permissions: updates.permissions ? { ...(target.permissions as any), ...updates.permissions } : target.permissions,
      accessibility: updates.accessibility
        ? { ...(target.accessibility as any), ...updates.accessibility }
        : target.accessibility,
      passwordHash:
        updates.password && updates.password.trim()
          ? sha256(`${target.salt}:${updates.password}`)
          : target.passwordHash
    };

    await localDB.saveUser(updated);
    await syncEngine.enqueue(
      'ADMIN_USER_SYNC',
      {
        actorId: adminId,
        operation: 'UPDATE',
        userData: { id: targetUserId, ...updates }
      },
      `idemp-admin-upd-${targetUserId}-${Date.now()}`
    );

    return { success: true, user: stripSecret(updated) };
  }

  public async adminChangeConnectedGmail(
    adminId: string,
    identifier: string,
    newEmail: string
  ): Promise<{
    success: boolean;
    user?: User;
    googleCheck?: GoogleEmailCheckResult;
    notification?: EmailNotificationLog;
    error?: string;
  }> {
    const res = await networkManager.fetch(`/api/admin/users/${encodeURIComponent(identifier)}/gmail`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': adminId
      },
      body: JSON.stringify({ newEmail })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      return { success: false, error: data.error || 'Failed to update Gmail.', googleCheck: data.googleCheck };
    }
    if (data.verifier) {
      await localDB.saveUser(data.verifier);
    }
    return {
      success: true,
      user: data.user,
      googleCheck: data.googleCheck,
      notification: data.notification
    };
  }

  public async checkGoogleEmail(adminId: string, email: string): Promise<GoogleEmailCheckResult> {
    const res = await networkManager.fetch('/api/admin/mail/check-google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': adminId },
      body: JSON.stringify({ email })
    });
    const data = await res.json();
    return data.check;
  }

  public async requestPasswordReset(identifier: string): Promise<{
    success: boolean;
    uniqueId?: string;
    maskedEmail?: string;
    deliveryMode?: 'LIVE_GMAIL_SMTP' | 'SANDBOX_OUTBOX';
    sandboxPreview?: EmailNotificationLog;
    message?: string;
    error?: string;
  }> {
    const res = await networkManager.fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier })
    });
    return res.json();
  }

  public async confirmPasswordReset(
    identifier: string,
    otp: string,
    newPassword: string
  ): Promise<{
    success: boolean;
    user?: User;
    deliveryMode?: 'LIVE_GMAIL_SMTP' | 'SANDBOX_OUTBOX';
    notification?: EmailNotificationLog;
    error?: string;
  }> {
    const res = await networkManager.fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, otp, newPassword })
    });
    const data = await res.json();
    if (data.success && Array.isArray(data.offlineVerifiers)) {
      await localDB.saveUsers(data.offlineVerifiers);
    }
    return data;
  }

  public async changeOwnPassword(
    userId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<{
    success: boolean;
    user?: User;
    notification?: EmailNotificationLog;
    error?: string;
  }> {
    const res = await networkManager.fetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userId },
      body: JSON.stringify({ userId, currentPassword, newPassword })
    });
    const data = await res.json();
    if (data.success && Array.isArray(data.offlineVerifiers)) {
      await localDB.saveUsers(data.offlineVerifiers);
    }
    return data;
  }

  public async requestGmailVerification(identifier: string): Promise<{
    success: boolean;
    googleCheck?: GoogleEmailCheckResult;
    deliveryMode?: 'LIVE_GMAIL_SMTP' | 'SANDBOX_OUTBOX';
    sandboxPreview?: EmailNotificationLog;
    error?: string;
  }> {
    const res = await networkManager.fetch('/api/auth/verify-email/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier })
    });
    return res.json();
  }

  public async confirmGmailVerification(
    identifier: string,
    otp: string
  ): Promise<{ success: boolean; user?: User; error?: string }> {
    const res = await networkManager.fetch('/api/auth/verify-email/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, otp })
    });
    const data = await res.json();
    if (data.success && data.verifier) {
      await localDB.saveUser(data.verifier);
    }
    return data;
  }

  public async verifyWithGoogleToken(
    identifier: string,
    idToken: string
  ): Promise<{ success: boolean; user?: User; error?: string }> {
    const res = await networkManager.fetch('/api/auth/verify-email/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, idToken })
    });
    const data = await res.json();
    if (data.success && data.verifier) {
      await localDB.saveUser(data.verifier);
    }
    return data;
  }

  public async getMailConfig(adminId: string): Promise<{
    status: MailGatewayStatus;
    googleClientId: string;
    notifications: EmailNotificationLog[];
  }> {
    const res = await networkManager.fetch('/api/admin/mail/config', {
      headers: { 'x-user-id': adminId }
    });
    return res.json();
  }

  public async saveMailConfig(
    adminId: string,
    config: { smtpUser?: string; smtpPass?: string; smtpHost?: string; smtpPort?: number; googleClientId?: string }
  ): Promise<{ success: boolean; status: MailGatewayStatus }> {
    const res = await networkManager.fetch('/api/admin/mail/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': adminId },
      body: JSON.stringify(config)
    });
    return res.json();
  }

  public async requestSelfGmailShift(
    userId: string,
    newEmail: string
  ): Promise<{
    success: boolean;
    currentEmail?: string;
    targetEmail?: string;
    deliveryMode?: 'LIVE_GMAIL_SMTP' | 'SANDBOX_OUTBOX';
    sandboxPreview?: EmailNotificationLog;
    error?: string;
  }> {
    const res = await networkManager.fetch('/api/auth/change-gmail/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userId },
      body: JSON.stringify({ userId, newEmail })
    });
    return res.json();
  }

  public async confirmSelfGmailShift(
    userId: string,
    otp: string
  ): Promise<{
    success: boolean;
    user?: User;
    deliveryMode?: 'LIVE_GMAIL_SMTP' | 'SANDBOX_OUTBOX';
    sandboxPreview?: EmailNotificationLog;
    error?: string;
  }> {
    const res = await networkManager.fetch('/api/auth/change-gmail/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userId },
      body: JSON.stringify({ userId, otp })
    });
    const data = await res.json();
    if (data.success && Array.isArray(data.offlineVerifiers)) {
      await localDB.saveUsers(data.offlineVerifiers);
    }
    return data;
  }

  public async submitGmailRecoveryRequest(payload: {
    identifier: string;
    requestedNewEmail?: string;
    reason?: string;
  }): Promise<{ success: boolean; request?: GmailRecoveryRequest; error?: string }> {
    const res = await networkManager.fetch('/api/auth/gmail-recovery-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return res.json();
  }

  public async getGmailRecoveryRequests(adminId: string): Promise<GmailRecoveryRequest[]> {
    const res = await networkManager.fetch('/api/admin/gmail-recovery-requests', {
      headers: { 'x-user-id': adminId }
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.requests || [];
  }

  public async resolveGmailRecoveryRequest(
    adminId: string,
    requestId: string,
    action: 'RESOLVE' | 'DISMISS',
    newEmail?: string
  ): Promise<{ success: boolean; request?: GmailRecoveryRequest; user?: User; error?: string }> {
    const res = await networkManager.fetch(`/api/admin/gmail-recovery-requests/${requestId}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': adminId },
      body: JSON.stringify({ action, newEmail })
    });
    return res.json();
  }
}

export const authService = new AuthService();
