import type { Direction } from '../types';
import { ema } from './indicators';
import { atrSeries, macd, PIP } from './ruleIndicators';
import { ruleTimeframeMilliseconds } from './ruleCatalog';
import {
  addLocalDays,
  barIndicesInWindow,
  candleClose,
  hasCalendarHoliday,
  isLocalWeekday,
  localSessionStart,
  rangeFromIndices,
  zonedDateKey,
  zonedDateTimeToUtc,
  zonedMinutes,
  type SessionTimeZone,
} from './sessionTime';
import {
  publicBlocked,
  publicInsufficient,
  publicNone,
  publicSignal,
  type PublicRuleContext,
  type PublicRuleEvaluation,
  type PublicRuleEvaluator,
} from './publicRuleTypes';

const LONDON: SessionTimeZone = 'Europe/London';
const NEW_YORK: SessionTimeZone = 'America/New_York';
const GMT: SessionTimeZone = 'UTC';

function closeTime(context: PublicRuleContext): number {
  return candleClose(context.candles[context.index], context.timeframe);
}

function timeBoundarySignal(context: PublicRuleContext, timeZone: SessionTimeZone, minutes: number, direction: Direction, ruleId: number): PublicRuleEvaluation {
  if (!context.calendarReady) return publicBlocked(`Rule ${ruleId} requires a validated public holiday calendar.`);
  const timestamp = closeTime(context);
  const dateKey = zonedDateKey(timestamp, timeZone);
  const boundary = zonedDateTimeToUtc(dateKey, minutes, timeZone);
  if (boundary === null || timestamp !== boundary) return publicNone('This closed candle does not complete at the rule’s session boundary.');
  if (!isLocalWeekday(dateKey)) return publicNone('The session boundary falls on a weekend.');
  const holiday = timeZone === LONDON
    ? hasCalendarHoliday(context.calendar, dateKey, LONDON, ['GB', 'EU'])
      || hasCalendarHoliday(context.calendar, zonedDateKey(timestamp, NEW_YORK), NEW_YORK, ['US'])
    : hasCalendarHoliday(context.calendar, dateKey, NEW_YORK, ['US']);
  if (holiday) return publicNone('A calibrated holiday row marks this as a non-normal session.');
  return publicSignal(context, direction, context.candles[context.index].close, [
    `Rule ${ruleId} time boundary reached on a validated closed H1 candle.`,
    'Signal-only research alert; the original executable bid/ask fill is not modeled.',
  ], { timestamp });
}

export function evalPublic01(context: PublicRuleContext): PublicRuleEvaluation {
  return timeBoundarySignal(context, LONDON, 7 * 60, 'SELL', 1);
}

export function evalPublic02(context: PublicRuleContext): PublicRuleEvaluation {
  return timeBoundarySignal(context, NEW_YORK, 8 * 60, 'BUY', 2);
}

function localWindowIndices(context: PublicRuleContext, timeZone: SessionTimeZone, startMinutes: number, endMinutes: number, closeByEnd = false): number[] {
  const dateKey = zonedDateKey(context.candles[context.index].time, timeZone);
  const start = zonedDateTimeToUtc(dateKey, startMinutes, timeZone);
  const end = zonedDateTimeToUtc(dateKey, endMinutes, timeZone);
  if (start === null || end === null) return [];
  const indices: number[] = [];
  for (let index = 0; index <= context.index; index += 1) {
    const candle = context.candles[index];
    if (zonedDateKey(candle.time, timeZone) !== dateKey) continue;
    const openMinutes = zonedMinutes(candle.time, timeZone);
    if (openMinutes < startMinutes || openMinutes >= endMinutes) continue;
    if (closeByEnd && candleClose(candle, context.timeframe) > end) continue;
    indices.push(index);
  }
  return indices;
}

type OvernightRangeResult =
  | { ok: true; range: NonNullable<ReturnType<typeof rangeFromIndices>>; indices: number[]; start: number; end: number }
  | { ok: false; error: string };

