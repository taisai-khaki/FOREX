import type { Direction } from '../types';
import type { ObservedEconomicEvent } from './economicCalendar';
import { atrSeries, PIP } from './ruleIndicators';
import { ruleTimeframeMilliseconds } from './ruleCatalog';
import { candleClose } from './sessionTime';
import {
  publicInsufficient,
  publicNone,
  publicSignal,
  type PublicRuleContext,
  type PublicRuleEvaluation,
  type PublicRuleEvaluator,
} from './publicRuleTypes';

function releaseIndex(context: PublicRuleContext, releaseTime: number): number {
  const interval = ruleTimeframeMilliseconds(context.timeframe);
  return context.candles.findIndex((candle) => candle.time <= releaseTime && candle.time + interval > releaseTime);
}

function latestConfirmedEvent(context: PublicRuleContext, country: string, pattern: RegExp): ObservedEconomicEvent | null {
  const evaluatedClose = closeTime(context);
  const events = context.calendar.filter((event) => event.countryCode === country
    && event.timeMode === 'exact'
    && event.firstActual !== null
    && event.firstObservedAt <= context.now
    && event.firstActualObservedAt !== null
    && event.firstActualObservedAt <= context.now
    && Date.parse(event.time) <= evaluatedClose
    && pattern.test(event.name))
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
  return events[0] ?? null;
}

function observationTimestamp(context: PublicRuleContext, events: ObservedEconomicEvent[]): number {
  return Math.max(
    closeTime(context),
    ...events.map((event) => event.firstActualObservedAt ?? 0),
  );
}

function closeTime(context: PublicRuleContext): number {
  return candleClose(context.candles[context.index], context.timeframe);
}

export const evalPublic61: PublicRuleEvaluator = (context) => {
  const event = latestConfirmedEvent(context, 'US', /non.?farm|payroll/i);
  if (!event) return publicNone('No confirmed exact-time US payroll release is available in the observed calendar window.');
  const releaseTime = Date.parse(event.time);
  const initial = releaseIndex(context, releaseTime);
  if (initial < 0) return publicInsufficient('The payroll release bar is outside retained M15 history.');
  let inside = -1;
  for (let index = initial + 1; index <= context.index; index += 1) {
    const candle = context.candles[index];
    const previous = context.candles[index - 1];
    if (candle.high < previous.high && candle.low > previous.low) {
      inside = index;
      break;
    }
  }
  if (inside < 0) return publicNone('No post-payroll inside bar has formed.');
  const insideBar = context.candles[inside];
  const expiry = candleClose(insideBar, context.timeframe) + 2 * 60 * 60 * 1000;
  for (let index = inside + 1; index <= context.index; index += 1) {
    const candle = context.candles[index];
    if (closeTime({ ...context, index }) > expiry) break;
    const direction: Direction | null = candle.close > insideBar.high ? 'BUY' : candle.close < insideBar.low ? 'SELL' : null;
    if (!direction) continue;
    if (index !== context.index) return publicNone('The single payroll inside-bar breakout already occurred.');
    const price = candle.close;
    return publicSignal(context, direction, price, [
      'A post-release M15 inside bar was followed by its first close beyond the inside extreme.',
      'Scheduled-release-time and first-observed-actual approximation; the official publication timestamp is not supplied by Biquote.',
    ], {
      timestamp: observationTimestamp({ ...context, index }, [event]),
      stopLoss: direction === 'BUY' ? price - 30 * PIP : price + 30 * PIP,
      takeProfit: null,
    });
  }
  return publicNone('The payroll inside bar has not triggered within its two-hour window.');
};

export const evalPublic62: PublicRuleEvaluator = (context) => {
  const event = latestConfirmedEvent(context, 'US', /non.?farm|payroll/i);
  if (!event) return publicNone('No confirmed exact-time US payroll release is available in the observed calendar window.');
  const releaseTime = Date.parse(event.time);
  const initial = releaseIndex(context, releaseTime);
  if (initial <= 0) return publicInsufficient('The payroll release bar and pre-release M5 snapshot are required.');
  if (context.index < initial + 2) return publicNone('The first ten-minute post-release window is not complete.');
  const preRelease = context.candles[initial - 1];
  const averageTrueRange = atrSeries(context.candles, 14)[initial - 1];
  if (!Number.isFinite(averageTrueRange) || averageTrueRange <= 0) return publicInsufficient('Pre-news M5 ATR is not warmed up.');
  const firstWindow = context.candles.slice(initial, initial + 2);
  const lowest = Math.min(...firstWindow.map((candle) => candle.low));
  const highest = Math.max(...firstWindow.map((candle) => candle.high));
  const fell = lowest <= preRelease.close - averageTrueRange;
  const rose = highest >= preRelease.close + averageTrueRange;
  if (fell === rose) return publicNone('The first ten minutes did not provide one unambiguous ATR-sized reversal leg.');
  const direction: Direction = fell ? 'BUY' : 'SELL';
  const entryDeadline = releaseTime + 40 * 60 * 1000;
  for (let index = initial + 2; index <= context.index; index += 1) {
    const candle = context.candles[index];
    if (candleClose(candle, context.timeframe) > entryDeadline) break;
    const triggered = direction === 'BUY' ? candle.close > preRelease.close : candle.close < preRelease.close;
    if (!triggered) continue;
    if (index !== context.index) return publicNone('The first payroll V-reversal close already occurred.');
    const extreme = direction === 'BUY' ? lowest : highest;
    const stopLoss = direction === 'BUY' ? extreme - averageTrueRange * 0.1 : extreme + averageTrueRange * 0.1;
    const risk = Math.abs(candle.close - stopLoss);
    return publicSignal(context, direction, candle.close, [
      'An ATR-sized first-ten-minute payroll leg reversed through the pre-release price within the following 30 minutes.',
      'Two-full-M5-bar and scheduled-time approximation; exact intrabar release and extreme timing are not verified.',
    ], {
      timestamp: observationTimestamp({ ...context, index }, [event]),
      stopLoss,
      takeProfit: candle.close + (direction === 'BUY' ? 2 * risk : -2 * risk),
    });
  }
  return publicNone('The payroll V-reversal has not closed through the pre-release price in its entry window.');
};

