import React, { useState } from 'react';
import { CheckCircle2, Clock, Send } from 'lucide-react';
import { Button, Field, Input, Select, Textarea } from './ui.tsx';
import { useI18n } from '../lib/i18n.tsx';

export interface PublicCourseOption {
  id: string;
  title: string;
  level: string;
  description: string;
}

export function PublicRegisterForm({
  courses,
  compact = false,
}: {
  courses: PublicCourseOption[];
  compact?: boolean;
}) {
  const { t } = useI18n();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '');
  const [paidMonths, setPaidMonths] = useState('1');
  const [preferredStart, setPreferredStart] = useState('');
  const [preferredEnd, setPreferredEnd] = useState('');
  const [preferredNote, setPreferredNote] = useState('');
  const [remainingLessons, setRemainingLessons] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [success, setSuccess] = useState<{ referenceCode: string; studentName: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    if (fullName.trim().length < 2 || phone.trim().length < 6) {
      setErrorMsg('Please enter your full name and phone number.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/public/students/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName.trim(),
          phone: phone.trim(),
          course_id: courseId || undefined,
          paid_months: Number(paidMonths) || 1,
          preferred_start_time: preferredStart || undefined,
          preferred_end_time: preferredEnd || undefined,
          preferred_time_note: preferredNote.trim() || undefined,
          remaining_lessons: remainingLessons.trim() || undefined,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        referenceCode?: string;
        studentName?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      setSuccess({
        referenceCode: json.referenceCode || 'REG',
        studentName: json.studentName || fullName.trim(),
      });
      setFullName('');
      setPhone('');
      setPreferredNote('');
      setRemainingLessons('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (success) {
    return (
      <div className="rounded-xl border border-primary/30 bg-primary/5 p-6 text-center">
        <CheckCircle2 className="mx-auto size-10 text-primary" />
        <h3 className="mt-3 font-display text-xl font-semibold text-foreground">
          {t('publicRegSuccessTitle')}
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          {t('publicRegSuccessDesc', {
            code: success.referenceCode,
            name: success.studentName,
          })}
        </p>
        <div className="mt-5">
          <Button type="button" variant="outline" onClick={() => setSuccess(null)}>
            {t('registerAnotherStudent')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {errorMsg && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive">
          {errorMsg}
        </div>
      )}

      <div className={compact ? 'space-y-3' : 'grid gap-4 sm:grid-cols-2'}>
        <Field label={t('studentName')}>
          <Input
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Abdurahman Jemal"
          />
        </Field>
        <Field label={t('phone')}>
          <Input
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+251 9..."
          />
        </Field>
      </div>

      <div className={compact ? 'space-y-3' : 'grid gap-4 sm:grid-cols-2'}>
        <Field label={t('publicRegCourseLabel')}>
          <Select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            <option value="">{t('none')}</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title} · {c.level}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('paidMonths')}>
          <Input
            type="number"
            min={1}
            max={60}
            value={paidMonths}
            onChange={(e) => setPaidMonths(e.target.value)}
          />
        </Field>
      </div>

      <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Clock className="size-3.5 text-primary" />
          {t('preferredTimeLabel')}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('preferredStartTime')}>
            <Input
              type="time"
              value={preferredStart}
              onChange={(e) => setPreferredStart(e.target.value)}
            />
          </Field>
          <Field label={t('preferredEndTime')}>
            <Input
              type="time"
              value={preferredEnd}
              onChange={(e) => setPreferredEnd(e.target.value)}
            />
          </Field>
        </div>
        <Field label={t('preferredTimeNote')}>
          <Input
            value={preferredNote}
            onChange={(e) => setPreferredNote(e.target.value)}
            placeholder={t('preferredTimeNotePlaceholder')}
          />
        </Field>
      </div>

      <Field label={t('remainingLessons')}>
        <Textarea
          rows={2}
          value={remainingLessons}
          onChange={(e) => setRemainingLessons(e.target.value)}
          placeholder={t('remainingLessonsPlaceholder')}
        />
      </Field>

      <Button type="submit" disabled={busy} className="w-full sm:w-auto">
        <Send className="size-4" />
        {t('publicRegSubmitBtn')}
      </Button>
    </form>
  );
}
