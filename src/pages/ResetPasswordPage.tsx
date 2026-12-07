import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Field, Input, LanguageSwitch } from '../components/ui.tsx';
import { apiFetch, getStoredToken, useToast } from '../lib/api.tsx';
import { useFirebase } from '../lib/firebaseProvider.tsx';
import { useI18n } from '../lib/i18n.tsx';
import { usePageSeo } from '../lib/seo.ts';
import { isAdminOrOwnerRole, isValidRole } from '../shared/roles.ts';
import type { PublicUser, Role } from '../shared/types.ts';

export function ResetPasswordPage() {
  const { t } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { firebaseUser, connectGoogle } = useFirebase();

  const rawRole = searchParams.get('role') ?? undefined;
  const returnRole: Role = isValidRole(rawRole) ? rawRole : 'admin';

  usePageSeo({
    title: `${t('newPassword')} | ${t('appName')}`,
    description: t('resetVerifyHint'),
    robots: 'noindex, nofollow',
  });

  const [hasSession, setHasSession] = useState<boolean>(() => Boolean(getStoredToken()));
  const [isSignedInAdmin, setIsSignedInAdmin] = useState(false);
  const [verifyMethod, setVerifyMethod] = useState<'google' | 'recovery'>('google');
  const [recoveryKeyConfigured, setRecoveryKeyConfigured] = useState<boolean | null>(null);

  const [email, setEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showRecoveryKey, setShowRecoveryKey] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiFetch<{ recoveryKeyConfigured?: boolean }>('/api/auth/reset-options')
      .then((res) => {
        setRecoveryKeyConfigured(Boolean(res?.recoveryKeyConfigured));
      })
      .catch(() => {
        setRecoveryKeyConfigured(false);
      });
  }, []);

  useEffect(() => {
    if (!getStoredToken()) {
      setHasSession(false);
      setIsSignedInAdmin(false);
      return;
    }
    let active = true;
    apiFetch<{ user: PublicUser }>('/api/auth/me', { role: returnRole })
      .then((res) => {
        if (!active) return;
        setHasSession(true);
        setIsSignedInAdmin(Boolean(res.user?.roles?.some((r) => isAdminOrOwnerRole(r))));
        if (res.user?.email) {
          setEmail((prev) => prev || res.user.email);
        }
      })
      .catch(() => {
        if (!active) return;
        setHasSession(false);
        setIsSignedInAdmin(false);
      });
    return () => {
      active = false;
    };
  }, [returnRole]);

  async function submitReset(payload: { idToken?: string; recoveryKey?: string }) {
    await apiFetch('/api/auth/reset-password', {
      method: 'POST',
      role: hasSession ? returnRole : undefined,
      body: JSON.stringify({
        email: email.trim(),
        newPassword,
        ...(currentPassword ? { currentPassword } : {}),
        ...(payload.idToken ? { idToken: payload.idToken } : {}),
        ...(payload.recoveryKey ? { recoveryKey: payload.recoveryKey } : {}),
      }),
    });
    toast.success(t('passwordSaved'));
    navigate(`/login/${returnRole}`, { replace: true });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (newPassword.length < 8) {
      setErrorMsg('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg(t('passwordMismatchError'));
      return;
    }

    setBusy(true);
    try {
      // Case 1: Active authenticated session (admin/owner directly, or user confirming currentPassword)
      if (hasSession && (isSignedInAdmin || currentPassword.trim().length > 0)) {
        await submitReset({});
        return;
      }

      // Case 2: Logged-out Recovery Key flow
      if (verifyMethod === 'recovery') {
        await submitReset({ recoveryKey: recoveryKey.trim() });
        return;
      }

      // Case 3: Logged-out (or non-admin without currentPassword) Google verification flow
      const cleanTypedEmail = email.trim().toLowerCase();
      const matchedExistingFb =
        firebaseUser &&
        firebaseUser.emailVerified &&
        firebaseUser.email?.trim().toLowerCase() === cleanTypedEmail
          ? firebaseUser
          : null;

      const fbUser = matchedExistingFb ?? (await connectGoogle());
      if (fbUser.email && cleanTypedEmail !== fbUser.email.trim().toLowerCase()) {
        const msg = t('emailMismatchGoogle');
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }
      const idToken = await fbUser.getIdToken(true);
      await submitReset({ idToken });
    } catch (err) {
      const code = err instanceof Error ? err.message : String(err);
      let friendly = code;
      if (code === 'RECOVERY_KEY_NOT_CONFIGURED') {
        friendly = t('recoveryKeyNotConfiguredError');
      } else if (code === 'RECOVERY_KEY_INVALID') {
        friendly = t('recoveryKeyInvalidError');
      } else if (code === 'ADMIN_EMAIL_RESTRICTED') {
        friendly = t('adminEmailRestrictedError');
      } else if (code.includes('auth/unauthorized-domain')) {
        const domain = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        friendly = t('googleDomainError', { domain });
      } else if (code.includes('auth/popup-blocked')) {
        friendly = t('googlePopupBlocked');
      } else if (code.includes('popup-closed-by-user') || code === 'REDIRECTING_GOOGLE') {
        return;
      }
      setErrorMsg(friendly);
      toast.error(friendly);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-pattern">
      <div className="flex items-center justify-between p-5">
        <Link
          to={`/login/${returnRole}`}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4 rtl:rotate-180" />
          {t('backToAdminLogin')}
        </Link>
        <LanguageSwitch />
      </div>

      <div className="flex flex-1 items-center justify-center px-6 pb-16">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-7 shadow-lift">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <KeyRound className="size-5" />
            </span>
            <div>
              <h1 className="text-xl font-semibold text-foreground">{t('newPassword')}</h1>
            </div>
          </div>

          <p className="mb-5 text-xs leading-relaxed text-muted-foreground">
            {hasSession && isSignedInAdmin ? t('signedInResetNote') : t('resetVerifyHint')}
          </p>

          {!hasSession && (
            <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl bg-muted p-1">
              <button
                type="button"
                onClick={() => {
                  setVerifyMethod('google');
                  setErrorMsg(null);
                }}
                className={`rounded-lg px-2 py-2 text-xs font-semibold transition-colors ${
                  verifyMethod === 'google'
                    ? 'bg-card text-foreground shadow-soft'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t('verifyWithGoogleTab')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setVerifyMethod('recovery');
                  setErrorMsg(null);
                }}
                className={`rounded-lg px-2 py-2 text-xs font-semibold transition-colors ${
                  verifyMethod === 'recovery'
                    ? 'bg-card text-foreground shadow-soft'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t('useRecoveryKeyTab')}
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="mb-4 space-y-2 rounded-xl border border-destructive/35 bg-destructive/10 p-3 text-xs text-destructive">
              <div className="flex items-start gap-2 font-medium">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
              {!hasSession && verifyMethod === 'google' && (
                <button
                  type="button"
                  onClick={() => {
                    setVerifyMethod('recovery');
                    setErrorMsg(null);
                  }}
                  className="rounded-lg border border-destructive/30 bg-card px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-muted"
                >
                  {t('useRecoveryKeyTab')}
                </button>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Field label={t('email')}>
              <Input
                type="email"
                required
                autoComplete="email"
                placeholder={
                  isAdminOrOwnerRole(returnRole) ? t('adminEmailPlaceholder') : 'name@alhudagateway.et'
                }
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>

            {hasSession && !isSignedInAdmin && (
              <Field label={t('currentPassword')}>
                <Input
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </Field>
            )}

            {!hasSession && verifyMethod === 'recovery' && (
              <>
                {recoveryKeyConfigured === false && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-foreground">
                    {t('recoveryKeyNotConfiguredError')}
                  </div>
                )}
                <Field label={t('recoveryKeyLabel')}>
                  <div className="relative">
                    <Input
                      type={showRecoveryKey ? 'text' : 'password'}
                      required
                      autoComplete="off"
                      placeholder={t('recoveryKeyPlaceholder')}
                      value={recoveryKey}
                      onChange={(e) => setRecoveryKey(e.target.value)}
                      className="pe-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRecoveryKey((v) => !v)}
                      aria-label="Toggle recovery key visibility"
                      className="absolute inset-y-0 end-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
                    >
                      {showRecoveryKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </Field>
              </>
            )}

            <Field label={t('newPassword')}>
              <div className="relative">
                <Input
                  type={showNewPassword ? 'text' : 'password'}
                  minLength={8}
                  required
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="pe-10"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  aria-label="Toggle password visibility"
                  className="absolute inset-y-0 end-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
                >
                  {showNewPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </Field>

            <Field label={t('confirmPassword')}>
              <Input
                type={showNewPassword ? 'text' : 'password'}
                minLength={8}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </Field>

            <Button type="submit" className="w-full" disabled={busy}>
              {hasSession && (isSignedInAdmin || currentPassword)
                ? t('savePassword')
                : verifyMethod === 'recovery'
                ? t('recoveryKeySaveBtn')
                : t('verifyGoogleAndSave')}
            </Button>
          </form>

          <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
              <span>{t('adminOnlyEmailNote')}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
