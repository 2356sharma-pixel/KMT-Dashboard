"""
KM READING ENGINE - KM Trans Logistics, spare part life / cost-per-km working.

This is the agreed method. Do not re-derive it. Rules settled:
  * all day gaps are EXACT, from the timestamps (fractional days), never whole days
  * the 365-day window is counted back from the TRUCK'S OWN latest good reading
  * worst conflicter = most conflicts, tie broken by the largest total mismatch
  * several good readings on the bill's own day -> the one NEAREST IN TIME, tie -> higher km
  * rising-order clamp applies to FILLED / CORRECTED values only, never to a surviving bill reading
  * full precision throughout, round half up to whole km at the last step only
  * a reading present on the bill is kept exactly as booked unless the check rejects it

    build_km(lines, jobsheets)   -> km used, label, working text, per line
    part_life(lines, km, label)  -> change no, life, days run for one part

Run `python km_reading.py` to execute the four agreed test cases.
"""
from __future__ import annotations

import math
import numpy as np
import pandas as pd

MAX_KMPD = 800.0      # highest a truck can run, km/day
SLACK = 300.0         # allowance on top of MAX_KMPD, km
BACK_TOL = 5.0        # allowed backward drift, km
DEFAULT_KMPD = 450.0  # used when a truck's own rate cannot be worked out
RECENT_DAYS = 365.0   # window for the truck's own rate

SEC = 86400.0


def _days(ts):
    """timestamps -> float days, exact (keeps the time of day)."""
    return ts.values.astype('datetime64[s]').astype('float64') / SEC


def _round_half_up(x):
    return float(math.floor(x + 0.5))


# --------------------------------------------------------------- step 2
def _conflicts(t, k):
    """upper-triangle conflict matrix and mismatch sizes for readings sorted by time."""
    dt = t[None, :] - t[:, None]                       # j - i, days
    dk = k[None, :] - k[:, None]                       # j - i, km
    back = dk < -BACK_TOL                              # odometer went backwards
    fast = dk > MAX_KMPD * np.maximum(dt, 0) + SLACK   # impossible running
    tri = np.triu(np.ones_like(back, dtype=bool), 1)
    bad = (back | fast) & tri
    mag = (np.where(back, -dk, 0.0)
           + np.where(fast, dk - (MAX_KMPD * np.maximum(dt, 0) + SLACK), 0.0))
    return bad, np.where(bad, mag, 0.0)


def reject_bad_readings(t, k):
    """return a boolean mask of the readings that survive the odometer check."""
    n = len(k)
    if n < 2:
        return np.ones(n, dtype=bool)
    order = np.argsort(t, kind='mergesort')
    ts, ks = t[order], k[order]
    alive = np.ones(n, dtype=bool)
    while True:
        idx = np.where(alive)[0]
        if len(idx) < 2:
            break
        bad, mag = _conflicts(ts[idx], ks[idx])
        cnt = bad.sum(axis=0) + bad.sum(axis=1)
        if cnt.max() == 0:
            break
        mis = mag.sum(axis=0) + mag.sum(axis=1)
        alive[idx[np.lexsort((mis, cnt))[-1]]] = False   # most conflicts, tie -> biggest mismatch
    out = np.ones(n, dtype=bool)
    out[order] = alive
    return out


def truck_rate(gt, gk):
    """km/day: last 365 days of the truck's own good readings, else lifetime, else 450."""
    if len(gt) > 1:
        sel = gt >= gt[-1] - RECENT_DAYS            # counted back from the TRUCK'S latest reading
        if sel.sum() > 1 and gt[sel][-1] > gt[sel][0]:
            r = (gk[sel][-1] - gk[sel][0]) / (gt[sel][-1] - gt[sel][0])
            if np.isfinite(r) and r > 0:
                return r
        if gt[-1] > gt[0]:
            r = (gk[-1] - gk[0]) / (gt[-1] - gt[0])
            if np.isfinite(r) and r > 0:
                return r
    return DEFAULT_KMPD


