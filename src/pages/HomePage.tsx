import { ArrowRight, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import logoImg from '../assets/images/alfewz_academy_logo_1795704888637.jpg';
import { PWAInstallButton } from '../components/PWAControls.tsx';
import { LanguageSwitch, ROLE_ICONS } from '../components/ui.tsx';
import { useI18n } from '../lib/i18n.tsx';

export function HomePage() {
  const { t, roleLabel, lang } = useI18n();
  const StudentIcon = ROLE_ICONS.student;

  return (
    <div className="min-h-screen">
      <header className="bg-hero text-primary-foreground">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div className="flex items-center gap-3">
            <img
              src={logoImg}
              alt={t('appName')}
              referrerPolicy="no-referrer"
              className="size-11 shrink-0 rounded-xl bg-[#FDFBF6] p-0.5 object-cover shadow-soft ring-1 ring-white/25"
            />
            <span className="font-display text-lg font-semibold whitespace-nowrap shrink-0">
              {t('appName')}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <PWAInstallButton tone="dark" />
            <Link
              to="/login/admin"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              <ShieldCheck className="size-3.5 text-gold" />
              {t('adminSignIn')}
            </Link>
            <LanguageSwitch tone="dark" />
          </div>
        </div>

        <div className="mx-auto max-w-5xl px-6 pb-24 pt-10 md:pt-16">
          <p className="text-sm font-medium tracking-[0.14em] text-gold">{t('appTagline')}</p>
          <h1 className="mt-3 max-w-2xl text-4xl font-semibold leading-tight md:text-5xl [text-wrap:balance]">
            {roleLabel('student')}
          </h1>
          <p className="mt-4 max-w-xl text-base opacity-85">{t('studentPortalOnlyDesc')}</p>
        </div>
      </header>

      <main className="mx-auto -mt-14 max-w-5xl px-6 pb-16">
        <section className="rounded-3xl border border-border bg-card/95 p-6 shadow-lift backdrop-blur md:p-8">
          <Link
            to="/login/student"
            className="group flex items-center gap-5 rounded-2xl border border-primary/25 bg-card p-5 shadow-soft transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-lift md:p-6"
          >
            <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-soft">
              <StudentIcon className="size-7" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-2xl font-semibold text-foreground">
                {roleLabel('student')}
              </span>
              {lang === 'am' && (
                <span className="block text-xs font-medium text-muted-foreground">Student Portal</span>
              )}
              <span className="mt-1 block text-sm text-muted-foreground">
                {t('adminIssuedAccountNote')}
              </span>
            </span>
            <span className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-transform group-hover:translate-x-0.5">
              {t('signIn')}
              <ArrowRight className="size-4" />
            </span>
          </Link>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-primary/20 bg-secondary/45 p-4 md:p-5">
            <div className="min-w-0 flex-1">
              <p className="font-display text-base font-semibold text-foreground">
                {t('studyHome')} · سفينة النجاة
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">{t('studyHeroSub')}</p>
            </div>
            <Link
              to="/login/student"
              className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
            >
              {t('startSrsQuiz')}
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </section>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-xs text-muted-foreground">
          <Link to="/login/admin" className="underline-offset-4 hover:text-foreground hover:underline">
            {t('adminSignIn')}
          </Link>
          <span>·</span>
          <Link to="/setup" className="underline-offset-4 hover:text-foreground hover:underline">
            {t('firstSetup')}
          </Link>
        </div>
      </main>
    </div>
  );
}