function londonOvernightRange(context: PublicRuleContext, minimumBars: number, requireComplete = false): OvernightRangeResult {
  const dateKey = zonedDateKey(context.candles[context.index].time, LONDON);
  const start = zonedDateTimeToUtc(dateKey, 0, LONDON);
  const end = zonedDateTimeToUtc(dateKey, 7 * 60, LONDON);
  if (start === null || end === null) return { ok: false, error: 'The London range boundary could not be validated.' };
  const indices = barIndicesInWindow(context.candles, context.timeframe, start, end, context.index);
  const expected = Math.round((end - start) / ruleTimeframeMilliseconds(context.timeframe));
  if (indices.length < minimumBars || requireComplete && indices.length !== expected) {
    return { ok: false, error: `Need ${requireComplete ? expected : minimumBars} closed overnight bars; ${indices.length} are available.` };
  }
  const range = rangeFromIndices(context.candles, indices);
  return range ? { ok: true, range, indices, start, end } : { ok: false, error: 'The overnight range is empty.' };
}

export function evalPublic07(context: PublicRuleContext): PublicRuleEvaluation {
  const window = localWindowIndices(context, LONDON, 8 * 60, 11 * 60);
  if (!window.includes(context.index)) return publicNone('Outside the London 08:00–11:00 breakout window.');
  const overnight = londonOvernightRange(context, 24);
  if (!overnight.ok) return publicInsufficient(overnight.error);
  const { high, low } = overnight.range;
  const earlier = window.filter((index) => index < context.index);
  if (earlier.some((index) => context.candles[index].close > high || context.candles[index].close < low)) {
    return publicNone('The first London breakout for this date already occurred.');
  }
  const candle = context.candles[context.index];
  if (candle.close > high) return publicSignal(context, 'BUY', candle.close, [
    'First M15 close above the frozen London 00:00–07:00 range.',
    'Next-bar entry is represented by the breakout close; no next-bar fill is claimed.',
  ]);
  if (candle.close < low) return publicSignal(context, 'SELL', candle.close, [
    'First M15 close below the frozen London 00:00–07:00 range.',
    'Next-bar entry is represented by the breakout close; no next-bar fill is claimed.',
  ]);
  return publicNone('Price remains inside the frozen London range.');
}

export function evalPublic08(context: PublicRuleContext): PublicRuleEvaluation {
  const index = context.index;
  const candle = context.candles[index];
  const previous = context.candles[index - 1];
  const dateKey = zonedDateKey(candle.time, GMT);
  const rangeStart = zonedDateTimeToUtc(dateKey, 7 * 60 + 30, GMT);
  const rangeEnd = zonedDateTimeToUtc(dateKey, 8 * 60, GMT);
  const dayEnd = zonedDateTimeToUtc(dateKey, 11 * 60, GMT);
  if (rangeStart === null || rangeEnd === null || dayEnd === null || closeTime(context) > dayEnd) return publicNone('Outside the fixed-GMT monitoring window.');
  const indices = barIndicesInWindow(context.candles, context.timeframe, rangeStart, rangeEnd, index);
  if (indices.length !== 6) return publicInsufficient(`Need six fixed-GMT 07:30–08:00 M5 bars; ${indices.length} are available.`);
  if (!previous || candle.time - previous.time !== ruleTimeframeMilliseconds(context.timeframe)) return publicNone('Two successive M5 bars are not available.');
  const range = rangeFromIndices(context.candles, indices)!;
  const upper = range.high + 10 * PIP;
  const lower = range.low - 10 * PIP;
  const bullish = previous.low > upper && candle.low > upper;
  const bearish = previous.high < lower && candle.high < lower;
  if (bullish) return publicSignal(context, 'BUY', candle.close, ['Two successive M5 bars were entirely above the fixed-GMT range high plus 10 pips.']);
  if (bearish) return publicSignal(context, 'SELL', candle.close, ['Two successive M5 bars were entirely below the fixed-GMT range low minus 10 pips.']);
  return publicNone('The two-bar buffered range condition is not present.');
}

function latestBreakout(context: PublicRuleContext, window: number[], high: number, low: number, direction: Direction): number {
  for (let position = window.length - 1; position >= 0; position -= 1) {
    const index = window[position];
    if (index >= context.index) continue;
    const close = context.candles[index].close;
    if (direction === 'BUY' && close > high || direction === 'SELL' && close < low) return index;
  }
  return -1;
}

