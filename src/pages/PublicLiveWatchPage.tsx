import { useState } from 'react';
import { ArrowLeft, BookOpen, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AlFalahStudioShowcase } from '../components/AlFalahStudioShowcase.tsx';
import { PublicLivePlayer } from '../components/PublicLivePlayer.tsx';
import { PWAInstallButton } from '../components/PWAControls.tsx';
import { SafinatAiAssistant } from '../components/SafinatAiAssistant.tsx';
import { Button, LanguageSwitch, Modal } from '../components/ui.tsx';
import { CENTER_LOGO_URL } from '../lib/centerAssets.ts';
import { useI18n } from '../lib/i18n.tsx';
import { usePageSeo } from '../lib/seo.ts';

export function PublicLiveWatchPage() {
  const { t, lang } = useI18n();
  const [aiOpen, setAiOpen] = useState(false);

  usePageSeo({
    title:
      lang === 'ar'
        ? 'البث المباشر | مركز الفلاح للقرآن الكريم والعلوم الإسلامية'
        : lang === 'am'
        ? 'የቀጥታ ስርጭት ትምህርት | አል-ፈላህ የቁርዓን እና የኢስላማዊ እውቀት ማዕከል'
        : 'Live Quran & Kitab Broadcast | Al-Falah Center',
    description:
      lang === 'ar'
        ? 'تابع البث المباشر لدروس مركز الفلاح مع الترجمة النصية الفورية والاستطلاعات التفاعلية.'
        : lang === 'am'
        ? 'የአል-ፈላህ ማዕከል የቀጥታ ድርስ፣ የቀጥታ ጽሁፍ (Speech-to-Text) እና ጥያቄና መልስ በቀጥታ ይከታተሉ።'
        : 'Watch Al-Falah Center live broadcasts with synchronized audio, live speech-to-text captions, and interactive polls.',
    path: '/live',
  });

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-hero text-primary-foreground">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 md:px-6">
          <Link to="/" className="flex items-center gap-3">
            <img
              src={CENTER_LOGO_URL}
              alt={t('appName')}
              referrerPolicy="no-referrer"
              className="size-12 sm:size-13 shrink-0 rounded-xl bg-white p-1 object-contain shadow-soft ring-2 ring-gold/60"
            />
            <span className="font-display text-lg font-semibold whitespace-nowrap">
              {t('appName')}
            </span>
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/kitab"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20"
            >
              <BookOpen className="size-3.5 text-gold" />
              {t('navKitab')}
            </Link>
            <PWAInstallButton tone="dark" compact />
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
            <ArrowLeft className="size-3.5 rtl:rotate-180" />
            {t('appName')}
          </Link>
          <Button type="button" size="sm" variant="outline" onClick={() => setAiOpen(true)}>
            <Sparkles className="size-3.5 text-primary" />
            {t('aiHelperOpenFloating')}
          </Button>
        </div>

        <PublicLivePlayer />

        <AlFalahStudioShowcase compact />
      </main>

      <Modal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        title={t('aiHelperTitle')}
        maxWidth="max-w-2xl"
      >
        <SafinatAiAssistant compact />
      </Modal>
    </div>
  );
}
