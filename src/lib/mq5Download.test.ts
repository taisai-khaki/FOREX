import { describe, expect, it } from 'vitest';
import mq5Source from '../../public/downloads/Pipwise_72_Rule_Research_EA.mq5?raw';
import catalogueCsv from '../../public/downloads/Pipwise_72_Rule_Catalogue.csv?raw';
import installationGuide from '../../public/downloads/Pipwise_MetaTrader_Installation_Guide.html?raw';
import installationGuideMarkdown from '../../public/downloads/Pipwise_MetaTrader_Installation_Guide.md?raw';
import validationNote from '../../public/downloads/START_HERE_VALIDATION_STATUS.txt?raw';
import eaPackage from '../../public/downloads/Pipwise_MetaTrader_EA_Package.zip?raw';

const implementedIds = [
  ...Array.from({ length: 3 }, (_, index) => index + 13),
  ...Array.from({ length: 6 }, (_, index) => index + 19),
  ...Array.from({ length: 35 }, (_, index) => index + 26),
];
const allIds = Array.from({ length: 72 }, (_, index) => index + 1);

function matches(pattern: RegExp): string[] {
  return [...mq5Source.matchAll(pattern)].map((match) => match[1]);
}

describe('downloadable MQ5 research EA source', () => {
  it('lists every catalogue row with all rule inputs defaulting to false', () => {
    const inputIds = matches(/^input bool Rule(\d{2})_Enable = (false|true);/gm).map(Number);
    expect(inputIds).toEqual(allIds);
    expect(matches(/^input bool Rule\d{2}_Enable = (false|true);/gm)).toHaveLength(72);
    expect(matches(/^input bool Rule\d{2}_Enable = true;/gm)).toHaveLength(0);
    const registryIds = matches(/^\s*SetRule\((\d+),/gm).map(Number);
    expect(registryIds).toEqual(allIds);
  });

  it('keeps exactly the 44 evaluator drafts reachable and forces the other 28 rows off', () => {
    const registry = [...mq5Source.matchAll(/^\s*SetRule\((\d+),"[^"]*",(true|false),(true|false),(\d+),(\d+),Rule\d+_Enable,"([^"]*)"\);/gm)];
    expect(registry).toHaveLength(72);
    const enabled = registry.filter((row) => row[2] === 'true').map((row) => Number(row[1]));
    expect(enabled).toEqual(implementedIds);
    for (const row of registry.filter((item) => item[2] === 'false')) {
      expect(row[6].length).toBeGreaterThan(20);
    }
    const evaluatorIds = matches(/^bool Eval(\d+)\(/gm).map(Number);
    const dispatchIds = matches(/^\s*case (\d+): return Eval\d+\(/gm).map(Number);
    expect(evaluatorIds).toEqual(implementedIds);
    expect(dispatchIds).toEqual(implementedIds);
    expect(mq5Source).toContain('ArraySort(prior);');
    expect(mq5Source).not.toContain('ArraySort(prior,WHOLE_ARRAY');
    expect(mq5Source).not.toMatch(/__EVAL|__TRADING|__BUILD|__DISPATCH/);
  });

  it('requires both master gates for entries, automatic/session exits and manual close', () => {
    expect(mq5Source).toContain('input bool EnableOrderPlacement = false;');
    expect(mq5Source).toContain('bool CanSendOrderRequest(string &reason)');
    expect(mq5Source).toContain('if(!EnableOrderPlacement)');
    expect(mq5Source).toContain('return CanSendTrade(reason);');
    expect(mq5Source).toContain('TerminalInfoInteger(TERMINAL_TRADE_ALLOWED)');
    expect(mq5Source).toContain('MQLInfoInteger(MQL_TRADE_ALLOWED)');
    const paths = [
      mq5Source.slice(mq5Source.indexOf('ulong SendEntryOrder'), mq5Source.indexOf('ulong OpenStoredSignal')),
      mq5Source.slice(mq5Source.indexOf('bool ClosePositionTicket'), mq5Source.indexOf('void ManageSessionCutoff')),
      mq5Source.slice(mq5Source.indexOf('void ManageSessionCutoff'), mq5Source.indexOf('string CustomExitReason')),
      mq5Source.slice(mq5Source.indexOf('void ProcessClosedBar()'), mq5Source.indexOf('// Chart status')),
      mq5Source.slice(mq5Source.indexOf('void ManualCloseAll()'), mq5Source.indexOf('void EnsureHistory()')),
    ];
    for (const path of paths) expect(path).toContain('CanSendOrderRequest');
    expect(mq5Source).toContain('g_orderOutcomeReviewRequired');
    expect(mq5Source).toContain('if(g_metadataWarning || g_orderOutcomeReviewRequired || openPositions >= MaxOpenPositions)');
    expect(mq5Source).toContain('if(!CanPlaceEntries(permission))');
  });

  it('never sends a stop-loss, broker take-profit, stop order, or bar-time exit', () => {
    const stopAssignments = matches(/request\.sl = ([^;]+);/g);
    const targetAssignments = matches(/request\.tp = ([^;]+);/g);
    expect(stopAssignments.length).toBeGreaterThanOrEqual(2);
    expect(targetAssignments.length).toBeGreaterThanOrEqual(2);
    expect(stopAssignments.every((value) => value.trim() === '0.0')).toBe(true);
    expect(targetAssignments.every((value) => value.trim() === '0.0')).toBe(true);
    expect(mq5Source).not.toContain('TRADE_ACTION_SLTP');
    expect(mq5Source).not.toMatch(/ORDER_TYPE_(BUY|SELL)_(STOP|LIMIT)/);
    expect(mq5Source).toContain('No automatic stop-loss, maxBars or bar-time expiration');
  });

  it('blocks H2 and enforces exact synchronized companions for Rules 29 and 30', () => {
    expect(mq5Source).toContain('g_h2Blocked = g_timeframe == PERIOD_H2;');
    expect(mq5Source).toContain('g_timeframe != PERIOD_M5 || ArraySize(g_h1Bars) < 21');
    expect(mq5Source).toContain('g_timeframe != PERIOD_M15 || ArraySize(g_h4Bars) < 51');
    expect(mq5Source).toContain('FindCompletedHigherBar(g_bars,index,PERIOD_M5,g_h1Bars,PERIOD_H1)');
    expect(mq5Source).toContain('FindCompletedHigherBar(g_bars,index,PERIOD_M15,g_h4Bars,PERIOD_H4)');
  });

  it('requires explicit broker-clock confirmation and two-click manual close', () => {
    expect(mq5Source).toContain('input bool ConfirmBrokerUtcOffset = false;');
    expect(mq5Source).toContain('UseSessionCutoff && !ConfirmBrokerUtcOffset');
    expect(mq5Source).toContain('now-g_manualArmedAt <= 5000');
    expect(mq5Source).toContain('ManualCloseAll();');
  });

  it('ships a 72-row status sheet with 44 drafts, 28 forced-off rows and explicit H2 blocks', () => {
    const lines = catalogueCsv.trim().split(/\r?\n/);
    expect(lines).toHaveLength(73);
    expect(lines[0]).toContain('mq5_status');
    expect(lines.filter((line) => line.includes('IMPLEMENTED_RESEARCH_DRAFT'))).toHaveLength(44);
    expect(lines.filter((line) => line.includes('FORCED_DISABLED'))).toHaveLength(28);
    expect(lines.filter((line) => line.includes('BLOCKED_IN_EA'))).toHaveLength(4);
    expect(lines.slice(1).map((line) => Number(line.slice(0, 2)))).toEqual(allIds);
    expect(lines[29]).toContain('minimum 21 completed H1 bars; 13-bar base alignment window');
    expect(lines[30]).toContain('minimum 51 completed H4 bars; 2-bar base alignment window');
  });

  it('retains unverified positions and requires identifier/history evidence before removal', () => {
    expect(mq5Source).toContain('ulong identifier; // POSITION_IDENTIFIER');
    expect(mq5Source).toContain('HistorySelectByPosition(trade.identifier)');
    expect(mq5Source).toContain('int ReconcileTradeAt(const int index)');
    expect(mq5Source).toContain('if(location == 0 && ConfirmClosedInHistory(trade))');
    expect(mq5Source).toContain('FindTradeIndexByIdentifier(identifier) >= 0');
    expect(mq5Source).toContain('Retain an explicit unknown state (rule/timeframe zero)');
    expect(mq5Source).toContain('A changing/unreadable list is not proof of a close');
    expect(mq5Source).not.toMatch(/if\(!PositionSelectByTicket\(ticket\)\)[\s\S]{0,300}RemoveTradeAt\(existing\)/);
  });

  it('uses canonical 64-bit comment parsing and unique verified entry tickets', () => {
    expect(mq5Source).toContain('long parsedBarTime = StringToInteger(parts[3]);');
    expect(mq5Source).toContain('PositionComment(ruleId,timeframeBit,barTime) == comment');
    expect(mq5Source).toContain('StringFormat("PW|%d|%d|%I64d",ruleId,timeframeBit,(long)barTime)');
    expect(mq5Source).toContain('StringFormat("PW72_%I64d_%I64u_%s"');
    expect(mq5Source).toContain('ulong FindUniquePositionByComment(const string comment, const int direction)');
    expect(mq5Source).toContain('return matches == 1 ? found : 0;');
    expect(mq5Source).toContain('SelectEntryPosition(ticket,expectedComment,g_signalDirection[id])');
  });

  it('separates explicit non-execution retcodes from review-blocking outcomes and partial fills', () => {
    const classification = mq5Source.slice(
      mq5Source.indexOf('bool IsExplicitNonExecutionRetcode'),
      mq5Source.indexOf('ulong SendEntryOrder'),
    );
    expect(classification).toContain('case TRADE_RETCODE_PRICE_OFF:');
    expect(classification).toContain('case TRADE_RETCODE_INVALID_FILL:');
    expect(classification).not.toContain('case TRADE_RETCODE_TIMEOUT:');
    expect(classification).not.toContain('case TRADE_RETCODE_CONNECTION:');
    expect(classification).not.toContain('case TRADE_RETCODE_LOCKED:');
    expect(classification).toContain('default:');
    expect(mq5Source).toContain('if(!sent || !IsExplicitNonExecutionRetcode(retcode))');
    expect(mq5Source).toContain('if(retcode == TRADE_RETCODE_DONE && ticket > 0)');
    expect(mq5Source).toContain('if(retcode == TRADE_RETCODE_DONE && status == 0)');
    expect(mq5Source).not.toMatch(/retcode == 10011|retcode == 10012|retcode == 10021|retcode == 10031|retcode != 10030/);
  });

  it('pauses rule exits for invalid metadata and blocks same-bar re-entry after any exit attempt', () => {
    expect(mq5Source).toContain('if(!trade.metadataValid || trade.timeframeBit != g_currentTimeframeBit || !g_ruleReady[trade.ruleId])');
    const processing = mq5Source.slice(mq5Source.indexOf('void ProcessClosedBar()'), mq5Source.indexOf('// Chart status'));
    expect(processing).toContain('if(!trade.metadataValid)');
    const exitMark = processing.indexOf('g_exitedThisBar[trade.ruleId] = true;');
    const closeCall = processing.indexOf('ClosePositionTicket(trade.ticket,reason);');
    expect(exitMark).toBeGreaterThan(0);
    expect(closeCall).toBeGreaterThan(exitMark);
    expect(mq5Source).toContain('OrderCalcProfit(orderType,_Symbol,1.0,expectedEntry,g_signalRisk[id],calculatedProfit)');
  });

  it('ships a guide with all 72 rows and explicit compilation/runtime validation boundaries', () => {
    const guideIds = [...installationGuide.matchAll(/<tr>\s*<td[^>]*>(\d+)<\/td>/g)].map((match) => Number(match[1]));
    expect(guideIds).toEqual(allIds);
    expect(installationGuide).toContain('Source-only research delivery.');
    expect(installationGuide).toContain('MetaEditor');
    expect(installationGuide).toContain('Strategy Tester');
    expect(installationGuide).toContain('EnableOrderPlacement');
    expect(installationGuide).toContain('no automatic stop-loss');
    expect(installationGuide).toContain('POSITION_IDENTIFIER');
    expect(installationGuide).not.toContain('CATALOGUE_TABLE');
  });

  it('packages every promised download without an EX5 or compiled-binary claim', () => {
    const filenames = [
      'Pipwise_72_Rule_Research_EA.mq5',
      'Pipwise_72_Rule_Catalogue.csv',
      'Pipwise_MetaTrader_Installation_Guide.html',
      'Pipwise_MetaTrader_Installation_Guide.md',
      'START_HERE_VALIDATION_STATUS.txt',
    ];
    for (const filename of filenames) expect(eaPackage).toContain(filename);
    // The package is deliberately ZIP_STORED, so raw imports can detect stale content.
    expect(eaPackage).toContain(mq5Source);
    expect(eaPackage).toContain(catalogueCsv);
    expect(eaPackage).toContain(installationGuide);
    expect(eaPackage).toContain(installationGuideMarkdown);
    expect(eaPackage).toContain(validationNote);
    expect(eaPackage).toContain('Source-only research delivery.');
    expect(eaPackage).not.toContain('.ex5');
  });
});
