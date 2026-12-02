import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Calendar,
  ExternalLink,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Play,
  Radio,
  Search,
  Send,
  Sparkles,
  Star,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import logoImg from '../assets/images/alfewz_academy_logo_1795704888637.jpg';
import { PublicLivePlayer } from '../components/PublicLivePlayer.tsx';
import { PublicRegisterForm } from '../components/PublicRegisterForm.tsx';
import { PublicRegistrationLookup } from '../components/PublicRegistrationLookup.tsx';
import { PWAInstallButton } from '../components/PWAControls.tsx';
import { Button, Field, Input, LanguageSwitch, Modal, Select, Textarea } from '../components/ui.tsx';
import { apiFetch } from '../lib/api.tsx';
import { extractVideoEmbedInfo, resolveCenterImage } from '../lib/centerAssets.ts';
import { useI18n } from '../lib/i18n.tsx';
import type { BlogPost, CenterMediaItem, PublicSiteBundle } from '../shared/types.ts';

export function HomePage() {
  const { t, lang } = useI18n();
  const [regTab, setRegTab] = useState<'register' | 'status'>('register');
  const [lookupSeed, setLookupSeed] = useState<{ code: string; phone: string }>({
    code: '',
    phone: '',
  });

  const [bundle, setBundle] = useState<PublicSiteBundle | null>(null);
  const [mediaFilter, setMediaFilter] = useState<'all' | 'photo' | 'video'>('all');
  const [activePost, setActivePost] = useState<BlogPost | null>(null);
  const [activeMedia, setActiveMedia] = useState<CenterMediaItem | null>(null);
  const [playingMediaId, setPlayingMediaId] = useState<string | null>(null);

  // Public comment form
  const [cmtName, setCmtName] = useState('');
  const [cmtRole, setCmtRole] = useState('');
  const [cmtRating, setCmtRating] = useState('5');
  const [cmtMessage, setCmtMessage] = useState('');
  const [cmtBusy, setCmtBusy] = useState(false);
  const [cmtError, setCmtError] = useState('');
  const [cmtSubmitted, setCmtSubmitted] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch<PublicSiteBundle>('/api/public/site-bundle')
      .then((d) => {
        if (active && d && Array.isArray(d.blogPosts)) {
          setBundle(d);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleCommentSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCmtError('');
    if (cmtName.trim().length < 2 || cmtMessage.trim().length < 4) {
      setCmtError('Please enter your name and comment message.');
      return;
    }
    setCmtBusy(true);
    try {
      const json = await apiFetch<{ ok?: boolean; error?: string }>('/api/public/comments', {
        method: 'POST',
        body: JSON.stringify({
          author_name: cmtName.trim(),
          author_role_label: cmtRole.trim(),
          rating: Number(cmtRating) || 5,
          message: cmtMessage.trim(),
        }),
      });
      if (!json.ok) {
        throw new Error(json.error || 'Comment submission failed');
      }
      setCmtSubmitted(true);
      setCmtName('');
      setCmtRole('');
      setCmtMessage('');
    } catch (err) {
      setCmtError(err instanceof Error ? err.message : String(err));
    } finally {
      setCmtBusy(false);
    }
  }

  const profile = bundle?.centerProfile;
  const centerTitle = profile
    ? lang === 'am'
      ? profile.name_am
      : profile.name_en
    : t('appName');
  const centerTagline = profile
    ? lang === 'am'
      ? profile.tagline_am
      : profile.tagline_en
    : t('appTagline');
  const centerAbout = profile
    ? lang === 'am'
      ? profile.about_am
      : profile.about_en
    : t('studentPortalOnlyDesc');

  const blogPosts = bundle?.blogPosts ?? [];
  const allMedia = bundle?.mediaItems ?? [];
  const filteredMedia = allMedia.filter((m) =>
    mediaFilter === 'all' ? true : m.type === mediaFilter
  );
  const comments = bundle?.comments ?? [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Bar + Hero */}
      <header className="bg-hero text-primary-foreground">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-5">
          {/* Zone 1: Brand wordmark */}
          <Link to="/" className="flex shrink-0 items-center gap-3 whitespace-nowrap">
            <img
              src={logoImg}
              alt={centerTitle}
              referrerPolicy="no-referrer"
              className="size-10 shrink-0 rounded-xl bg-[#FDFBF6] p-0.5 object-cover shadow-soft ring-1 ring-white/25"
            />
            <span className="font-display text-lg font-semibold tracking-tight whitespace-nowrap shrink-0">
              {t('appName')}
            </span>
          </Link>

          {/* Zone 2: Primary navigation links (max 5 text links, single-line) */}
          <nav className="hidden items-center gap-6 text-sm font-medium text-white/85 lg:flex">
            <Link to="/live" className="whitespace-nowrap transition-colors hover:text-white">
              {t('navLive')}
            </Link>
            <a href="#about" className="whitespace-nowrap transition-colors hover:text-white">
              {t('navAbout')}
            </a>
            <a href="#media" className="whitespace-nowrap transition-colors hover:text-white">
              {t('navMedia')}
            </a>
            <a href="#blog" className="whitespace-nowrap transition-colors hover:text-white">
              {t('navBlog')}
            </a>
            <a href="#comments" className="whitespace-nowrap transition-colors hover:text-white">
              {t('navComments')}
            </a>
          </nav>

          {/* Zone 3: Language / Install / Primary Registration CTA */}
          <div className="flex shrink-0 items-center gap-3">
            <PWAInstallButton tone="dark" compact />
            <LanguageSwitch tone="dark" />
            <a
              href="#register"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-gold px-4 text-xs font-semibold text-gold-foreground shadow-soft transition-opacity hover:opacity-95"
            >
              {t('trialHeroCta')}
              <ArrowRight className="size-3.5" />
            </a>
          </div>
        </div>

        <div className="mx-auto grid max-w-6xl items-center gap-10 px-6 pb-20 pt-8 lg:grid-cols-[1.1fr_0.9fr] lg:pb-24 lg:pt-12">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold">
              {centerTagline}
            </p>
            <h1 className="mt-3 max-w-xl font-display text-4xl font-semibold leading-tight md:text-5xl [text-wrap:balance]">
              {centerTitle}
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-white/85">
              {centerAbout}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a
                href="#register"
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-gold px-5 text-sm font-semibold text-gold-foreground shadow-soft transition-opacity hover:opacity-95"
              >
                {t('heroRegisterNow')}
                <ArrowRight className="size-4" />
              </a>
              <Link
                to="/live"
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/20"
              >
                <Radio className="size-4 text-rose-300" />
                {t('heroWatchLive')}
              </Link>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-white/15 bg-black/20 shadow-lift">
            <img
              src={resolveCenterImage(null, 'hero_classroom')}
              alt={centerTitle}
              className="aspect-[16/10] w-full object-cover"
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-16 px-6 py-12">
        {/* Live Broadcast Auto-Player when online */}
        <section id="live" className="-mt-20">
          <PublicLivePlayer compact hideWhenOffline />
        </section>

        {/* Free Trial Class & Monthly Tuition in Birr */}
        <section id="about" className="grid gap-5 md:grid-cols-[1.15fr_0.95fr]">
          <div className="flex flex-col justify-between rounded-2xl border border-primary/25 bg-card p-6 shadow-soft">
            <div className="flex items-start gap-4">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                <Sparkles className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center rounded-md bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-primary">
                  {t('trialClassLabel')}
                </span>
                <h2 className="mt-2 font-display text-xl font-semibold text-foreground">
                  {t('trialHeroTitle')}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {t('trialHeroSub')}
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <p className="text-xs text-muted-foreground">{t('portalByLinkOnlyNote')}</p>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="#register"
                  onClick={() => setRegTab('register')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-soft hover:opacity-95"
                >
                  {t('trialHeroCta')}
                  <ArrowRight className="size-3.5" />
                </a>
                <a
                  href="#register"
                  onClick={() => setRegTab('status')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-background px-3.5 text-xs font-semibold text-foreground hover:bg-muted"
                >
                  <Search className="size-3.5 text-primary" />
                  {t('checkRegStatusTab')}
                </a>
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6 shadow-soft">
            <div>
              <p className="flex items-center gap-2 font-display text-lg font-semibold text-foreground">
                <Banknote className="size-5 text-primary" />
                {t('monthlyTuitionLabel')} ({t('etbCurrency')})
              </p>
              <div className="mt-3 space-y-2">
                {(bundle?.courses ?? []).slice(0, 4).map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background px-3.5 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">{c.title}</p>
                      <p className="text-[11px] text-muted-foreground">{c.level}</p>
                    </div>
                    <span className="shrink-0 font-mono font-bold text-primary">
                      {(c.monthly_fee_etb ?? 1500).toLocaleString()} {t('etbCurrency')}/{t('monthsUnit')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Center Photos & Videos Showcase */}
        {allMedia.length > 0 && (
          <section id="media" className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-3xl font-semibold text-foreground [text-wrap:balance]">
                  {t('mediaSectionTitle')}
                </h2>
                <p className="mt-1.5 text-sm text-muted-foreground">{t('mediaSectionSub')}</p>
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-1">
                {(['all', 'photo', 'video'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setMediaFilter(tab)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      mediaFilter === tab
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {tab === 'all' ? t('all') : tab === 'photo' ? t('allPhotos') : t('allVideos')}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {filteredMedia.map((item) => {
                const vid = item.type === 'video' ? extractVideoEmbedInfo(item.video_url) : null;
                const isPlaying = playingMediaId === item.id;
                const title = lang === 'am' ? item.title_am : item.title_en;
                const desc = lang === 'am' ? item.description_am : item.description_en;
                return (
                  <article
                    key={item.id}
                    className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft"
                  >
                    {item.type === 'video' && isPlaying && vid && vid.kind !== 'none' ? (
                      vid.kind === 'direct' ? (
                        <video
                          src={vid.src}
                          controls
                          autoPlay
                          className="aspect-[4/3] w-full bg-black object-cover"
                        />
                      ) : (
                        <iframe
                          src={vid.src}
                          title={title}
                          className="aspect-[4/3] w-full border-0"
                          allow="autoplay; fullscreen; picture-in-picture"
                          allowFullScreen
                        />
                      )
                    ) : (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() =>
                            item.type === 'video' && vid && vid.kind !== 'none'
                              ? setPlayingMediaId(item.id)
                              : setActiveMedia(item)
                          }
                          className="block w-full text-left"
                        >
                          <img
                            src={resolveCenterImage(item.url, item.preset_image)}
                            alt={title}
                            className="aspect-[4/3] w-full object-cover transition-transform duration-300 hover:scale-[1.02]"
                          />
                          {item.type === 'video' && (
                            <span className="absolute inset-0 flex items-center justify-center bg-black/30 text-white">
                              <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lift">
                                <Play className="size-5 fill-current" />
                              </span>
                            </span>
                          )}
                        </button>
                      </div>
                    )}
                    <div className="p-4">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        {item.type === 'video' ? t('allVideos') : t('allPhotos')} ·{' '}
                        <span className="tabular-nums">{(item.created_at ?? '').slice(0, 10)}</span>
                      </p>
                      <h3 className="mt-1 font-display text-base font-semibold text-foreground">
                        {title}
                      </h3>
                      {desc && (
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{desc}</p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Academy Blog / Blogger Section */}
        {blogPosts.length > 0 && (
          <section id="blog" className="space-y-6">
            <div>
              <h2 className="font-display text-3xl font-semibold text-foreground [text-wrap:balance]">
                {t('blogSectionTitle')}
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">{t('blogSectionSub')}</p>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {blogPosts.map((post) => {
                const title = lang === 'am' ? post.title_am : post.title_en;
                const excerpt = lang === 'am' ? post.excerpt_am || post.body_am : post.excerpt_en || post.body_en;
                return (
                  <article
                    key={post.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-soft"
                  >
                    <img
                      src={resolveCenterImage(post.cover_image_url, post.preset_image)}
                      alt={title}
                      className="aspect-[16/10] w-full object-cover"
                    />
                    <div className="flex flex-1 flex-col p-5">
                      <p className="text-xs font-medium text-muted-foreground">
                        {post.category} ·{' '}
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Calendar className="size-3" />
                          {(post.published_at ?? '').slice(0, 10)}
                        </span>
                      </p>
                      <h3 className="mt-2 font-display text-xl font-semibold leading-snug text-foreground">
                        {title}
                      </h3>
                      <p className="mt-2 line-clamp-3 flex-1 text-sm leading-relaxed text-muted-foreground">
                        {excerpt}
                      </p>
                      <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs">
                        <span className="font-medium text-muted-foreground">{post.author_name}</span>
                        <button
                          type="button"
                          onClick={() => setActivePost(post)}
                          className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                        >
                          {t('readFullArticle')}
                          <ArrowRight className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Comments & Testimonials + Submit Comment */}
        <section id="comments" className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-3xl font-semibold text-foreground [text-wrap:balance]">
                {t('commentsSectionTitle')}
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">{t('commentsSectionSub')}</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {comments.map((c) => (
                <article
                  key={c.id}
                  className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-soft"
                >
                  <div>
                    <div className="flex items-center gap-1 text-gold">
                      {Array.from({ length: Math.max(0, Math.min(5, Number(c.rating) || 0)) }).map((_, i) => (
                        <Star key={i} className="size-3.5 fill-current" />
                      ))}
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-foreground">“{c.message}”</p>
                    {c.reply_text && (
                      <p className="mt-3 border-t border-border pt-2.5 text-xs text-primary">
                        {t('replyLabel')}: {c.reply_text}
                      </p>
                    )}
                  </div>
                  <p className="mt-4 text-xs font-semibold text-foreground">
                    {c.author_name}{' '}
                    <span className="font-normal text-muted-foreground">· {c.author_role_label}</span>
                  </p>
                </article>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 shadow-soft">
            <h3 className="flex items-center gap-2 font-display text-xl font-semibold text-foreground">
              <MessageSquare className="size-5 text-primary" />
              {t('shareCommentTitle')}
            </h3>
            {cmtSubmitted ? (
              <div className="mt-4 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm text-foreground">
                <p>{t('commentSubmittedNotice')}</p>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3"
                  onClick={() => setCmtSubmitted(false)}
                >
                  {t('shareCommentTitle')}
                </Button>
              </div>
            ) : (
              <form onSubmit={handleCommentSubmit} className="mt-4 space-y-3.5">
                {cmtError && (
                  <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {cmtError}
                  </p>
                )}
                <Field label={t('yourName')}>
                  <Input
                    required
                    value={cmtName}
                    onChange={(e) => setCmtName(e.target.value)}
                  />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t('yourRoleOptional')}>
                    <Input
                      value={cmtRole}
                      onChange={(e) => setCmtRole(e.target.value)}
                    />
                  </Field>
                  <Field label={t('ratingLabel')}>
                    <Select value={cmtRating} onChange={(e) => setCmtRating(e.target.value)}>
                      <option value="5">5 / 5</option>
                      <option value="4">4 / 5</option>
                      <option value="3">3 / 5</option>
                      <option value="2">2 / 5</option>
                      <option value="1">1 / 5</option>
                    </Select>
                  </Field>
                </div>
                <Field label={t('yourCommentLabel')}>
                  <Textarea
                    required
                    rows={3}
                    value={cmtMessage}
                    onChange={(e) => setCmtMessage(e.target.value)}
                  />
                </Field>
                <Button type="submit" disabled={cmtBusy}>
                  <Send className="size-4" />
                  {t('submitCommentBtn')}
                </Button>
              </form>
            )}
          </div>
        </section>

        {/* Online Student Registration, Trial Class & Reply Lookup */}
        <section
          id="register"
          className="grid items-start gap-8 rounded-3xl border border-border bg-card p-6 shadow-soft md:p-8 lg:grid-cols-[0.85fr_1.15fr]"
        >
          <div className="space-y-4">
            <img
              src={resolveCenterImage(null, 'hifz_circle')}
              alt={t('publicRegTitle')}
              className="aspect-[4/3] w-full rounded-2xl object-cover"
            />
            <h2 className="font-display text-3xl font-semibold text-foreground [text-wrap:balance]">
              {t('publicRegTitle')}
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{t('publicRegSub')}</p>
            <p className="rounded-xl border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
              {t('portalByLinkOnlyNote')}
            </p>
          </div>

          <div className="space-y-5">
            <div className="flex flex-wrap gap-1.5 rounded-xl border border-border bg-muted/40 p-1">
              <button
                type="button"
                onClick={() => setRegTab('register')}
                className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  regTab === 'register'
                    ? 'bg-primary text-primary-foreground shadow-soft'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t('newRegTab')}
              </button>
              <button
                type="button"
                onClick={() => setRegTab('status')}
                className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  regTab === 'status'
                    ? 'bg-primary text-primary-foreground shadow-soft'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t('checkRegStatusTab')}
              </button>
            </div>

            {regTab === 'register' ? (
              <PublicRegisterForm
                courses={bundle?.courses ?? []}
                onSwitchToCheckStatus={(code, phone) => {
                  setLookupSeed({ code, phone });
                  setRegTab('status');
                }}
              />
            ) : (
              <PublicRegistrationLookup
                initialCode={lookupSeed.code}
                initialPhone={lookupSeed.phone}
              />
            )}
          </div>
        </section>
      </main>

      {/* Clean Grounded Footer */}
      <footer className="border-t border-border bg-card/70">
        <div className="mx-auto grid max-w-6xl gap-6 px-6 py-10 text-xs text-muted-foreground sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <p className="font-display text-base font-semibold text-foreground">{centerTitle}</p>
            <p>{centerTagline}</p>
          </div>
          <div className="space-y-1.5">
            {profile?.phone && (
              <p className="flex items-center gap-2">
                <Phone className="size-3.5 text-primary" />
                {profile.phone}
              </p>
            )}
            {profile?.email && (
              <p className="flex items-center gap-2">
                <Mail className="size-3.5 text-primary" />
                {profile.email}
              </p>
            )}
            {profile && (
              <p className="flex items-center gap-2">
                <MapPin className="size-3.5 text-primary" />
                {lang === 'am' ? profile.address_am : profile.address_en}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-4 lg:justify-end">
            {profile?.telegram_url && (
              <a
                href={profile.telegram_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-foreground hover:underline"
              >
                Telegram
                <ExternalLink className="size-3" />
              </a>
            )}
            <Link to="/live" className="hover:text-foreground hover:underline">
              {t('liveStream')}
            </Link>
            <a
              href="#register"
              onClick={() => setRegTab('register')}
              className="hover:text-foreground hover:underline"
            >
              {t('trialHeroCta')}
            </a>
            <a
              href="#register"
              onClick={() => setRegTab('status')}
              className="hover:text-foreground hover:underline"
            >
              {t('checkRegStatusTab')}
            </a>
            {bundle?.showAdminFooterLink && (
              <Link to="/login/admin" className="hover:text-foreground hover:underline">
                {t('adminSignIn')}
              </Link>
            )}
          </div>
        </div>
      </footer>

      {/* Blog Article Reader Modal */}
      <Modal
        open={Boolean(activePost)}
        onClose={() => setActivePost(null)}
        title={activePost ? (lang === 'am' ? activePost.title_am : activePost.title_en) : ''}
        maxWidth="max-w-2xl"
      >
        {activePost && (
          <div className="space-y-4">
            <img
              src={resolveCenterImage(activePost.cover_image_url, activePost.preset_image)}
              alt={lang === 'am' ? activePost.title_am : activePost.title_en}
              className="aspect-[16/9] w-full rounded-xl object-cover"
            />
            <p className="text-xs font-medium text-muted-foreground">
              {activePost.category} · {(activePost.published_at ?? '').slice(0, 10)} · {activePost.author_name}
            </p>
            <div className="space-y-3 whitespace-pre-line text-sm leading-relaxed text-foreground">
              {lang === 'am' ? activePost.body_am || activePost.body_en : activePost.body_en || activePost.body_am}
            </div>
          </div>
        )}
      </Modal>

      {/* Photo Lightbox Modal */}
      <Modal
        open={Boolean(activeMedia)}
        onClose={() => setActiveMedia(null)}
        title={activeMedia ? (lang === 'am' ? activeMedia.title_am : activeMedia.title_en) : ''}
        maxWidth="max-w-2xl"
      >
        {activeMedia && (
          <div className="space-y-3">
            <img
              src={resolveCenterImage(activeMedia.url, activeMedia.preset_image)}
              alt={lang === 'am' ? activeMedia.title_am : activeMedia.title_en}
              className="w-full rounded-xl object-cover"
            />
            {(activeMedia.description_en || activeMedia.description_am) && (
              <p className="text-sm text-muted-foreground">
                {lang === 'am' ? activeMedia.description_am : activeMedia.description_en}
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