# --------------------------------------------------------------- main
def build_km(lines: pd.DataFrame, jobsheets: pd.DataFrame, extra: pd.DataFrame | None = None,
             veh_col='Vehicle', date_col='Bill Date', km_col='KM Reading'):
    """
    lines      : Spare Detail [91158] rows  - veh_col, date_col, km_col
    jobsheets  : Jobsheet Register [4186]   - 'Vehicle No', 'In Date', 'Km Reading' (km > 0)
    extra      : optional further Spare Detail readings of other parts, same columns as lines

    returns (km_used, label, working) - three Series on the index of `lines`
    """
    d = lines.copy()
    d[date_col] = pd.to_datetime(d[date_col])
    d[km_col] = pd.to_numeric(d[km_col], errors='coerce')

    jsg = {v: g for v, g in jobsheets.groupby('Vehicle No')}
    exg = {v: g for v, g in extra.groupby(veh_col)} if (extra is not None and len(extra)) else {}

    km_out = pd.Series(index=d.index, dtype='float64')
    lab_out = pd.Series(index=d.index, dtype='object')
    work_out = pd.Series(index=d.index, dtype='object')

    for veh, g in d.groupby(veh_col):
        rows = g.sort_values(date_col)
        tp = _days(rows[date_col])
        kp = rows[km_col].values.astype('float64')
        ok = np.isfinite(kp) & (kp > 0)
        npart = int(ok.sum())

        # step 1 - pool
        pt, pk = [tp[ok]], [kp[ok]]
        jg = jsg.get(veh)
        if jg is not None and len(jg):
            pt.append(_days(pd.to_datetime(jg['In Date'])))
            pk.append(jg['Km Reading'].values.astype('float64'))
        eg = exg.get(veh)
        if eg is not None and len(eg):
            pt.append(_days(pd.to_datetime(eg[date_col])))
            pk.append(pd.to_numeric(eg[km_col], errors='coerce').values.astype('float64'))
        T, K = np.concatenate(pt), np.concatenate(pk)

        if len(K) == 0:
            for i in rows.index:
                km_out[i], lab_out[i], work_out[i] = np.nan, 'NO BASIS', 'no km reading for this truck'
            continue

        # step 2 - reject
        keep = reject_bad_readings(T, K)
        gt, gk = T[keep], K[keep]
        o = np.argsort(gt, kind='mergesort')
        gt, gk = gt[o], gk[o]
        R = truck_rate(gt, gk)
        kept_line = np.zeros(len(rows), dtype=bool)
        kept_line[np.where(ok)[0]] = keep[:npart]

        # step 3 - pick
        last_filled = None
        for pos, i in enumerate(rows.index):
            b, tt = kp[pos], tp[pos]
            had = bool(np.isfinite(b) and b > 0)

            if had and kept_line[pos]:
                km_out[i], lab_out[i] = b, 'BILL'
                work_out[i] = 'bill reading kept as booked'
                last_filled = b
                continue

            same = np.where(np.floor(gt) == np.floor(tt))[0]
            if len(same):
                near = np.lexsort((-gk[same], np.abs(gt[same] - tt)))[0]   # nearest, tie -> higher km
                j = same[near]
                val = gk[j]
                work = 'rule 2 same-day: good reading of the same day = %s' % f'{val:,.0f}'
            else:
                bef = np.where(gt < tt)[0]
                aft = np.where(gt > tt)[0]
                if len(bef) and len(aft):
                    a, z = bef[-1], aft[0]
                    span, dd = gt[z] - gt[a], tt - gt[a]
                    val = gk[a] + (gk[z] - gk[a]) * (dd / span) if span > 0 else gk[a]
                    work = ('rule 3 between: %s + (%s - %s) x %.2f / %.2f days = %.2f'
                            % (f'{gk[a]:,.0f}', f'{gk[z]:,.0f}', f'{gk[a]:,.0f}', dd, span, val))
                elif len(bef):
                    a = bef[-1]
                    dd = tt - gt[a]
                    val = gk[a] + R * dd
                    work = ('rule 4 only before: %s + %.4f km/day x %.2f days = %.2f'
                            % (f'{gk[a]:,.0f}', R, dd, val))
                elif len(aft):
                    z = aft[0]
                    dd = gt[z] - tt
                    val = max(gk[z] - R * dd, 0.0)
                    work = ('rule 5 only after: %s - %.4f km/day x %.2f days = %.2f'
                            % (f'{gk[z]:,.0f}', R, dd, val))
                else:
                    km_out[i], lab_out[i], work_out[i] = np.nan, 'NO BASIS', 'no good reading left'
                    continue

            val = _round_half_up(val)                       # round only here
            if last_filled is not None and val < last_filled:
                val = last_filled                           # clamp filled values only
                work += ' | raised to the previous reading'
            km_out[i] = val
            lab_out[i] = 'CORRECTED' if had else ('SAME-DAY' if 'rule 2' in work else 'ESTIMATED')
            work_out[i] = work
            last_filled = val

    return km_out, lab_out, work_out