interface InflationPair {
  primary: ObservedEconomicEvent;
  secondary: ObservedEconomicEvent;
}

function eligibleInflationEvent(event: ObservedEconomicEvent, now: number): boolean {
  return event.timeMode === 'exact'
    && event.firstActual !== null
    && event.firstObservedAt <= now
    && event.preReleaseForecast !== null
    && event.preReleaseForecastObservedAt !== null
    && event.preReleaseForecastObservedAt < Date.parse(event.time)
    && event.preReleaseForecastObservedAt <= now
    && event.firstActualObservedAt !== null
    && event.firstActualObservedAt <= now;
}

function inflationPair(context: PublicRuleContext, euroArea: boolean): InflationPair | null {
  const country = euroArea ? 'EU' : 'US';
  const primaryPattern = euroArea
    ? /^(?!.*core)(?=.*(?:flash|hicp))(?=.*(?:cpi|hicp|inflation))(?=.*(?:y\/y|yoy|year)).*$/i
    : /^core cpi m\/m$/i;
  const secondaryPattern = euroArea
    ? /^(?=.*core)(?=.*(?:flash|hicp))(?=.*(?:cpi|hicp|inflation))(?=.*(?:y\/y|yoy|year)).*$/i
    : /^cpi m\/m$/i;
  const evaluatedClose = closeTime(context);
  const candidates = context.calendar.filter((event) => event.countryCode === country
    && eligibleInflationEvent(event, context.now)
    && Date.parse(event.time) <= evaluatedClose
    && primaryPattern.test(event.name))
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
  for (const primary of candidates) {
    const secondary = context.calendar.find((event) => event.countryCode === country
      && event.id !== primary.id
      && event.time === primary.time
      && eligibleInflationEvent(event, context.now)
      && secondaryPattern.test(event.name));
    if (secondary) return { primary, secondary };
  }
  return null;
}

function evalInflation(context: PublicRuleContext, euroArea: boolean): PublicRuleEvaluation {
  if (!context.calendarReady) return publicNone('The public economic calendar is not ready.');
  const pair = inflationPair(context, euroArea);
  if (!pair) {
    return publicNone(euroArea
      ? 'No flash headline/core HICP pair with timely pre-release forecasts and first-observed actuals is available. Generic CPI rows are not substituted.'
      : 'No core/headline US CPI m/m pair with timely pre-release forecasts and first-observed actuals is available.');
  }
  const { primary, secondary } = pair;
  const releaseTime = Date.parse(primary.time);
  const initial = releaseIndex(context, releaseTime);
  if (initial < 0 || initial + 1 >= context.candles.length) return publicInsufficient('The release bar and following M5 bar are required.');
  if (context.index !== initial + 1) return publicNone('The one-bar inflation-surprise confirmation window has passed.');
  const next = context.candles[initial + 1];
  const first = context.candles[initial];
  if (next.time - first.time !== ruleTimeframeMilliseconds(context.timeframe)) return publicNone('The release and confirmation M5 bars are not successive.');
  const primarySurprise = primary.firstActual! - primary.preReleaseForecast!;
  const secondarySurprise = secondary.firstActual! - secondary.preReleaseForecast!;
  if (primarySurprise !== 0 && secondarySurprise !== 0 && Math.sign(primarySurprise) !== Math.sign(secondarySurprise)) {
    return publicNone('The headline and core surprises oppose each other; the inflation setup is skipped.');
  }
  const rising = first.close > first.open;
  const falling = first.close < first.open;
  let direction: Direction | null = null;
  if (euroArea) {
    if (primarySurprise > 0 && rising && next.close > first.high) direction = 'BUY';
    if (primarySurprise < 0 && falling && next.close < first.low) direction = 'SELL';
  } else {
    if (primarySurprise > 0 && falling && next.close < first.low) direction = 'SELL';
    if (primarySurprise < 0 && rising && next.close > first.high) direction = 'BUY';
  }
  if (!direction) return publicNone('The surprise sign, first-bar direction, and next-close break do not align.');
  return publicSignal(context, direction, next.close, [
    `${primary.name} surprise ${primarySurprise.toFixed(3)} versus the forecast snapshot captured before release.`,
    'First-observed calendar vintage and scheduled-time approximation; this is not a verified official first-print or median-forecast archive.',
  ], { timestamp: observationTimestamp(context, [primary, secondary]), takeProfit: null });
}

export const evalPublic63: PublicRuleEvaluator = (context) => evalInflation(context, false);
export const evalPublic64: PublicRuleEvaluator = (context) => evalInflation(context, true);

export const PUBLIC_ECONOMIC_EVALUATORS: Readonly<Partial<Record<number, PublicRuleEvaluator>>> = {
  61: evalPublic61,
  62: evalPublic62,
  63: evalPublic63,
  64: evalPublic64,
};
