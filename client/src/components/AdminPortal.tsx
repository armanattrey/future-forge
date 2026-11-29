import React, { useState, useEffect } from 'react';
import {
  User,
  UserPermissions,
  UserAccessibility,
  EmailNotificationLog,
  GoogleEmailCheckResult,
  MailGatewayStatus,
  GmailRecoveryRequest
} from '@edusync/shared';
import { authService } from '../services/auth';
import {
  UserPlus,
  Users,
  ShieldCheck,
  Accessibility,
  Sliders,
  CheckCircle2,
  AlertCircle,
  Search,
  Lock,
  Power,
  Edit3,
  X,
  GraduationCap,
  BookOpen,
  FileCheck2,
  FileText,
  Shield,
  Activity,
  Fingerprint,
  Mail,
  Send,
  Settings,
  Inbox
} from 'lucide-react';

interface AdminPortalProps {
  currentUser: User;
  onUserUpdated?: (updated: User) => void;
}

const defaultStudentPerms: UserPermissions = {
  curriculum: true,
  assignments: true,
  docs: true,
  exams: true,
  diagnostics: false
};

const defaultTeacherPerms: UserPermissions = {
  curriculum: true,
  assignments: true,
  docs: true,
  exams: true,
  grading: true,
  createAssessments: true,
  diagnostics: true
};

const defaultAccessibility: UserAccessibility = {
  highContrast: false,
  largeText: false,
  extraExamTimePercent: 0,
  screenReaderHints: false
};

