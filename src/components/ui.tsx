import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BookOpen,
  Briefcase,
  Calculator,
  Crown,
  Eye,
  GraduationCap,
  Headset,
  Megaphone,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Role } from '../shared/types.ts';
import { useI18n } from '../lib/i18n.tsx';

export const ROLE_ICONS: Record<Role, LucideIcon> = {
  owner: Crown,
  admin: ShieldCheck,
  finance: Calculator,
  supervisor: Eye,
  operator: Headset,
  media_officer: Megaphone,
  qa: BookOpen,
  ustaz: Briefcase,
  student: GraduationCap,
};

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function LanguageSwitch({
  className,
  tone = 'light',
}: {
  className?: string;
  tone?: 'light' | 'dark';
}) {
  const { lang, setLang } = useI18n();
  const options: Array<{ code: 'am' | 'en' | 'ar'; label: string }> = [
    { code: 'am', label: 'አማርኛ' },
    { code: 'en', label: 'English' },
    { code: 'ar', label: 'العربية' },
  ];
  return (
    <div
      role="group"
      aria-label="Language"
      className={cn(
        'inline-flex rounded-lg p-0.5 text-xs font-semibold',
        tone === 'dark' ? 'bg-sidebar-accent text-sidebar-foreground' : 'bg-muted text-muted-foreground',
        className
      )}
    >
      {options.map(({ code, label }) => (
        <button
          key={code}
          type="button"
          onClick={() => setLang(code)}
          aria-pressed={lang === code}
          className={cn(
            'whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            lang === code &&
              (tone === 'dark'
                ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                : 'bg-primary text-primary-foreground')
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

const STATUS_STYLE: Record<string, string> = {
  draft: 'bg-muted text-muted-foreground border-border',
  submitted: 'bg-warning/20 text-warning-foreground border-warning/35',
  accepted: 'bg-success/15 text-success border-success/30',
  returned: 'bg-destructive/12 text-destructive border-destructive/25',
  pending: 'bg-warning/20 text-warning-foreground border-warning/35',
  approved: 'bg-success/15 text-success border-success/30',
  left: 'bg-destructive/12 text-destructive border-destructive/25',
  cancelled: 'bg-muted text-muted-foreground border-border',
  prepared: 'bg-warning/20 text-warning-foreground border-warning/35',
  rejected: 'bg-destructive/12 text-destructive border-destructive/25',
  paid: 'bg-success/15 text-success border-success/30',
  unpaid: 'bg-muted text-muted-foreground border-border',
  active: 'bg-success/15 text-success border-success/30',
  inactiveLabel: 'bg-muted text-muted-foreground border-border',
  case_open: 'bg-warning/20 text-warning-foreground border-warning/35',
  case_in_progress: 'bg-secondary text-secondary-foreground border-primary/20',
  case_resolved: 'bg-success/15 text-success border-success/30',
  urgent: 'bg-destructive/12 text-destructive border-destructive/25',
  high: 'bg-warning/25 text-warning-foreground border-warning/40',
  medium: 'bg-secondary text-secondary-foreground border-primary/20',
  low: 'bg-muted text-muted-foreground border-border',
  passed: 'bg-success/15 text-success border-success/30',
  failed: 'bg-destructive/12 text-destructive border-destructive/25',
  present: 'bg-success/15 text-success border-success/30',
  late: 'bg-warning/20 text-warning-foreground border-warning/35',
  remote: 'bg-secondary text-secondary-foreground border-primary/20',
  excused: 'bg-muted text-foreground border-border',
  absent: 'bg-destructive/12 text-destructive border-destructive/25',
  notCheckedIn: 'bg-muted text-muted-foreground border-border',
};

export function StatusTag({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const { t } = useI18n();
  const display = label ?? t(status);
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium',
        STATUS_STYLE[status] ?? 'border-border bg-muted text-foreground'
      )}
    >
      {display}
    </span>
  );
}

export function PageHeader({
  title,
  sub,
  actions,
}: {
  title: string;
  sub?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold text-foreground md:text-3xl [text-wrap:balance]">
          {title}
        </h1>
        {sub && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('rounded-xl border border-border bg-card p-5 shadow-soft', className)}>
      {children}
    </div>
  );
}

export function StatCard({
  label,
  value,
  icon: Icon,
  onClick,
  active,
  hint,
}: {
  label: string;
  value: string | number;
  icon?: LucideIcon;
  onClick?: () => void;
  active?: boolean;
  hint?: string;
}) {
  const baseClass = cn(
    'rounded-xl border bg-card p-4 text-left shadow-soft transition-all',
    active ? 'border-primary ring-2 ring-primary/20' : 'border-border',
    onClick &&
      'w-full cursor-pointer hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
  );

  const inner = (
    <>
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span className="truncate">{label}</span>
        {Icon && <Icon className="size-4 shrink-0 text-primary" />}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span className="font-display text-2xl font-semibold tabular-nums text-foreground">
          {value}
        </span>
        {hint && <span className="text-[11px] font-medium text-primary">{hint}</span>}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseClass}>
        {inner}
      </button>
    );
  }

  return <div className={baseClass}>{inner}</div>;
}

export function EmptyState({ message }: { message?: string }) {
  const { t } = useI18n();
  return <p className="py-8 text-center text-sm text-muted-foreground">{message ?? t('noData')}</p>;
}

export function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label className="block text-xs font-medium text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        'flex h-10 w-full rounded-lg border border-input bg-card px-3 py-1.5 text-sm text-foreground shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
    />
  );
}

export function Select({
  className,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        'flex h-10 w-full rounded-lg border border-input bg-card px-3 py-1.5 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
    />
  );
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn(
        'flex w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
    />
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}) {
  const variants = {
    primary: 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm',
    secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
    outline: 'border border-border bg-card text-foreground hover:bg-muted',
    ghost: 'text-foreground hover:bg-muted',
    danger: 'bg-destructive text-destructive-foreground hover:bg-destructive/90 shadow-sm',
  };
  const sizes = {
    sm: 'h-9 px-3 text-xs',
    md: 'h-10 px-4 text-sm',
  };
  return (
    <button
      {...props}
      className={cn(
        'inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-lg font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        sizes[size],
        className
      )}
    >
      {children}
    </button>
  );
}

export interface TableCol<T> {
  key: string;
  label: string;
  numeric?: boolean;
  value: (row: T) => string | number;
  render?: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  rows,
  cols,
  total,
  searchable = true,
}: {
  rows: T[];
  cols: TableCol<T>[];
  total?: boolean;
  searchable?: boolean;
}) {
  const { t } = useI18n();
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    let list = rows;
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter((row) =>
        cols.some((c) => String(c.value(row)).toLowerCase().includes(q))
      );
    }
    if (sort) {
      const col = cols.find((c) => c.key === sort.key);
      if (col) {
        list = [...list].sort((a, b) => {
          const va = col.value(a);
          const vb = col.value(b);
          return (va > vb ? 1 : va < vb ? -1 : 0) * sort.dir;
        });
      }
    }
    return list;
  }, [rows, cols, query, sort]);

  return (
    <div className="space-y-3">
      {searchable && (
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('filter')}
          className="max-w-xs"
        />
      )}
      {filtered.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full caption-bottom text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/60">
                {cols.map((col) => (
                  <th
                    key={col.key}
                    className={cn(
                      'h-10 px-3 text-left align-middle text-xs font-semibold text-muted-foreground',
                      col.numeric && 'text-right'
                    )}
                  >
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 whitespace-nowrap font-semibold hover:text-foreground"
                      onClick={() =>
                        setSort((prev) => ({
                          key: col.key,
                          dir: prev?.key === col.key && prev.dir === 1 ? -1 : 1,
                        }))
                      }
                    >
                      {col.label}
                      <ArrowUpDown className="size-3 opacity-50" />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="[&_tr:last-child]:border-0">
              {filtered.map((row, idx) => (
                <tr
                  key={idx}
                  className="border-b border-border transition-colors hover:bg-muted/40"
                >
                  {cols.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        'px-3 py-2.5 align-middle',
                        col.numeric && 'text-right font-mono tabular-nums'
                      )}
                    >
                      {col.render ? col.render(row) : col.value(row)}
                    </td>
                  ))}
                </tr>
              ))}
              {total && (
                <tr className="bg-muted/40 font-semibold">
                  {cols.map((col, idx) => (
                    <td
                      key={col.key}
                      className={cn(
                        'px-3 py-2.5 align-middle',
                        col.numeric && 'text-right font-mono tabular-nums'
                      )}
                    >
                      {idx === 0
                        ? t('total')
                        : col.numeric
                        ? filtered
                            .reduce((sum, r) => sum + Number(col.value(r) || 0), 0)
                            .toLocaleString()
                        : ''}
                    </td>
                  ))}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-foreground/45 backdrop-blur-[1px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          'relative z-10 max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-lift',
          maxWidth
        )}
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="font-display text-xl font-semibold text-foreground">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  onCancel,
  onConfirm,
  busy,
}: {
  open: boolean;
  title: string;
  onCancel: () => void;
  onConfirm: () => void;
  busy?: boolean;
}) {
  const { t } = useI18n();
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-sm">
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          {t('cancel')}
        </Button>
        <Button type="button" onClick={onConfirm} disabled={busy}>
          {t('confirm')}
        </Button>
      </div>
    </Modal>
  );
}
