import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Field, Input, LanguageSwitch } from '../components/ui.tsx';
import { apiFetch, getStoredToken, useToast } from '../lib/api.tsx';
import { useFirebase } from '../lib/firebaseProvider.tsx';
import { useI18n } from '../lib/i18n.tsx';

export function ResetPasswordPage() {
  const { t } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { firebaseUser, connectGoogle } = useFirebase();
  const hasSession = Boolean(getStoredToken());

  const [email, setEmail] = useState(searchParams.get('email') ?? firebaseUser?.email ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function submitReset(idToken?: string) {
    await apiFetch('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({
        email: email.trim(),
        newPassword,
        ...(currentPassword ? { currentPassword } : {}),
        ...(idToken ? { idToken } : {}),
      }),
    });
    toast.success(t('passwordSaved'));
    navigate('/');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (hasSession && currentPassword) {
        await submitReset();
      } else {
        const fbUser = firebaseUser ?? (await connectGoogle());
        if (
          fbUser.email &&
          email.trim().toLowerCase() !== fbUser.email.trim().toLowerCase()
        ) {
          toast.error(t('emailMismatchGoogle'));
          return;
        }
        const idToken = await fbUser.getIdToken();
        await submitReset(idToken);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('auth/unauthorized-domain')) {
        const domain = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        toast.error(t('googleDomainError', { domain }));
      } else if (msg.includes('auth/popup-blocked')) {
        toast.error(t('googlePopupBlocked'));
      } else if (!msg.includes('popup-closed-by-user') && msg !== 'REDIRECTING_GOOGLE') {
        toast.error(msg);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-pattern">
      <div className="flex items-center justify-between p-5">
        <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
          {t('choosePortal')}
        </Link>
        <LanguageSwitch />
      </div>
      <div className="flex flex-1 items-center justify-center px-6 pb-16">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-7 shadow-lift">
          <h1 className="mb-2 text-2xl font-semibold text-foreground">{t('newPassword')}</h1>
          <p className="mb-5 text-xs text-muted-foreground">{t('resetVerifyHint')}</p>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Field label={t('email')}>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            {hasSession && (
              <Field label={t('currentPassword')}>
                <Input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </Field>
            )}
            <Field label={t('newPassword')}>
              <Input
                type="password"
                minLength={8}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </Field>
            <Button type="submit" className="w-full" disabled={busy}>
              {hasSession && currentPassword ? t('savePassword') : t('verifyGoogleAndSave')}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