export const AdminPortal: React.FC<AdminPortalProps> = ({ currentUser, onUserUpdated }) => {
  const [activeSection, setActiveSection] = useState<'DIRECTORY' | 'GMAIL_GATEWAY'>('DIRECTORY');
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'instructor' | 'student' | 'admin'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Quick Unique-ID Task State (e.g., Change Gmail connected to Individual Unique ID)
  const [lookupUniqueId, setLookupUniqueId] = useState('');
  const [replacementGmail, setReplacementGmail] = useState('');
  const [changingGmail, setChangingGmail] = useState(false);

  // Create Account Form State
  const [newRole, setNewRole] = useState<'student' | 'instructor'>('student');
  const [newUniqueId, setNewUniqueId] = useState('');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [requireGoogleEmail, setRequireGoogleEmail] = useState(true);
  const [emailCheckResult, setEmailCheckResult] = useState<GoogleEmailCheckResult | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [newBatch, setNewBatch] = useState('BTECH 2026-30');
  const [newDepartment, setNewDepartment] = useState('Dept of CSE (Distributed Systems)');
  const [newTitle, setNewTitle] = useState('Assistant Professor');
  const [newPerms, setNewPerms] = useState<UserPermissions>({ ...defaultStudentPerms });
  const [newAccess, setNewAccess] = useState<UserAccessibility>({ ...defaultAccessibility });
  const [creating, setCreating] = useState(false);

  // Edit User Modal State
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editPerms, setEditPerms] = useState<UserPermissions>({ ...defaultStudentPerms });
  const [editAccess, setEditAccess] = useState<UserAccessibility>({ ...defaultAccessibility });
  const [editPassword, setEditPassword] = useState('');
  const [editGmail, setEditGmail] = useState('');
  const [editOtpInput, setEditOtpInput] = useState('');
  const [editSandboxOtp, setEditSandboxOtp] = useState<EmailNotificationLog | null>(null);
  const [editActive, setEditActive] = useState(true);

  // Mail Gateway & Outbox Logs State
  const [mailStatus, setMailStatus] = useState<MailGatewayStatus | null>(null);
  const [notifications, setNotifications] = useState<EmailNotificationLog[]>([]);
  const [recoveryRequests, setRecoveryRequests] = useState<GmailRecoveryRequest[]>([]);
  const [recoveryTargetEmails, setRecoveryTargetEmails] = useState<Record<string, string>>({});
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [googleClientId, setGoogleClientId] = useState('');

  useEffect(() => {
    loadUsers();
    loadMailGateway();
    loadRecoveryRequests();
  }, [currentUser.id]);

  const showNotice = (text: string, type: 'success' | 'error' = 'success') => {
    setBanner({ text, type });
    setTimeout(() => setBanner(null), 6000);
  };

  const loadUsers = async () => {
    setLoading(true);
    try {
      const list = await authService.fetchAdminUsers(currentUser.id);
      setUsers(list);
    } finally {
      setLoading(false);
    }
  };

  const loadMailGateway = async () => {
    try {
      const data = await authService.getMailConfig(currentUser.id);
      setMailStatus(data.status);
      setGoogleClientId(data.googleClientId || '');
      if (data.status.fromEmail) setSmtpUser(data.status.fromEmail);
      setNotifications(data.notifications || []);
    } catch {
      // Offline mode
    }
  };

  const loadRecoveryRequests = async () => {
    try {
      const reqs = await authService.getGmailRecoveryRequests(currentUser.id);
      setRecoveryRequests(reqs);
    } catch {
      // Offline mode
    }
  };

  const handleResolveRecovery = async (req: GmailRecoveryRequest, action: 'RESOLVE' | 'DISMISS') => {
    const chosenEmail = (recoveryTargetEmails[req.id] ?? req.requestedNewEmail ?? '').trim();
    const res = await authService.resolveGmailRecoveryRequest(currentUser.id, req.id, action, chosenEmail);
    if (!res.success) {
      showNotice(res.error || 'Could not resolve recovery request.', 'error');
      return;
    }
    setRecoveryRequests(prev => prev.map(item => (item.id === req.id && res.request ? res.request : item)));
    if (res.user) {
      setUsers(prev => prev.map(u => (u.id === res.user!.id ? res.user! : u)));
    }
    showNotice(
      action === 'RESOLVE'
        ? `Rebound ${req.uniqueId} to ${chosenEmail} and dispatched verification code.`
        : `Dismissed recovery request for ${req.uniqueId}.`
    );
    loadMailGateway();
  };

  const handleRoleChange = (role: 'student' | 'instructor') => {
    setNewRole(role);
    setNewPerms(role === 'instructor' ? { ...defaultTeacherPerms } : { ...defaultStudentPerms });
  };

  const handleVerifyCandidateGoogle = async () => {
    if (!newEmail.trim()) return;
    try {
      const check = await authService.checkGoogleEmail(currentUser.id, newEmail.trim());
      setEmailCheckResult(check);
    } catch {
      showNotice('Connect online to run live Google MX DNS verification.', 'error');
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim() || !newPassword.trim()) return;
    setCreating(true);
    try {
      const res = await authService.createAccount(currentUser.id, {
        name: newName.trim(),
        email: newEmail.trim().toLowerCase(),
        password: newPassword,
        role: newRole,
        uniqueId: newUniqueId.trim() || undefined,
        requireGoogleEmail,
        batch: newRole === 'student' ? newBatch : undefined,
        department: newRole === 'instructor' ? newDepartment : undefined,
        title: newRole === 'instructor' ? newTitle : undefined,
        permissions: newPerms,
        accessibility: newAccess
      });

      if (!res.success || !res.user) {
        showNotice(res.error || 'Could not create account.', 'error');
        return;
      }

      setUsers(prev => [res.user!, ...prev]);
      const otpHint = res.verificationNotification?.otpCode
        ? ` | Verification OTP (${res.verificationNotification.deliveryMode}): ${res.verificationNotification.otpCode}`
        : '';
      showNotice(
        `Created ${newRole === 'instructor' ? 'Teacher' : 'Student'} "${res.user.name}" · Unique ID: ${res.user.uniqueId}${otpHint}`
      );
      setNewName('');
      setNewUniqueId('');
      setNewEmail('');
      setEmailCheckResult(null);
      setNewPassword('');
      setNewAccess({ ...defaultAccessibility });
      loadMailGateway();
    } finally {
      setCreating(false);
    }
  };

  const handleQuickChangeGmailByUniqueId = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupUniqueId.trim() || !replacementGmail.trim()) return;
    setChangingGmail(true);
    try {
      const res = await authService.adminChangeConnectedGmail(
        currentUser.id,
        lookupUniqueId.trim(),
        replacementGmail.trim()
      );
      if (!res.success || !res.user) {
        showNotice(res.error || 'Could not update connected Gmail.', 'error');
        return;
      }
      setUsers(prev => prev.map(u => (u.id === res.user!.id ? res.user! : u)));
      if (res.user.id === currentUser.id && onUserUpdated) {
        onUserUpdated(res.user);
      }
      const otpHint = res.notification?.otpCode ? ` | Verify OTP: ${res.notification.otpCode}` : '';
      showNotice(
        `Updated connected Gmail for ${res.user.uniqueId} -> ${res.user.email} (${res.googleCheck?.provider}). Verification required.${otpHint}`
      );
      setReplacementGmail('');
      loadMailGateway();
    } catch (err: any) {
      showNotice(err?.message || 'Unable to verify Google domain while offline.', 'error');
    } finally {
      setChangingGmail(false);
    }
  };

  const openEditModal = (u: User) => {
    setEditingUser(u);
    setEditGmail(u.email);
    setEditOtpInput('');
    setEditSandboxOtp(null);
    setEditPerms(
      u.permissions || (u.role === 'instructor' ? { ...defaultTeacherPerms } : { ...defaultStudentPerms })
    );
    setEditAccess(u.accessibility || { ...defaultAccessibility });
    setEditActive(u.active !== false);
    setEditPassword('');
  };

  const handleUpdateEmailInModal = async () => {
    if (!editingUser || !editGmail.trim()) return;
    const res = await authService.adminChangeConnectedGmail(
      currentUser.id,
      editingUser.uniqueId,
      editGmail.trim()
    );
    if (!res.success || !res.user) {
      showNotice(res.error || 'Failed to bind Gmail.', 'error');
      return;
    }
    setEditingUser(res.user);
    setUsers(prev => prev.map(u => (u.id === res.user!.id ? res.user! : u)));
    setEditSandboxOtp(res.notification || null);
    showNotice(`Gmail updated for ${res.user.uniqueId} to ${res.user.email}. Verification code sent.`);
    loadMailGateway();
  };

  const handleSendVerificationCodeInModal = async () => {
    if (!editingUser) return;
    const res = await authService.requestGmailVerification(editingUser.uniqueId);
    if (!res.success) {
      showNotice(res.error || 'Could not dispatch verification email.', 'error');
      return;
    }
    setEditSandboxOtp(res.sandboxPreview || null);
    showNotice(`Google verification OTP sent to ${editingUser.email}.`);
    loadMailGateway();
  };

  const handleConfirmVerificationInModal = async () => {
    if (!editingUser || !editOtpInput.trim()) return;
    const res = await authService.confirmGmailVerification(editingUser.uniqueId, editOtpInput.trim());
    if (!res.success || !res.user) {
      showNotice(res.error || 'Invalid OTP.', 'error');
      return;
    }
    setEditingUser(res.user);
    setUsers(prev => prev.map(u => (u.id === res.user!.id ? res.user! : u)));
    setEditOtpInput('');
    setEditSandboxOtp(null);
    showNotice(`${res.user.email} is now Google Verified ✓ for ${res.user.uniqueId}.`);
  };

  const handleSaveEdit = async () => {
    if (!editingUser) return;
    const res = await authService.updateAccount(currentUser.id, editingUser.id, {
      active: editActive,
      permissions: editPerms,
      accessibility: editAccess,
      password: editPassword.trim() ? editPassword : undefined
    });

    if (!res.success || !res.user) {
      showNotice(res.error || 'Failed to update account.', 'error');
      return;
    }

    setUsers(prev => prev.map(u => (u.id === res.user!.id ? res.user! : u)));
    if (res.user.id === currentUser.id && onUserUpdated) {
      onUserUpdated(res.user);
    }
    setEditingUser(null);
    showNotice(`Updated access permissions & accessibility settings for ${res.user.uniqueId}.`);
  };

  const handleSaveMailConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authService.saveMailConfig(currentUser.id, {
        smtpUser: smtpUser.trim(),
        smtpPass: smtpPass.trim() || undefined,
        smtpHost: 'smtp.gmail.com',
        smtpPort: 465,
        googleClientId: googleClientId.trim()
      });
      setMailStatus(res.status);
      setSmtpPass('');
      showNotice(
        res.status.configured
          ? `Gmail SMTP active (${res.status.fromEmail}). Verification & Forgot Password emails now send to real Gmail inboxes.`
          : 'Mail gateway saved in Local Sandbox Fallback mode.'
      );
    } catch (err: any) {
      showNotice(err?.message || 'Could not save mail configuration.', 'error');
    }
  };

  const toggleQuickActive = async (u: User) => {
    if (u.id === currentUser.id) return;
    const nextActive = u.active === false;
    const res = await authService.updateAccount(currentUser.id, u.id, { active: nextActive });
    if (res.success && res.user) {
      setUsers(prev => prev.map(item => (item.id === u.id ? res.user! : item)));
      showNotice(`${res.user.uniqueId} (${res.user.name}) ${nextActive ? 'activated' : 'suspended'}.`);
    }
  };

  const matchedQuickUser = users.find(
    u => u.uniqueId.toLowerCase() === lookupUniqueId.trim().toLowerCase()
  );

  const filteredUsers = users.filter(u => {
    if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
    const q = searchQuery.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.uniqueId || '').toLowerCase().includes(q) ||
      (u.batch || '').toLowerCase().includes(q) ||
      (u.department || '').toLowerCase().includes(q)
    );
  });

  const teacherCount = users.filter(u => u.role === 'instructor').length;
  const studentCount = users.filter(u => u.role === 'student').length;
  const verifiedCount = users.filter(u => u.emailVerified).length;

  return (
    <div className="space-y-6">
      {/* Central Admin Hero Banner */}
      <div className="bg-gradient-to-r from-[#0f172a] via-[#1e1b4b] to-[#1e3a8a] text-white p-6 sm:p-8 rounded-3xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6 border border-slate-800">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-widest text-indigo-300 bg-indigo-950/80 px-2.5 py-0.5 rounded-full border border-indigo-400/30">
              Central Control · {currentUser.uniqueId}
            </span>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs text-slate-300 font-medium">{currentUser.email}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Unique ID Identity, Google Gmail & Access Control
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
            Assign an immutable Individual Unique ID to every Teacher and Student, update connected Google/Gmail addresses by Unique ID, enforce verification, and configure permissions & accessibility.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="bg-white/10 backdrop-blur-md p-3 px-4 rounded-2xl border border-white/10 text-center">
            <div className="text-xl font-black text-white">{teacherCount}</div>
            <div className="text-[10px] text-slate-300 uppercase tracking-wider font-semibold">Teachers</div>
          </div>
          <div className="bg-white/10 backdrop-blur-md p-3 px-4 rounded-2xl border border-white/10 text-center">
            <div className="text-xl font-black text-emerald-300">{studentCount}</div>
            <div className="text-[10px] text-slate-300 uppercase tracking-wider font-semibold">Students</div>
          </div>
          <div className="bg-white/10 backdrop-blur-md p-3 px-4 rounded-2xl border border-white/10 text-center">
            <div className="text-xl font-black text-amber-300">{verifiedCount}/{users.length}</div>
            <div className="text-[10px] text-slate-300 uppercase tracking-wider font-semibold">Verified</div>
          </div>
        </div>
      </div>

      {/* Top Section Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-slate-200/80 rounded-2xl text-xs font-bold">
          <button
            onClick={() => setActiveSection('DIRECTORY')}
            className={`px-4 py-2 rounded-xl flex items-center gap-1.5 transition ${
              activeSection === 'DIRECTORY' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Users className="w-4 h-4 text-blue-800" />
            <span>Unique IDs, Provisioning & Gmail Binding</span>
          </button>
          <button
            onClick={() => {
              setActiveSection('GMAIL_GATEWAY');
              loadMailGateway();
            }}
            className={`px-4 py-2 rounded-xl flex items-center gap-1.5 transition ${
              activeSection === 'GMAIL_GATEWAY' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Settings className="w-4 h-4 text-indigo-800" />
            <span>Google Mail Gateway & Notification Log</span>
            <span className="px-1.5 py-0.2 rounded-full bg-indigo-100 text-indigo-900 text-[10px] font-mono">
              {notifications.length}
            </span>
          </button>
        </div>

        <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
          <Mail className="w-3.5 h-3.5 text-blue-700" />
          <span>
            Delivery Mode:{' '}
            <strong className="text-slate-800">
              {mailStatus?.configured ? `Live Gmail SMTP (${mailStatus.fromEmail})` : 'Local Sandbox Outbox'}
            </strong>
          </span>
        </div>
      </div>

      {banner && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-semibold flex items-center gap-2 border ${
            banner.type === 'error'
              ? 'bg-rose-50 border-rose-300 text-rose-900'
              : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}
        >
          {banner.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
          <span className="break-all">{banner.text}</span>
        </div>
      )}

      {activeSection === 'DIRECTORY' ? (
        <>
          {/* Pending "Don't have email access -> Central Admin" Requests */}
          {recoveryRequests.some(r => r.status === 'PENDING') && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-rose-950 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600" />
                    <span>Gmail Access-Loss Requests (Requires Central Admin)</span>
                  </h2>
                  <p className="text-[11px] text-rose-800">
                    Users without access to their old Gmail requested a Unique ID Gmail re-bind.
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-rose-200 text-rose-950 text-[10px] font-bold">
                  {recoveryRequests.filter(r => r.status === 'PENDING').length} Pending
                </span>
              </div>

              <div className="space-y-2.5">
                {recoveryRequests
                  .filter(r => r.status === 'PENDING')
                  .map(req => (
                    <div
                      key={req.id}
                      className="bg-white border border-rose-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold bg-slate-900 text-white px-2 py-0.5 rounded text-[10px]">
                            {req.uniqueId}
                          </span>
                          <span className="font-bold text-slate-900">{req.userName}</span>
                          <span className="text-[10px] text-slate-500 font-mono">Old: {req.currentEmail}</span>
                        </div>
                        <div className="text-[11px] text-slate-600">{req.reason}</div>
                      </div>

                      <div className="flex items-center gap-2 flex-1 min-w-[260px] justify-end">
                        <input
                          type="email"
                          value={recoveryTargetEmails[req.id] ?? req.requestedNewEmail ?? ''}
                          onChange={e =>
                            setRecoveryTargetEmails(prev => ({ ...prev, [req.id]: e.target.value }))
                          }
                          placeholder="Verified new @gmail.com"
                          className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-xs w-56"
                        />
                        <button
                          type="button"
                          onClick={() => handleResolveRecovery(req, 'RESOLVE')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px]"
                        >
                          Approve & Rebind
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolveRecovery(req, 'DISMISS')}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px]"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Quick Manage by Individual Unique ID Bar */}
          <form
            onSubmit={handleQuickChangeGmailByUniqueId}
            className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Fingerprint className="w-4 h-4 text-indigo-700" />
                  <span>Quick Action by Individual Unique ID — Rebind Connected Gmail</span>
                </h2>
                <p className="text-[11px] text-slate-500">
                  Enter any person&apos;s Unique ID (e.g. <span className="font-mono">EDU-STU-2026-001</span> or{' '}
                  <span className="font-mono">EDU-FAC-1001</span>) to change their connected Gmail and trigger Google email verification.
                </p>
              </div>
              {matchedQuickUser && (
                <div className="text-[11px] bg-indigo-50 border border-indigo-200 text-indigo-950 px-3 py-1.5 rounded-xl flex items-center gap-2">
                  <span className="font-bold">{matchedQuickUser.name}</span>
                  <span className="font-mono text-indigo-700">({matchedQuickUser.email})</span>
                  <button
                    type="button"
                    onClick={() => openEditModal(matchedQuickUser)}
                    className="underline font-bold text-blue-800 ml-1"
                  >
                    Open Full Settings
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
              <div className="md:col-span-4">
                <input
                  type="text"
                  list="edusync-unique-ids"
                  value={lookupUniqueId}
                  onChange={e => setLookupUniqueId(e.target.value)}
                  placeholder="Enter Unique ID (e.g. EDU-STU-2026-001)"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 font-mono text-slate-900"
                  required
                />
                <datalist id="edusync-unique-ids">
                  {users.map(u => (
                    <option key={u.id} value={u.uniqueId}>
                      {u.name} ({u.email})
                    </option>
                  ))}
                </datalist>
              </div>

              <div className="md:col-span-5">
                <input
                  type="email"
                  value={replacementGmail}
                  onChange={e => setReplacementGmail(e.target.value)}
                  placeholder="New Google / Gmail address (e.g. student.real@gmail.com)"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 font-mono text-slate-900"
                  required
                />
              </div>

              <div className="md:col-span-3">
                <button
                  type="submit"
                  disabled={changingGmail}
                  className="w-full h-full py-2.5 px-4 bg-indigo-900 hover:bg-indigo-800 text-white font-bold rounded-xl flex items-center justify-center gap-1.5 transition"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{changingGmail ? 'Verifying...' : 'Update Gmail & Verify'}</span>
                </button>
              </div>
            </div>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* LEFT: Provision New Teacher or Student Account (5 cols) */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5 self-start">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-blue-900" />
                  <span>Create Account with Unique ID</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Every user gets a unique ID and Google-verified email check + verification OTP.
                </p>
              </div>

              <form onSubmit={handleCreateAccount} className="space-y-4 text-xs">
                {/* Role Toggle */}
                <div className="bg-slate-100 p-1 rounded-xl flex gap-1">
                  <button
                    type="button"
                    onClick={() => handleRoleChange('student')}
                    className={`flex-1 py-2 rounded-lg font-bold transition flex items-center justify-center gap-1.5 ${
                      newRole === 'student' ? 'bg-white text-blue-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Student Account</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRoleChange('instructor')}
                    className={`flex-1 py-2 rounded-lg font-bold transition flex items-center justify-center gap-1.5 ${
                      newRole === 'instructor' ? 'bg-white text-amber-800 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Teacher Account</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Full Name</label>
                    <input
                      type="text"
                      value={newName}
                      onChange={e => setNewName(e.target.value)}
                      placeholder={newRole === 'instructor' ? 'e.g. Prof. Kabir Rao' : 'e.g. Meera Nair'}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                      required
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Individual Unique ID <span className="font-normal text-slate-400">(auto if blank)</span>
                    </label>
                    <input
                      type="text"
                      value={newUniqueId}
                      onChange={e => setNewUniqueId(e.target.value.toUpperCase())}
                      placeholder={newRole === 'instructor' ? 'EDU-FAC-1003' : 'EDU-STU-2026-006'}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-slate-700">Connected Google / Gmail Account</label>
                    <button
                      type="button"
                      onClick={handleVerifyCandidateGoogle}
                      className="text-[11px] font-bold text-blue-800 hover:underline"
                    >
                      Verify Google Domain
                    </button>
                  </div>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={e => {
                      setNewEmail(e.target.value);
                      setEmailCheckResult(null);
                    }}
                    placeholder={newRole === 'instructor' ? 'kabir.rao@gmail.com' : 'meera.nair@gmail.com'}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-mono"
                    required
                  />
                  {emailCheckResult && (
                    <div
                      className={`mt-1.5 text-[11px] px-2.5 py-1.5 rounded-lg border ${
                        emailCheckResult.isGoogleDomain
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-rose-50 border-rose-200 text-rose-900'
                      }`}
                    >
                      {emailCheckResult.reason}
                    </div>
                  )}
                  <label className="flex items-center gap-2 mt-1.5 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={requireGoogleEmail}
                      onChange={e => setRequireGoogleEmail(e.target.checked)}
                      className="rounded accent-blue-900"
                    />
                    <span>Verify email belongs to Gmail or Google Workspace MX before creating</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Initial Password</label>
                    <input
                      type="text"
                      value={newPassword}
                      onChange={e => setNewPassword(e.target.value)}
                      placeholder="Set initial password"
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-mono"
                      required
                    />
                  </div>

                  {newRole === 'student' ? (
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Batch / Cohort</label>
                      <input
                        type="text"
                        value={newBatch}
                        onChange={e => setNewBatch(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Faculty Title</label>
                      <input
                        type="text"
                        value={newTitle}
                        onChange={e => setNewTitle(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                      />
                    </div>
                  )}
                </div>

                {newRole === 'instructor' && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Department</label>
                    <input
                      type="text"
                      value={newDepartment}
                      onChange={e => setNewDepartment(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                    />
                  </div>
                )}

                {/* Feature Permissions */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-bold text-slate-800 uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-blue-800" />
                    <span>Enabled Features & Modules</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newPerms.curriculum}
                        onChange={e => setNewPerms(p => ({ ...p, curriculum: e.target.checked }))}
                        className="rounded accent-blue-900"
                      />
                      <span>Course Curriculum</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newPerms.assignments}
                        onChange={e => setNewPerms(p => ({ ...p, assignments: e.target.checked }))}
                        className="rounded accent-blue-900"
                      />
                      <span>{newRole === 'instructor' ? 'Grade Assignments' : 'Assignments Lab'}</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newPerms.docs}
                        onChange={e => setNewPerms(p => ({ ...p, docs: e.target.checked }))}
                        className="rounded accent-blue-900"
                      />
                      <span>Collaborative Docs</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newPerms.exams}
                        onChange={e => setNewPerms(p => ({ ...p, exams: e.target.checked }))}
                        className="rounded accent-blue-900"
                      />
                      <span>{newRole === 'instructor' ? 'Exams & Live Scores' : 'Exams & Practice'}</span>
                    </label>
                    {newRole === 'instructor' && (
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newPerms.createAssessments !== false}
                          onChange={e => setNewPerms(p => ({ ...p, createAssessments: e.target.checked }))}
                          className="rounded accent-blue-900"
                        />
                        <span>Create Assignments</span>
                      </label>
                    )}
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newPerms.diagnostics}
                        onChange={e => setNewPerms(p => ({ ...p, diagnostics: e.target.checked }))}
                        className="rounded accent-blue-900"
                      />
                      <span>System Diagnostics</span>
                    </label>
                  </div>
                </div>

                {/* Accessibility Accommodations */}
                <div className="p-3.5 rounded-xl bg-blue-50/50 border border-blue-200 space-y-2.5">
                  <div className="font-bold text-blue-950 uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                    <Accessibility className="w-3.5 h-3.5 text-blue-800" />
                    <span>Accessibility & Accommodations</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newAccess.largeText}
                        onChange={e => setNewAccess(a => ({ ...a, largeText: e.target.checked }))}
                        className="rounded accent-blue-900"
                      />
                      <span>Large Readable Text</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newAccess.highContrast}
                        onChange={e => setNewAccess(a => ({ ...a, highContrast: e.target.checked }))}
                        className="rounded accent-blue-900"
                      />
                      <span>High-Contrast Mode</span>
                    </label>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Exam Extended Time Allowance
                    </label>
                    <select
                      value={newAccess.extraExamTimePercent}
                      onChange={e =>
                        setNewAccess(a => ({
                          ...a,
                          extraExamTimePercent: Number(e.target.value) as 0 | 25 | 50
                        }))
                      }
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
                    >
                      <option value={0}>Standard Time (0% extra)</option>
                      <option value={25}>+25% Extended Exam Time</option>
                      <option value={50}>+50% Extended Exam Time</option>
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={creating}
                  className="w-full py-2.5 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-xl shadow-sm transition flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{creating ? 'Creating Account...' : 'Create & Dispatch Google Verification'}</span>
                </button>
              </form>
            </div>

            {/* RIGHT: Account Directory & Access Management (7 cols) */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Users className="w-5 h-5 text-blue-900" />
                    <span>Identity Directory ({filteredUsers.length})</span>
                  </h2>
                  <p className="text-xs text-slate-500">
                    Search by Individual Unique ID, Name, or connected Gmail.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      placeholder="Unique ID, name, gmail..."
                      className="bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs w-48"
                    />
                  </div>

                  <select
                    value={roleFilter}
                    onChange={e => setRoleFilter(e.target.value as any)}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold"
                  >
                    <option value="ALL">All Roles</option>
                    <option value="instructor">Teachers</option>
                    <option value="student">Students</option>
                    <option value="admin">Admins</option>
                  </select>
                </div>
              </div>

              {loading ? (
                <div className="p-8 text-center text-xs text-slate-400">Loading directory...</div>
              ) : (
                <div className="space-y-3">
                  {filteredUsers.map(u => {
                    const isSuspended = u.active === false;
                    const perms = u.permissions;
                    const access = u.accessibility;

                    return (
                      <div
                        key={u.id}
                        className={`p-4 rounded-2xl border transition ${
                          isSuspended
                            ? 'bg-slate-50/70 border-rose-200 opacity-75'
                            : 'bg-slate-50/50 border-slate-200 hover:border-blue-300'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-[11px] font-black px-2 py-0.5 rounded-lg bg-slate-900 text-white select-all">
                                {u.uniqueId}
                              </span>
                              <span className="text-sm font-bold text-slate-900">{u.name}</span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                                  u.role === 'admin'
                                    ? 'bg-indigo-100 text-indigo-900 border border-indigo-200'
                                    : u.role === 'instructor'
                                    ? 'bg-amber-100 text-amber-900 border border-amber-200'
                                    : 'bg-blue-100 text-blue-900 border border-blue-200'
                                }`}
                              >
                                {u.role === 'instructor' ? 'Teacher' : u.role}
                              </span>
                              {u.emailVerified ? (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                                  Google Verified ✓
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                                  Pending Google Verify
                                </span>
                              )}
                              {isSuspended && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                                  Suspended
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-mono text-slate-600">
                              {u.email} · {u.role === 'student' ? u.batch : u.title || u.department}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => openEditModal(u)}
                              className="px-3 py-1.5 rounded-lg bg-white hover:bg-blue-50 border border-slate-300 text-xs font-bold text-slate-700 hover:text-blue-900 flex items-center gap-1 transition"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Gmail & Access</span>
                            </button>

                            {u.id !== currentUser.id && (
                              <button
                                onClick={() => toggleQuickActive(u)}
                                className={`p-1.5 rounded-lg border transition ${
                                  isSuspended
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                                    : 'bg-white border-slate-300 text-slate-500 hover:text-rose-600'
                                }`}
                                title={isSuspended ? 'Reactivate Account' : 'Suspend Account'}
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Feature & Accessibility Badges */}
                        <div className="flex flex-wrap items-center gap-1.5 mt-3 pt-2.5 border-t border-slate-200/70 text-[10px]">
                          {perms?.curriculum && (
                            <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-semibold flex items-center gap-1">
                              <BookOpen className="w-3 h-3 text-blue-700" /> Curriculum
                            </span>
                          )}
                          {perms?.assignments && (
                            <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-semibold flex items-center gap-1">
                              <FileCheck2 className="w-3 h-3 text-indigo-700" />{' '}
                              {u.role === 'instructor' ? 'SpeedGrader' : 'Assignments'}
                            </span>
                          )}
                          {perms?.docs && (
                            <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-semibold flex items-center gap-1">
                              <FileText className="w-3 h-3 text-purple-700" /> CRDT Docs
                            </span>
                          )}
                          {perms?.exams && (
                            <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-semibold flex items-center gap-1">
                              <Shield className="w-3 h-3 text-rose-700" /> Exams
                            </span>
                          )}
                          {perms?.diagnostics && (
                            <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold flex items-center gap-1">
                              <Activity className="w-3 h-3" /> Diagnostics
                            </span>
                          )}
                          {(access?.extraExamTimePercent || 0) > 0 && (
                            <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-bold">
                              +{access?.extraExamTimePercent}% Exam Time
                            </span>
                          )}
                          {access?.largeText && (
                            <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-900 font-bold">
                              Large Text
                            </span>
                          )}
                          {access?.highContrast && (
                            <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-bold">
                              High Contrast
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        /* GOOGLE GMAIL GATEWAY & NOTIFICATION LOG */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveMailConfig}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4 text-xs self-start"
          >
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Settings className="w-4 h-4 text-blue-900" />
                <span>Live Gmail SMTP & Google OAuth Setup</span>
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                Connect a Gmail sender + Google App Password (`smtp.gmail.com:465`) to send real verification codes, Forgot Password OTPs, and password-change alerts directly to users&apos; Gmail inboxes. Without SMTP credentials, notifications stay inspectable in the Local Sandbox Outbox.
              </p>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Sender Gmail Address (`GMAIL_SMTP_USER`)</label>
              <input
                type="email"
                value={smtpUser}
                onChange={e => setSmtpUser(e.target.value)}
                placeholder="your.institute.sender@gmail.com"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Gmail App Password (`GMAIL_SMTP_PASS`)
              </label>
              <input
                type="password"
                value={smtpPass}
                onChange={e => setSmtpPass(e.target.value)}
                placeholder={mailStatus?.configured ? 'Configured (enter to rotate)' : '16-char Google App Password'}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Google OAuth Client ID (Optional `GOOGLE_CLIENT_ID`)
              </label>
              <input
                type="text"
                value={googleClientId}
                onChange={e => setGoogleClientId(e.target.value)}
                placeholder="1234567890-xxxx.apps.googleusercontent.com"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-xl shadow-sm"
            >
              Save Mail Gateway Configuration
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Inbox className="w-4 h-4 text-indigo-800" />
                  <span>Gmail Dispatches & Password Notification Audit ({notifications.length})</span>
                </h2>
                <p className="text-[11px] text-slate-500">
                  Tracks verification OTPs, Forgot Password requests, Gmail re-bindings, and security change notifications.
                </p>
              </div>
              <button
                onClick={loadMailGateway}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
              >
                Refresh
              </button>
            </div>

            {notifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                No Gmail notifications triggered yet. Create a user, change connected Gmail by Unique ID, or trigger Forgot Password to inspect dispatches here.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {notifications.map(n => (
                  <div
                    key={n.id}
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold px-2 py-0.5 rounded bg-slate-900 text-white text-[10px]">
                          {n.recipientUniqueId}
                        </span>
                        <span className="font-bold text-slate-900">{n.kind}</span>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          n.deliveryMode === 'LIVE_GMAIL_SMTP'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {n.deliveryMode}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-blue-900">To: {n.recipientEmail}</div>
                    <div className="font-semibold text-slate-800">{n.subject}</div>
                    <div className="text-[11px] text-slate-600">{n.bodyPreview}</div>
                    {n.otpCode && (
                      <div className="text-[11px] font-mono text-indigo-900 font-bold">
                        OTP Code: <span className="select-all">{n.otpCode}</span>
                      </div>
                    )}
                    {n.error && <div className="text-[11px] text-rose-700 font-semibold">{n.error}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Gmail, Verification, Permissions & Accessibility Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden my-8">
            <div className="p-5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-black px-2 py-0.5 rounded bg-slate-900 text-white">
                    {editingUser.uniqueId}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900">{editingUser.name}</h3>
                </div>
                <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                  {editingUser.email} ·{' '}
                  {editingUser.emailVerified
                    ? `Google Verified (${editingUser.emailVerificationMethod || 'VERIFIED'})`
                    : 'Pending Google Verification'}
                </p>
              </div>
              <button
                onClick={() => setEditingUser(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              {/* Connected Gmail Management for Unique ID */}
              <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-indigo-950 uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" />
                    <span>Connected Google / Gmail Account</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSendVerificationCodeInModal}
                    className="text-[11px] font-bold text-blue-800 hover:underline flex items-center gap-1"
                  >
                    <Send className="w-3 h-3" />
                    <span>Send Verify OTP</span>
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="email"
                    value={editGmail}
                    onChange={e => setEditGmail(e.target.value)}
                    className="flex-1 bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleUpdateEmailInModal}
                    className="px-3 py-1.5 rounded-xl bg-indigo-900 hover:bg-indigo-800 text-white font-bold text-[11px]"
                  >
                    Rebind Gmail
                  </button>
                </div>

                {editSandboxOtp?.otpCode && (
                  <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-[11px]">
                    Sandbox Verification OTP: <strong className="font-mono">{editSandboxOtp.otpCode}</strong>
                  </div>
                )}

                {!editingUser.emailVerified && (
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={editOtpInput}
                      onChange={e => setEditOtpInput(e.target.value)}
                      placeholder="Confirm 6-digit Google OTP"
                      className="flex-1 bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleConfirmVerificationInModal}
                      className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px]"
                    >
                      Verify Gmail
                    </button>
                  </div>
                )}
              </div>

              {/* Feature toggles */}
              <div className="space-y-2">
                <div className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Module & Feature Permissions
                </div>
                <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editPerms.curriculum}
                      onChange={e => setEditPerms(p => ({ ...p, curriculum: e.target.checked }))}
                      className="rounded accent-blue-900"
                    />
                    <span>Course Curriculum</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editPerms.assignments}
                      onChange={e => setEditPerms(p => ({ ...p, assignments: e.target.checked }))}
                      className="rounded accent-blue-900"
                    />
                    <span>{editingUser.role === 'instructor' ? 'Grade Assignments' : 'Assignments Lab'}</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editPerms.docs}
                      onChange={e => setEditPerms(p => ({ ...p, docs: e.target.checked }))}
                      className="rounded accent-blue-900"
                    />
                    <span>Collaborative Docs</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editPerms.exams}
                      onChange={e => setEditPerms(p => ({ ...p, exams: e.target.checked }))}
                      className="rounded accent-blue-900"
                    />
                    <span>{editingUser.role === 'instructor' ? 'Live Scores & Exams' : 'Exams & Practice'}</span>
                  </label>
                  {editingUser.role === 'instructor' && (
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editPerms.createAssessments !== false}
                        onChange={e => setEditPerms(p => ({ ...p, createAssessments: e.target.checked }))}
                        className="rounded accent-blue-900"
                      />
                      <span>Create Assignments</span>
                    </label>
                  )}
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editPerms.diagnostics}
                      onChange={e => setEditPerms(p => ({ ...p, diagnostics: e.target.checked }))}
                      className="rounded accent-blue-900"
                    />
                    <span>System Diagnostics</span>
                  </label>
                </div>
              </div>

              {/* Accessibility Settings */}
              <div className="space-y-2">
                <div className="font-bold text-blue-950 uppercase tracking-wider text-[10px]">
                  Accessibility Accommodations
                </div>
                <div className="bg-blue-50/50 p-3.5 rounded-xl border border-blue-200 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editAccess.largeText}
                        onChange={e => setEditAccess(a => ({ ...a, largeText: e.target.checked }))}
                        className="rounded accent-blue-900"
                      />
                      <span>Large Text Size</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editAccess.highContrast}
                        onChange={e => setEditAccess(a => ({ ...a, highContrast: e.target.checked }))}
                        className="rounded accent-blue-900"
                      />
                      <span>High-Contrast Mode</span>
                    </label>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Exam Time Allowance</label>
                    <select
                      value={editAccess.extraExamTimePercent}
                      onChange={e =>
                        setEditAccess(a => ({
                          ...a,
                          extraExamTimePercent: Number(e.target.value) as 0 | 25 | 50
                        }))
                      }
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
                    >
                      <option value={0}>Standard (0% extra)</option>
                      <option value={25}>+25% Extended Exam Time</option>
                      <option value={50}>+50% Extended Exam Time</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Reset Password + Active Toggle */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Admin Override Password
                  </label>
                  <input
                    type="text"
                    value={editPassword}
                    onChange={e => setEditPassword(e.target.value)}
                    placeholder="Leave blank to keep"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 p-2.5 w-full bg-slate-50 rounded-xl border border-slate-200 cursor-pointer font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={editActive}
                      disabled={editingUser.id === currentUser.id}
                      onChange={e => setEditActive(e.target.checked)}
                      className="rounded accent-emerald-600"
                    />
                    <span>{editActive ? 'Account Active' : 'Account Suspended'}</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-xl text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEdit}
                className="px-5 py-2 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-xl text-xs"
              >
                Save Access Settings
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
