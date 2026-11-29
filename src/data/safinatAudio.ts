export interface AudioTrack {
  id: string;
  partNumber: number | null;
  shortLabel: string;
  chapter: string | null;
  title: string;
  titleEn: string;
  subtitle: string;
  subtitleEn: string;
  src: string;
  start: number;
  duration: number;
  startPage: number;
  endPage: number;
}

export const SAFINAT_AUDIO_PARTS: AudioTrack[] = [
  {
    id: 'sefina-part-01',
    partNumber: 1,
    shortLabel: '01',
    chapter: 'arkan',
    title: 'ሰፊና ድምፅ — 01',
    titleEn: 'Audio 01 · Arkan & Wudu',
    subtitle: '0:00–7:00 · ገጽ 15–20',
    subtitleEn: '0:00–7:00 · pp. 15–20',
    src: 'https://safinat-study-copaion.lovable.app/__l5e/assets-v1/a1b72850-6e9b-461c-9b7e-90916e8bf547/sefina-part-01.mp3',
    start: 0,
    duration: 420,
    startPage: 15,
    endPage: 20,
  },
  {
    id: 'sefina-part-02',
    partNumber: 2,
    shortLabel: '02',
    chapter: 'ghusl',
    title: 'ሰፊና ድምፅ — 02',
    titleEn: 'Audio 02 · Ghusl & Tayammum',
    subtitle: '7:00–14:00 · ገጽ 21–25',
    subtitleEn: '7:00–14:00 · pp. 21–25',
    src: 'https://safinat-study-copaion.lovable.app/__l5e/assets-v1/05abe7db-dd04-40f5-8ee8-4f84d652177b/sefina-part-02.mp3',
    start: 420,
    duration: 420,
    startPage: 21,
    endPage: 25,
  },
  {
    id: 'sefina-part-03',
    partNumber: 3,
    shortLabel: '03',
    chapter: 'najasah',
    title: 'ሰፊና ድምፅ — 03',
    titleEn: 'Audio 03 · Najasah & Salah Conditions',
    subtitle: '14:00–21:00 · ገጽ 26–31',
    subtitleEn: '14:00–21:00 · pp. 26–31',
    src: 'https://safinat-study-copaion.lovable.app/__l5e/assets-v1/41129d52-7942-4bd8-b75c-a0bde0ebdbe6/sefina-part-03.mp3',
    start: 840,
    duration: 420,
    startPage: 26,
    endPage: 31,
  },
  {
    id: 'sefina-part-04',
    partNumber: 4,
    shortLabel: '04',
    chapter: 'salah',
    title: 'ሰፊና ድምፅ — 04',
    titleEn: 'Audio 04 · Pillars of Salah',
    subtitle: '21:00–28:00 · ገጽ 32–37',
    subtitleEn: '21:00–28:00 · pp. 32–37',
    src: 'https://safinat-study-copaion.lovable.app/__l5e/assets-v1/7b1f7d0d-2c9e-44a4-a228-ea0ba38e531c/sefina-part-04.mp3',
    start: 1260,
    duration: 420,
    startPage: 32,
    endPage: 37,
  },
  {
    id: 'sefina-part-05',
    partNumber: 5,
    shortLabel: '05',
    chapter: 'salah',
    title: 'ሰፊና ድምፅ — 05',
    titleEn: 'Audio 05 · Sujud, Tashahhud & Times',
    subtitle: '28:00–35:00 · ገጽ 38–43',
    subtitleEn: '28:00–35:00 · pp. 38–43',
    src: 'https://safinat-study-copaion.lovable.app/__l5e/assets-v1/72e23a46-51cc-4813-b382-8e678326ad23/sefina-part-05.mp3',
    start: 1680,
    duration: 420,
    startPage: 38,
    endPage: 43,
  },
  {
    id: 'sefina-part-06',
    partNumber: 6,
    shortLabel: '06',
    chapter: 'salah',
    title: 'ሰፊና ድምፅ — 06',
    titleEn: 'Audio 06 · Jumu‘ah & Travel Prayer',
    subtitle: '35:00–42:00 · ገጽ 44–49',
    subtitleEn: '35:00–42:00 · pp. 44–49',
    src: 'https://safinat-study-copaion.lovable.app/__l5e/assets-v1/066b6441-898c-48ac-8fe2-b37ab0c1e824/sefina-part-06.mp3',
    start: 2100,
    duration: 420,
    startPage: 44,
    endPage: 49,
  },
  {
    id: 'sefina-part-07',
    partNumber: 7,
    shortLabel: '07',
    chapter: 'janazah',
    title: 'ሰፊና ድምፅ — 07',
    titleEn: 'Audio 07 · Janazah & Zakah',
    subtitle: '42:00–49:00 · ገጽ 50–55',
    subtitleEn: '42:00–49:00 · pp. 50–55',
    src: 'https://safinat-study-copaion.lovable.app/__l5e/assets-v1/c1464b4f-49ca-4d01-8e84-ead5a1a17125/sefina-part-07.mp3',
    start: 2520,
    duration: 420,
    startPage: 50,
    endPage: 55,
  },
  {
    id: 'sefina-part-08',
    partNumber: 8,
    shortLabel: '08',
    chapter: 'sawm',
    title: 'ሰፊና ድምፅ — 08',
    titleEn: 'Audio 08 · Fasting (Sawm)',
    subtitle: '49:00–56:00 · ገጽ 56–61',
    subtitleEn: '49:00–56:00 · pp. 56–61',
    src: 'https://safinat-study-copaion.lovable.app/__l5e/assets-v1/0d037000-76a9-419b-8627-5a288d4d327a/sefina-part-08.mp3',
    start: 2940,
    duration: 420,
    startPage: 56,
    endPage: 61,
  },
  {
    id: 'sefina-part-09',
    partNumber: 9,
    shortLabel: '09',
    chapter: 'hajj',
    title: 'ሰፊና ድምፅ — 09',
    titleEn: 'Audio 09 · Hajj & Umrah Conditions',
    subtitle: '56:00–63:00 · ገጽ 62–67',
    subtitleEn: '56:00–63:00 · pp. 62–67',
    src: 'https://safinat-study-copaion.lovable.app/__l5e/assets-v1/6ef8c299-5411-4faa-85b4-8c72304932a9/sefina-part-09.mp3',
    start: 3360,
    duration: 420,
    startPage: 62,
    endPage: 67,
  },
  {
    id: 'sefina-part-10',
    partNumber: 10,
    shortLabel: '10',
    chapter: 'hajj',
    title: 'ሰፊና ድምፅ — 10',
    titleEn: 'Audio 10 · Tawaf, Wuquf & Ending',
    subtitle: '63:00–71:35 · ገጽ 68–71',
    subtitleEn: '63:00–71:35 · pp. 68–71',
    src: 'https://safinat-study-copaion.lovable.app/__l5e/assets-v1/36c1f449-e555-4e9d-b30b-6f9c3b83f7ab/sefina-part-10-complete.mp3',
    start: 3780,
    duration: 515,
    startPage: 68,
    endPage: 71,
  },
];

