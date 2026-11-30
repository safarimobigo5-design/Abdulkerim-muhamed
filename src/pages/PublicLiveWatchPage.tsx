import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import logoImg from '../assets/images/alfewz_academy_logo_1795704888637.jpg';
import { PublicLivePlayer } from '../components/PublicLivePlayer.tsx';
import { PWAInstallButton } from '../components/PWAControls.tsx';
import { LanguageSwitch } from '../components/ui.tsx';
import { useI18n } from '../lib/i18n.tsx';

export function PublicLiveWatchPage() {
  const { t } = useI18n();

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-hero text-primary-foreground">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 md:px-6">
          <Link to="/" className="flex items-center gap-3">
            <img
              src={logoImg}
              alt={t('appName')}
              referrerPolicy="no-referrer"
              className="size-10 shrink-0 rounded-xl bg-[#FDFBF6] p-0.5 object-cover shadow-soft ring-1 ring-white/25"
            />
            <span className="font-display text-lg font-semibold whitespace-nowrap">
              {t('appName')}
            </span>
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton tone="dark" />
            <LanguageSwitch tone="dark" />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 px-4 py-6 md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            {t('appName')}
          </Link>
        </div>

        <PublicLivePlayer />
      </main>
    </div>
  );
}
