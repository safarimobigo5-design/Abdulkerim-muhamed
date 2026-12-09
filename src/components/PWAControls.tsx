import React, { useEffect, useState } from 'react';
import { Bell, BellRing, Check, Download, Send, Smartphone, WifiOff, X } from 'lucide-react';
import { useToast } from '../lib/api.tsx';
import { useI18n } from '../lib/i18n.tsx';
import {
  getExistingPushSubscription,
  isIosBrowserNeedsInstallForPush,
  isPushSupported,
  sendDeviceTestPush,
  subscribeDevicePush,
  syncExistingPushSubscription,
  unsubscribeDevicePush,
} from '../lib/pushNotifications.ts';
import { useOnlineStatus, usePWAInstall } from '../lib/usePWAInstall.ts';
import type { Role } from '../shared/types.ts';

export function PWAInstallButton({
  tone = 'light',
  compact = false,
}: {
  tone?: 'light' | 'dark';
  compact?: boolean;
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { t } = useI18n();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  async function handleClick() {
    if (isInstallable) {
      const ok = await install();
      if (!ok) return;
      return;
    }
    setShowGuide(true);
  }

  const btnClasses =
    tone === 'dark'
      ? 'inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20'
      : 'inline-flex items-center gap-1.5 rounded-lg border border-primary/25 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/15';

  return (
    <>
      <button type="button" onClick={handleClick} className={btnClasses}>
        <Download className="size-3.5 shrink-0" />
        <span>{compact ? t('installAppShort') : t('installApp')}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-foreground shadow-lift">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Smartphone className="size-5" />
                </span>
                <h3 className="font-display text-lg font-semibold">{t('installAppTitle')}</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              {isIOS ? t('installAppGuideIOS') : t('installAppGuideBrowser')}
            </p>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-95"
            >
              {t('close')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function PushAlertsButton({
  tone = 'light',
  compact = false,
  role,
}: {
  tone?: 'light' | 'dark';
  compact?: boolean;
  role?: Role;
}) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const supported = isPushSupported() || isIosBrowserNeedsInstallForPush();

  useEffect(() => {
    let active = true;
    async function init() {
      const sub = await getExistingPushSubscription();
      if (!active) return;
      if (sub) {
        setSubscribed(true);
        void syncExistingPushSubscription({ role, lang });
      } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        const synced = await syncExistingPushSubscription({ role, lang });
        if (active && synced) setSubscribed(true);
      } else {
        setSubscribed(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [role, lang]);

  if (!supported) {
    return null;
  }

  async function handleEnableOrOpen() {
    if (subscribed) {
      setPanelOpen(true);
      return;
    }
    if (isIosBrowserNeedsInstallForPush()) {
      setIosGuideOpen(true);
      return;
    }
    setBusy(true);
    try {
      const res = await subscribeDevicePush({ role, lang });
      if (res.ok) {
        setSubscribed(true);
        toast.success(t('pushEnabledToast'));
        void sendDeviceTestPush().catch(() => {});
      } else if (res.reason === 'ios_install_required') {
        setIosGuideOpen(true);
      } else if (res.reason === 'denied') {
        toast.error(t('pushDeniedToast'));
      } else {
        toast.error(t('pushEnableErrorToast'));
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleTestPush() {
    setBusy(true);
    try {
      const ok = await sendDeviceTestPush();
      if (ok) {
        toast.success(t('pushTestSentToast'));
      } else {
        toast.error(t('pushEnableErrorToast'));
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable() {
    setBusy(true);
    try {
      await unsubscribeDevicePush();
      setSubscribed(false);
      setPanelOpen(false);
      toast.success(t('pushDisabledToast'));
    } finally {
      setBusy(false);
    }
  }

  const btnClasses = subscribed
    ? tone === 'dark'
      ? 'inline-flex items-center gap-1.5 rounded-lg border border-emerald-300/40 bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-500/30'
      : 'inline-flex items-center gap-1.5 rounded-lg border border-emerald-600/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 transition-colors hover:bg-emerald-500/15'
    : tone === 'dark'
      ? 'inline-flex items-center gap-1.5 rounded-lg border border-gold/45 bg-gold/20 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-gold/30'
      : 'inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/15';

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={handleEnableOrOpen}
        className={btnClasses}
        title={subscribed ? t('pushActiveLabel') : t('enablePushBtn')}
      >
        {subscribed ? (
          <BellRing className="size-3.5 shrink-0" />
        ) : (
          <Bell className="size-3.5 shrink-0" />
        )}
        <span>
          {compact
            ? subscribed
              ? t('pushActiveShort')
              : t('enablePushShort')
            : subscribed
              ? t('pushActiveLabel')
              : t('enablePushBtn')}
        </span>
      </button>

      {panelOpen && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-foreground shadow-lift">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  <Check className="size-5" />
                </span>
                <h3 className="font-display text-lg font-semibold">{t('pushModalTitle')}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                aria-label="Close"
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              {t('pushModalDesc')}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleTestPush}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-95 disabled:opacity-60"
              >
                <Send className="size-4" />
                {t('pushTestBtn')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleDisable}
                className="w-full rounded-xl border border-border py-2 text-xs font-semibold text-destructive hover:bg-destructive/10 disabled:opacity-60"
              >
                {t('pushTurnOffBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {iosGuideOpen && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-foreground shadow-lift">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Smartphone className="size-5" />
                </span>
                <h3 className="font-display text-lg font-semibold">{t('pushIosInstallTitle')}</h3>
              </div>
              <button
                type="button"
                onClick={() => setIosGuideOpen(false)}
                aria-label="Close"
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              {t('pushIosInstallBody')}
            </p>
            <button
              type="button"
              onClick={() => setIosGuideOpen(false)}
              className="mt-5 w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-95"
            >
              {t('close')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const { t } = useI18n();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-[95] flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lift">
      <WifiOff className="size-3.5 shrink-0 animate-pulse" />
      <span>{t('offlineModeBanner')}</span>
    </div>
  );
}

