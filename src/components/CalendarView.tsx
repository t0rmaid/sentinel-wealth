import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChevronLeft, ChevronRight, Repeat, X } from 'lucide-react';
import type { Account, Category, RecurringRule, Transaction } from '../types';
import { formatDateFull, formatEur, getLocalIsoDate } from '../utils/format';
import { projectRuleOccurrencesInMonth } from '../utils/recurring';
import { CategoryIcon } from './CategoryIcon';
import { useModalA11y } from '../hooks/useModalA11y';

interface CalendarViewProps {
  transactions: Transaction[];
  recurringRules: RecurringRule[];
  categories: Category[];
  accounts: Account[];
  /** ADR-047: data di riferimento (demo: DEMO_TODAY; reale: oggi locale). */
  todayIso?: string;
  onSelectTransaction?: (tx: Transaction) => void;
}

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
const MONTH_LABELS = [
  'Gennaio',
  'Febbraio',
  'Marzo',
  'Aprile',
  'Maggio',
  'Giugno',
  'Luglio',
  'Agosto',
  'Settembre',
  'Ottobre',
  'Novembre',
  'Dicembre',
];

function summarizeDayTxs(list: Transaction[]): { incomeCents: number; expenseCents: number } {
  let incomeCents = 0;
  let expenseCents = 0;
  for (const t of list) {
    if (t.isDebtCreditMove) continue;
    if (t.kind === 'income' && t.isReimbursement) {
      expenseCents -= t.amountCents;
    } else if (t.kind === 'income') {
      incomeCents += t.amountCents;
    } else if (t.kind === 'expense') {
      expenseCents += t.amountCents;
    }
  }
  return { incomeCents, expenseCents };
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  transactions,
  recurringRules,
  categories,
  accounts,
  todayIso,
  onSelectTransaction,
}) => {
  const [selectedIso, setSelectedIso] = useState(() => todayIso ?? getLocalIsoDate());
  const [year, setYear] = useState(() => Number(selectedIso.slice(0, 4)));
  const [month, setMonth] = useState(() => Number(selectedIso.slice(5, 7)) - 1);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const sheetRef = useModalA11y<HTMLDivElement>(mobileSheetOpen, () => setMobileSheetOpen(false));

  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;

  const txByDay = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of transactions) {
      if (!tx.date.startsWith(monthPrefix)) continue;
      if (!map.has(tx.date)) map.set(tx.date, []);
      map.get(tx.date)!.push(tx);
    }
    return map;
  }, [transactions, monthPrefix]);

  // ADR-035: proietta tutte le occorrenze del mese (non solo la prossima data),
  // rispettando numero di volte ed eventuali scadenze arretrate.
  const plannedByDay = useMemo(() => {
    const map = new Map<string, RecurringRule[]>();
    for (const r of recurringRules) {
      for (const iso of projectRuleOccurrencesInMonth(r, monthPrefix)) {
        if (!map.has(iso)) map.set(iso, []);
        map.get(iso)!.push(r);
      }
    }
    return map;
  }, [recurringRules, monthPrefix]);

  const calendarCells = useMemo(() => {
    const first = new Date(year, month, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (string | null)[] = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(`${monthPrefix}-${String(d).padStart(2, '0')}`);
    }
    return cells;
  }, [year, month, monthPrefix]);

  // ADR-047: al cambio mese la giornata selezionata resta valida (giorno equivalente o ultimo del mese).
  const goToMonth = (targetYear: number, targetMonth: number) => {
    setYear(targetYear);
    setMonth(targetMonth);
    const desiredDay = Number(selectedIso.slice(8, 10)) || 1;
    const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
    const day = Math.min(desiredDay, lastDay);
    setSelectedIso(
      `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    );
  };

  const prevMonth = () => {
    if (month === 0) goToMonth(year - 1, 11);
    else goToMonth(year, month - 1);
  };

  const nextMonth = () => {
    if (month === 11) goToMonth(year + 1, 0);
    else goToMonth(year, month + 1);
  };

  const dayTxs = txByDay.get(selectedIso) ?? [];
  const dayPlanned = plannedByDay.get(selectedIso) ?? [];
  const { incomeCents: dayIncome, expenseCents: dayExpense } = summarizeDayTxs(dayTxs);
  const dayNet = dayIncome - dayExpense;

  const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const categoryByName = useMemo(() => new Map(categories.map((c) => [c.name, c])), [categories]);

  const renderDetailContent = () => (
    <>
      {dayTxs.length === 0 && dayPlanned.length === 0 ? (
        <div className="py-6 text-sm lg:text-xs" style={{ color: 'var(--text-muted)' }}>
          Nessun movimento registrato in questa data.
        </div>
      ) : (
        <div className="space-y-1.5">
          {dayTxs.map((tx) => {
            const cat = categoryByName.get(tx.category);
            const acc = accountById.get(tx.accountId);
            const toAcc = tx.toAccountId ? accountById.get(tx.toAccountId) : undefined;
            const title =
              tx.payee?.trim() ||
              tx.note?.trim() ||
              tx.category ||
              (tx.kind === 'transfer' ? 'Trasferimento' : 'Movimento');
            const subParts: string[] = [];
            if (tx.kind === 'transfer') {
              if (acc && toAcc) subParts.push(`${acc.name} → ${toAcc.name}`);
              else if (acc) subParts.push(acc.name);
            } else {
              if (tx.category && tx.category !== title) subParts.push(tx.category);
              if (acc?.name) subParts.push(acc.name);
            }
            const iconColor =
              tx.kind === 'income'
                ? 'var(--semantic-positive)'
                : tx.kind === 'transfer'
                  ? 'var(--text-secondary)'
                  : 'var(--semantic-negative)';
            const amountPrefix = tx.kind === 'income' ? '+' : tx.kind === 'expense' ? '−' : '';

            return (
              <button
                key={tx.id}
                type="button"
                onClick={() => onSelectTransaction?.(tx)}
                className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-[var(--bg-elevated)] active:bg-[var(--bg-elevated)]"
                style={{ border: '1px solid var(--border-hairline)' }}
              >
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${iconColor} 14%, transparent)`,
                    color: iconColor,
                  }}
                >
                  {tx.kind === 'transfer' ? (
                    <ArrowLeftRight size={16} strokeWidth={1.7} />
                  ) : cat?.icon ? (
                    <CategoryIcon name={cat.icon} size={16} strokeWidth={1.7} />
                  ) : tx.kind === 'income' ? (
                    <ArrowDownLeft size={16} strokeWidth={1.7} />
                  ) : (
                    <ArrowUpRight size={16} strokeWidth={1.7} />
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  <div
                    className="truncate text-[14px] font-medium leading-snug lg:text-[13px]"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {title}
                  </div>
                  {subParts.length > 0 && (
                    <div
                      className="truncate text-[12px] leading-snug lg:text-[11px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {subParts.join(' · ')}
                    </div>
                  )}
                </div>

                <div
                  className="shrink-0 pl-1 text-right text-[14px] font-semibold tabular-nums lg:text-[13px]"
                  style={{ color: iconColor }}
                >
                  {amountPrefix}
                  {formatEur(tx.amountCents)}
                </div>
              </button>
            );
          })}

          {dayPlanned.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 opacity-80"
              style={{ border: '1px dashed var(--border-strong)' }}
            >
              <div className="min-w-0 flex-1">
                <div
                  className="flex items-center gap-1.5 text-[13px] font-medium lg:text-xs"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Repeat size={12} strokeWidth={1.5} className="shrink-0" />
                  <span className="truncate">{r.title} (pianificata)</span>
                </div>
                <div className="truncate text-[12px] lg:text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {r.category}
                </div>
              </div>
              <div
                className="shrink-0 pl-1 text-[13px] font-semibold tabular-nums lg:text-xs"
                style={{ color: 'var(--text-secondary)' }}
              >
                {r.kind === 'income' ? '+' : r.kind === 'expense' ? '−' : ''}
                {formatEur(r.amountCents)}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );

  const renderDetailHeader = (showClose = false) => (
    <div className="hairline-b shrink-0 pb-3">
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em]"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span
            className="inline-block h-3.5 w-[3px] rounded-full"
            style={{ backgroundColor: 'var(--accent-primary)' }}
            aria-hidden="true"
          />
          Dettaglio giornata
        </div>
        {showClose && (
          <button
            type="button"
            onClick={() => setMobileSheetOpen(false)}
            aria-label="Chiudi dettaglio giornata"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={18} strokeWidth={1.6} />
          </button>
        )}
      </div>
      <div className="mt-1.5 text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
        {formatDateFull(selectedIso)}
      </div>
      <div className="mt-2 flex items-baseline gap-4 text-sm tabular-nums lg:text-xs">
        <span style={{ color: 'var(--semantic-positive)' }}>
          +{formatEur(dayIncome)}
        </span>
        <span style={{ color: dayExpense < 0 ? 'var(--semantic-positive)' : 'var(--text-secondary)' }}>
          {dayExpense < 0 ? '+' : dayExpense > 0 ? '−' : ''}
          {formatEur(Math.abs(dayExpense))}
        </span>
        <span
          className="ml-auto font-semibold"
          style={{ color: dayNet >= 0 ? 'var(--semantic-positive)' : 'var(--semantic-negative)' }}
        >
          {formatEur(dayNet, { signed: true })}
        </span>
      </div>
    </div>
  );

  return (
    <div className="fade-in grid grid-cols-1 gap-8 lg:grid-cols-[1fr_320px]">
      {/* Calendar Grid */}
      <section aria-label="Calendario giornaliero">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[16px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            {MONTH_LABELS[month]} {year}
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={prevMonth}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-surface)] sm:h-8 sm:w-8 sm:rounded-md"
              style={{ color: 'var(--text-secondary)' }}
              aria-label="Mese precedente"
            >
              <ChevronLeft size={19} strokeWidth={1.6} className="sm:h-4 sm:w-4" />
            </button>
            <button
              type="button"
              onClick={nextMonth}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-surface)] sm:h-8 sm:w-8 sm:rounded-md"
              style={{ color: 'var(--text-secondary)' }}
              aria-label="Mese successivo"
            >
              <ChevronRight size={19} strokeWidth={1.6} className="sm:h-4 sm:w-4" />
            </button>
          </div>
        </div>

        {/* Weekday header */}
        <div className="hairline-b grid grid-cols-7 pb-2 text-center text-[11px] font-medium uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          {WEEKDAYS.map((w) => (
            <div key={w}>{w}</div>
          ))}
        </div>

        {/* Day cells */}
        <div className="grid grid-cols-7">
          {calendarCells.map((iso, idx) => {
            if (!iso) {
              return <div key={`empty-${idx}`} className="hairline-b h-16 sm:h-20" />;
            }
            const list = txByDay.get(iso) ?? [];
            const planned = plannedByDay.get(iso) ?? [];
            const { incomeCents: inc, expenseCents: rawExp } = summarizeDayTxs(list);
            const exp = Math.max(0, rawExp);
            const isSelected = iso === selectedIso;
            const dayNum = Number(iso.slice(8));

            return (
              <button
                key={iso}
                type="button"
                onClick={() => {
                  setSelectedIso(iso);
                  if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                    setMobileSheetOpen(true);
                  }
                }}
                className="hairline-b flex h-16 cursor-pointer flex-col justify-between p-1.5 text-left transition-colors sm:h-20 sm:p-2"
                style={{
                  backgroundColor: isSelected ? 'var(--bg-surface)' : 'transparent',
                  boxShadow: isSelected ? 'inset 0 0 0 1px var(--accent-primary)' : 'none',
                }}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="text-xs font-medium tabular-nums"
                    style={{ color: isSelected ? 'var(--accent-primary)' : 'var(--text-secondary)' }}
                  >
                    {dayNum}
                  </span>
                  {planned.length > 0 && (
                    <Repeat size={10} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
                  )}
                </div>

                {/* Desktop micro numbers / Mobile tiny dots */}
                <div className="hidden space-y-0.5 text-[10px] tabular-nums sm:block">
                  {inc > 0 && (
                    <div className="truncate font-medium" style={{ color: 'var(--semantic-positive)' }}>
                      +{formatEur(inc, { compact: true })}
                    </div>
                  )}
                  {exp > 0 && (
                    <div className="truncate" style={{ color: 'var(--semantic-negative)' }}>
                      -{formatEur(exp, { compact: true })}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1 sm:hidden">
                  {inc > 0 && <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--semantic-positive)' }} />}
                  {exp > 0 && <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--semantic-negative)' }} />}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Desktop / Laptop Side Detail Panel */}
      <aside className="hidden lg:hairline-l lg:block lg:space-y-4 lg:pl-6">
        {renderDetailHeader(false)}
        {renderDetailContent()}
      </aside>

      {/* Mobile / Narrow Bottom Sheet Detail Panel */}
      {mobileSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end p-0 lg:hidden"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            ref={sheetRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={`Dettaglio giornata ${formatDateFull(selectedIso)}`}
            className="m3-sheet-enter flex max-h-[82dvh] w-full flex-col overflow-hidden rounded-t-[24px] px-4 pt-2.5 pb-6 outline-none"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-strong)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="mx-auto mb-2 h-1 w-10 shrink-0 rounded-full"
              style={{ backgroundColor: 'var(--border-strong)' }}
            />
            {renderDetailHeader(true)}
            <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {renderDetailContent()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