export function evalPublic09(context: PublicRuleContext): PublicRuleEvaluation {
  const window = localWindowIndices(context, LONDON, 8 * 60, 11 * 60);
  if (!window.includes(context.index)) return publicNone('Outside the London retest window.');
  const overnight = londonOvernightRange(context, 84, true);
  if (!overnight.ok) return publicInsufficient(overnight.error);
  const { high, low } = overnight.range;
  const candle = context.candles[context.index];
  for (const direction of ['BUY', 'SELL'] as Direction[]) {
    const breakout = latestBreakout(context, window, high, low, direction);
    if (breakout < 0) continue;
    for (let index = breakout + 1; index <= Math.min(context.index, breakout + 6); index += 1) {
      if (!window.includes(index)) break;
      const bar = context.candles[index];
      if (direction === 'BUY') {
        if (bar.low <= high && bar.close > high) {
          return index === context.index
            ? publicSignal(context, 'BUY', candle.close, ['Price retested the frozen London range high and closed back above it within six bars.'])
            : publicNone('The first qualifying London retest already occurred.');
        }
        if (bar.close <= high) return publicNone('Price closed back inside the range before the retest.');
      } else {
        if (bar.high >= low && bar.close < low) {
          return index === context.index
            ? publicSignal(context, 'SELL', candle.close, ['Price retested the frozen London range low and closed back below it within six bars.'])
            : publicNone('The first qualifying London retest already occurred.');
        }
        if (bar.close >= low) return publicNone('Price closed back inside the range before the retest.');
      }
    }
  }
  return publicNone('No active six-bar London retest is present.');
}

export function evalPublic10(context: PublicRuleContext): PublicRuleEvaluation {
  const window = localWindowIndices(context, LONDON, 8 * 60, 11 * 60);
  if (!window.includes(context.index)) return publicNone('Outside the London failed-break window.');
  const overnight = londonOvernightRange(context, 84, true);
  if (!overnight.ok) return publicInsufficient(overnight.error);
  const { high, low } = overnight.range;
  const midpoint = (high + low) / 2;
  const candle = context.candles[context.index];
  for (const direction of ['SELL', 'BUY'] as Direction[]) {
    const breakoutDirection = direction === 'SELL' ? 'BUY' : 'SELL';
    const breakout = latestBreakout(context, window, high, low, breakoutDirection);
    if (breakout < 0 || context.index - breakout > 3) continue;
    let earlierReturn = false;
    for (let index = breakout + 1; index < context.index; index += 1) {
      const close = context.candles[index].close;
      if (direction === 'SELL' && close <= high && close >= low || direction === 'BUY' && close >= low && close <= high) earlierReturn = true;
    }
    if (earlierReturn) continue;
    if (direction === 'SELL' && candle.close <= high && candle.close >= low) {
      if (candle.close < midpoint) return publicNone('The failed-break return already passed the range midpoint.');
      return publicSignal(context, 'SELL', candle.close, ['The first close back inside the range followed an upside London breakout within three bars.'], { takeProfit: midpoint });
    }
    if (direction === 'BUY' && candle.close >= low && candle.close <= high) {
      if (candle.close > midpoint) return publicNone('The failed-break return already passed the range midpoint.');
      return publicSignal(context, 'BUY', candle.close, ['The first close back inside the range followed a downside London breakout within three bars.'], { takeProfit: midpoint });
    }
  }
  return publicNone('No qualifying three-bar failed London breakout is present.');
}

export function evalPublic11(context: PublicRuleContext): PublicRuleEvaluation {
  const window = localWindowIndices(context, NEW_YORK, 8 * 60 + 30, 10 * 60 + 30, true);
  if (!window.includes(context.index)) return publicNone('Outside the New York 08:30–10:30 opening-range window.');
  const dateKey = zonedDateKey(context.candles[context.index].time, NEW_YORK);
  const start = zonedDateTimeToUtc(dateKey, 8 * 60, NEW_YORK);
  const end = zonedDateTimeToUtc(dateKey, 8 * 60 + 30, NEW_YORK);
  if (start === null || end === null) return publicBlocked('The New York opening-range boundary could not be validated.');
  const rangeIndices = barIndicesInWindow(context.candles, context.timeframe, start, end, context.index);
  if (rangeIndices.length !== 6) return publicInsufficient(`Need six New York 08:00–08:30 M5 bars; ${rangeIndices.length} are available.`);
  const range = rangeFromIndices(context.candles, rangeIndices)!;
  const earlier = window.filter((index) => index < context.index);
  if (earlier.some((index) => context.candles[index].close > range.high || context.candles[index].close < range.low)) {
    return publicNone('The first New York opening-range breakout already occurred.');
  }
  const candle = context.candles[context.index];
  if (candle.close > range.high) return publicSignal(context, 'BUY', candle.close, ['First M5 close above the New York 08:00–08:30 range. Announcement-day segmentation is not applied to this alert.']);
  if (candle.close < range.low) return publicSignal(context, 'SELL', candle.close, ['First M5 close below the New York 08:00–08:30 range. Announcement-day segmentation is not applied to this alert.']);
  return publicNone('Price remains inside the New York opening range.');
}