export const SAFINAT_FULL_AUDIO: AudioTrack = {
  id: 'sefina-full',
  partNumber: null,
  shortLabel: 'ሙሉ',
  chapter: null,
  title: 'ሰፊና ድምፅ — ሙሉ ትምህርት',
  titleEn: 'Safinat Audio — Full Continuous Lesson',
  subtitle: '1 ሰዓት 11 ደቂቃ · ገጽ 15–71',
  subtitleEn: '1 hr 11 min · pp. 15–71',
  src: 'https://safinat-study-copaion.lovable.app/__l5e/assets-v1/50ca00ff-fd50-4056-8a94-21b4ae14c0f1/sefina-audio.mp3',
  start: 0,
  duration: 4295,
  startPage: 15,
  endPage: 71,
};

export function findAudioTrack(id: string): AudioTrack | undefined {
  if (id === SAFINAT_FULL_AUDIO.id) return SAFINAT_FULL_AUDIO;
  return SAFINAT_AUDIO_PARTS.find((p) => p.id === id);
}

export function findAudioPartForPage(pageNum: number): AudioTrack {
  return (
    SAFINAT_AUDIO_PARTS.find((p) => pageNum >= p.startPage && pageNum <= p.endPage) ??
    SAFINAT_AUDIO_PARTS[0]
  );
}

export function syncedPageForTrackTime(track: AudioTrack, currentSec: number): number {
  const dur = Math.max(1, track.duration);
  const ratio = Math.max(0, Math.min(0.999, currentSec / dur));
  const span = Math.max(1, track.endPage - track.startPage + 1);
  return Math.min(track.endPage, track.startPage + Math.floor(ratio * span));
}