# --------------------------------------------------------------- life
def part_life(lines: pd.DataFrame, km: pd.Series, veh_col='Vehicle', date_col='Bill Date',
              rate_col='Rate'):
    """change no, life, days run, cost per km. Same-day duplicates count as ONE change."""
    d = lines.copy()
    d['_km'] = km
    d[date_col] = pd.to_datetime(d[date_col])
    d['_day'] = d[date_col].dt.normalize()
    d['_ok'] = (pd.to_numeric(d['KM Reading'], errors='coerce') > 0).astype(int)
    d['_rate'] = pd.to_numeric(d[rate_col], errors='coerce').fillna(0)
    d = d.sort_values([veh_col, '_day', '_ok', '_rate', date_col],
                      ascending=[True, True, False, False, True], kind='mergesort')
    d['DUPLICATE'] = d.duplicated([veh_col, '_day'], keep='first')

    out = d.copy()
    out['CHANGE NO'] = np.nan
    out['LIFE KM'] = np.nan
    out['DAYS RUN'] = np.nan
    for veh, g in d[~d['DUPLICATE']].groupby(veh_col):
        g = g.sort_values(date_col)
        prev_km = prev_dt = None
        for n, (i, r) in enumerate(g.iterrows(), start=1):
            out.loc[i, 'CHANGE NO'] = n
            if n == 1:
                out.loc[i, 'LIFE KM'] = r['_km']                      # first life = km reading
            elif pd.notna(r['_km']) and pd.notna(prev_km):
                out.loc[i, 'LIFE KM'] = r['_km'] - prev_km            # life = this km - previous km
                out.loc[i, 'DAYS RUN'] = (r[date_col].normalize() - prev_dt.normalize()).days
            prev_km, prev_dt = r['_km'], r[date_col]
    out['COST PER KM'] = np.where(out['LIFE KM'] > 0, out['_rate'] / out['LIFE KM'], np.nan)
    return out.drop(columns=['_ok', '_day'])


# --------------------------------------------------------------- tests
TESTS = [
    # vehicle,      bill date,             expected km, expected label
    ('3399RJ47GA', '2026-08-02 12:50:19',  375497, 'BILL'),
    ('3665RJ47GA', '2021-12-02',            85839, 'SAME-DAY'),
    ('1995RJ47GA', '2021-01-08 11:40:00',  148529, 'ESTIMATED'),
    ('2335RJ47GA', '2025-09-05 17:43:00',  315115, 'CORRECTED'),
]

if __name__ == '__main__':
    U = '/mnt/user-data/uploads/'
    lines = pd.read_excel(U + 'Vehiclewise_-_Spare_Detail_KMT__91158__1.xlsx', header=4)
    lines = lines[lines['Vehicle'].notna() & lines['Spare'].notna()]
    lines = lines[pd.to_datetime(lines['Bill Date'], errors='coerce').notna()].copy()
    js = pd.read_excel(U + 'Jobsheet_Register__4186__1.xlsx', header=4)
    js = js[js['Vehicle No'].notna() & js['Km Reading'].notna()]
    js = js[js['Km Reading'] > 0].copy()

    km, lab, work = build_km(lines, js)
    lines = lines.assign(KM_USED=km, LABEL=lab, WORKING=work)
    print(lines['LABEL'].value_counts().to_dict(), '\n')

    fails = 0
    for veh, when, want_km, want_lab in TESTS:
        t = pd.Timestamp(when)
        g = lines[(lines['Vehicle'] == veh) &
                  (pd.to_datetime(lines['Bill Date']).dt.normalize() == t.normalize())]
        if len(g) > 1:
            g = g.iloc[[(pd.to_datetime(g['Bill Date']) - t).abs().values.argmin()]]
        got_km = float(g['KM_USED'].iloc[0])
        got_lab = g['LABEL'].iloc[0]
        ok = (round(got_km) == want_km) and (got_lab == want_lab)
        fails += (not ok)
        print('%-4s %-12s %-10s expected %10s %-10s  got %10s %-10s'
              % ('PASS' if ok else 'FAIL', veh, t.date(), f'{want_km:,}', want_lab,
                 f'{got_km:,.0f}', got_lab))
        print('      ', g['WORKING'].iloc[0])
    print('\n%d of %d passed' % (len(TESTS) - fails, len(TESTS)))