export function evalPublic12(context: PublicRuleContext): PublicRuleEvaluation {
  const window = localWindowIndices(context, LONDON, 8 * 60 + 30, 10 * 60, true);
  if (!window.includes(context.index)) return publicNone('Outside the London opening-impulse confirmation window.');
  const dateKey = zonedDateKey(context.candles[context.index].time, LONDON);
  const openStart = zonedDateTimeToUtc(dateKey, 8 * 60, LONDON);
  const impulseTime = zonedDateTimeToUtc(dateKey, 8 * 60 + 30, LONDON);
  if (openStart === null || impulseTime === null) return publicBlocked('The London opening-impulse boundary could not be validated.');
  const halfHour = barIndicesInWindow(context.candles, context.timeframe, openStart, impulseTime, context.index);
  if (halfHour.length !== 2) return publicInsufficient('Need both M15 bars in the London 08:00–08:30 opening half-hour.');
  const preOpenIndex = context.candles.findIndex((candle) => candleClose(candle, context.timeframe) === openStart);
  const impulseIndex = context.candles.findIndex((candle) => candleClose(candle, context.timeframe) === impulseTime);
  if (preOpenIndex < 0 || impulseIndex < 0) return publicInsufficient('The 08:00 reference close or 08:30 impulse close is missing.');
  const averageTrueRange = atrSeries(context.candles, 14)[preOpenIndex];
  if (!Number.isFinite(averageTrueRange) || averageTrueRange <= 0) return publicInsufficient('Pre-open M15 ATR is not warmed up.');
  const change = context.candles[impulseIndex].close - context.candles[preOpenIndex].close;
  const direction: Direction | null = change > averageTrueRange ? 'BUY' : change < -averageTrueRange ? 'SELL' : null;
  if (!direction) return publicNone('The 08:30 impulse did not exceed one pre-open ATR.');
  const range = rangeFromIndices(context.candles, halfHour)!;
  const earlier = window.filter((index) => index < context.index);
  if (earlier.some((index) => direction === 'BUY' ? context.candles[index].close > range.high : context.candles[index].close < range.low)) {
    return publicNone('The single London opening-impulse signal already occurred.');
  }
  const candle = context.candles[context.index];
  const triggered = direction === 'BUY' ? candle.close > range.high : candle.close < range.low;
  if (!triggered) return publicNone('The opening half-hour extreme has not been broken in the impulse direction.');
  const stopLoss = direction === 'BUY' ? candle.close - 1.5 * averageTrueRange : candle.close + 1.5 * averageTrueRange;
  return publicSignal(context, direction, candle.close, ['The 08:30 impulse exceeded one pre-open ATR and price closed beyond the opening half-hour extreme by 10:00.'], { stopLoss, takeProfit: null });
}

interface PriorSession {
  start: number;
  end: number;
  currentStart: number;
  high: number;
  low: number;
  close: number;
}

