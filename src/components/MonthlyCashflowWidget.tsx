import React, { useMemo, useState } from 'react';
import type { Transaction } from '../types';
import { formatEur } from '../utils/format';

interface MonthlyCashflowWidgetProps {
  transactions: Transaction[];
  todayIso: string;
  privacyMode?: boolean;
}

const MONTHS_FULL_IT = [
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

const MONTHS_SHORT_IT = [
  'gen',
  'feb',
  'mar',
  'apr',
  'mag',
  'giu',
  'lug',
  'ago',
  'set',
  'ott',
  'nov',
  'dic',
];

/**
 * Widget Home "Flusso Mensile" (30/31 gg):
 * - Barre impilate verso l'alto: rosso (uscite) in basso, verde (entrate) sopra in proporzione.
 * - Scala radice quadrata per mantenere leggibili le piccole spese accanto a un picco di stipendio.
 * - Riepilogo compatto Uscite / Entrate / Netto; nessuna riga descrittiva in basso.
 */
export const MonthlyCashflowWidget: React.FC<MonthlyCashflowWidgetProps> = ({
  transactions,
  todayIso,
  privacyMode = false,
}) => {
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const { year, monthIdx, daysInMonth, expByDay, incByDay, totExp, totInc, totNet, maxTot } =
    useMemo(() => {
      const [ty, tm] = todayIso.split('-').map(Number);
      const y = ty || 2026;
      const m = (tm || 1) - 1;
      const prefix = `${y}-${String(m + 1).padStart(2, '0')}-`;
      const dim = new Date(y, m + 1, 0).getDate();

      const exp = new Array<number>(dim).fill(0);
      const inc = new Array<number>(dim).fill(0);

      for (const tx of transactions) {
        if (tx.kind === 'transfer' || tx.isDebtCreditMove || tx.isInvestmentMove) continue;
        if (!tx.date.startsWith(prefix)) continue;
        const d = Number(tx.date.slice(8, 10));
        if (!Number.isFinite(d) || d < 1 || d > dim) continue;
        const idx = d - 1;
        if (tx.kind === 'income' && tx.isReimbursement) {
          exp[idx] -= tx.amountCents;
        } else if (tx.kind === 'income') {
          inc[idx] += tx.amountCents;
        } else if (tx.kind === 'expense') {
          exp[idx] += tx.amountCents;
        }
      }

      let te = 0;
      let ti = 0;
      let mt = 0;
      for (let i = 0; i < dim; i++) {
        te += exp[i];
        ti += inc[i];
        const sum = Math.max(0, exp[i]) + inc[i];
        if (sum > mt) mt = sum;
      }

      return {
        year: y,
        monthIdx: m,
        daysInMonth: dim,
        expByDay: exp,
        incByDay: inc,
        totExp: te,
        totInc: ti,
        totNet: ti - te,
        maxTot: Math.max(mt, 1),
      };
    }, [transactions, todayIso]);

  const monthName = MONTHS_FULL_IT[monthIdx] ?? '';
  const monthShort = MONTHS_SHORT_IT[monthIdx] ?? '';
  const validSelectedDay =
    selectedDay !== null && selectedDay >= 1 && selectedDay <= daysInMonth ? selectedDay : null;

  const selExp = validSelectedDay ? expByDay[validSelectedDay - 1] : 0;
  const selInc = validSelectedDay ? incByDay[validSelectedDay - 1] : 0;

  const W = 340;
  const H = 104;
  const padX = 6;
  const padT = 8;
  const padB = 18;
  const chartH = H - padT - padB;
  const baseY = padT + chartH;
  const step = (W - padX * 2) / daysInMonth;
  const bw = Math.max(4, step - 3);

  return (
    <section aria-label={`Flusso ${monthName}`} data-home-cashflow className="space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <h2
          className="flex shrink-0 items-center gap-2 text-[13px] font-semibold tracking-[0.1em] uppercase"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-[3px] rounded-full"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          />
          Flusso {monthName}
        </h2>

        {validSelectedDay !== null && (
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-1.5 gap-y-0.5 pr-1 text-[11px] font-semibold tabular-nums">
            <span style={{ color: 'var(--text-secondary)' }}>
              {validSelectedDay} {monthShort} {year}
            </span>
            {selExp > 0 || selInc > 0 ? (
              <>
                {selExp > 0 && (
                  <span style={{ color: 'var(--semantic-negative)' }}>
                    −{formatEur(selExp, { masked: privacyMode })}
                  </span>
                )}
                {selInc > 0 && (
                  <span style={{ color: 'var(--semantic-positive)' }}>
                    +{formatEur(selInc, { masked: privacyMode })}
                  </span>
                )}
              </>
            ) : (
              <span className="font-normal" style={{ color: 'var(--text-muted)' }}>
                —
              </span>
            )}
          </div>
        )}
      </div>

      <div
        className="space-y-3 overflow-hidden rounded-2xl p-3.5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
          <div
            className="rounded-xl px-2.5 py-2"
            style={{
              backgroundColor: 'var(--bg-base)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Uscite
            </div>
            <div
              className="mt-0.5 truncate text-[13px] font-semibold"
              style={{
                color: totExp < 0 ? 'var(--semantic-positive)' : 'var(--semantic-negative)',
              }}
            >
              {totExp < 0 ? '+' : totExp > 0 ? '−' : ''}
              {formatEur(Math.abs(totExp), { masked: privacyMode })}
            </div>
          </div>
          <div
            className="rounded-xl px-2.5 py-2"
            style={{
              backgroundColor: 'var(--bg-base)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Entrate
            </div>
            <div
              className="mt-0.5 truncate text-[13px] font-semibold"
              style={{ color: 'var(--semantic-positive)' }}
            >
              +{formatEur(totInc, { masked: privacyMode })}
            </div>
          </div>
          <div
            className="rounded-xl px-2.5 py-2"
            style={{
              backgroundColor: 'var(--bg-base)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Netto
            </div>
            <div
              className="mt-0.5 truncate text-[13px] font-semibold"
              style={{
                color: totNet >= 0 ? 'var(--semantic-positive)' : 'var(--semantic-negative)',
              }}
            >
              {totNet >= 0 ? '+' : '−'}
              {formatEur(Math.abs(totNet), { masked: privacyMode })}
            </div>
          </div>
        </div>

        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full select-none"
          role="img"
          aria-label={`Barre giornaliere entrate e uscite per ${monthName} ${year}`}
        >
          <line
            x1={padX}
            y1={baseY}
            x2={W - padX}
            y2={baseY}
            stroke="currentColor"
            strokeOpacity="0.16"
            strokeWidth="1"
          />

          {Array.from({ length: daysInMonth }, (_, idx) => {
            const d = idx + 1;
            const x = padX + idx * step + (step - bw) / 2;
            const exp = Math.max(0, expByDay[idx]);
            const inc = incByDay[idx];
            const tot = exp + inc;
            const isSel = validSelectedDay === d;
            const op = validSelectedDay !== null && !isSel ? 0.35 : 1;

            const showLabel = d === 1 || d === 10 || d === 20 || d === daysInMonth;

            let bars: React.ReactNode = null;
            if (tot > 0) {
              const totalH = Math.max(6, Math.sqrt(tot / maxTot) * chartH);
              const expH = exp > 0 ? (inc > 0 ? Math.max(3, (exp / tot) * totalH) : totalH) : 0;
              const incH = inc > 0 ? (exp > 0 ? Math.max(3, (inc / tot) * totalH) : totalH) : 0;
              const gap = exp > 0 && inc > 0 ? 1.5 : 0;

              if (exp > 0 && inc > 0) {
                const sumH = expH + incH + gap;
                const scale = sumH > totalH ? totalH / sumH : 1;
                const eh = expH * scale;
                const ih = incH * scale;
                const g = gap * scale;
                bars = (
                  <>
                    <rect
                      x={x}
                      y={baseY - eh}
                      width={bw}
                      height={eh}
                      rx={1.5}
                      fill="var(--semantic-negative)"
                      opacity={op}
                    />
                    <rect
                      x={x}
                      y={baseY - eh - g - ih}
                      width={bw}
                      height={ih}
                      rx={1.5}
                      fill="var(--semantic-positive)"
                      opacity={op}
                    />
                  </>
                );
              } else if (exp > 0) {
                bars = (
                  <rect
                    x={x}
                    y={baseY - expH}
                    width={bw}
                    height={expH}
                    rx={2}
                    fill="var(--semantic-negative)"
                    opacity={op}
                  />
                );
              } else {
                bars = (
                  <rect
                    x={x}
                    y={baseY - incH}
                    width={bw}
                    height={incH}
                    rx={2}
                    fill="var(--semantic-positive)"
                    opacity={op}
                  />
                );
              }
            }

            return (
              <g key={d}>
                {isSel && (
                  <rect
                    x={x - 2}
                    y={2}
                    width={bw + 4}
                    height={H - 6}
                    rx={4}
                    fill="currentColor"
                    fillOpacity="0.06"
                  />
                )}
                {bars}
                {showLabel && (
                  <text
                    x={x + bw / 2}
                    y={H - 1}
                    textAnchor="middle"
                    fontSize="10"
                    fill="currentColor"
                    fillOpacity="0.45"
                  >
                    {d}
                  </text>
                )}
                <rect
                  x={padX + idx * step}
                  y={0}
                  width={step}
                  height={H}
                  fill="transparent"
                  style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedDay((prev) => (prev === d ? null : d))}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
};
