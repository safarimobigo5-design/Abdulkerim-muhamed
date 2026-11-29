import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import logoImg from '../assets/images/alfewz_academy_logo_1795704888637.jpg';
import { Button, Field, Input, LanguageSwitch, ROLE_ICONS } from '../components/ui.tsx';
import { apiFetch, getClientLocalClock, setStoredToken, useToast } from '../lib/api.tsx';
import { useFirebase } from '../lib/firebaseProvider.tsx';
import { useI18n } from '../lib/i18n.tsx';
import { isValidRole } from '../shared/roles.ts';
import type { PublicUser, Role, StudentMeetingAssignment } from '../shared/types.ts';

export function LoginPage() {
  const { role } = useParams<{ role: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { t, roleLabel } = useI18n();
  const toast = useToast();
  const { connectGoogle, ensureUserDocs, syncMeetingAssignmentToCloud } = useFirebase();

  const linkToken = searchParams.get('token');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [linkBusy, setLinkBusy] = useState(Boolean(isValidRole(role) && linkToken));
  const [linkError, setLinkError] = useState<string | null>(null);
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [demoAccounts, setDemoAccounts] = useState<Partial<Record<Role, { email: string; full_name: string }>>>({});
  const attemptedLinkRef = useRef<string | null>(null);

  useEffect(() => {
    apiFetch<{ accounts: Partial<Record<Role, { email: string; full_name: string }>> }>('/api/auth/demo-accounts')
      .then((res) => setDemoAccounts(res.accounts))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isValidRole(role) || !linkToken) {
      setLinkBusy(false);
      return;
    }
    const attemptKey = `${role}:${linkToken}`;
    if (attemptedLinkRef.current === attemptKey) return;
    attemptedLinkRef.current = attemptKey;
    let cancelled = false;
    setLinkBusy(true);
    setLinkError(null);
    const { localTime, localDate } = getClientLocalClock();
    apiFetch<{
      token: string;
      user: PublicUser;
      role?: Role;
      assignedMeeting?: StudentMeetingAssignment | null;
    }>('/api/auth/login-link', {
      method: 'POST',
      body: JSON.stringify({ token: linkToken, role, localTime, localDate }),
    })
      .then((res) => {
        if (cancelled) return;
        const resolvedRole = res.role && isValidRole(res.role) ? res.role : role;
        setStoredToken(res.token);
        if (resolvedRole === 'student' && res.assignedMeeting) {
          toast.success(
            t('autoAssignedNotice', {
              ustaz: res.assignedMeeting.slot_label,
              time: `${res.assignedMeeting.scheduled_time}–${res.assignedMeeting.end_time}`,
            })
          );
        }
        navigate(`/app/${resolvedRole}`, { replace: true });
      })
      .catch((err) => {
        if (cancelled) return;
        const code = err instanceof Error ? err.message : String(err);
        if (code === 'LINK_EXPIRED') setLinkError(t('studentLinkExpired'));
        else if (code === 'INACTIVE') setLinkError(t('inactive'));
        else setLinkError(t('studentLinkInvalid'));
        setLinkBusy(false);
        setSearchParams({}, { replace: true });
      });
    return () => {
      cancelled = true;
    };
  }, [role, linkToken, navigate, setSearchParams, t, toast]);

  if (!isValidRole(role)) {
    return <Navigate to="/" replace />;
  }

  const activeRole = role;
  const Icon = ROLE_ICONS[activeRole];
  const demo = demoAccounts[activeRole];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'forgot') {
        await apiFetch('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim() }),
        });
        toast.success(t('resetSent'));
        setMode('login');
        return;
      }

      const { localTime, localDate } = getClientLocalClock();
      const res = await apiFetch<{
        token: string;
        user: PublicUser;
        assignedMeeting?: StudentMeetingAssignment | null;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          password,
          role: activeRole,
          localTime,
          localDate,
        }),
      });
      setStoredToken(res.token);
      if (activeRole === 'student' && res.assignedMeeting) {
        toast.success(
          t('autoAssignedNotice', {
            ustaz: res.assignedMeeting.slot_label,
            time: `${res.assignedMeeting.scheduled_time}–${res.assignedMeeting.end_time}`,
          })
        );
      }
      navigate(`/app/${activeRole}`, { replace: true });
    } catch (err) {
      const code = err instanceof Error ? err.message : String(err);
      if (code === 'INACTIVE') toast.error(t('inactive'));
      else if (code === 'WRONG_ROLE') toast.error(t('wrongRole', { role: roleLabel(activeRole) }));
      else toast.error(code);
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleSignIn() {
    setBusy(true);
    try {
      const fbUser = await connectGoogle();
      const idToken = await fbUser.getIdToken();
      const { localTime, localDate } = getClientLocalClock();
      const res = await apiFetch<{
        token: string;
        user: PublicUser;
        assignedMeeting?: StudentMeetingAssignment | null;
      }>('/api/auth/firebase', {
        method: 'POST',
        body: JSON.stringify({ idToken, role: activeRole, localTime, localDate }),
      });
      await ensureUserDocs(fbUser, activeRole, res.user.id);
      if (activeRole === 'student' && res.assignedMeeting) {
        syncMeetingAssignmentToCloud(res.assignedMeeting, res.assignedMeeting.slot_label).catch(
          () => {}
        );
        toast.success(
          t('autoAssignedNotice', {
            ustaz: res.assignedMeeting.slot_label,
            time: `${res.assignedMeeting.scheduled_time}–${res.assignedMeeting.end_time}`,
          })
        );
      }
      setStoredToken(res.token);
      navigate(`/app/${activeRole}`, { replace: true });
    } catch (err) {
      const code = err instanceof Error ? err.message : String(err);
      if (code === 'INACTIVE') toast.error(t('inactive'));
      else if (code === 'ACCOUNT_NOT_PROVISIONED') toast.error(t('accountNotProvisioned'));
      else if (code === 'WRONG_ROLE') toast.error(t('wrongRole', { role: roleLabel(activeRole) }));
      else if (!code.includes('popup-closed-by-user')) toast.error(code);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="bg-hero relative hidden flex-col justify-between p-10 text-primary-foreground lg:flex">
        <Link to="/" className="inline-flex items-center gap-2 text-sm opacity-85 hover:opacity-100">
          <ArrowLeft className="size-4" />
          {t('choosePortal')}
        </Link>

        <div>
          <div className="flex items-center gap-3">
            <img
              src={logoImg}
              alt={t('appName')}
              referrerPolicy="no-referrer"
              className="size-16 rounded-2xl bg-[#FDFBF6] p-0.5 object-cover shadow-lift ring-1 ring-white/25"
            />
            <span className="flex size-12 items-center justify-center rounded-xl bg-gold-gradient text-gold-foreground shadow-lift">
              <Icon className="size-6" />
            </span>
          </div>
          <h1 className="mt-6 text-5xl font-semibold leading-tight">{roleLabel(role)}</h1>
          <p className="mt-3 max-w-sm text-base opacity-80">
            {t('appName')} · {t('appTagline')}
          </p>
        </div>

        <div className="text-xs opacity-75">
          {activeRole === 'student' ? t('adminIssuedAccountNote') : `${t('appName')} · ${t('appTagline')}`}
        </div>
      </aside>

      <main className="flex flex-col bg-pattern">
        <div className="flex items-center justify-between p-5">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground lg:invisible"
          >
            <ArrowLeft className="size-4" />
            {t('choosePortal')}
          </Link>
          <LanguageSwitch />
        </div>

        <div className="flex flex-1 items-center justify-center px-6 pb-16">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-7 shadow-lift">
            <div className="mb-6">
              <div className="mb-3 flex items-center gap-2.5 lg:hidden">
                <img
                  src={logoImg}
                  alt={t('appName')}
                  referrerPolicy="no-referrer"
                  className="size-11 rounded-xl bg-[#FDFBF6] p-0.5 object-cover shadow-soft ring-1 ring-border"
                />
                <span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
                  <Icon className="size-5" />
                </span>
              </div>
              {(activeRole === 'admin' || activeRole === 'owner') && (
                <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-muted p-1">
                  {(['admin', 'owner'] as const).map((r) => (
                    <Link
                      key={r}
                      to={`/login/${r}`}
                      className={`rounded-lg py-1.5 text-center text-xs font-semibold transition-colors ${
                        activeRole === r
                          ? 'bg-card text-foreground shadow-soft'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {roleLabel(r)}
                    </Link>
                  ))}
                </div>
              )}
              <h2 className="font-display text-2xl font-semibold text-foreground">
                {t('loginTitle', { role: roleLabel(role) })}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{t('loginSub')}</p>
            </div>

            {linkError && (
              <div className="mb-4 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs font-medium text-destructive">
                {linkError}
              </div>
            )}

            {linkBusy ? (
              <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
                <Loader2 className="size-8 animate-spin text-primary" />
                <p className="text-sm font-medium text-foreground">
                  {activeRole === 'student' ? t('signingInWithLink') : t('signingInWithPortalLink')}
                </p>
              </div>
            ) : (
              <>
            <form onSubmit={handleSubmit} className="space-y-4">
              <Field label={t('email')}>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@alhudagateway.et"
                />
              </Field>

              {mode === 'login' && (
                <Field label={t('password')}>
                  <Input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </Field>
              )}

              <Button type="submit" className="w-full" disabled={busy}>
                {mode === 'forgot'
                  ? t('sendReset')
                  : busy
                  ? t('signingIn')
                  : t('signIn')}
              </Button>
            </form>

            {mode === 'login' && (
              <div className="mt-3">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={busy}
                  onClick={handleGoogleSignIn}
                >
                  {t('signInGoogle')}
                </Button>
              </div>
            )}

            {mode === 'login' && activeRole === 'student' && (
              <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground">
                {t('adminIssuedAccountNote')}
              </div>
            )}

            {mode === 'login' && activeRole !== 'student' && demo && (
              <div className="mt-4 rounded-xl border border-border bg-muted/50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">
                    {t('demoPasswordNote', { pw: 'Demo1234!' })}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(demo.email);
                      setPassword('Demo1234!');
                    }}
                    className="text-xs font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    {t('demoQuickFill', { email: demo.email })}
                  </button>
                </div>
              </div>
            )}

            <div className="mt-5 flex items-center justify-between text-xs text-muted-foreground">
              <button
                type="button"
                onClick={() => setMode(mode === 'login' ? 'forgot' : 'login')}
                className="underline-offset-4 hover:text-foreground hover:underline"
              >
                {mode === 'login' ? t('forgot') : t('back')}
              </button>
              <Link to="/reset-password" className="underline-offset-4 hover:text-foreground hover:underline">
                {t('newPassword')}
              </Link>
            </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