function priorNewYorkSession(context: PublicRuleContext): { session?: PriorSession; error?: string } {
  if (!context.calendarReady) return { error: 'A validated public US holiday calendar is required for prior-session rules.' };
  const currentStart = localSessionStart(context.candles[context.index].time, NEW_YORK);
  if (currentStart === null) return { error: 'The current New York session boundary could not be validated.' };
  let candidateEnd = currentStart;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const endDate = zonedDateKey(candidateEnd, NEW_YORK);
    const startDate = addLocalDays(endDate, -1);
    const start = zonedDateTimeToUtc(startDate, 17 * 60, NEW_YORK);
    if (start === null) return { error: 'A prior New York session boundary could not be validated.' };
    const indices = barIndicesInWindow(context.candles, context.timeframe, start, candidateEnd, context.index);
    const interval = ruleTimeframeMilliseconds(context.timeframe);
    const expected = Math.round((candidateEnd - start) / interval);
    const contiguous = indices.every((index, position) => position === 0
      || context.candles[index].time - context.candles[indices[position - 1]].time === interval);
    const complete = indices.length === expected && indices.length > 0
      && context.candles[indices[0]].time === start
      && candleClose(context.candles[indices[indices.length - 1]], context.timeframe) === candidateEnd
      && contiguous;
    const holiday = hasCalendarHoliday(context.calendar, startDate, NEW_YORK, ['US'])
      || hasCalendarHoliday(context.calendar, endDate, NEW_YORK, ['US']);
    if (complete && !holiday) {
      const range = rangeFromIndices(context.candles, indices)!;
      return { session: { start, end: candidateEnd, currentStart, high: range.high, low: range.low, close: range.close } };
    }
    candidateEnd = start;
  }
  return { error: 'No complete, non-holiday prior New York 17:00–17:00 session was found in retained history.' };
}

function currentSessionIndices(context: PublicRuleContext, start: number): number[] {
  const indices: number[] = [];
  for (let index = 0; index <= context.index; index += 1) {
    if (context.candles[index].time >= start) indices.push(index);
  }
  return indices;
}

export function evalPublic16(context: PublicRuleContext): PublicRuleEvaluation {
  const prior = priorNewYorkSession(context);
  if (!prior.session) return publicInsufficient(prior.error!);
  const session = prior.session;
  const window = currentSessionIndices(context, session.currentStart);
  const earlier = window.filter((index) => index < context.index);
  if (earlier.some((index) => context.candles[index].close > session.high || context.candles[index].close < session.low)) {
    return publicNone('The first prior-session high/low signal already occurred in this session.');
  }
  const candle = context.candles[context.index];
  const previous = context.candles[context.index - 1];
  if (candle.close > session.high && (!previous || previous.close <= session.high)) {
    return publicSignal(context, 'BUY', candle.close, ['First current-session close crossing above the last complete prior New York session high.']);
  }
  if (candle.close < session.low && (!previous || previous.close >= session.low)) {
    return publicSignal(context, 'SELL', candle.close, ['First current-session close crossing below the last complete prior New York session low.']);
  }
  return publicNone('No first prior-session high/low cross is present.');
}

function pivots(session: PriorSession) {
  const pivot = (session.high + session.low + session.close) / 3;
  return {
    pivot,
    r1: 2 * pivot - session.low,
    s1: 2 * pivot - session.high,
    r2: pivot + session.high - session.low,
    s2: pivot - (session.high - session.low),
  };
}

export function evalPublic17(context: PublicRuleContext): PublicRuleEvaluation {
  const prior = priorNewYorkSession(context);
  if (!prior.session) return publicInsufficient(prior.error!);
  const levels = pivots(prior.session);
  const candle = context.candles[context.index];
  if (candle.low <= levels.s1 && candle.high >= levels.r1) return publicNone('The bar reached both S1 and R1; the pivot setup is skipped.');
  if (candle.low <= levels.s1 && candle.close > levels.s1 && candle.close < levels.pivot) {
    return publicSignal(context, 'BUY', candle.close, ['Price dipped to prior-session S1 and closed back above it but below the pivot.'], { takeProfit: levels.pivot });
  }
  if (candle.high >= levels.r1 && candle.close < levels.r1 && candle.close > levels.pivot) {
    return publicSignal(context, 'SELL', candle.close, ['Price rallied to prior-session R1 and closed back below it but above the pivot.'], { takeProfit: levels.pivot });
  }
  return publicNone('No prior-session pivot rejection is present.');
}

export function evalPublic18(context: PublicRuleContext): PublicRuleEvaluation {
  const prior = priorNewYorkSession(context);
  if (!prior.session) return publicInsufficient(prior.error!);
  const levels = pivots(prior.session);
  const window = currentSessionIndices(context, prior.session.currentStart);
  const earlier = window.filter((index) => index < context.index);
  if (earlier.some((index) => context.candles[index].close > levels.r1 || context.candles[index].close < levels.s1)) {
    return publicNone('The first pivot-breakout signal already occurred in this session.');
  }
  const candle = context.candles[context.index];
  const previous = context.candles[context.index - 1];
  if (candle.close > levels.r1 && (!previous || previous.close <= levels.r1)) {
    if (candle.close >= levels.r2) return publicNone('R2 was already passed at entry; the pivot breakout is skipped.');
    return publicSignal(context, 'BUY', candle.close, ['First current-session close crossing above prior-session R1 from below.'], { stopLoss: levels.pivot, takeProfit: levels.r2 });
  }
  if (candle.close < levels.s1 && (!previous || previous.close >= levels.s1)) {
    if (candle.close <= levels.s2) return publicNone('S2 was already passed at entry; the pivot breakout is skipped.');
    return publicSignal(context, 'SELL', candle.close, ['First current-session close crossing below prior-session S1 from above.'], { stopLoss: levels.pivot, takeProfit: levels.s2 });
  }
  return publicNone('No first prior-session pivot breakout is present.');
}

interface MomoTrigger {
  direction: Direction;
  confirmIndex: number;
  trigger: number;
  stopLoss: number;
}

function momoTrigger(context: PublicRuleContext, direction: Direction): MomoTrigger | null {
  const candles = context.candles;
  const averages = ema(candles.map((candle) => candle.close), 20);
  const histogram = macd(candles).map((point) => point.histogram);
  for (let confirm = context.index - 1; confirm >= Math.max(1, context.index - 5); confirm -= 1) {
    for (let arm = Math.max(0, confirm - 5); arm < confirm; arm += 1) {
      const armed = direction === 'BUY'
        ? candles[arm].close < averages[arm] && histogram[arm] < 0
        : candles[arm].close > averages[arm] && histogram[arm] > 0;
      if (!armed) continue;
      let cross = -1;
      let flip = -1;
      for (let index = arm + 1; index <= confirm; index += 1) {
        if (cross < 0 && (direction === 'BUY'
          ? candles[index].close > averages[index] && candles[index - 1].close <= averages[index - 1]
          : candles[index].close < averages[index] && candles[index - 1].close >= averages[index - 1])) cross = index;
        if (flip < 0 && (direction === 'BUY'
          ? histogram[index] > 0 && histogram[index - 1] <= 0
          : histogram[index] < 0 && histogram[index - 1] >= 0)) flip = index;
      }
      if (cross < 0 || flip < 0 || Math.max(cross, flip) !== confirm) continue;
      const trigger = averages[confirm] + (direction === 'BUY' ? 10 * PIP : -10 * PIP);
      let touchedEarlier = false;
      for (let index = confirm + 1; index < context.index; index += 1) {
        if (direction === 'BUY' && candles[index].high >= trigger || direction === 'SELL' && candles[index].low <= trigger) touchedEarlier = true;
      }
      if (touchedEarlier) continue;
      const candle = candles[context.index];
      const touched = direction === 'BUY' ? candle.high >= trigger : candle.low <= trigger;
      if (!touched) continue;
      return {
        direction,
        confirmIndex: confirm,
        trigger,
        stopLoss: averages[confirm] + (direction === 'BUY' ? -20 * PIP : 20 * PIP),
      };
    }
  }
  return null;
}

export function evalPublic25(context: PublicRuleContext): PublicRuleEvaluation {
  for (const direction of ['BUY', 'SELL'] as Direction[]) {
    const setup = momoTrigger(context, direction);
    if (!setup) continue;
    return publicSignal(context, direction, setup.trigger, [
      `EMA(20)/MACD setup confirmed on bar ${setup.confirmIndex}; a later closed bar touched the 10-pip resting trigger within five bars.`,
      'Closed-candle trigger-touch approximation: exact intrabar fill time, partial exits, and trailing-stop behavior are not modeled.',
    ], { stopLoss: setup.stopLoss, takeProfit: null });
  }
  return publicNone('No unfilled five-minute Momo trigger is active on this closed candle.');
}

export const PUBLIC_SESSION_EVALUATORS: Readonly<Partial<Record<number, PublicRuleEvaluator>>> = {
  1: evalPublic01,
  2: evalPublic02,
  7: evalPublic07,
  8: evalPublic08,
  9: evalPublic09,
  10: evalPublic10,
  11: evalPublic11,
  12: evalPublic12,
  16: evalPublic16,
  17: evalPublic17,
  18: evalPublic18,
  25: evalPublic25,
};
