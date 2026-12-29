#property version "1.00"
#property description "Pipwise 72-rule research catalogue EA - closed-bar research ports"
#property description "44 implemented catalogue drafts; 28 definition/blocked rules listed but forced off"
#property description "No automatic stop-loss or maxBars/time exits. Target/mean/opposite/session/manual exits only."
#property description "Research software only. Compile, backtest and demo-test before considering order placement."

// -----------------------------------------------------------------------------
// Order and risk inputs
// -----------------------------------------------------------------------------
input ENUM_TIMEFRAMES TradeTimeframe = PERIOD_CURRENT; // Chart timeframe used for rule evaluation
input int HistoryBars = 500;                           // Closed bars loaded per timeframe (256-2000)
input bool EnableOrderPlacement = false;               // Live-capable, but orders are OFF until deliberately enabled
input bool AllowDemoAccounts = true;
input bool AllowLiveAccounts = true;                   // Live-capable selected; EnableOrderPlacement is still required
input double RiskPercent = 0.5;                        // Equity risk used only for lot sizing
input double FixedLots = 0.0;                          // 0 = risk-based sizing; >0 = fixed lots
input int MaxOpenPositions = 3;
input int DeviationPoints = 20;                        // Broker requote/deviation tolerance in points
input ulong MagicNumber = 73112026;
input bool UseSessionCutoff = true;                    // 16:55 New York cutoff / 17:00 reopening
input int BrokerUtcOffsetHours = 0;                    // Broker server time minus UTC; verify DST changes with your broker
input bool ConfirmBrokerUtcOffset = false;              // Required before session automation or entries when the cutoff is enabled
input bool ShowManualCloseButton = true;
input bool PrintCatalogueOnInit = true;                 // Print all 72 rows and forced-off reasons to Experts log

// -----------------------------------------------------------------------------
// All 72 catalogue rule inputs. Every input defaults to false.
// Implemented rules: 13-15, 19-24, 26-60 (44 total).
// Definition/blocked rules remain forced off even if their input is enabled.
// -----------------------------------------------------------------------------
// Rule activation inputs (all default OFF).

input bool Rule01_Enable = false; // 01 European morning [DISABLED]
input bool Rule02_Enable = false; // 02 US session [DISABLED]
input bool Rule03_Enable = false; // 03 Tokyo fix reversal [DISABLED]
input bool Rule04_Enable = false; // 04 European fix reversal [DISABLED]
input bool Rule05_Enable = false; // 05 Month-end London reversal [DISABLED]
input bool Rule06_Enable = false; // 06 Large move into the London fix [DISABLED]
input bool Rule07_Enable = false; // 07 London breakout [DISABLED]
input bool Rule08_Enable = false; // 08 European range with a buffer [DISABLED]
input bool Rule09_Enable = false; // 09 London retest [DISABLED]
input bool Rule10_Enable = false; // 10 Failed London breakout [DISABLED]
input bool Rule11_Enable = false; // 11 New York opening range [DISABLED]
input bool Rule12_Enable = false; // 12 London opening impulse [DISABLED]
input bool Rule13_Enable = false; // 13 Repeated support or resistance [implemented]
input bool Rule14_Enable = false; // 14 Round-number rejection [implemented]
input bool Rule15_Enable = false; // 15 Round-number continuation [implemented]
input bool Rule16_Enable = false; // 16 Prior session high or low [DISABLED]
input bool Rule17_Enable = false; // 17 Pivot support or resistance [DISABLED]
input bool Rule18_Enable = false; // 18 Pivot breakout [DISABLED]
input bool Rule19_Enable = false; // 19 EMA crossover [implemented]
input bool Rule20_Enable = false; // 20 Price and a rising average [implemented]
input bool Rule21_Enable = false; // 21 Directional movement [implemented]
input bool Rule22_Enable = false; // 22 Supertrend flip [implemented]
input bool Rule23_Enable = false; // 23 Parabolic SAR reversal [implemented]
input bool Rule24_Enable = false; // 24 Ichimoku cloud breakout [implemented]
input bool Rule25_Enable = false; // 25 Five-minute Momo [DISABLED]
input bool Rule26_Enable = false; // 26 MACD signal cross [implemented]
input bool Rule27_Enable = false; // 27 Rate-of-change momentum [implemented]
input bool Rule28_Enable = false; // 28 Moving Momentum [implemented]
input bool Rule29_Enable = false; // 29 CCI correction [implemented]
input bool Rule30_Enable = false; // 30 Higher-timeframe pullback [implemented]
input bool Rule31_Enable = false; // 31 Donchian breakout [implemented]
input bool Rule32_Enable = false; // 32 Bollinger squeeze [implemented]
input bool Rule33_Enable = false; // 33 Keltner breakout [implemented]
input bool Rule34_Enable = false; // 34 Bollinger inside Keltner [implemented]
input bool Rule35_Enable = false; // 35 Narrowest of seven bars [implemented]
input bool Rule36_Enable = false; // 36 ATR expansion [implemented]
input bool Rule37_Enable = false; // 37 Bollinger re-entry [implemented]
input bool Rule38_Enable = false; // 38 RSI recovery [implemented]
input bool Rule39_Enable = false; // 39 Connors-style RSI(2) [implemented]
input bool Rule40_Enable = false; // 40 Slow stochastic reversal [implemented]
input bool Rule41_Enable = false; // 41 RSI divergence [implemented]
input bool Rule42_Enable = false; // 42 Distance from a rolling mean [implemented]
input bool Rule43_Enable = false; // 43 Engulfing reversal [implemented]
input bool Rule44_Enable = false; // 44 Hammer or shooting star [implemented]
input bool Rule45_Enable = false; // 45 Inside-bar continuation [implemented]
input bool Rule46_Enable = false; // 46 Outside-bar reversal [implemented]
input bool Rule47_Enable = false; // 47 Three-bar star reversal [implemented]
input bool Rule48_Enable = false; // 48 Doji at a recent extreme [implemented]
input bool Rule49_Enable = false; // 49 Double bottom or top [implemented]
input bool Rule50_Enable = false; // 50 Head and shoulders [implemented]
input bool Rule51_Enable = false; // 51 Ascending or descending triangle [implemented]
input bool Rule52_Enable = false; // 52 Symmetrical triangle [implemented]
input bool Rule53_Enable = false; // 53 Flag continuation [implemented]
input bool Rule54_Enable = false; // 54 AB = CD reversal [implemented]
input bool Rule55_Enable = false; // 55 Break of structure [implemented]
input bool Rule56_Enable = false; // 56 Change of character [implemented]
input bool Rule57_Enable = false; // 57 Liquidity sweep [implemented]
input bool Rule58_Enable = false; // 58 Fair value gap retest [implemented]
input bool Rule59_Enable = false; // 59 Order block retest [implemented]
input bool Rule60_Enable = false; // 60 Midpoint pullback [implemented]
input bool Rule61_Enable = false; // 61 Nonfarm payroll inside bar [DISABLED]
input bool Rule62_Enable = false; // 62 Payroll V reversal [DISABLED]
input bool Rule63_Enable = false; // 63 US inflation surprise [DISABLED]
input bool Rule64_Enable = false; // 64 Euro area inflation surprise [DISABLED]
input bool Rule65_Enable = false; // 65 ECB decision or press conference [DISABLED]
input bool Rule66_Enable = false; // 66 Federal Reserve decision [DISABLED]
input bool Rule67_Enable = false; // 67 Session VWAP pullback [DISABLED]
input bool Rule68_Enable = false; // 68 Tick volume breakout [DISABLED]
input bool Rule69_Enable = false; // 69 Signed trade flow [DISABLED]
input bool Rule70_Enable = false; // 70 Order-book imbalance [DISABLED]
input bool Rule71_Enable = false; // 71 Flow-confirmed breakout [DISABLED]
input bool Rule72_Enable = false; // 72 Cost-filtered return forecast [DISABLED]

// Timeframe bits used by the catalogue registry.
#define TF_M1  1
#define TF_M5  2
#define TF_M15 4
#define TF_M30 8
#define TF_H1  16
#define TF_H2  32
#define TF_H4  64

const double NA = 1.0e300;

string g_ruleName[73];
bool g_implemented[73];
bool g_approximation[73];
int g_minimumBars[73];
int g_timeframeMask[73];
bool g_requested[73];
string g_disabledReason[73];
bool g_exitedThisBar[73];

// One evaluation per rule and closed bar. Parallel arrays avoid sharing a
// mutable signal while old positions are managed before any new entries.
bool g_signalValid[73];
int g_signalDirection[73];
datetime g_signalBarTime[73];
double g_signalEntry[73];
double g_signalRisk[73];
double g_signalTarget[73];
bool g_signalHasTarget[73];
double g_signalCenter[73];
bool g_signalHasCenter[73];
bool g_signalOpposite[73];
string g_signalReason[73];

struct TradeState
{
   ulong ticket;
   ulong identifier; // POSITION_IDENTIFIER; stable across the position lifetime
   int ruleId;
   int timeframeBit;
   int direction;
   datetime entryBarTime;
   double entry;
   double riskReference;
   double target;
   bool hasTarget;
   double center;
   bool hasCenter;
   bool oppositeSignal;
   bool metadataValid;
};

TradeState g_trades[];
ulong g_reportedWarningTickets[];
bool g_metadataWarning = false;
bool g_orderOutcomeReviewRequired = false;
bool g_h2Blocked = false;
bool g_sessionClockValid = true;
string g_lastOrderError = "";
uint g_manualArmedAt = 0;

ENUM_TIMEFRAMES g_timeframe = PERIOD_CURRENT;
int g_currentTimeframeBit = 0;
datetime g_lastChartBar = 0;
datetime g_lastProcessedClose = 0;
int g_barCount = 0;

void SetRule(int id, string name, bool implemented, bool approximation, int minimumBars, int timeframeMask, bool requested, string disabledReason)
{
   g_ruleName[id]=name;
   g_implemented[id]=implemented;
   g_approximation[id]=approximation;
   g_minimumBars[id]=minimumBars;
   g_timeframeMask[id]=timeframeMask;
   g_requested[id]=requested;
   g_disabledReason[id]=disabledReason;
}

void InitializeRegistry()
{
   SetRule(1,"European morning",false,false,0,16,Rule01_Enable,"Validated London/New York session clocks and executable session model are not ported.");
   SetRule(2,"US session",false,false,0,16,Rule02_Enable,"Validated New York session clocks and executable session model are not ported.");
   SetRule(3,"Tokyo fix reversal",false,false,0,2,Rule03_Enable,"Tokyo fixing calendar, DST and rollover inputs are not ported.");
   SetRule(4,"European fix reversal",false,false,0,2,Rule04_Enable,"ECB/London fixing calendars and session-state inputs are not ported.");
   SetRule(5,"Month-end London reversal",false,false,0,7,Rule05_Enable,"Official month-end fixing calendar and event-state inputs are not ported.");
   SetRule(6,"Large move into the London fix",false,false,0,2,Rule06_Enable,"London fixing calendar and next-quote event data are not ported.");
   SetRule(7,"London breakout",false,false,0,4,Rule07_Enable,"Validated London range calendar and next-bar order state are not ported.");
   SetRule(8,"European range with a buffer",false,false,0,2,Rule08_Enable,"Validated fixed-GMT range calendar and persistence state are not ported.");
   SetRule(9,"London retest",false,false,0,2,Rule09_Enable,"Frozen London ranges and stateful retest tracking are not ported.");
   SetRule(10,"Failed London breakout",false,false,0,2,Rule10_Enable,"Frozen London ranges and failed-break state are not ported.");
   SetRule(11,"New York opening range",false,false,0,2,Rule11_Enable,"New York range calendar and announcement segmentation are not ported.");
   SetRule(12,"London opening impulse",false,false,0,4,Rule12_Enable,"London impulse calendar and timed order state are not ported.");
   SetRule(13,"Repeated support or resistance",true,true,63,1,Rule13_Enable,"");
   SetRule(14,"Round-number rejection",true,false,15,2,Rule14_Enable,"");
   SetRule(15,"Round-number continuation",true,false,16,2,Rule15_Enable,"");
   SetRule(16,"Prior session high or low",false,false,0,4,Rule16_Enable,"Complete prior-session aggregation and holiday/DST validation are not ported.");
   SetRule(17,"Pivot support or resistance",false,false,0,4,Rule17_Enable,"Validated prior-session pivots and calendar inputs are not ported.");
   SetRule(18,"Pivot breakout",false,false,0,8,Rule18_Enable,"Validated prior-session pivots and first-signal state are not ported.");
   SetRule(19,"EMA crossover",true,false,51,20,Rule19_Enable,"");
   SetRule(20,"Price and a rising average",true,false,53,80,Rule20_Enable,"");
   SetRule(21,"Directional movement",true,true,30,8,Rule21_Enable,"");
   SetRule(22,"Supertrend flip",true,true,12,20,Rule22_Enable,"");
   SetRule(23,"Parabolic SAR reversal",true,true,15,40,Rule23_Enable,"");
   SetRule(24,"Ichimoku cloud breakout",true,true,53,80,Rule24_Enable,"");
   SetRule(25,"Five-minute Momo",false,false,0,2,Rule25_Enable,"Resting triggers, partial fills and trailing order state are not ported.");
   SetRule(26,"MACD signal cross",true,false,35,20,Rule26_Enable,"");
   SetRule(27,"Rate-of-change momentum",true,false,22,40,Rule27_Enable,"");
   SetRule(28,"Moving Momentum",true,false,155,4,Rule28_Enable,"");
   SetRule(29,"CCI correction",true,false,33,2,Rule29_Enable,"");
   SetRule(30,"Higher-timeframe pullback",true,false,21,4,Rule30_Enable,"");
   SetRule(31,"Donchian breakout",true,false,21,20,Rule31_Enable,"");
   SetRule(32,"Bollinger squeeze",true,true,140,12,Rule32_Enable,"");
   SetRule(33,"Keltner breakout",true,false,22,24,Rule33_Enable,"");
   SetRule(34,"Bollinger inside Keltner",true,true,25,6,Rule34_Enable,"");
   SetRule(35,"Narrowest of seven bars",true,true,10,20,Rule35_Enable,"");
   SetRule(36,"ATR expansion",true,false,18,10,Rule36_Enable,"");
   SetRule(37,"Bollinger re-entry",true,false,30,6,Rule37_Enable,"");
   SetRule(38,"RSI recovery",true,false,30,12,Rule38_Enable,"");
   SetRule(39,"Connors-style RSI(2)",true,false,201,24,Rule39_Enable,"");
   SetRule(40,"Slow stochastic reversal",true,false,20,6,Rule40_Enable,"");
   SetRule(41,"RSI divergence",true,true,35,20,Rule41_Enable,"");
   SetRule(42,"Distance from a rolling mean",true,false,51,10,Rule42_Enable,"");
   SetRule(43,"Engulfing reversal",true,false,15,68,Rule43_Enable,"");
   SetRule(44,"Hammer or shooting star",true,false,15,6,Rule44_Enable,"");
   SetRule(45,"Inside-bar continuation",true,false,52,20,Rule45_Enable,"");
   SetRule(46,"Outside-bar reversal",true,false,22,10,Rule46_Enable,"");
   SetRule(47,"Three-bar star reversal",true,false,18,40,Rule47_Enable,"");
   SetRule(48,"Doji at a recent extreme",true,false,23,20,Rule48_Enable,"");
   SetRule(49,"Double bottom or top",true,true,20,10,Rule49_Enable,"");
   SetRule(50,"Head and shoulders",true,true,20,20,Rule50_Enable,"");
   SetRule(51,"Ascending or descending triangle",true,true,20,20,Rule51_Enable,"");
   SetRule(52,"Symmetrical triangle",true,true,20,40,Rule52_Enable,"");
   SetRule(53,"Flag continuation",true,true,23,6,Rule53_Enable,"");
   SetRule(54,"AB = CD reversal",true,true,20,20,Rule54_Enable,"");
   SetRule(55,"Break of structure",true,true,20,20,Rule55_Enable,"");
   SetRule(56,"Change of character",true,true,20,6,Rule56_Enable,"");
   SetRule(57,"Liquidity sweep",true,true,22,3,Rule57_Enable,"");
   SetRule(58,"Fair value gap retest",true,true,16,6,Rule58_Enable,"");
   SetRule(59,"Order block retest",true,true,28,20,Rule59_Enable,"");
   SetRule(60,"Midpoint pullback",true,true,20,20,Rule60_Enable,"");
   SetRule(61,"Nonfarm payroll inside bar",false,false,0,4,Rule61_Enable,"Actual payroll timestamps and event-specific order state are not ported.");
   SetRule(62,"Payroll V reversal",false,false,0,2,Rule62_Enable,"Actual payroll timestamps and pre-news snapshots are not ported.");
   SetRule(63,"US inflation surprise",false,false,0,2,Rule63_Enable,"First-release CPI vintages and forecast inputs are not ported.");
   SetRule(64,"Euro area inflation surprise",false,false,0,2,Rule64_Enable,"First-flash HICP vintages and forecast inputs are not ported.");
   SetRule(65,"ECB decision or press conference",false,false,0,2,Rule65_Enable,"Synchronized yield/OIS and ECB event-calendar inputs are not ported.");
   SetRule(66,"Federal Reserve decision",false,false,0,2,Rule66_Enable,"Live US yields and Federal Reserve event-calendar inputs are not ported.");
   SetRule(67,"Session VWAP pullback",false,false,0,2,Rule67_Enable,"True traded-size VWAP inputs are not available; tick volume is not substituted.");
   SetRule(68,"Tick volume breakout",false,false,0,6,Rule68_Enable,"Aligned 20-day tick-volume calendar history is not ported.");
   SetRule(69,"Signed trade flow",false,false,0,1,Rule69_Enable,"Observed buyer/seller-initiated flow is not available; tick volume is not substituted.");
   SetRule(70,"Order-book imbalance",false,false,0,1,Rule70_Enable,"Timestamped best-three-level order-book depth is not available.");
   SetRule(71,"Flow-confirmed breakout",false,false,0,1,Rule71_Enable,"Synchronized signed-flow and order-book depth inputs are not available.");
   SetRule(72,"Cost-filtered return forecast",false,false,0,2,Rule72_Enable,"Leakage-safe cost/training history and rolling forecast state are not ported.");
}

// -----------------------------------------------------------------------------
// Closed-bar data and research signal model
// -----------------------------------------------------------------------------
struct Bar
{
   datetime time;
   double open;
   double high;
   double low;
   double close;
   long volume;
};

struct Swing
{
   int index;
   int confirmIndex;
   double price;
   int kind; // 1 = high, -1 = low
};

class Signal
{
public:
   int ruleId;
   int direction; // 1 = BUY, -1 = SELL
   datetime barTime;
   double entry;
   double riskReference; // Lot-sizing/R multiple only; never an order stop-loss
   double target;
   bool hasTarget;
   double center;
   bool hasCenter;
   bool oppositeSignal;
   bool approximation;
   string reason;
};

class Study
{
public:
   double ema20[];
   double ema50[];
   double sma5[];
   double sma20[];
   double sma50[];
   double sma150[];
   double sma200[];
   double atr14[];
   double atr20[];
   double rsi14[];
   double rsi2[];
   double macdLine[];
   double macdSignal[];
   double macdHist[];
   double bbMiddle[];
   double bbUpper[];
   double bbLower[];
   double bbBandwidth[];
   double stochK[];
   double stochD[];
   double cci20[];
   double plusDI[];
   double minusDI[];
   double adx[];
   double superUpper[];
   double superLower[];
   int superDirection[];
   double sar[];
   int sarDirection[];
   double ichConversion[];
   double ichBase[];
   double cloudUpper[];
   double cloudLower[];
   double roc20[];
   double sd50[];
};

Bar g_bars[];
Bar g_h1Bars[];
Bar g_h4Bars[];
Study g_study;
Study g_h1Study;
Study g_h4Study;
Signal g_signal;

bool Finite(const double value)
{
   return MathIsValidNumber(value) && value != NA && value != -NA;
}

bool CrossAbove(const double current, const double previous, const double levelCurrent, const double levelPrevious)
{
   return Finite(current) && Finite(previous) && Finite(levelCurrent) && Finite(levelPrevious) && previous <= levelPrevious && current > levelCurrent;
}

bool CrossBelow(const double current, const double previous, const double levelCurrent, const double levelPrevious)
{
   return Finite(current) && Finite(previous) && Finite(levelCurrent) && Finite(levelPrevious) && previous >= levelPrevious && current < levelCurrent;
}

double Body(const Bar &bar)
{
   return MathAbs(bar.close-bar.open);
}

bool IsBullish(const Bar &bar)
{
   return bar.close > bar.open;
}

bool IsBearish(const Bar &bar)
{
   return bar.close < bar.open;
}

double LineValue(const int x1, const double y1, const int x2, const double y2, const int x)
{
   return x2 == x1 ? y1 : y1 + (y2-y1)*(x-x1)/(x2-x1);
}

double GridLevel(const double value, const int direction)
{
   return direction == 1 ? MathFloor(value/0.005)*0.005 : MathCeil(value/0.005)*0.005;
}

bool CrossesMultipleGridLevels(const Bar &bar)
{
   return MathFloor(bar.high/0.005)-MathFloor(bar.low/0.005) > 1;
}

int TimeframeBit(const ENUM_TIMEFRAMES timeframe)
{
   switch(timeframe)
   {
      case PERIOD_M1:  return TF_M1;
      case PERIOD_M5:  return TF_M5;
      case PERIOD_M15: return TF_M15;
      case PERIOD_M30: return TF_M30;
      case PERIOD_H1:  return TF_H1;
      case PERIOD_H2:  return TF_H2;
      case PERIOD_H4:  return TF_H4;
      default:         return 0;
   }
}

string TimeframeText(const ENUM_TIMEFRAMES timeframe)
{
   return EnumToString(timeframe);
}

// Copy closed bars only. Index 0 is oldest and index count-1 is the latest
// completed bar, matching the chronological arrays used by the web engine.
int LoadClosedBars(const ENUM_TIMEFRAMES timeframe, Bar &bars[])
{
   MqlRates rates[];
   ArraySetAsSeries(rates,true);
   ArrayResize(bars,0);
   int count = CopyRates(_Symbol,timeframe,1,HistoryBars,rates);
   if(count <= 0)
      return 0;
   ArrayResize(bars,count);
   for(int i=0; i<count; i++)
   {
      int source = count-1-i;
      bars[i].time = rates[source].time;
      bars[i].open = rates[source].open;
      bars[i].high = rates[source].high;
      bars[i].low = rates[source].low;
      bars[i].close = rates[source].close;
      bars[i].volume = rates[source].tick_volume;
   }
   return count;
}

double RollingHigh(const Bar &bars[], const int period, const int endIndex)
{
   int count = ArraySize(bars);
   if(period <= 0 || endIndex < period-1 || endIndex >= count)
      return NA;
   double result = bars[endIndex-period+1].high;
   for(int i=endIndex-period+2; i<=endIndex; i++)
      result = MathMax(result,bars[i].high);
   return result;
}

double RollingLow(const Bar &bars[], const int period, const int endIndex)
{
   int count = ArraySize(bars);
   if(period <= 0 || endIndex < period-1 || endIndex >= count)
      return NA;
   double result = bars[endIndex-period+1].low;
   for(int i=endIndex-period+2; i<=endIndex; i++)
      result = MathMin(result,bars[i].low);
   return result;
}

double RollingCloseHigh(const Bar &bars[], const int period, const int endIndex)
{
   int count = ArraySize(bars);
   if(period <= 0 || endIndex < period-1 || endIndex >= count)
      return NA;
   double result = bars[endIndex-period+1].close;
   for(int i=endIndex-period+2; i<=endIndex; i++)
      result = MathMax(result,bars[i].close);
   return result;
}

double RollingCloseLow(const Bar &bars[], const int period, const int endIndex)
{
   int count = ArraySize(bars);
   if(period <= 0 || endIndex < period-1 || endIndex >= count)
      return NA;
   double result = bars[endIndex-period+1].close;
   for(int i=endIndex-period+2; i<=endIndex; i++)
      result = MathMin(result,bars[i].close);
   return result;
}

// -----------------------------------------------------------------------------
// Confirmed pivots: a pivot becomes visible only two later closed bars after it.
// -----------------------------------------------------------------------------
int IntMax(const int a, const int b) { return a > b ? a : b; }
int IntMin(const int a, const int b) { return a < b ? a : b; }

int ConfirmedSwings(const Bar &bars[], const int throughIndex, const int kind, const int lookback, Swing &out[])
{
   ArrayResize(out,0);
   int count = ArraySize(bars);
   int first = IntMax(2,throughIndex-lookback-2);
   int last = IntMin(count-3,throughIndex-2);
   for(int i=first; i<=last; i++)
   {
      double price = kind == 1 ? bars[i].high : bars[i].low;
      bool qualifies = true;
      for(int offset=-2; offset<=2; offset++)
      {
         if(offset == 0)
            continue;
         double other = kind == 1 ? bars[i+offset].high : bars[i+offset].low;
         if(kind == 1 ? price <= other : price >= other)
         {
            qualifies = false;
            break;
         }
      }
      if(!qualifies)
         continue;
      int position = ArraySize(out);
      ArrayResize(out,position+1);
      out[position].index = i;
      out[position].confirmIndex = i+2;
      out[position].price = price;
      out[position].kind = kind;
   }
   return ArraySize(out);
}

int AlternatingSwings(const Bar &bars[], const int throughIndex, const int lookback, Swing &out[])
{
   Swing highs[];
   Swing lows[];
   int highCount = ConfirmedSwings(bars,throughIndex,1,lookback,highs);
   int lowCount = ConfirmedSwings(bars,throughIndex,-1,lookback,lows);
   ArrayResize(out,0);
   int highIndex = 0;
   int lowIndex = 0;
   while(highIndex < highCount || lowIndex < lowCount)
   {
      bool takeHigh;
      if(lowIndex >= lowCount)
         takeHigh = true;
      else if(highIndex >= highCount)
         takeHigh = false;
      else if(highs[highIndex].index != lows[lowIndex].index)
         takeHigh = highs[highIndex].index < lows[lowIndex].index;
      else
         takeHigh = highs[highIndex].confirmIndex <= lows[lowIndex].confirmIndex;
      Swing current;
      if(takeHigh)
      {
         current = highs[highIndex];
         highIndex++;
      }
      else
      {
         current = lows[lowIndex];
         lowIndex++;
      }
      int position = ArraySize(out);
      if(position == 0 || out[position-1].kind != current.kind)
      {
         ArrayResize(out,position+1);
         out[position] = current;
      }
      else if(current.kind == 1 ? current.price > out[position-1].price : current.price < out[position-1].price)
         out[position-1] = current;
   }
   return ArraySize(out);
}

int LatestSwings(const Bar &bars[], const int throughIndex, const int kind, const int lookback, Swing &out[])
{
   Swing alternating[];
   AlternatingSwings(bars,throughIndex,lookback,alternating);
   ArrayResize(out,0);
   for(int i=0; i<ArraySize(alternating); i++)
   {
      if(alternating[i].kind != kind)
         continue;
      int position = ArraySize(out);
      ArrayResize(out,position+1);
      out[position] = alternating[i];
   }
   return ArraySize(out);
}

int LastFourAlternating(const Bar &bars[], const int index, const bool includeCurrent, Swing &out[])
{
   Swing alternating[];
   int through = includeCurrent ? index : index-1;
   AlternatingSwings(bars,through,60,alternating);
   Swing confirmed[];
   ArrayResize(confirmed,0);
   for(int i=0; i<ArraySize(alternating); i++)
   {
      if(includeCurrent ? alternating[i].confirmIndex <= index : alternating[i].confirmIndex < index)
      {
         int position = ArraySize(confirmed);
         ArrayResize(confirmed,position+1);
         confirmed[position] = alternating[i];
      }
   }
   ArrayResize(out,0);
   int count = ArraySize(confirmed);
   if(count < 4)
      return 0;
   for(int i=count-4; i<count; i++)
   {
      int position = ArraySize(out);
      ArrayResize(out,position+1);
      out[position] = confirmed[i];
   }
   return 4;
}

int IntMax3(const int a, const int b, const int c)
{
   return IntMax(a,IntMax(b,c));
}

bool RepeatedLevel(const Bar &bars[], Study &study, const int index, const int kind, double &level, int &confirmedAt)
{
   Swing swings[];
   LatestSwings(bars,index-1,kind,60,swings);
   bool found = false;
   level = NA;
   confirmedAt = -1;
   for(int i=0; i<ArraySize(swings); i++)
   {
      for(int j=i+1; j<ArraySize(swings); j++)
      {
         Swing first = swings[i];
         Swing second = swings[j];
         if(first.confirmIndex >= index || second.confirmIndex >= index)
            continue;
         double tolerance = study.atr14[second.confirmIndex]*0.2;
         if(!Finite(tolerance) || second.index-first.index < 5 || MathAbs(second.price-first.price) > tolerance)
            continue;
         if(index-second.confirmIndex > 15)
            continue;
         double candidate = kind == -1 ? MathMin(first.price,second.price) : MathMax(first.price,second.price);
         if(!found || second.confirmIndex > confirmedAt)
         {
            found = true;
            level = candidate;
            confirmedAt = second.confirmIndex;
         }
      }
   }
   return found;
}

bool DoublePattern(const Bar &bars[], Study &study, const int index, const int kind, double &level, int &confirmedAt)
{
   Swing firstKind[];
   Swing betweenKind[];
   LatestSwings(bars,index-1,kind,60,firstKind);
   LatestSwings(bars,index-1,kind == -1 ? 1 : -1,60,betweenKind);
   bool found = false;
   level = NA;
   confirmedAt = -1;
   for(int i=0; i<ArraySize(firstKind); i++)
   {
      for(int j=i+1; j<ArraySize(firstKind); j++)
      {
         Swing first = firstKind[i];
         Swing second = firstKind[j];
         double formationAtr = study.atr14[second.confirmIndex];
         if(!Finite(formationAtr) || MathAbs(first.price-second.price) > formationAtr*0.25)
            continue;
         int betweenCount = 0;
         Swing middle;
         for(int k=0; k<ArraySize(betweenKind); k++)
         {
            if(betweenKind[k].index > first.index && betweenKind[k].index < second.index)
            {
               middle = betweenKind[k];
               betweenCount++;
            }
         }
         if(betweenCount != 1)
            continue;
         int confirmed = IntMax3(first.confirmIndex,middle.confirmIndex,second.confirmIndex);
         if(index-confirmed > 6)
            continue;
         double separation = kind == -1 ? middle.price-MathMax(first.price,second.price) : MathMin(first.price,second.price)-middle.price;
         if(separation < formationAtr)
            continue;
         if(!found || confirmed > confirmedAt)
         {
            found = true;
            level = middle.price;
            confirmedAt = confirmed;
         }
      }
   }
   return found;
}

bool HeadAndShoulders(const Bar &bars[], Study &study, const int index, const int kind, Swing &firstNeck, Swing &secondNeck, int &confirmedAt)
{
   Swing pivots[];
   LatestSwings(bars,index-1,kind,60,pivots);
   int count = ArraySize(pivots);
   if(count < 3)
      return false;
   Swing left = pivots[count-3];
   Swing middle = pivots[count-2];
   Swing right = pivots[count-1];
   double formationAtr = study.atr14[right.confirmIndex];
   double headDifference = kind == 1 ? middle.price-MathMax(left.price,right.price) : MathMin(left.price,right.price)-middle.price;
   if(!Finite(formationAtr) || headDifference < formationAtr*0.5 || MathAbs(left.price-right.price) > formationAtr*0.5)
      return false;
   Swing between[];
   LatestSwings(bars,index-1,kind == 1 ? -1 : 1,60,between);
   bool haveFirst = false;
   bool haveSecond = false;
   for(int i=0; i<ArraySize(between); i++)
   {
      if(!haveFirst && between[i].index > left.index && between[i].index < middle.index)
      {
         firstNeck = between[i];
         haveFirst = true;
      }
      if(!haveSecond && between[i].index > middle.index && between[i].index < right.index)
      {
         secondNeck = between[i];
         haveSecond = true;
      }
   }
   if(!haveFirst || !haveSecond)
      return false;
   confirmedAt = IntMax3(firstNeck.confirmIndex,secondNeck.confirmIndex,right.confirmIndex);
   return index-confirmedAt <= 6;
}

void ResetSignal(Signal &sig)
{
   sig.ruleId = 0;
   sig.direction = 0;
   sig.barTime = 0;
   sig.entry = NA;
   sig.riskReference = NA;
   sig.target = NA;
   sig.hasTarget = false;
   sig.center = NA;
   sig.hasCenter = false;
   sig.oppositeSignal = false;
   sig.approximation = false;
   sig.reason = "No setup";
}

bool MakeSignal(Signal &sig, const int ruleId, const int direction, const datetime barTime,
                const double entry, const double riskReference, const double target, const bool hasTarget,
                const double center, const bool hasCenter, const bool oppositeSignal, const string reason)
{
   ResetSignal(sig);
   double distance = MathAbs(entry-riskReference);
   if(!Finite(entry) || !Finite(riskReference) || !Finite(distance) || distance <= 0.0)
      return false;
   if(direction == 1 ? riskReference >= entry : riskReference <= entry)
      return false;
   if(hasTarget && (!Finite(target) || (direction == 1 ? target <= entry : target >= entry)))
      return false;
   if(hasCenter && !Finite(center))
      return false;
   sig.ruleId = ruleId;
   sig.direction = direction;
   sig.barTime = barTime;
   sig.entry = entry;
   sig.riskReference = riskReference;
   sig.target = target;
   sig.hasTarget = hasTarget;
   sig.center = center;
   sig.hasCenter = hasCenter;
   sig.oppositeSignal = oppositeSignal;
   sig.approximation = g_approximation[ruleId];
   sig.reason = reason;
   return true;
}

bool TrendSignal(Signal &sig, const int ruleId, const int direction, const Bar &bars[], Study &study,
                 const int index, const bool oppositeSignal, const string reason)
{
   double entry = bars[index].close;
   double distance = study.atr14[index]*1.5;
   double riskReference = entry-direction*distance;
   double target = entry+direction*distance*2.0;
   return MakeSignal(sig,ruleId,direction,bars[index].time,entry,riskReference,target,true,NA,false,oppositeSignal,reason);
}

bool BarSignalWithOpposite(Signal &sig, const int ruleId, const int direction, const Bar &bars[],
                           const int index, const double riskReference, const bool oppositeSignal, const string reason)
{
   double entry = bars[index].close;
   double distance = MathAbs(entry-riskReference);
   double target = entry+direction*distance*1.5;
   return MakeSignal(sig,ruleId,direction,bars[index].time,entry,riskReference,target,true,NA,false,oppositeSignal,reason);
}

bool BarSignal(Signal &sig, const int ruleId, const int direction, const Bar &bars[],
               const int index, const double riskReference, const string reason)
{
   return BarSignalWithOpposite(sig,ruleId,direction,bars,index,riskReference,false,reason);
}

bool MeanSignal(Signal &sig, const int ruleId, const int direction, const Bar &bars[], Study &study,
                const int index, const double center, const string reason)
{
   double entry = bars[index].close;
   double riskReference = entry-direction*study.atr14[index];
   return MakeSignal(sig,ruleId,direction,bars[index].time,entry,riskReference,center,true,center,true,false,reason);
}

bool CustomNoTargetSignal(Signal &sig, const int ruleId, const int direction, const Bar &bars[], Study &study,
                          const int index, const string reason)
{
   double entry = bars[index].close;
   double riskReference = entry-direction*study.atr14[index];
   return MakeSignal(sig,ruleId,direction,bars[index].time,entry,riskReference,NA,false,NA,false,false,reason);
}

double DefaultBarRisk(const Bar &bars[], Study &study, const int triggerIndex, const int direction)
{
   double atr = study.atr14[triggerIndex];
   return direction == 1 ? bars[triggerIndex].low-atr*0.1 : bars[triggerIndex].high+atr*0.1;
}

double KeltnerUpper(Study &study, const int index, const double multiplier)
{
   return study.ema20[index]+multiplier*study.atr20[index];
}

double KeltnerLower(Study &study, const int index, const double multiplier)
{
   return study.ema20[index]-multiplier*study.atr20[index];
}

int FindCompletedHigherBar(const Bar &baseBars[], const int baseIndex, const ENUM_TIMEFRAMES baseTimeframe,
                           const Bar &higherBars[], const ENUM_TIMEFRAMES higherTimeframe)
{
   int baseCount = ArraySize(baseBars);
   int higherCount = ArraySize(higherBars);
   if(baseIndex < 0 || baseIndex >= baseCount || higherCount == 0)
      return -1;
   int baseSeconds = PeriodSeconds(baseTimeframe);
   int higherSeconds = PeriodSeconds(higherTimeframe);
   if(baseSeconds <= 0 || higherSeconds <= 0)
      return -1;
   datetime baseClose = baseBars[baseIndex].time+baseSeconds;
   int latest = -1;
   for(int i=0; i<higherCount; i++)
   {
      if(i > 0 && higherBars[i].time <= higherBars[i-1].time)
         return -1;
      datetime closeTime = higherBars[i].time+higherSeconds;
      if(closeTime <= baseClose)
         latest = i;
      else
         break;
   }
   if(latest < 0)
      return -1;
   int age = (int)(baseClose-(higherBars[latest].time+higherSeconds));
   return age >= 0 && age < higherSeconds ? latest : -1;
}

int Rule29HigherDirection(const Bar &baseBars[], const int baseIndex, const Bar &h1Bars[], Study &h1Study)
{
   int higherIndex = FindCompletedHigherBar(baseBars,baseIndex,PERIOD_M5,h1Bars,PERIOD_H1);
   if(higherIndex < 0)
      return 0;
   for(int i=higherIndex; i>=0; i--)
      if(Finite(h1Study.cci20[i]) && MathAbs(h1Study.cci20[i]) > 100.0)
         return h1Study.cci20[i] > 0.0 ? 1 : -1;
   return 0;
}

int Rule30HigherDirection(const Bar &baseBars[], const int baseIndex, const Bar &h4Bars[], Study &h4Study)
{
   int higherIndex = FindCompletedHigherBar(baseBars,baseIndex,PERIOD_M15,h4Bars,PERIOD_H4);
   if(higherIndex < 0)
      return 0;
   double fast = h4Study.ema20[higherIndex];
   double slow = h4Study.ema50[higherIndex];
   if(!Finite(fast) || !Finite(slow) || fast == slow)
      return 0;
   return fast > slow ? 1 : -1;
}

int BreakOfStructureDirection(const Bar &bars[], Study &study, const int index)
{
   Swing highs[];
   Swing lows[];
   LatestSwings(bars,index-1,1,60,highs);
   LatestSwings(bars,index-1,-1,60,lows);
   if(ArraySize(highs) < 2 || ArraySize(lows) < 2)
      return 0;
   int hc = ArraySize(highs);
   int lc = ArraySize(lows);
   Swing latestHigh = highs[hc-1];
   Swing priorHigh = highs[hc-2];
   Swing latestLow = lows[lc-1];
   Swing priorLow = lows[lc-2];
   int confirmedAt = IntMax3(latestHigh.confirmIndex,priorHigh.confirmIndex,latestLow.confirmIndex);
   confirmedAt = IntMax(confirmedAt,priorLow.confirmIndex);
   for(int i=confirmedAt+1; i<=index; i++)
   {
      if(latestHigh.price > priorHigh.price && latestLow.price > priorLow.price && bars[i].close > latestHigh.price)
         return i == index ? 1 : 0;
      if(latestHigh.price < priorHigh.price && latestLow.price < priorLow.price && bars[i].close < latestLow.price)
         return i == index ? -1 : 0;
   }
   return 0;
}

bool Eval13(const int i, Signal &sig)
{
   double level;
   int confirmedAt;
   if(RepeatedLevel(g_bars,g_study,i,-1,level,confirmedAt))
   {
      for(int test=confirmedAt+1; test<=i; test++)
         if(g_bars[test].low <= level && g_bars[test].close > level)
            return test == i && BarSignal(sig,13,1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,1),"First new test of confirmed support closed back above it");
   }
   if(RepeatedLevel(g_bars,g_study,i,1,level,confirmedAt))
   {
      for(int test=confirmedAt+1; test<=i; test++)
         if(g_bars[test].high >= level && g_bars[test].close < level)
            return test == i && BarSignal(sig,13,-1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,-1),"First new test of confirmed resistance closed back below it");
   }
   return false;
}

bool Eval14(const int i, Signal &sig)
{
   if(CrossesMultipleGridLevels(g_bars[i]) || CrossesMultipleGridLevels(g_bars[i-1]))
      return false;
   double buyLevel = GridLevel(g_bars[i-1].close,1);
   if(g_bars[i-1].close > buyLevel && g_bars[i].low < buyLevel && g_bars[i].close > buyLevel)
      return BarSignal(sig,14,1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,1),"Round-number rejection closed above the level");
   double sellLevel = GridLevel(g_bars[i-1].close,-1);
   if(g_bars[i-1].close < sellLevel && g_bars[i].high > sellLevel && g_bars[i].close < sellLevel)
      return BarSignal(sig,14,-1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,-1),"Round-number rejection closed below the level");
   return false;
}

bool Eval15(const int i, Signal &sig)
{
   if(CrossesMultipleGridLevels(g_bars[i]) || CrossesMultipleGridLevels(g_bars[i-1]))
      return false;
   double atr = g_study.atr14[i];
   double buyLevel = GridLevel(g_bars[i-1].close,1);
   if(g_bars[i-1].open <= buyLevel && g_bars[i-1].close > buyLevel && g_bars[i].close >= buyLevel+atr*0.25)
      return TrendSignal(sig,15,1,g_bars,g_study,i,false,"Round-number continuation held 0.25 ATR above the level");
   double sellLevel = GridLevel(g_bars[i-1].close,-1);
   if(g_bars[i-1].open >= sellLevel && g_bars[i-1].close < sellLevel && g_bars[i].close <= sellLevel-atr*0.25)
      return TrendSignal(sig,15,-1,g_bars,g_study,i,false,"Round-number continuation held 0.25 ATR below the level");
   return false;
}

bool Eval19(const int i, Signal &sig)
{
   if(CrossAbove(g_study.ema20[i],g_study.ema20[i-1],g_study.ema50[i],g_study.ema50[i-1]))
      return TrendSignal(sig,19,1,g_bars,g_study,i,true,"EMA(20) crossed above EMA(50)");
   if(CrossBelow(g_study.ema20[i],g_study.ema20[i-1],g_study.ema50[i],g_study.ema50[i-1]))
      return TrendSignal(sig,19,-1,g_bars,g_study,i,true,"EMA(20) crossed below EMA(50)");
   return false;
}

bool Eval20(const int i, Signal &sig)
{
   if(CrossAbove(g_bars[i].close,g_bars[i-1].close,g_study.sma50[i],g_study.sma50[i-1]) && g_study.sma50[i] > g_study.sma50[i-3])
      return TrendSignal(sig,20,1,g_bars,g_study,i,false,"Price crossed above a rising SMA(50)");
   if(CrossBelow(g_bars[i].close,g_bars[i-1].close,g_study.sma50[i],g_study.sma50[i-1]) && g_study.sma50[i] < g_study.sma50[i-3])
      return TrendSignal(sig,20,-1,g_bars,g_study,i,false,"Price crossed below a falling SMA(50)");
   return false;
}

bool Eval21(const int i, Signal &sig)
{
   if(g_study.adx[i] <= 25.0)
      return false;
   if(CrossAbove(g_study.plusDI[i],g_study.plusDI[i-1],g_study.minusDI[i],g_study.minusDI[i-1]))
      return TrendSignal(sig,21,1,g_bars,g_study,i,false,"+DI crossed above -DI with ADX above 25");
   if(CrossBelow(g_study.plusDI[i],g_study.plusDI[i-1],g_study.minusDI[i],g_study.minusDI[i-1]))
      return TrendSignal(sig,21,-1,g_bars,g_study,i,false,"+DI crossed below -DI with ADX above 25");
   return false;
}

bool Eval22(const int i, Signal &sig)
{
   if(g_study.superDirection[i] == 1 && g_study.superDirection[i-1] == -1)
      return TrendSignal(sig,22,1,g_bars,g_study,i,false,"Supertrend flipped from down to up");
   if(g_study.superDirection[i] == -1 && g_study.superDirection[i-1] == 1)
      return TrendSignal(sig,22,-1,g_bars,g_study,i,false,"Supertrend flipped from up to down");
   return false;
}

bool Eval23(const int i, Signal &sig)
{
   if(g_study.sarDirection[i] == 1 && g_study.sarDirection[i-1] == -1 && g_study.sar[i] < g_bars[i].low && g_study.sar[i-1] > g_bars[i-1].high)
      return TrendSignal(sig,23,1,g_bars,g_study,i,false,"Parabolic SAR switched below the current low");
   if(g_study.sarDirection[i] == -1 && g_study.sarDirection[i-1] == 1 && g_study.sar[i] > g_bars[i].high && g_study.sar[i-1] < g_bars[i-1].low)
      return TrendSignal(sig,23,-1,g_bars,g_study,i,false,"Parabolic SAR switched above the current high");
   return false;
}

bool Eval24(const int i, Signal &sig)
{
   if(CrossAbove(g_bars[i].close,g_bars[i-1].close,g_study.cloudUpper[i],g_study.cloudUpper[i-1]) && g_study.ichConversion[i] > g_study.ichBase[i])
      return TrendSignal(sig,24,1,g_bars,g_study,i,false,"Price closed above the current-bar cloud");
   if(CrossBelow(g_bars[i].close,g_bars[i-1].close,g_study.cloudLower[i],g_study.cloudLower[i-1]) && g_study.ichConversion[i] < g_study.ichBase[i])
      return TrendSignal(sig,24,-1,g_bars,g_study,i,false,"Price closed below the current-bar cloud");
   return false;
}

bool Eval26(const int i, Signal &sig)
{
   if(CrossAbove(g_study.macdLine[i],g_study.macdLine[i-1],g_study.macdSignal[i],g_study.macdSignal[i-1]) && g_study.macdLine[i] > 0.0)
      return TrendSignal(sig,26,1,g_bars,g_study,i,true,"MACD crossed above its signal line above zero");
   if(CrossBelow(g_study.macdLine[i],g_study.macdLine[i-1],g_study.macdSignal[i],g_study.macdSignal[i-1]) && g_study.macdLine[i] < 0.0)
      return TrendSignal(sig,26,-1,g_bars,g_study,i,true,"MACD crossed below its signal line below zero");
   return false;
}

bool Eval27(const int i, Signal &sig)
{
   if(CrossAbove(g_study.roc20[i],g_study.roc20[i-1],0.0,0.0))
      return TrendSignal(sig,27,1,g_bars,g_study,i,false,"Twenty-bar ROC crossed above zero");
   if(CrossBelow(g_study.roc20[i],g_study.roc20[i-1],0.0,0.0))
      return TrendSignal(sig,27,-1,g_bars,g_study,i,false,"Twenty-bar ROC crossed below zero");
   return false;
}

bool MovingMomentumArmed(const int i, const int direction)
{
   for(int setup=IntMax(1,i-6); setup<i; setup++)
   {
      bool armed = direction == 1 ? g_study.stochK[setup] < 20.0 && g_study.sma20[setup] > g_study.sma150[setup]
                                  : g_study.stochK[setup] > 80.0 && g_study.sma20[setup] < g_study.sma150[setup];
      if(!armed)
         continue;
      bool cancelled = false;
      for(int bar=setup+1; bar<=i; bar++)
         if(direction == 1 ? g_study.sma20[bar] <= g_study.sma150[bar] : g_study.sma20[bar] >= g_study.sma150[bar])
         {
            cancelled = true;
            break;
         }
      if(!cancelled)
         return true;
   }
   return false;
}

bool Eval28(const int i, Signal &sig)
{
   bool crossUp = CrossAbove(g_study.macdHist[i],g_study.macdHist[i-1],0.0,0.0);
   bool crossDown = CrossBelow(g_study.macdHist[i],g_study.macdHist[i-1],0.0,0.0);
   if(crossUp && MovingMomentumArmed(i,1))
      return TrendSignal(sig,28,1,g_bars,g_study,i,false,"Oversold setup armed and MACD histogram crossed up");
   if(crossDown && MovingMomentumArmed(i,-1))
      return TrendSignal(sig,28,-1,g_bars,g_study,i,false,"Overbought setup armed and MACD histogram crossed down");
   return false;
}

bool Eval29(const int i, Signal &sig)
{
   if(ArraySize(g_h1Bars) < 21)
      return false;
   for(int j=IntMax(1,i-12); j<=i; j++)
      if(FindCompletedHigherBar(g_bars,j,PERIOD_M5,g_h1Bars,PERIOD_H1) < 0)
         return false;
   int direction = Rule29HigherDirection(g_bars,i,g_h1Bars,g_h1Study);
   if(direction == 0)
      return false;
   bool crossed = direction == 1 ? CrossAbove(g_study.cci20[i],g_study.cci20[i-1],0.0,0.0)
                                 : CrossBelow(g_study.cci20[i],g_study.cci20[i-1],0.0,0.0);
   if(!crossed)
      return false;
   for(int trigger=i-1; trigger>=IntMax(1,i-12); trigger--)
   {
      bool armed = direction == 1 ? g_study.cci20[trigger] < -100.0 : g_study.cci20[trigger] > 100.0;
      if(!armed || Rule29HigherDirection(g_bars,trigger,g_h1Bars,g_h1Study) != direction)
         continue;
      bool cancelled = false;
      for(int j=trigger+1; j<=i; j++)
      {
         if(Rule29HigherDirection(g_bars,j,g_h1Bars,g_h1Study) != direction)
            return false;
         bool intermediate = direction == 1 ? CrossAbove(g_study.cci20[j],g_study.cci20[j-1],0.0,0.0)
                                            : CrossBelow(g_study.cci20[j],g_study.cci20[j-1],0.0,0.0);
         if(j < i && intermediate)
         {
            cancelled = true;
            break;
         }
      }
      if(cancelled)
         return false;
      return TrendSignal(sig,29,direction,g_bars,g_study,i,true,"Completed H1 CCI direction and first M5 zero cross aligned");
   }
   return false;
}

bool Eval30(const int i, Signal &sig)
{
   if(ArraySize(g_h4Bars) < 51)
      return false;
   int touch = i-1;
   if(FindCompletedHigherBar(g_bars,touch,PERIOD_M15,g_h4Bars,PERIOD_H4) < 0 || FindCompletedHigherBar(g_bars,i,PERIOD_M15,g_h4Bars,PERIOD_H4) < 0)
      return false;
   int touchDirection = Rule30HigherDirection(g_bars,touch,g_h4Bars,g_h4Study);
   int entryDirection = Rule30HigherDirection(g_bars,i,g_h4Bars,g_h4Study);
   if(touchDirection == 0 || touchDirection != entryDirection)
      return false;
   double average = g_study.ema20[touch];
   bool touched = entryDirection == 1
      ? g_bars[touch].low <= average && g_bars[touch].close > average && g_bars[i].close > g_bars[touch].high
      : g_bars[touch].high >= average && g_bars[touch].close < average && g_bars[i].close < g_bars[touch].low;
   if(!touched)
      return false;
   return BarSignalWithOpposite(sig,30,entryDirection,g_bars,i,DefaultBarRisk(g_bars,g_study,touch,entryDirection),true,"Completed H4 EMA direction confirmed the M15 pullback");
}

bool Eval31(const int i, Signal &sig)
{
   double high = RollingHigh(g_bars,20,i-1);
   double low = RollingLow(g_bars,20,i-1);
   if(g_bars[i].close > high)
      return TrendSignal(sig,31,1,g_bars,g_study,i,false,"Price closed above the prior 20-bar Donchian high");
   if(g_bars[i].close < low)
      return TrendSignal(sig,31,-1,g_bars,g_study,i,false,"Price closed below the prior 20-bar Donchian low");
   return false;
}

bool SqueezeAt(const int index)
{
   double current = g_study.bbBandwidth[index];
   if(!Finite(current))
      return false;
   double prior[];
   ArrayResize(prior,0);
   for(int i=IntMax(0,index-120); i<index; i++)
      if(Finite(g_study.bbBandwidth[i]))
      {
         int position = ArraySize(prior);
         ArrayResize(prior,position+1);
         prior[position] = g_study.bbBandwidth[i];
      }
   if(ArraySize(prior) < 120)
      return false;
   ArraySort(prior); // MQL5 sorts the numeric array ascending; no MQL4 count/start/direction arguments.
   int thresholdIndex = (int)MathFloor((ArraySize(prior)-1)*0.1);
   return current <= prior[thresholdIndex];
}

bool Eval32(const int i, Signal &sig)
{
   for(int squeeze=i-1; squeeze>=IntMax(0,i-6); squeeze--)
   {
      if(!SqueezeAt(squeeze))
         continue;
      for(int breakout=squeeze+1; breakout<=i; breakout++)
      {
         if(g_bars[breakout].close > g_study.bbUpper[breakout])
            return breakout == i && TrendSignal(sig,32,1,g_bars,g_study,i,false,"First close above Bollinger bands followed a bottom-decile squeeze");
         if(g_bars[breakout].close < g_study.bbLower[breakout])
            return breakout == i && TrendSignal(sig,32,-1,g_bars,g_study,i,false,"First close below Bollinger bands followed a bottom-decile squeeze");
      }
      return false;
   }
   return false;
}

bool Eval33(const int i, Signal &sig)
{
   double upper = KeltnerUpper(g_study,i,2.0);
   double previousUpper = KeltnerUpper(g_study,i-1,2.0);
   double lower = KeltnerLower(g_study,i,2.0);
   double previousLower = KeltnerLower(g_study,i-1,2.0);
   if(CrossAbove(g_bars[i].close,g_bars[i-1].close,upper,previousUpper) && g_study.ema20[i] > g_study.ema20[i-1])
      return TrendSignal(sig,33,1,g_bars,g_study,i,false,"Price crossed above a rising EMA(20) Keltner channel");
   if(CrossBelow(g_bars[i].close,g_bars[i-1].close,lower,previousLower) && g_study.ema20[i] < g_study.ema20[i-1])
      return TrendSignal(sig,33,-1,g_bars,g_study,i,false,"Price crossed below a falling EMA(20) Keltner channel");
   return false;
}

bool Eval34(const int i, Signal &sig)
{
   for(int j=i-3; j<=i-1; j++)
      if(g_study.bbUpper[j] > KeltnerUpper(g_study,j,1.5) || g_study.bbLower[j] < KeltnerLower(g_study,j,1.5))
         return false;
   if(g_bars[i].close > KeltnerUpper(g_study,i,1.5) && g_study.bbUpper[i] > KeltnerUpper(g_study,i,1.5))
      return TrendSignal(sig,34,1,g_bars,g_study,i,false,"Bollinger bands released above Keltner containment");
   if(g_bars[i].close < KeltnerLower(g_study,i,1.5) && g_study.bbLower[i] < KeltnerLower(g_study,i,1.5))
      return TrendSignal(sig,34,-1,g_bars,g_study,i,false,"Bollinger bands released below Keltner containment");
   return false;
}

bool Eval35(const int i, Signal &sig)
{
   for(int narrow=i-1; narrow>=IntMax(6,i-3); narrow--)
   {
      double range = g_bars[narrow].high-g_bars[narrow].low;
      bool isNarrow = true;
      for(int j=narrow-6; j<=narrow; j++)
         if(j != narrow && range >= g_bars[j].high-g_bars[j].low)
         {
            isNarrow = false;
            break;
         }
      if(!isNarrow)
         continue;
      for(int breakout=narrow+1; breakout<=i; breakout++)
      {
         if(g_bars[breakout].close > g_bars[narrow].high)
            return breakout == i && BarSignal(sig,35,1,g_bars,i,g_bars[narrow].low,"First close above a frozen NR7 high");
         if(g_bars[breakout].close < g_bars[narrow].low)
            return breakout == i && BarSignal(sig,35,-1,g_bars,i,g_bars[narrow].high,"First close below a frozen NR7 low");
      }
      return false;
   }
   return false;
}

bool Eval36(const int i, Signal &sig)
{
   double precedingAtr = g_study.atr14[i-2];
   double range = g_bars[i-1].high-g_bars[i-1].low;
   if(range <= precedingAtr*2.0 || range <= 0.0)
      return false;
   bool bullish = g_bars[i-1].close >= g_bars[i-1].low+range*0.8;
   bool bearish = g_bars[i-1].close <= g_bars[i-1].low+range*0.2;
   if(bullish && g_bars[i].close > g_bars[i-1].high)
      return TrendSignal(sig,36,1,g_bars,g_study,i,false,"Next bar closed above a top-quintile ATR-expansion bar");
   if(bearish && g_bars[i].close < g_bars[i-1].low)
      return TrendSignal(sig,36,-1,g_bars,g_study,i,false,"Next bar closed below a bottom-quintile ATR-expansion bar");
   return false;
}

bool Eval37(const int i, Signal &sig)
{
   if(g_study.adx[i] >= 20.0)
      return false;
   if(g_bars[i-1].close < g_study.bbLower[i-1] && g_bars[i].close > g_study.bbLower[i] && g_bars[i].close < g_study.bbUpper[i])
      return MeanSignal(sig,37,1,g_bars,g_study,i,g_study.bbMiddle[i],"Price re-entered Bollinger bands from below with ADX below 20");
   if(g_bars[i-1].close > g_study.bbUpper[i-1] && g_bars[i].close < g_study.bbUpper[i] && g_bars[i].close > g_study.bbLower[i])
      return MeanSignal(sig,37,-1,g_bars,g_study,i,g_study.bbMiddle[i],"Price re-entered Bollinger bands from above with ADX below 20");
   return false;
}

bool Eval38(const int i, Signal &sig)
{
   if(g_study.adx[i] >= 20.0)
      return false;
   if(g_study.rsi14[i-1] <= 30.0 && g_study.rsi14[i] > 30.0)
      return CustomNoTargetSignal(sig,38,1,g_bars,g_study,i,"RSI(14) recovered above 30 with ADX below 20");
   if(g_study.rsi14[i-1] >= 70.0 && g_study.rsi14[i] < 70.0)
      return CustomNoTargetSignal(sig,38,-1,g_bars,g_study,i,"RSI(14) fell below 70 with ADX below 20");
   return false;
}

bool Eval39(const int i, Signal &sig)
{
   if(g_study.rsi2[i-1] >= 5.0 && g_study.rsi2[i] < 5.0 && g_bars[i].close > g_study.sma200[i])
      return CustomNoTargetSignal(sig,39,1,g_bars,g_study,i,"RSI(2) crossed below 5 above SMA(200)");
   if(g_study.rsi2[i-1] <= 95.0 && g_study.rsi2[i] > 95.0 && g_bars[i].close < g_study.sma200[i])
      return CustomNoTargetSignal(sig,39,-1,g_bars,g_study,i,"RSI(2) crossed above 95 below SMA(200)");
   return false;
}

bool Eval40(const int i, Signal &sig)
{
   if(g_study.stochK[i-1] <= g_study.stochD[i-1] && g_study.stochK[i] > g_study.stochD[i] && g_study.stochK[i-1] < 20.0 && g_study.stochD[i-1] < 20.0)
      return CustomNoTargetSignal(sig,40,1,g_bars,g_study,i,"Slow stochastic %K crossed above %D below 20");
   if(g_study.stochK[i-1] >= g_study.stochD[i-1] && g_study.stochK[i] < g_study.stochD[i] && g_study.stochK[i-1] > 80.0 && g_study.stochD[i-1] > 80.0)
      return CustomNoTargetSignal(sig,40,-1,g_bars,g_study,i,"Slow stochastic %K crossed below %D above 80");
   return false;
}

bool Eval41(const int i, Signal &sig)
{
   Swing lows[];
   LatestSwings(g_bars,i,-1,30,lows);
   int count = ArraySize(lows);
   if(count >= 2)
   {
      Swing latest = lows[count-1];
      Swing prior = lows[count-2];
      if(latest.confirmIndex == i && latest.price < prior.price && g_study.rsi14[latest.index] > g_study.rsi14[prior.index])
         return BarSignal(sig,41,1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,1),"Confirmed lower low formed with higher RSI(14)");
   }
   Swing highs[];
   LatestSwings(g_bars,i,1,30,highs);
   count = ArraySize(highs);
   if(count >= 2)
   {
      Swing latest = highs[count-1];
      Swing prior = highs[count-2];
      if(latest.confirmIndex == i && latest.price > prior.price && g_study.rsi14[latest.index] < g_study.rsi14[prior.index])
         return BarSignal(sig,41,-1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,-1),"Confirmed higher high formed with lower RSI(14)");
   }
   return false;
}

bool Eval42(const int i, Signal &sig)
{
   if(!Finite(g_study.sd50[i]) || !Finite(g_study.sd50[i-1]) || g_study.sd50[i] == 0.0 || g_study.sd50[i-1] == 0.0)
      return false;
   double z = (g_bars[i].close-g_study.sma50[i])/g_study.sd50[i];
   double previousZ = (g_bars[i-1].close-g_study.sma50[i-1])/g_study.sd50[i-1];
   if(previousZ <= -2.0 && z > -2.0)
      return MeanSignal(sig,42,1,g_bars,g_study,i,g_study.sma50[i],"Price returned above a -2 rolling z-score");
   if(previousZ >= 2.0 && z < 2.0)
      return MeanSignal(sig,42,-1,g_bars,g_study,i,g_study.sma50[i],"Price returned below a +2 rolling z-score");
   return false;
}

bool Eval43(const int i, Signal &sig)
{
   if(IsBullish(g_bars[i]) && IsBearish(g_bars[i-1]) && g_bars[i].open <= g_bars[i-1].close && g_bars[i].close >= g_bars[i-1].open && Body(g_bars[i]) > Body(g_bars[i-1]) && g_bars[i-1].close <= RollingCloseLow(g_bars,10,i-1))
      return BarSignal(sig,43,1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,1),"Larger bullish body engulfed the prior bearish body");
   if(IsBearish(g_bars[i]) && IsBullish(g_bars[i-1]) && g_bars[i].open >= g_bars[i-1].close && g_bars[i].close <= g_bars[i-1].open && Body(g_bars[i]) > Body(g_bars[i-1]) && g_bars[i-1].close >= RollingCloseHigh(g_bars,10,i-1))
      return BarSignal(sig,43,-1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,-1),"Larger bearish body engulfed the prior bullish body");
   return false;
}

bool Eval44(const int i, Signal &sig)
{
   double range = g_bars[i].high-g_bars[i].low;
   double body = Body(g_bars[i]);
   if(range <= 0.0 || body <= 0.0)
      return false;
   double lowerWick = MathMin(g_bars[i].open,g_bars[i].close)-g_bars[i].low;
   double upperWick = g_bars[i].high-MathMax(g_bars[i].open,g_bars[i].close);
   if(g_bars[i].low < RollingLow(g_bars,10,i-1) && lowerWick >= body*2.0 && g_bars[i].close >= g_bars[i].low+range*0.75)
      return BarSignal(sig,44,1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,1),"Long lower wick formed at a new 10-bar low");
   if(g_bars[i].high > RollingHigh(g_bars,10,i-1) && upperWick >= body*2.0 && g_bars[i].close <= g_bars[i].low+range*0.25)
      return BarSignal(sig,44,-1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,-1),"Long upper wick formed at a new 10-bar high");
   return false;
}

bool Eval45(const int i, Signal &sig)
{
   for(int inside=i-1; inside>=IntMax(1,i-3); inside--)
   {
      int mother = inside-1;
      if(g_bars[inside].high == g_bars[inside].low || !(g_bars[inside].high < g_bars[mother].high && g_bars[inside].low > g_bars[mother].low))
         continue;
      for(int breakout=inside+1; breakout<=i; breakout++)
      {
         if(g_bars[breakout].high == g_bars[breakout].low)
            continue;
         if(g_study.ema20[breakout] > g_study.ema50[breakout] && g_bars[breakout].close > g_bars[mother].high)
            return breakout == i && BarSignal(sig,45,1,g_bars,i,g_bars[mother].low-g_study.atr14[breakout]*0.1,"First close above the mother high in an EMA uptrend");
         if(g_study.ema20[breakout] < g_study.ema50[breakout] && g_bars[breakout].close < g_bars[mother].low)
            return breakout == i && BarSignal(sig,45,-1,g_bars,i,g_bars[mother].high+g_study.atr14[breakout]*0.1,"First close below the mother low in an EMA downtrend");
      }
      return false;
   }
   return false;
}

bool Eval46(const int i, Signal &sig)
{
   if(!(g_bars[i].high > g_bars[i-1].high && g_bars[i].low < g_bars[i-1].low))
      return false;
   if(g_bars[i].low < RollingLow(g_bars,20,i-1) && g_bars[i].close > g_bars[i-1].high)
      return BarSignal(sig,46,1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,1),"Outside bar made a new 20-bar low and closed above the prior high");
   if(g_bars[i].high > RollingHigh(g_bars,20,i-1) && g_bars[i].close < g_bars[i-1].low)
      return BarSignal(sig,46,-1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,-1),"Outside bar made a new 20-bar high and closed below the prior low");
   return false;
}

bool Eval47(const int i, Signal &sig)
{
   if(g_bars[i-2].high <= g_bars[i-2].low || g_bars[i-1].high <= g_bars[i-1].low || g_bars[i].high <= g_bars[i].low)
      return false;
   double priorAtr = g_study.atr14[i-3];
   double midpoint = (g_bars[i-2].open+g_bars[i-2].close)/2.0;
   if(IsBearish(g_bars[i-2]) && Body(g_bars[i-2]) >= priorAtr && Body(g_bars[i-1]) < Body(g_bars[i-2])/3.0 && IsBullish(g_bars[i]) && g_bars[i].close > midpoint)
      return BarSignal(sig,47,1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,1),"Bearish impulse, small pause and bullish midpoint reclaim");
   if(IsBullish(g_bars[i-2]) && Body(g_bars[i-2]) >= priorAtr && Body(g_bars[i-1]) < Body(g_bars[i-2])/3.0 && IsBearish(g_bars[i]) && g_bars[i].close < midpoint)
      return BarSignal(sig,47,-1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,-1),"Bullish impulse, small pause and bearish midpoint rejection");
   return false;
}

bool Eval48(const int i, Signal &sig)
{
   double range = g_bars[i-1].high-g_bars[i-1].low;
   if(range <= 0.0 || g_bars[i].high <= g_bars[i].low || Body(g_bars[i-1]) > range*0.1)
      return false;
   double atr = g_study.atr14[i-1];
   if(g_bars[i-1].low < RollingLow(g_bars,20,i-2) && g_bars[i].close > g_bars[i-1].high)
      return BarSignal(sig,48,1,g_bars,i,g_bars[i-1].low-atr*0.1,"Price closed above a doji at a new 20-bar low");
   if(g_bars[i-1].high > RollingHigh(g_bars,20,i-2) && g_bars[i].close < g_bars[i-1].low)
      return BarSignal(sig,48,-1,g_bars,i,g_bars[i-1].high+atr*0.1,"Price closed below a doji at a new 20-bar high");
   return false;
}

bool Eval49(const int i, Signal &sig)
{
   double level;
   int confirmedAt;
   if(DoublePattern(g_bars,g_study,i,-1,level,confirmedAt))
      for(int breakout=confirmedAt+1; breakout<=i; breakout++)
         if(g_bars[breakout].close > level)
            return breakout == i && TrendSignal(sig,49,1,g_bars,g_study,i,false,"First close above the high separating two similar lows");
   if(DoublePattern(g_bars,g_study,i,1,level,confirmedAt))
      for(int breakout=confirmedAt+1; breakout<=i; breakout++)
         if(g_bars[breakout].close < level)
            return breakout == i && TrendSignal(sig,49,-1,g_bars,g_study,i,false,"First close below the low separating two similar highs");
   return false;
}

bool Eval50(const int i, Signal &sig)
{
   Swing firstNeck;
   Swing secondNeck;
   int confirmedAt;
   if(HeadAndShoulders(g_bars,g_study,i,1,firstNeck,secondNeck,confirmedAt))
      for(int breakout=confirmedAt+1; breakout<=i; breakout++)
      {
         double neckline = LineValue(firstNeck.index,firstNeck.price,secondNeck.index,secondNeck.price,breakout);
         if(g_bars[breakout].close < neckline)
            return breakout == i && TrendSignal(sig,50,-1,g_bars,g_study,i,false,"First close below the extended head-and-shoulders neckline");
      }
   if(HeadAndShoulders(g_bars,g_study,i,-1,firstNeck,secondNeck,confirmedAt))
      for(int breakout=confirmedAt+1; breakout<=i; breakout++)
      {
         double neckline = LineValue(firstNeck.index,firstNeck.price,secondNeck.index,secondNeck.price,breakout);
         if(g_bars[breakout].close > neckline)
            return breakout == i && TrendSignal(sig,50,1,g_bars,g_study,i,false,"First close above the inverse head-and-shoulders neckline");
      }
   return false;
}

int TrianglePivots(const int i, Swing &high0, Swing &high1, Swing &low0, Swing &low1, int &confirmedAt)
{
   Swing pivots[];
   if(LastFourAlternating(g_bars,i,false,pivots) != 4)
      return 0;
   int highCount = 0;
   int lowCount = 0;
   confirmedAt = 0;
   for(int j=0; j<4; j++)
   {
      if(pivots[j].kind == 1)
      {
         if(highCount == 0) high0 = pivots[j]; else high1 = pivots[j];
         highCount++;
      }
      else
      {
         if(lowCount == 0) low0 = pivots[j]; else low1 = pivots[j];
         lowCount++;
      }
      confirmedAt = IntMax(confirmedAt,pivots[j].confirmIndex);
   }
   return highCount == 2 && lowCount == 2 ? 4 : 0;
}

bool Eval51(const int i, Signal &sig)
{
   Swing high0, high1, low0, low1;
   int confirmedAt;
   if(TrianglePivots(i,high0,high1,low0,low1,confirmedAt) != 4 || i-confirmedAt > 6)
      return false;
   double formationAtr = g_study.atr14[confirmedAt];
   if(MathAbs(high0.price-high1.price) <= formationAtr*0.25 && low1.price-low0.price >= formationAtr*0.5)
   {
      double level = MathMax(high0.price,high1.price);
      for(int breakout=confirmedAt+1; breakout<=i; breakout++)
         if(g_bars[breakout].close > level)
            return breakout == i && TrendSignal(sig,51,1,g_bars,g_study,i,false,"First close above both flat highs confirmed an ascending triangle");
   }
   if(MathAbs(low0.price-low1.price) <= formationAtr*0.25 && high0.price-high1.price >= formationAtr*0.5)
      for(int breakout=confirmedAt+1; breakout<=i; breakout++)
      {
         double level = MathMin(low0.price,low1.price);
         if(g_bars[breakout].close < level)
            return breakout == i && TrendSignal(sig,51,-1,g_bars,g_study,i,false,"First close below both flat lows confirmed a descending triangle");
      }
   return false;
}

bool Eval52(const int i, Signal &sig)
{
   Swing high0, high1, low0, low1;
   int confirmedAt;
   if(TrianglePivots(i,high0,high1,low0,low1,confirmedAt) != 4 || i-confirmedAt > 6)
      return false;
   if(!(high1.price < high0.price && low1.price > low0.price))
      return false;
   for(int breakout=confirmedAt+1; breakout<=i; breakout++)
   {
      double upper = LineValue(high0.index,high0.price,high1.index,high1.price,breakout);
      double lower = LineValue(low0.index,low0.price,low1.index,low1.price,breakout);
      if(upper <= lower)
         return false;
      if(g_bars[breakout].close > upper)
         return breakout == i && TrendSignal(sig,52,1,g_bars,g_study,i,false,"First close above the descending upper triangle line");
      if(g_bars[breakout].close < lower)
         return breakout == i && TrendSignal(sig,52,-1,g_bars,g_study,i,false,"First close below the rising lower triangle line");
   }
   return false;
}

bool Eval53(const int i, Signal &sig)
{
   double atr = g_study.atr14[i-8];
   double gain = g_bars[i-4].close-g_bars[i-8].close;
   double highestPullback = g_bars[i-3].high;
   double lowestPullback = g_bars[i-3].low;
   for(int j=i-2; j<=i-1; j++)
   {
      highestPullback = MathMax(highestPullback,g_bars[j].high);
      lowestPullback = MathMin(lowestPullback,g_bars[j].low);
   }
   if(gain > atr*2.0)
   {
      double drift = g_bars[i-4].close-g_bars[i-1].close;
      if(drift >= 0.0 && drift < gain*0.5 && lowestPullback >= g_bars[i-8].close+gain*0.5 && g_bars[i].close > highestPullback)
         return BarSignal(sig,53,1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,1),"Price broke above a shallow three-bar pullback");
   }
   if(gain < -atr*2.0)
   {
      double drift = g_bars[i-1].close-g_bars[i-4].close;
      double magnitude = MathAbs(gain);
      if(drift >= 0.0 && drift < magnitude*0.5 && highestPullback <= g_bars[i-8].close-magnitude*0.5 && g_bars[i].close < lowestPullback)
         return BarSignal(sig,53,-1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,-1),"Price broke below a shallow three-bar bounce");
   }
   return false;
}

bool ABCDDirection(const int i, Signal &sig, const int direction)
{
   Swing pivots[];
   if(LastFourAlternating(g_bars,i,true,pivots) != 4)
      return false;
   for(int j=0; j<4; j++)
   {
      int expected = direction == 1 ? (j % 2 == 0 ? 1 : -1) : (j % 2 == 0 ? -1 : 1);
      if(pivots[j].kind != expected)
         return false;
   }
   Swing d = pivots[3];
   if(d.confirmIndex != i)
      return false;
   double ab = MathAbs(pivots[1].price-pivots[0].price);
   double bc = MathAbs(pivots[2].price-pivots[1].price);
   double cd = MathAbs(pivots[3].price-pivots[2].price);
   if(ab <= 0.0 || bc/ab < 0.5 || bc/ab > 0.786 || cd/ab < 0.9 || cd/ab > 1.1)
      return false;
   double riskReference = direction == 1 ? d.price-g_study.atr14[i]*0.1 : d.price+g_study.atr14[i]*0.1;
   return BarSignal(sig,54,direction,g_bars,i,riskReference,"Confirmed ABCD retracement and extension ratios");
}

bool Eval54(const int i, Signal &sig)
{
   if(ABCDDirection(i,sig,1))
      return true;
   return ABCDDirection(i,sig,-1);
}

bool Eval55(const int i, Signal &sig)
{
   int direction = BreakOfStructureDirection(g_bars,g_study,i);
   return direction != 0 && TrendSignal(sig,55,direction,g_bars,g_study,i,false,"Rising/falling confirmed structure preceded the first level break");
}

bool Eval56(const int i, Signal &sig)
{
   Swing highs[];
   Swing lows[];
   LatestSwings(g_bars,i-1,1,60,highs);
   LatestSwings(g_bars,i-1,-1,60,lows);
   if(ArraySize(highs) < 2 || ArraySize(lows) < 2)
      return false;
   int hc = ArraySize(highs);
   int lc = ArraySize(lows);
   Swing latestHigh = highs[hc-1];
   Swing priorHigh = highs[hc-2];
   Swing latestLow = lows[lc-1];
   Swing priorLow = lows[lc-2];
   int confirmedAt = IntMax3(latestHigh.confirmIndex,priorHigh.confirmIndex,latestLow.confirmIndex);
   confirmedAt = IntMax(confirmedAt,priorLow.confirmIndex);
   for(int breakout=confirmedAt+1; breakout<=i; breakout++)
   {
      if(latestHigh.price < priorHigh.price && latestLow.price < priorLow.price && CrossAbove(g_bars[breakout].close,g_bars[breakout-1].close,latestHigh.price,latestHigh.price))
         return breakout == i && BarSignal(sig,56,1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,1),"Close crossing above the last high after falling structure");
      if(latestHigh.price > priorHigh.price && latestLow.price > priorLow.price && CrossBelow(g_bars[breakout].close,g_bars[breakout-1].close,latestLow.price,latestLow.price))
         return breakout == i && BarSignal(sig,56,-1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,-1),"Close crossing below the last low after rising structure");
   }
   return false;
}

bool Eval57(const int i, Signal &sig)
{
   double high = RollingHigh(g_bars,20,i-1);
   double low = RollingLow(g_bars,20,i-1);
   double atr = g_study.atr14[i];
   if(g_bars[i].low < low && g_bars[i].high > high)
      return false;
   if(g_bars[i].low <= low-atr*0.1 && g_bars[i].close > low && g_bars[i].close < high)
      return BarSignal(sig,57,1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,1),"Price swept below the prior 20-bar low and closed inside");
   if(g_bars[i].high >= high+atr*0.1 && g_bars[i].close < high && g_bars[i].close > low)
      return BarSignal(sig,57,-1,g_bars,i,DefaultBarRisk(g_bars,g_study,i,-1),"Price swept above the prior 20-bar high and closed inside");
   return false;
}

bool Eval58(const int i, Signal &sig)
{
   for(int cIndex=i-1; cIndex>=IntMax(2,i-10); cIndex--)
   {
      bool formationFound = false;
      double atr = g_study.atr14[cIndex];
      if(g_bars[cIndex].low > g_bars[cIndex-2].high && IsBullish(g_bars[cIndex-1]))
      {
         formationFound = true;
         for(int retest=cIndex+1; retest<=i; retest++)
         {
            if(g_bars[retest].low > g_bars[cIndex].low)
               continue;
            if(g_bars[retest].close > g_bars[cIndex].low)
               return retest == i && BarSignal(sig,58,1,g_bars,i,g_bars[cIndex-2].high-atr*0.1,"Bullish fair value gap retest closed back above the gap");
            return false;
         }
      }
      if(g_bars[cIndex].high < g_bars[cIndex-2].low && IsBearish(g_bars[cIndex-1]))
      {
         formationFound = true;
         for(int retest=cIndex+1; retest<=i; retest++)
         {
            if(g_bars[retest].high < g_bars[cIndex].high)
               continue;
            if(g_bars[retest].close < g_bars[cIndex].high)
               return retest == i && BarSignal(sig,58,-1,g_bars,i,g_bars[cIndex-2].low+atr*0.1,"Bearish fair value gap retest closed back below the gap");
            return false;
         }
      }
      if(formationFound)
         return false;
   }
   return false;
}

bool Eval59(const int i, Signal &sig)
{
   for(int breakIndex=i-1; breakIndex>=IntMax(6,i-10); breakIndex--)
   {
      int direction = BreakOfStructureDirection(g_bars,g_study,breakIndex);
      if(direction == 0)
         continue;
      int zoneIndex = -1;
      for(int j=breakIndex-1; j>=IntMax(0,breakIndex-5); j--)
         if(direction == 1 ? IsBearish(g_bars[j]) : IsBullish(g_bars[j]))
         {
            zoneIndex = j;
            break;
         }
      if(zoneIndex < 0)
         continue;
      double atr = g_study.atr14[zoneIndex];
      for(int retest=breakIndex+1; retest<=i; retest++)
      {
         bool touches = g_bars[retest].low <= g_bars[zoneIndex].high && g_bars[retest].high >= g_bars[zoneIndex].low;
         if(!touches)
            continue;
         if(direction == 1 && g_bars[retest].close > g_bars[zoneIndex].high)
            return retest == i && BarSignal(sig,59,1,g_bars,i,g_bars[zoneIndex].low-atr*0.1,"Bearish order-block zone retested after a bullish structure break");
         if(direction == -1 && g_bars[retest].close < g_bars[zoneIndex].low)
            return retest == i && BarSignal(sig,59,-1,g_bars,i,g_bars[zoneIndex].high+atr*0.1,"Bullish order-block zone retested after a bearish structure break");
         return false;
      }
      return false;
   }
   return false;
}

bool Eval60(const int i, Signal &sig)
{
   Swing pivots[];
   AlternatingSwings(g_bars,i-1,60,pivots);
   for(int pair=ArraySize(pivots)-2; pair>=0; pair--)
   {
      Swing start = pivots[pair];
      Swing end = pivots[pair+1];
      double formationAtr = g_study.atr14[end.confirmIndex];
      bool bullish = start.kind == -1 && end.kind == 1;
      bool bearish = start.kind == 1 && end.kind == -1;
      if(!bullish && !bearish)
         continue;
      double swingSize = bullish ? end.price-start.price : start.price-end.price;
      if(!Finite(formationAtr) || swingSize < formationAtr*2.0 || i-end.confirmIndex > 6)
         continue;
      double midpoint = (start.price+end.price)/2.0;
      for(int test=end.confirmIndex+1; test<=i; test++)
      {
         if(bullish)
         {
            if(g_bars[test].low <= start.price)
               return false;
            if(g_bars[test].low <= midpoint)
            {
               if(g_bars[test].close > midpoint && test == i)
                  return MakeSignal(sig,60,1,g_bars[i].time,g_bars[i].close,start.price-formationAtr*0.1,end.price,true,NA,false,false,"First midpoint test closed back above the swing midpoint");
               return false;
            }
         }
         else
         {
            if(g_bars[test].high >= start.price)
               return false;
            if(g_bars[test].high >= midpoint)
            {
               if(g_bars[test].close < midpoint && test == i)
                  return MakeSignal(sig,60,-1,g_bars[i].time,g_bars[i].close,start.price+formationAtr*0.1,end.price,true,NA,false,false,"First midpoint test closed back below the swing midpoint");
               return false;
            }
         }
      }
      return false;
   }
   return false;
}

bool EvaluateRule(const int ruleId, const int index, Signal &sig)
{
   ResetSignal(sig);
   if(index <= 0 || index >= g_barCount || index+1 < g_minimumBars[ruleId])
      return false;
   switch(ruleId)
   {
      case 13: return Eval13(index,sig);
      case 14: return Eval14(index,sig);
      case 15: return Eval15(index,sig);
      case 19: return Eval19(index,sig);
      case 20: return Eval20(index,sig);
      case 21: return Eval21(index,sig);
      case 22: return Eval22(index,sig);
      case 23: return Eval23(index,sig);
      case 24: return Eval24(index,sig);
      case 26: return Eval26(index,sig);
      case 27: return Eval27(index,sig);
      case 28: return Eval28(index,sig);
      case 29: return Eval29(index,sig);
      case 30: return Eval30(index,sig);
      case 31: return Eval31(index,sig);
      case 32: return Eval32(index,sig);
      case 33: return Eval33(index,sig);
      case 34: return Eval34(index,sig);
      case 35: return Eval35(index,sig);
      case 36: return Eval36(index,sig);
      case 37: return Eval37(index,sig);
      case 38: return Eval38(index,sig);
      case 39: return Eval39(index,sig);
      case 40: return Eval40(index,sig);
      case 41: return Eval41(index,sig);
      case 42: return Eval42(index,sig);
      case 43: return Eval43(index,sig);
      case 44: return Eval44(index,sig);
      case 45: return Eval45(index,sig);
      case 46: return Eval46(index,sig);
      case 47: return Eval47(index,sig);
      case 48: return Eval48(index,sig);
      case 49: return Eval49(index,sig);
      case 50: return Eval50(index,sig);
      case 51: return Eval51(index,sig);
      case 52: return Eval52(index,sig);
      case 53: return Eval53(index,sig);
      case 54: return Eval54(index,sig);
      case 55: return Eval55(index,sig);
      case 56: return Eval56(index,sig);
      case 57: return Eval57(index,sig);
      case 58: return Eval58(index,sig);
      case 59: return Eval59(index,sig);
      case 60: return Eval60(index,sig);
      default: return false;
   }
}

// Dispatcher complete: only the 44 implemented catalogue evaluators are reachable.


// -----------------------------------------------------------------------------
// Indicator series. NA marks an unwarmed value; no future bars are read.
// -----------------------------------------------------------------------------
void ResizeNA(double &out[], const int count)
{
   ArrayResize(out,count);
   ArrayInitialize(out,NA);
}

void FillEMAFromArray(const double &source[], const int period, double &out[])
{
   int count = ArraySize(source);
   ResizeNA(out,count);
   if(period <= 0 || count < period)
      return;
   double alpha = 2.0/(period+1.0);
   double sum = 0.0;
   double previous = 0.0;
   int validCount = 0;
   bool seeded = false;
   for(int i=0; i<count; i++)
   {
      double value = source[i];
      if(!Finite(value))
         continue;
      if(!seeded)
      {
         sum += value;
         validCount++;
         if(validCount == period)
         {
            previous = sum/period;
            out[i] = previous;
            seeded = true;
         }
      }
      else
      {
         previous = value*alpha + previous*(1.0-alpha);
         out[i] = previous;
      }
   }
}

void FillEMA(const Bar &bars[], const int period, double &out[])
{
   int count = ArraySize(bars);
   double closes[];
   ResizeNA(closes,count);
   for(int i=0; i<count; i++)
      closes[i] = bars[i].close;
   FillEMAFromArray(closes,period,out);
}

void FillSMAFromArray(const double &source[], const int period, double &out[])
{
   int count = ArraySize(source);
   ResizeNA(out,count);
   if(period <= 0)
      return;
   for(int i=period-1; i<count; i++)
   {
      double sum = 0.0;
      bool valid = true;
      for(int j=i-period+1; j<=i; j++)
      {
         if(!Finite(source[j]))
         {
            valid = false;
            break;
         }
         sum += source[j];
      }
      if(valid)
         out[i] = sum/period;
   }
}

void FillSMA(const Bar &bars[], const int period, double &out[])
{
   int count = ArraySize(bars);
   double closes[];
   ResizeNA(closes,count);
   for(int i=0; i<count; i++)
      closes[i] = bars[i].close;
   FillSMAFromArray(closes,period,out);
}

double TrueRange(const Bar &bars[], const int index)
{
   if(index <= 0)
      return bars[index].high-bars[index].low;
   double previousClose = bars[index-1].close;
   return MathMax(bars[index].high-bars[index].low,
          MathMax(MathAbs(bars[index].high-previousClose),MathAbs(bars[index].low-previousClose)));
}

void FillATR(const Bar &bars[], const int period, double &out[])
{
   int count = ArraySize(bars);
   ResizeNA(out,count);
   if(period <= 0 || count <= period)
      return;
   double average = 0.0;
   for(int i=1; i<=period; i++)
      average += TrueRange(bars,i);
   average /= period;
   out[period] = average;
   for(int i=period+1; i<count; i++)
   {
      average = (average*(period-1)+TrueRange(bars,i))/period;
      out[i] = average;
   }
}

void FillRSI(const Bar &bars[], const int period, double &out[])
{
   int count = ArraySize(bars);
   ResizeNA(out,count);
   if(period <= 0 || count <= period)
      return;
   double gains = 0.0;
   double losses = 0.0;
   for(int i=1; i<=period; i++)
   {
      double change = bars[i].close-bars[i-1].close;
      gains += MathMax(change,0.0);
      losses += MathMax(-change,0.0);
   }
   double averageGain = gains/period;
   double averageLoss = losses/period;
   out[period] = averageLoss == 0.0 ? 100.0 : 100.0-100.0/(1.0+averageGain/averageLoss);
   for(int i=period+1; i<count; i++)
   {
      double change = bars[i].close-bars[i-1].close;
      averageGain = (averageGain*(period-1)+MathMax(change,0.0))/period;
      averageLoss = (averageLoss*(period-1)+MathMax(-change,0.0))/period;
      out[i] = averageLoss == 0.0 ? 100.0 : 100.0-100.0/(1.0+averageGain/averageLoss);
   }
}

void FillMACD(const Bar &bars[], double &lineOut[], double &signalOut[], double &histOut[])
{
   int count = ArraySize(bars);
   double fast[];
   double slow[];
   double line[];
   FillEMA(bars,12,fast);
   FillEMA(bars,26,slow);
   ResizeNA(line,count);
   for(int i=0; i<count; i++)
      if(Finite(fast[i]) && Finite(slow[i]))
         line[i] = fast[i]-slow[i];
   FillEMAFromArray(line,9,signalOut);
   ArrayCopy(lineOut,line);
   ResizeNA(histOut,count);
   for(int i=0; i<count; i++)
      if(Finite(line[i]) && Finite(signalOut[i]))
         histOut[i] = line[i]-signalOut[i];
}

void FillBollinger(const Bar &bars[], double &middleOut[], double &upperOut[], double &lowerOut[], double &bandwidthOut[])
{
   int count = ArraySize(bars);
   FillSMA(bars,20,middleOut);
   ResizeNA(upperOut,count);
   ResizeNA(lowerOut,count);
   ResizeNA(bandwidthOut,count);
   for(int i=19; i<count; i++)
   {
      if(!Finite(middleOut[i]))
         continue;
      double variance = 0.0;
      for(int j=i-19; j<=i; j++)
      {
         double difference = bars[j].close-middleOut[i];
         variance += difference*difference;
      }
      double deviation = MathSqrt(variance/20.0);
      upperOut[i] = middleOut[i]+2.0*deviation;
      lowerOut[i] = middleOut[i]-2.0*deviation;
      bandwidthOut[i] = middleOut[i] == 0.0 ? NA : (upperOut[i]-lowerOut[i])/middleOut[i];
   }
}

void FillStochastic(const Bar &bars[], double &kOut[], double &dOut[])
{
   int count = ArraySize(bars);
   double raw[];
   ResizeNA(raw,count);
   for(int i=0; i<count; i++)
   {
      double high = RollingHigh(bars,14,i);
      double low = RollingLow(bars,14,i);
      if(Finite(high) && Finite(low) && high != low)
         raw[i] = (bars[i].close-low)/(high-low)*100.0;
   }
   FillSMAFromArray(raw,3,kOut);
   FillSMAFromArray(kOut,3,dOut);
}

void FillCCI(const Bar &bars[], const int period, double &out[])
{
   int count = ArraySize(bars);
   double typical[];
   double average[];
   ResizeNA(typical,count);
   for(int i=0; i<count; i++)
      typical[i] = (bars[i].high+bars[i].low+bars[i].close)/3.0;
   FillSMAFromArray(typical,period,average);
   ResizeNA(out,count);
   for(int i=period-1; i<count; i++)
   {
      if(!Finite(average[i]))
         continue;
      double deviation = 0.0;
      for(int j=i-period+1; j<=i; j++)
         deviation += MathAbs(typical[j]-average[i]);
      deviation /= period;
      out[i] = deviation == 0.0 ? 0.0 : (typical[i]-average[i])/(0.015*deviation);
   }
}

void FillADX(const Bar &bars[], const int period, double &plusOut[], double &minusOut[], double &adxOut[])
{
   int count = ArraySize(bars);
   ResizeNA(plusOut,count);
   ResizeNA(minusOut,count);
   ResizeNA(adxOut,count);
   if(count <= period*2)
      return;
   double dx[];
   ResizeNA(dx,count);
   double smoothedTR = 0.0;
   double smoothedPlus = 0.0;
   double smoothedMinus = 0.0;
   double previousAdx = NA;
   for(int i=1; i<count; i++)
   {
      double tr = TrueRange(bars,i);
      double upMove = bars[i].high-bars[i-1].high;
      double downMove = bars[i-1].low-bars[i].low;
      double plusDM = upMove > downMove && upMove > 0.0 ? upMove : 0.0;
      double minusDM = downMove > upMove && downMove > 0.0 ? downMove : 0.0;
      if(i <= period)
      {
         smoothedTR += tr;
         smoothedPlus += plusDM;
         smoothedMinus += minusDM;
      }
      else
      {
         smoothedTR = smoothedTR-smoothedTR/period+tr;
         smoothedPlus = smoothedPlus-smoothedPlus/period+plusDM;
         smoothedMinus = smoothedMinus-smoothedMinus/period+minusDM;
      }
      if(i < period || smoothedTR == 0.0)
         continue;
      double plus = 100.0*smoothedPlus/smoothedTR;
      double minus = 100.0*smoothedMinus/smoothedTR;
      double denominator = plus+minus;
      dx[i] = denominator == 0.0 ? 0.0 : 100.0*MathAbs(plus-minus)/denominator;
      plusOut[i] = plus;
      minusOut[i] = minus;
      if(i == period*2-1)
      {
         double initial = 0.0;
         bool valid = true;
         for(int j=period; j<period*2; j++)
         {
            if(!Finite(dx[j]))
            {
               valid = false;
               break;
            }
            initial += dx[j];
         }
         if(valid)
            previousAdx = initial/period;
      }
      else if(i >= period*2 && Finite(previousAdx))
         previousAdx = (previousAdx*(period-1)+dx[i])/period;
      adxOut[i] = previousAdx;
   }
}

void FillSupertrend(const Bar &bars[], double &upperOut[], double &lowerOut[], int &directionOut[])
{
   int count = ArraySize(bars);
   double average[];
   FillATR(bars,10,average);
   ResizeNA(upperOut,count);
   ResizeNA(lowerOut,count);
   ArrayResize(directionOut,count);
   ArrayInitialize(directionOut,1);
   double previousUpper = NA;
   double previousLower = NA;
   int previousDirection = 1;
   for(int i=0; i<count; i++)
   {
      if(!Finite(average[i]))
      {
         directionOut[i] = previousDirection;
         continue;
      }
      double midpoint = (bars[i].high+bars[i].low)/2.0;
      double basicUpper = midpoint+3.0*average[i];
      double basicLower = midpoint-3.0*average[i];
      double upper = basicUpper;
      double lower = basicLower;
      if(i > 0 && Finite(previousUpper) && basicUpper >= previousUpper && bars[i-1].close <= previousUpper)
         upper = previousUpper;
      if(i > 0 && Finite(previousLower) && basicLower <= previousLower && bars[i-1].close >= previousLower)
         lower = previousLower;
      int direction;
      if(i == 0 || !Finite(previousUpper) || !Finite(previousLower))
         direction = bars[i].close >= midpoint ? 1 : -1;
      else if(previousDirection == 1)
         direction = bars[i].close < lower ? -1 : 1;
      else
         direction = bars[i].close > upper ? 1 : -1;
      upperOut[i] = upper;
      lowerOut[i] = lower;
      directionOut[i] = direction;
      previousUpper = upper;
      previousLower = lower;
      previousDirection = direction;
   }
}

void FillParabolicSAR(const Bar &bars[], double &sarOut[], int &directionOut[])
{
   int count = ArraySize(bars);
   ResizeNA(sarOut,count);
   ArrayResize(directionOut,count);
   ArrayInitialize(directionOut,0);
   if(count == 0)
      return;
   int direction = count > 1 && bars[1].close < bars[0].close ? -1 : 1;
   double sar = direction == 1 ? bars[0].low : bars[0].high;
   double extreme = direction == 1 ? bars[0].high : bars[0].low;
   double acceleration = 0.02;
   sarOut[0] = sar;
   directionOut[0] = direction;
   for(int i=1; i<count; i++)
   {
      sar = sar+acceleration*(extreme-sar);
      if(direction == 1)
      {
         double priorLow = i > 1 ? MathMin(bars[i-1].low,bars[i-2].low) : bars[i-1].low;
         sar = MathMin(sar,priorLow);
         if(bars[i].low < sar)
         {
            direction = -1;
            sar = extreme;
            extreme = bars[i].low;
            acceleration = 0.02;
         }
         else if(bars[i].high > extreme)
         {
            extreme = bars[i].high;
            acceleration = MathMin(0.2,acceleration+0.02);
         }
      }
      else
      {
         double priorHigh = i > 1 ? MathMax(bars[i-1].high,bars[i-2].high) : bars[i-1].high;
         sar = MathMax(sar,priorHigh);
         if(bars[i].high > sar)
         {
            direction = 1;
            sar = extreme;
            extreme = bars[i].high;
            acceleration = 0.02;
         }
         else if(bars[i].low < extreme)
         {
            extreme = bars[i].low;
            acceleration = MathMin(0.2,acceleration+0.02);
         }
      }
      sarOut[i] = sar;
      directionOut[i] = direction;
   }
}

void FillIchimoku(const Bar &bars[], double &conversionOut[], double &baseOut[], double &upperOut[], double &lowerOut[])
{
   int count = ArraySize(bars);
   ResizeNA(conversionOut,count);
   ResizeNA(baseOut,count);
   ResizeNA(upperOut,count);
   ResizeNA(lowerOut,count);
   for(int i=0; i<count; i++)
   {
      double high9 = RollingHigh(bars,9,i);
      double low9 = RollingLow(bars,9,i);
      double high26 = RollingHigh(bars,26,i);
      double low26 = RollingLow(bars,26,i);
      double high52 = RollingHigh(bars,52,i);
      double low52 = RollingLow(bars,52,i);
      if(!Finite(high9) || !Finite(low9) || !Finite(high26) || !Finite(low26) || !Finite(high52) || !Finite(low52))
         continue;
      conversionOut[i] = (high9+low9)/2.0;
      baseOut[i] = (high26+low26)/2.0;
      double spanA = (conversionOut[i]+baseOut[i])/2.0;
      double spanB = (high52+low52)/2.0;
      upperOut[i] = MathMax(spanA,spanB);
      lowerOut[i] = MathMin(spanA,spanB);
   }
}

void FillROC(const Bar &bars[], double &out[])
{
   int count = ArraySize(bars);
   ResizeNA(out,count);
   for(int i=20; i<count; i++)
      if(bars[i-20].close != 0.0)
         out[i] = 100.0*bars[i].close/bars[i-20].close-100.0;
}

void FillStandardDeviation(const Bar &bars[], const int period, double &averageOut[], double &out[])
{
   int count = ArraySize(bars);
   FillSMA(bars,period,averageOut);
   ResizeNA(out,count);
   for(int i=period-1; i<count; i++)
   {
      if(!Finite(averageOut[i]))
         continue;
      double variance = 0.0;
      for(int j=i-period+1; j<=i; j++)
      {
         double difference = bars[j].close-averageOut[i];
         variance += difference*difference;
      }
      out[i] = MathSqrt(variance/period);
   }
}

void BuildStudy(const Bar &bars[], Study &study)
{
   FillEMA(bars,20,study.ema20);
   FillEMA(bars,50,study.ema50);
   FillSMA(bars,5,study.sma5);
   FillSMA(bars,20,study.sma20);
   FillSMA(bars,50,study.sma50);
   FillSMA(bars,150,study.sma150);
   FillSMA(bars,200,study.sma200);
   FillATR(bars,14,study.atr14);
   FillATR(bars,20,study.atr20);
   FillRSI(bars,14,study.rsi14);
   FillRSI(bars,2,study.rsi2);
   FillMACD(bars,study.macdLine,study.macdSignal,study.macdHist);
   FillBollinger(bars,study.bbMiddle,study.bbUpper,study.bbLower,study.bbBandwidth);
   FillStochastic(bars,study.stochK,study.stochD);
   FillCCI(bars,20,study.cci20);
   FillADX(bars,14,study.plusDI,study.minusDI,study.adx);
   FillSupertrend(bars,study.superUpper,study.superLower,study.superDirection);
   FillParabolicSAR(bars,study.sar,study.sarDirection);
   FillIchimoku(bars,study.ichConversion,study.ichBase,study.cloudUpper,study.cloudLower);
   FillROC(bars,study.roc20);
   FillStandardDeviation(bars,50,study.sma50,study.sd50);
}

// Indicator construction and evaluator definitions are complete.

// -----------------------------------------------------------------------------
// Runtime state, session clock and position recovery
// -----------------------------------------------------------------------------
bool g_ruleReady[73];
datetime g_lastSessionWarning = 0;
datetime g_lastSessionCloseAttempt = 0;
uint g_lastStatusUpdate = 0;

void ClearRuleEvaluations()
{
   for(int id=1; id<=72; id++)
   {
      g_ruleReady[id] = false;
      g_signalValid[id] = false;
      g_signalDirection[id] = 0;
      g_signalBarTime[id] = 0;
      g_signalEntry[id] = NA;
      g_signalRisk[id] = NA;
      g_signalTarget[id] = NA;
      g_signalHasTarget[id] = false;
      g_signalCenter[id] = NA;
      g_signalHasCenter[id] = false;
      g_signalOpposite[id] = false;
      g_signalReason[id] = "";
      g_exitedThisBar[id] = false;
   }
}

void StoreCurrentSignal(const int id)
{
   g_signalValid[id] = g_signal.ruleId == id;
   g_signalDirection[id] = g_signal.direction;
   g_signalBarTime[id] = g_signal.barTime;
   g_signalEntry[id] = g_signal.entry;
   g_signalRisk[id] = g_signal.riskReference;
   g_signalTarget[id] = g_signal.target;
   g_signalHasTarget[id] = g_signal.hasTarget;
   g_signalCenter[id] = g_signal.center;
   g_signalHasCenter[id] = g_signal.hasCenter;
   g_signalOpposite[id] = g_signal.oppositeSignal;
   g_signalReason[id] = g_signal.reason;
}

string TimeframeMaskText(const int mask)
{
   string text = "";
   if((mask & TF_M1) != 0) text += "M1 ";
   if((mask & TF_M5) != 0) text += "M5 ";
   if((mask & TF_M15) != 0) text += "M15 ";
   if((mask & TF_M30) != 0) text += "M30 ";
   if((mask & TF_H1) != 0) text += "H1 ";
   if((mask & TF_H2) != 0) text += "H2 ";
   if((mask & TF_H4) != 0) text += "H4 ";
   return text;
}

bool MakeDateTime(const int year, const int month, const int day, const int hour, datetime &value)
{
   MqlDateTime parts;
   ZeroMemory(parts);
   parts.year = year;
   parts.mon = month;
   parts.day = day;
   parts.hour = hour;
   parts.min = 0;
   parts.sec = 0;
   value = StructToTime(parts);
   return value > 0;
}

// MqlRates timestamps are broker-server timestamps, not guaranteed UTC.
// The fixed offset is therefore an explicit input. New York DST rules for
// 2007 onward are applied after converting that server timestamp to UTC.
bool NewYorkParts(const datetime serverTime, MqlDateTime &ny, string &error)
{
   datetime utc = serverTime-BrokerUtcOffsetHours*3600;
   MqlDateTime utcParts;
   ZeroMemory(utcParts);
   if(!TimeToStruct(utc,utcParts))
   {
      error = "Broker timestamp could not be converted";
      return false;
   }
   if(utcParts.year < 2007)
   {
      error = "New York session clock is validated here only for 2007 onward";
      return false;
   }
   datetime march1;
   datetime november1;
   if(!MakeDateTime(utcParts.year,3,1,0,march1) || !MakeDateTime(utcParts.year,11,1,0,november1))
   {
      error = "DST calendar could not be constructed";
      return false;
   }
   MqlDateTime marchParts;
   MqlDateTime novemberParts;
   ZeroMemory(marchParts);
   ZeroMemory(novemberParts);
   TimeToStruct(march1,marchParts);
   TimeToStruct(november1,novemberParts);
   int secondSundayMarch = 1+(7-marchParts.day_of_week)%7+7;
   int firstSundayNovember = 1+(7-novemberParts.day_of_week)%7;
   datetime dstStart;
   datetime dstEnd;
   MakeDateTime(utcParts.year,3,secondSundayMarch,7,dstStart);
   MakeDateTime(utcParts.year,11,firstSundayNovember,6,dstEnd);
   bool daylight = utc >= dstStart && utc < dstEnd;
   datetime NewYorkStamp = utc+(daylight ? -4 : -5)*3600;
   if(!TimeToStruct(NewYorkStamp,ny))
   {
      error = "New York timestamp could not be constructed";
      return false;
   }
   return true;
}

bool SessionGate(const datetime serverTime, bool &open, string &reason)
{
   open = false;
   if(UseSessionCutoff && !ConfirmBrokerUtcOffset)
   {
      reason = "ConfirmBrokerUtcOffset is false; session automation and entries are blocked";
      g_sessionClockValid = false;
      return false;
   }
   MqlDateTime ny;
   ZeroMemory(ny);
   string clockError = "";
   if(!NewYorkParts(serverTime,ny,clockError))
   {
      reason = clockError;
      g_sessionClockValid = false;
      return false;
   }
   g_sessionClockValid = true;
   int minutes = ny.hour*60+ny.min;
   if(ny.day_of_week == 6 || (ny.day_of_week == 0 && minutes < 17*60) || (ny.day_of_week == 5 && minutes >= 16*60+55))
   {
      reason = "Weekend / Friday session cutoff (16:55 New York)";
      return true;
   }
   if(minutes >= 16*60+55 && minutes < 17*60)
   {
      reason = "Daily session cutoff (16:55-17:00 New York)";
      return true;
   }
   open = true;
   reason = "Inside the New York FX session";
   return true;
}

bool MarkWarningReported(const ulong ticket)
{
   for(int i=0; i<ArraySize(g_reportedWarningTickets); i++)
      if(g_reportedWarningTickets[i] == ticket)
         return false;
   int position = ArraySize(g_reportedWarningTickets);
   ArrayResize(g_reportedWarningTickets,position+1);
   g_reportedWarningTickets[position] = ticket;
   return true;
}

int FindTradeIndex(const ulong ticket)
{
   for(int i=0; i<ArraySize(g_trades); i++)
      if(g_trades[i].ticket == ticket)
         return i;
   return -1;
}

int FindTradeIndexByIdentifier(const ulong identifier)
{
   if(identifier == 0)
      return -1;
   for(int i=0; i<ArraySize(g_trades); i++)
      if(g_trades[i].identifier == identifier)
         return i;
   return -1;
}

bool SelectEAPosition(const ulong ticket)
{
   if(!PositionSelectByTicket(ticket))
      return false;
   return PositionGetString(POSITION_SYMBOL) == _Symbol && (ulong)PositionGetInteger(POSITION_MAGIC) == MagicNumber;
}

int CountEAPositions()
{
   int count = 0;
   int total = PositionsTotal();
   if(total < 0)
   {
      g_metadataWarning = true;
      return 0;
   }
   for(int i=0; i<total; i++)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0)
      {
         g_metadataWarning = true;
         continue;
      }
      if(SelectEAPosition(ticket))
         count++;
   }
   return count;
}

bool HasOpenTradeForRule(const int ruleId)
{
   for(int i=0; i<ArraySize(g_trades); i++)
      if(g_trades[i].ruleId == ruleId && SelectEAPosition(g_trades[i].ticket))
         return true;
   return false;
}

string PositionComment(const int ruleId, const int timeframeBit, const datetime barTime)
{
   // Kept below the broker's common 31-character comment limit.
   return StringFormat("PW|%d|%d|%I64d",ruleId,timeframeBit,(long)barTime);
}

bool ParsePositionComment(const string comment, int &ruleId, int &timeframeBit, datetime &barTime)
{
   string parts[];
   int count = StringSplit(comment,StringGetCharacter("|",0),parts);
   if(count != 4 || parts[0] != "PW")
      return false;
   // StringToInteger returns long in MQL5. Keep the 64-bit parse, then require
   // a canonical comment so numeric prefixes/junk cannot become valid metadata.
   long parsedRule = StringToInteger(parts[1]);
   long parsedTimeframe = StringToInteger(parts[2]);
   long parsedBarTime = StringToInteger(parts[3]);
   ruleId = (int)parsedRule;
   timeframeBit = (int)parsedTimeframe;
   barTime = (datetime)parsedBarTime;
   return parsedRule >= 1 && parsedRule <= 72 && parsedTimeframe > 0 && parsedTimeframe <= 64 &&
          (parsedTimeframe & (parsedTimeframe-1)) == 0 && parsedBarTime > 0 &&
          PositionComment(ruleId,timeframeBit,barTime) == comment;
}

string GlobalKey(const ulong ticket, const string field)
{
   return StringFormat("PW72_%I64d_%I64u_%s",(long)AccountInfoInteger(ACCOUNT_LOGIN),ticket,field);
}

void SaveTradeGlobals(TradeState &trade)
{
   GlobalVariableSet(GlobalKey(trade.ticket,"RULE"),trade.ruleId);
   GlobalVariableSet(GlobalKey(trade.ticket,"TF"),trade.timeframeBit);
   GlobalVariableSet(GlobalKey(trade.ticket,"BAR"),(double)trade.entryBarTime);
   GlobalVariableSet(GlobalKey(trade.ticket,"ENTRY"),trade.entry);
   GlobalVariableSet(GlobalKey(trade.ticket,"RISK"),trade.riskReference);
   GlobalVariableSet(GlobalKey(trade.ticket,"TARGET"),trade.target);
   GlobalVariableSet(GlobalKey(trade.ticket,"CENTER"),trade.center);
   int flags = (trade.hasTarget ? 1 : 0)+(trade.hasCenter ? 2 : 0)+(trade.oppositeSignal ? 4 : 0);
   GlobalVariableSet(GlobalKey(trade.ticket,"FLAGS"),flags);
}

void DeleteTradeGlobals(const ulong ticket)
{
   string fields[] = {"RULE","TF","BAR","ENTRY","RISK","TARGET","CENTER","FLAGS"};
   for(int i=0; i<ArraySize(fields); i++)
      GlobalVariableDel(GlobalKey(ticket,fields[i]));
}

bool LoadTradeGlobals(TradeState &trade)
{
   string required[] = {"RULE","TF","BAR","ENTRY","RISK","TARGET","CENTER","FLAGS"};
   for(int i=0; i<ArraySize(required); i++)
      if(!GlobalVariableCheck(GlobalKey(trade.ticket,required[i])))
         return false;
   if((int)GlobalVariableGet(GlobalKey(trade.ticket,"RULE")) != trade.ruleId ||
      (int)GlobalVariableGet(GlobalKey(trade.ticket,"TF")) != trade.timeframeBit ||
      (datetime)GlobalVariableGet(GlobalKey(trade.ticket,"BAR")) != trade.entryBarTime)
      return false;
   double savedEntry = GlobalVariableGet(GlobalKey(trade.ticket,"ENTRY"));
   double risk = GlobalVariableGet(GlobalKey(trade.ticket,"RISK"));
   double target = GlobalVariableGet(GlobalKey(trade.ticket,"TARGET"));
   double center = GlobalVariableGet(GlobalKey(trade.ticket,"CENTER"));
   int flags = (int)GlobalVariableGet(GlobalKey(trade.ticket,"FLAGS"));
   if(!Finite(savedEntry) || !Finite(risk) || ((flags & 1) != 0 && !Finite(target)) || ((flags & 2) != 0 && !Finite(center)))
      return false;
   // Always retain the broker's actual open price, not a stale cached value.
   trade.riskReference = risk;
   trade.target = target;
   trade.center = center;
   trade.hasTarget = (flags & 1) != 0;
   trade.hasCenter = (flags & 2) != 0;
   trade.oppositeSignal = (flags & 4) != 0;
   return true;
}

int FindBarByTime(const datetime barTime)
{
   for(int i=0; i<g_barCount; i++)
      if(g_bars[i].time == barTime)
         return i;
   return -1;
}

void ApplyRecoveredSignal(TradeState &trade, Signal &sig)
{
   trade.riskReference = sig.riskReference;
   trade.target = sig.target;
   trade.hasTarget = sig.hasTarget;
   trade.center = sig.center;
   trade.hasCenter = sig.hasCenter;
   trade.oppositeSignal = sig.oppositeSignal;
}

bool ReconstructTradeSignal(TradeState &trade)
{
   if(trade.timeframeBit != g_currentTimeframeBit || !g_implemented[trade.ruleId])
      return false;
   int index = FindBarByTime(trade.entryBarTime);
   if(index < 0 || index+1 < g_minimumBars[trade.ruleId])
      return false;
   Signal sig;
   if(!EvaluateRule(trade.ruleId,index,sig) || sig.direction != trade.direction)
      return false;
   ApplyRecoveredSignal(trade,sig);
   return true;
}

void ValidateRecoveredTarget(TradeState &trade)
{
   if(trade.hasTarget && (!Finite(trade.target) || (trade.direction == 1 ? trade.target <= trade.entry : trade.target >= trade.entry)))
   {
      trade.hasTarget = false;
      PrintFormat("Ticket %I64u: target is on the wrong side of the actual fill and was disabled; no stop was substituted.",trade.ticket);
   }
}

bool RecoverTradeMetadata(TradeState &trade)
{
   if(trade.ruleId <= 0 || trade.timeframeBit <= 0 || trade.entryBarTime <= 0)
   {
      trade.metadataValid = false;
      return false;
   }
   bool recovered = LoadTradeGlobals(trade);
   if(!recovered)
      recovered = ReconstructTradeSignal(trade);
   trade.metadataValid = recovered;
   if(recovered)
   {
      ValidateRecoveredTarget(trade);
      SaveTradeGlobals(trade);
   }
   return recovered;
}

void RecoverOpenPositions()
{
   int total = PositionsTotal();
   if(total < 0)
   {
      g_metadataWarning = true;
      return;
   }
   for(int i=0; i<total; i++)
   {
      ulong ticket = PositionGetTicket(i); // Also selects this position.
      if(ticket == 0)
      {
         g_metadataWarning = true;
         continue;
      }
      if(PositionGetString(POSITION_SYMBOL) != _Symbol || (ulong)PositionGetInteger(POSITION_MAGIC) != MagicNumber)
         continue;
      if(FindTradeIndex(ticket) >= 0)
         continue;
      ulong identifier = (ulong)PositionGetInteger(POSITION_IDENTIFIER);
      if(FindTradeIndexByIdentifier(identifier) >= 0)
         continue; // The tracked ticket changed; retain the mismatch for review.
      int ruleId = 0;
      int timeframeBit = 0;
      datetime barTime = 0;
      string comment = PositionGetString(POSITION_COMMENT);
      bool parsed = ParsePositionComment(comment,ruleId,timeframeBit,barTime);
      TradeState trade;
      ZeroMemory(trade);
      trade.ticket = ticket;
      trade.identifier = identifier;
      trade.direction = (ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY ? 1 : -1;
      trade.entry = PositionGetDouble(POSITION_PRICE_OPEN);
      trade.riskReference = NA;
      trade.target = NA;
      trade.center = NA;
      if(!parsed)
      {
         // Retain an explicit unknown state (rule/timeframe zero), rather than
         // letting a disconnect or stale position list clear the warning.
         trade.ruleId = 0;
         trade.timeframeBit = 0;
         trade.entryBarTime = 0;
         g_metadataWarning = true;
         if(MarkWarningReported(ticket))
            PrintFormat("Ticket %I64u has an unrecognized Pipwise comment. Rule-based exits are paused and new entries are blocked pending manual review.",ticket);
      }
      else
      {
         trade.ruleId = ruleId;
         trade.timeframeBit = timeframeBit;
         trade.entryBarTime = barTime;
         bool recovered = RecoverTradeMetadata(trade);
         if(!recovered)
         {
            g_metadataWarning = true;
            if(MarkWarningReported(ticket))
               PrintFormat("Ticket %I64u metadata was not recoverable yet. Rule-based exits are paused and new entries are blocked. Recovery will retry; session/manual controls remain separate.",ticket);
         }
      }
      int position = ArraySize(g_trades);
      ArrayResize(g_trades,position+1);
      g_trades[position] = trade;
   }
}

void RemoveTradeAt(const int index)
{
   ulong ticket = g_trades[index].ticket;
   for(int i=index; i<ArraySize(g_trades)-1; i++)
      g_trades[i] = g_trades[i+1];
   ArrayResize(g_trades,ArraySize(g_trades)-1);
   DeleteTradeGlobals(ticket);
}

// Return 1 for the exact verified position, 0 for confirmed absent, 2 for an
// identity mismatch, and -1 when the terminal cannot provide a reliable answer.
int LocateTrackedPosition(const TradeState &trade, ulong &currentIdentifier)
{
   currentIdentifier = 0;
   if(!TerminalInfoInteger(TERMINAL_CONNECTED))
      return -1;
   int total = PositionsTotal();
   for(int i=0; i<total; i++)
   {
      // PositionGetTicket selects that position for the property calls below.
      ulong currentTicket = PositionGetTicket(i);
      if(currentTicket == 0)
         return -1; // A changing/unreadable list is not proof of a close.
      ulong identifier = (ulong)PositionGetInteger(POSITION_IDENTIFIER);
      if(currentTicket != trade.ticket && (trade.identifier == 0 || identifier != trade.identifier))
         continue;
      currentIdentifier = identifier;
      if(identifier == 0 || (trade.identifier != 0 && identifier != trade.identifier) || currentTicket != trade.ticket)
         return 2; // Ticket reuse/change requires review; never silently re-key state.
      if(PositionGetString(POSITION_SYMBOL) != _Symbol || (ulong)PositionGetInteger(POSITION_MAGIC) != MagicNumber)
         return 2;
      int actualDirection = (ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY ? 1 : -1;
      if(actualDirection != trade.direction)
         return 2;
      if(trade.ruleId > 0)
      {
         string expectedComment = PositionComment(trade.ruleId,trade.timeframeBit,trade.entryBarTime);
         if(PositionGetString(POSITION_COMMENT) != expectedComment)
            return 2;
      }
      double volume = PositionGetDouble(POSITION_VOLUME);
      if(!Finite(volume) || volume <= 0.0)
         return -1;
      return 1;
   }
   return 0;
}

bool ConfirmClosedInHistory(const TradeState &trade)
{
   if(trade.identifier == 0 || !TerminalInfoInteger(TERMINAL_CONNECTED))
      return false;
   ResetLastError();
   if(!HistorySelectByPosition(trade.identifier))
      return false;
   int total = HistoryDealsTotal();
   double enteredVolume = 0.0;
   double exitedVolume = 0.0;
   for(int i=0; i<total; i++)
   {
      ulong dealTicket = HistoryDealGetTicket(i);
      if(dealTicket == 0)
         return false;
      if((ulong)HistoryDealGetInteger(dealTicket,DEAL_POSITION_ID) != trade.identifier)
         continue;
      if(HistoryDealGetString(dealTicket,DEAL_SYMBOL) != _Symbol)
         return false;
      ENUM_DEAL_TYPE dealType = (ENUM_DEAL_TYPE)HistoryDealGetInteger(dealTicket,DEAL_TYPE);
      if(dealType != DEAL_TYPE_BUY && dealType != DEAL_TYPE_SELL)
         continue; // Canceled/non-trade deals cannot confirm a flat position.
      double volume = HistoryDealGetDouble(dealTicket,DEAL_VOLUME);
      if(!Finite(volume) || volume <= 0.0)
         return false;
      ENUM_DEAL_ENTRY entry = (ENUM_DEAL_ENTRY)HistoryDealGetInteger(dealTicket,DEAL_ENTRY);
      if(entry == DEAL_ENTRY_IN)
         enteredVolume += volume;
      else if(entry == DEAL_ENTRY_OUT || entry == DEAL_ENTRY_OUT_BY)
         exitedVolume += volume;
      else if(entry == DEAL_ENTRY_INOUT)
         return false; // A reversal is not evidence that no new exposure exists.
   }
   return enteredVolume > 0.0 && exitedVolume > 0.0 && exitedVolume+1.0e-7 >= enteredVolume;
}

// Return 0 after confirmed removal, 1 for open+valid metadata, 3 for open but
// invalid metadata, 2 for identity mismatch, and -1 for an unverified state.
int ReconcileTradeAt(const int index)
{
   if(index < 0 || index >= ArraySize(g_trades))
      return -1;
   TradeState trade = g_trades[index];
   ulong currentIdentifier = 0;
   int location = LocateTrackedPosition(trade,currentIdentifier);
   if(location == 1)
   {
      if(currentIdentifier == 0)
         return -1;
      g_trades[index].identifier = currentIdentifier;
      if(!g_trades[index].metadataValid)
         RecoverTradeMetadata(g_trades[index]);
      return g_trades[index].metadataValid ? 1 : 3;
   }
   if(location == 0 && ConfirmClosedInHistory(trade))
   {
      RemoveTradeAt(index);
      return 0;
   }
   return location == 2 ? 2 : -1;
}

void ReconcileTrades()
{
   g_metadataWarning = false;
   for(int i=ArraySize(g_trades)-1; i>=0; i--)
   {
      ulong ticket = g_trades[i].ticket;
      int status = ReconcileTradeAt(i);
      if(status == 0 || status == 1)
         continue;
      g_metadataWarning = true;
      if(MarkWarningReported(ticket))
         PrintFormat("Ticket %I64u reconciliation status %d; metadata/state retained and new entries blocked pending verification.",ticket,status);
   }
   RecoverOpenPositions();
}

// -----------------------------------------------------------------------------
// Order permissions, execution and retained exits
// -----------------------------------------------------------------------------
bool CanSendTrade(string &reason)
{
   if(!TerminalInfoInteger(TERMINAL_CONNECTED))
   {
      reason = "Terminal is not connected";
      return false;
   }
   if(!TerminalInfoInteger(TERMINAL_TRADE_ALLOWED))
   {
      reason = "Terminal Algo Trading is OFF";
      return false;
   }
   if(!MQLInfoInteger(MQL_TRADE_ALLOWED))
   {
      reason = "Algo Trading is not allowed for this EA/chart";
      return false;
   }
   if(!AccountInfoInteger(ACCOUNT_TRADE_ALLOWED))
   {
      reason = "Trading is disabled for this account";
      return false;
   }
   if(!AccountInfoInteger(ACCOUNT_TRADE_EXPERT))
   {
      reason = "Expert Advisor trading is disabled for this account";
      return false;
   }
   reason = "Order permission granted";
   return true;
}

bool CanSendOrderRequest(string &reason)
{
   // Master gate for EVERY OrderSend path: entries, retained/session exits and
   // manual close all require both terminal permission and this explicit input.
   if(!EnableOrderPlacement)
   {
      reason = "OFF: EnableOrderPlacement is false; all EA order requests are blocked";
      return false;
   }
   return CanSendTrade(reason);
}

bool CanPlaceEntries(string &reason)
{
   if(!CanSendOrderRequest(reason))
      return false;
   if(g_orderOutcomeReviewRequired)
   {
      reason = "BLOCKED: uncertain order outcome needs manual review before reattach";
      return false;
   }
   if(g_metadataWarning)
   {
      reason = "BLOCKED: open-position metadata needs manual review";
      return false;
   }
   int accountMode = (int)AccountInfoInteger(ACCOUNT_TRADE_MODE);
   if(accountMode == ACCOUNT_TRADE_MODE_DEMO && !AllowDemoAccounts)
   {
      reason = "BLOCKED: demo orders are disabled by input";
      return false;
   }
   if(accountMode == ACCOUNT_TRADE_MODE_LIVE && !AllowLiveAccounts)
   {
      reason = "BLOCKED: live orders are disabled by input";
      return false;
   }
   if((ENUM_ACCOUNT_MARGIN_MODE)AccountInfoInteger(ACCOUNT_MARGIN_MODE) != ACCOUNT_MARGIN_MODE_RETAIL_HEDGING)
   {
      reason = "BLOCKED: this multi-rule position manager requires a hedging account";
      return false;
   }
   reason = "ENABLED: terminal Algo Trading and EA order input are both ON";
   return true;
}

double NormalizeVolume(const double volume)
{
   double minimum = SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_MIN);
   double maximum = SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_MAX);
   double step = SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_STEP);
   if(!Finite(volume) || !Finite(minimum) || !Finite(maximum) || !Finite(step) || step <= 0.0 || maximum <= 0.0)
      return 0.0;
   double limited = MathMin(volume,maximum);
   if(limited < minimum || minimum < 0.0)
      return 0.0;
   // Broker steps are increments from VOLUME_MIN, not necessarily from zero.
   double steps = MathFloor((limited-minimum)/step+1.0e-8);
   double rounded = minimum+steps*step;
   if(rounded < minimum || rounded > maximum+1.0e-8)
      return 0.0;
   return NormalizeDouble(rounded,8);
}

double EntryVolume(const int id)
{
   int direction = g_signalDirection[id];
   double expectedEntry = direction == 1 ? SymbolInfoDouble(_Symbol,SYMBOL_ASK) : SymbolInfoDouble(_Symbol,SYMBOL_BID);
   if(!Finite(expectedEntry) || expectedEntry <= 0.0)
      return 0.0;
   if(FixedLots > 0.0)
      return NormalizeVolume(FixedLots);
   double distance = MathAbs(expectedEntry-g_signalRisk[id]);
   if(!Finite(g_signalRisk[id]) || distance <= 0.0 || (direction == 1 ? g_signalRisk[id] >= expectedEntry : g_signalRisk[id] <= expectedEntry))
      return 0.0;
   double equity = AccountInfoDouble(ACCOUNT_EQUITY);
   if(equity <= 0.0)
      return 0.0;
   // Use the broker's own contract/currency calculation for a one-lot move
   // from the expected entry to the risk reference; this is still not a stop.
   double calculatedProfit = 0.0;
   ENUM_ORDER_TYPE orderType = direction == 1 ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   ResetLastError();
   if(!OrderCalcProfit(orderType,_Symbol,1.0,expectedEntry,g_signalRisk[id],calculatedProfit))
      return 0.0;
   double lossPerLot = MathAbs(calculatedProfit);
   if(!Finite(lossPerLot) || lossPerLot <= 0.0)
      return 0.0;
   double riskAmount = equity*RiskPercent/100.0;
   return NormalizeVolume(riskAmount/lossPerLot);
}

bool SelectEntryPosition(const ulong ticket, const string comment, const int direction)
{
   if(ticket == 0 || !PositionSelectByTicket(ticket))
      return false;
   int actualDirection = (ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY ? 1 : -1;
   return PositionGetString(POSITION_SYMBOL) == _Symbol && (ulong)PositionGetInteger(POSITION_MAGIC) == MagicNumber &&
          PositionGetString(POSITION_COMMENT) == comment && actualDirection == direction;
}

ulong FindUniquePositionByComment(const string comment, const int direction)
{
   ulong found = 0;
   int matches = 0;
   int total = PositionsTotal();
   for(int i=0; i<total; i++)
   {
      ulong ticket = PositionGetTicket(i); // Also selects this position.
      if(ticket == 0)
         return 0;
      int actualDirection = (ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY ? 1 : -1;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol || (ulong)PositionGetInteger(POSITION_MAGIC) != MagicNumber ||
         PositionGetString(POSITION_COMMENT) != comment || actualDirection != direction)
         continue;
      found = ticket;
      matches++;
   }
   // Multiple matches are ambiguous; do not attach metadata to the first one.
   return matches == 1 ? found : 0;
}

bool IsExplicitNonExecutionRetcode(const uint retcode)
{
   // Official MQL5 descriptions distinguish these explicit rejections/no-fill
   // responses from timeout, connection, lock, placed and unknown outcomes.
   // Unknown codes deliberately remain review-blocking rather than retryable.
   switch(retcode)
   {
      case TRADE_RETCODE_REQUOTE:
      case TRADE_RETCODE_REJECT:
      case TRADE_RETCODE_CANCEL:
      case TRADE_RETCODE_INVALID:
      case TRADE_RETCODE_INVALID_VOLUME:
      case TRADE_RETCODE_INVALID_PRICE:
      case TRADE_RETCODE_INVALID_STOPS:
      case TRADE_RETCODE_TRADE_DISABLED:
      case TRADE_RETCODE_MARKET_CLOSED:
      case TRADE_RETCODE_NO_MONEY:
      case TRADE_RETCODE_PRICE_CHANGED:
      case TRADE_RETCODE_PRICE_OFF:
      case TRADE_RETCODE_INVALID_EXPIRATION:
      case TRADE_RETCODE_NO_CHANGES:
      case TRADE_RETCODE_SERVER_DISABLES_AT:
      case TRADE_RETCODE_CLIENT_DISABLES_AT:
      case TRADE_RETCODE_INVALID_FILL:
      case TRADE_RETCODE_ONLY_REAL:
      case TRADE_RETCODE_LIMIT_ORDERS:
      case TRADE_RETCODE_LIMIT_VOLUME:
      case TRADE_RETCODE_INVALID_ORDER:
      case TRADE_RETCODE_POSITION_CLOSED:
      case TRADE_RETCODE_INVALID_CLOSE_VOLUME:
      case TRADE_RETCODE_LIMIT_POSITIONS:
      case TRADE_RETCODE_REJECT_CANCEL:
      case TRADE_RETCODE_LONG_ONLY:
      case TRADE_RETCODE_SHORT_ONLY:
      case TRADE_RETCODE_CLOSE_ONLY:
      case TRADE_RETCODE_FIFO_CLOSE:
      case TRADE_RETCODE_HEDGE_PROHIBITED:
         return true;
      default:
         return false;
   }
}

ulong SendEntryOrder(const int direction, const double volume, const string comment, string &error)
{
   string permission = "";
   if(!CanSendOrderRequest(permission))
   {
      error = "Entry blocked: "+permission;
      return 0;
   }
   if(g_orderOutcomeReviewRequired)
   {
      error = "Order review is already required; inspect Positions/History and reattach before any new request";
      return 0;
   }
   ENUM_ORDER_TYPE_FILLING modes[] = {ORDER_FILLING_FOK,ORDER_FILLING_IOC,ORDER_FILLING_RETURN};
   for(int attempt=0; attempt<3; attempt++)
   {
      MqlTradeRequest request;
      MqlTradeResult result;
      ZeroMemory(request);
      ZeroMemory(result);
      request.action = TRADE_ACTION_DEAL;
      request.symbol = _Symbol;
      request.magic = MagicNumber;
      request.volume = volume;
      request.type = direction == 1 ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
      request.price = direction == 1 ? SymbolInfoDouble(_Symbol,SYMBOL_ASK) : SymbolInfoDouble(_Symbol,SYMBOL_BID);
      request.deviation = DeviationPoints;
      request.type_filling = modes[attempt];
      request.type_time = ORDER_TIME_GTC;
      request.comment = comment;
      request.sl = 0.0; // Deliberate: risk references are never sent as stops.
      request.tp = 0.0; // Targets are managed by this EA, not hidden broker orders.
      ResetLastError();
      bool sent = OrderSend(request,result);
      int callError = GetLastError();
      uint retcode = result.retcode;
      if(sent && (retcode == TRADE_RETCODE_DONE || retcode == TRADE_RETCODE_DONE_PARTIAL))
      {
         ulong ticket = result.order;
         if(!SelectEntryPosition(ticket,comment,direction))
            ticket = result.deal;
         if(!SelectEntryPosition(ticket,comment,direction))
            ticket = FindUniquePositionByComment(comment,direction);
         if(retcode == TRADE_RETCODE_DONE && ticket > 0)
            return ticket;
         // A partial entry can leave a remainder/order. Even with a visible
         // position, stop automation until a human reconciles deals and orders.
         g_orderOutcomeReviewRequired = true;
         g_metadataWarning = ticket == 0;
         error = StringFormat("Entry requires manual reconciliation (retcode %d, resolved ticket %I64u, last error %d). Do not retry; inspect Positions, Orders and History before reattach. %s",
                              (int)retcode,ticket,callError,result.comment);
         return 0;
      }
      if(!sent || !IsExplicitNonExecutionRetcode(retcode))
      {
         // Includes ERROR, TIMEOUT, PLACED, ORDER_CHANGED, LOCKED, CONNECTION,
         // CLOSE_ORDER_EXIST and unrecognized codes. Never blind-resend these.
         g_orderOutcomeReviewRequired = true;
         error = StringFormat("Order outcome is uncertain (retcode %d, last error %d); manual review is required before reattach. %s",(int)retcode,callError,result.comment);
         return 0;
      }
      error = StringFormat("Entry was not executed: retcode %d; last error %d; %s",(int)retcode,callError,result.comment);
      // PRICE_OFF is an explicit no-quotes response, not an uncertain fill.
      // Retry only an explicitly invalid filling mode with the next mode.
      if(retcode != TRADE_RETCODE_INVALID_FILL)
         break;
   }
   return 0;
}

ulong OpenStoredSignal(const int id)
{
   string permission = "";
   if(!CanPlaceEntries(permission))
   {
      g_lastOrderError = StringFormat("Rule %d entry blocked: %s",id,permission);
      Print(g_lastOrderError);
      return 0;
   }
   double volume = EntryVolume(id);
   volume = NormalizeVolume(volume);
   if(volume <= 0.0)
   {
      g_lastOrderError = StringFormat("Rule %d: no order; invalid risk sizing, broker volume, or quote.",id);
      Print(g_lastOrderError);
      return 0;
   }
   string comment = PositionComment(id,g_currentTimeframeBit,g_signalBarTime[id]);
   string error = "";
   ulong ticket = SendEntryOrder(g_signalDirection[id],volume,comment,error);
   if(ticket == 0)
   {
      g_lastOrderError = StringFormat("Rule %d: %s",id,error);
      Print(g_lastOrderError);
      return 0;
   }
   string expectedComment = PositionComment(id,g_currentTimeframeBit,g_signalBarTime[id]);
   if(!SelectEntryPosition(ticket,expectedComment,g_signalDirection[id]))
   {
      g_orderOutcomeReviewRequired = true;
      g_lastOrderError = "Entry position identity/comment/direction could not be verified; manual review is required";
      Print(g_lastOrderError);
      return 0;
   }
   ulong identifier = (ulong)PositionGetInteger(POSITION_IDENTIFIER);
   if(identifier == 0 || FindTradeIndex(ticket) >= 0 || FindTradeIndexByIdentifier(identifier) >= 0)
   {
      g_orderOutcomeReviewRequired = true;
      g_lastOrderError = "Entry position identifier is missing or duplicates tracked state; manual review is required";
      Print(g_lastOrderError);
      return 0;
   }
   TradeState trade;
   ZeroMemory(trade);
   trade.ticket = ticket;
   trade.identifier = identifier;
   trade.ruleId = id;
   trade.timeframeBit = g_currentTimeframeBit;
   trade.direction = g_signalDirection[id];
   trade.entryBarTime = g_signalBarTime[id];
   trade.entry = PositionGetDouble(POSITION_PRICE_OPEN);
   trade.riskReference = g_signalRisk[id];
   trade.target = g_signalTarget[id];
   trade.hasTarget = g_signalHasTarget[id];
   trade.center = g_signalCenter[id];
   trade.hasCenter = g_signalHasCenter[id];
   trade.oppositeSignal = g_signalOpposite[id];
   trade.metadataValid = true;
   ValidateRecoveredTarget(trade);
   int index = ArraySize(g_trades);
   ArrayResize(g_trades,index+1);
   g_trades[index] = trade;
   SaveTradeGlobals(g_trades[index]);
   g_lastOrderError = "";
   PrintFormat("Rule %d %s opened; ticket %I64u; volume %.2f; risk reference %.5f is NOT a stop. %s",
               id,trade.direction == 1 ? "BUY" : "SELL",ticket,PositionGetDouble(POSITION_VOLUME),trade.riskReference,g_signalReason[id]);
   return ticket;
}

int ReconcileCloseState(const int existing, const TradeState &closeState)
{
   if(existing >= 0)
      return ReconcileTradeAt(existing);
   if(!TerminalInfoInteger(TERMINAL_CONNECTED) || closeState.identifier == 0)
      return -1;
   int total = PositionsTotal();
   for(int i=0; i<total; i++)
   {
      ulong currentTicket = PositionGetTicket(i);
      if(currentTicket == 0)
         return -1;
      ulong identifier = (ulong)PositionGetInteger(POSITION_IDENTIFIER);
      if(currentTicket != closeState.ticket && identifier != closeState.identifier)
         continue;
      if(currentTicket != closeState.ticket || identifier != closeState.identifier ||
         PositionGetString(POSITION_SYMBOL) != _Symbol || (ulong)PositionGetInteger(POSITION_MAGIC) != MagicNumber)
         return 2;
      double volume = PositionGetDouble(POSITION_VOLUME);
      return Finite(volume) && volume > 0.0 ? 1 : -1;
   }
   return ConfirmClosedInHistory(closeState) ? 0 : -1;
}

bool ClosePositionTicket(const ulong ticket, const string reason)
{
   string orderPermission = "";
   if(!CanSendOrderRequest(orderPermission))
   {
      g_lastOrderError = "Close blocked: "+orderPermission;
      Print(g_lastOrderError);
      return false;
   }
   if(g_orderOutcomeReviewRequired)
   {
      g_lastOrderError = "Close blocked: an earlier order outcome requires manual review and reattach";
      Print(g_lastOrderError);
      return false;
   }
   int existing = FindTradeIndex(ticket);
   if(!PositionSelectByTicket(ticket))
   {
      if(existing >= 0 && ReconcileTradeAt(existing) == 0)
      {
         PrintFormat("Ticket %I64u was already closed and confirmed in position history",ticket);
         return true;
      }
      g_metadataWarning = true;
      g_lastOrderError = "Close not sent: the position could not be verified; tracked state was retained for reconciliation";
      Print(g_lastOrderError);
      return false;
   }
   if(PositionGetString(POSITION_SYMBOL) != _Symbol || (ulong)PositionGetInteger(POSITION_MAGIC) != MagicNumber)
   {
      g_lastOrderError = "Close refused: ticket no longer matches this EA symbol and magic number";
      Print(g_lastOrderError);
      return false;
   }
   TradeState closeState;
   ZeroMemory(closeState);
   closeState.ticket = ticket;
   closeState.identifier = (ulong)PositionGetInteger(POSITION_IDENTIFIER);
   if(existing >= 0)
   {
      ulong currentIdentifier = 0;
      if(LocateTrackedPosition(g_trades[existing],currentIdentifier) != 1)
      {
         g_metadataWarning = true;
         g_lastOrderError = "Close not sent: tracked ticket/identifier/comment/direction failed verification";
         Print(g_lastOrderError);
         return false;
      }
      closeState = g_trades[existing];
   }
   if(closeState.identifier == 0)
   {
      g_orderOutcomeReviewRequired = true;
      g_lastOrderError = "Close not sent: POSITION_IDENTIFIER is unavailable; manual review is required";
      Print(g_lastOrderError);
      return false;
   }
   ENUM_ORDER_TYPE_FILLING modes[] = {ORDER_FILLING_FOK,ORDER_FILLING_IOC,ORDER_FILLING_RETURN};
   ENUM_POSITION_TYPE positionType = (ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE);
   double volume = PositionGetDouble(POSITION_VOLUME);
   if(!Finite(volume) || volume <= 0.0)
   {
      g_lastOrderError = "Close not sent: invalid current position volume";
      Print(g_lastOrderError);
      return false;
   }
   for(int attempt=0; attempt<3; attempt++)
   {
      if(attempt > 0)
      {
         // INVALID_FILL is retryable only if the position has not changed while
         // selecting another filling mode.
         if(!PositionSelectByTicket(ticket) || PositionGetDouble(POSITION_VOLUME) != volume ||
            (ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE) != positionType ||
            PositionGetString(POSITION_SYMBOL) != _Symbol || (ulong)PositionGetInteger(POSITION_MAGIC) != MagicNumber)
         {
            g_orderOutcomeReviewRequired = true;
            g_lastOrderError = "Close retry stopped because the position changed or could not be reverified";
            Print(g_lastOrderError);
            return false;
         }
      }
      MqlTradeRequest request;
      MqlTradeResult result;
      ZeroMemory(request);
      ZeroMemory(result);
      request.action = TRADE_ACTION_DEAL;
      request.position = ticket;
      request.symbol = _Symbol;
      request.magic = MagicNumber;
      request.volume = volume;
      request.type = positionType == POSITION_TYPE_BUY ? ORDER_TYPE_SELL : ORDER_TYPE_BUY;
      request.price = positionType == POSITION_TYPE_BUY ? SymbolInfoDouble(_Symbol,SYMBOL_BID) : SymbolInfoDouble(_Symbol,SYMBOL_ASK);
      request.deviation = DeviationPoints;
      request.type_filling = modes[attempt];
      request.type_time = ORDER_TIME_GTC;
      request.comment = StringSubstr(reason,0,31);
      request.sl = 0.0;
      request.tp = 0.0;
      ResetLastError();
      bool sent = OrderSend(request,result);
      int callError = GetLastError();
      uint retcode = result.retcode;
      if(sent && (retcode == TRADE_RETCODE_DONE || retcode == TRADE_RETCODE_DONE_PARTIAL))
      {
         int status = ReconcileCloseState(existing,closeState);
         if(retcode == TRADE_RETCODE_DONE && status == 0)
         {
            PrintFormat("Ticket %I64u close confirmed in position history: %s",ticket,reason);
            return true;
         }
         // DONE with a remainder, DONE_PARTIAL, or unverifiable history is not
         // reported as a clean close. Inspect residual positions and orders.
         g_orderOutcomeReviewRequired = true;
         g_lastOrderError = StringFormat("Close ticket %I64u needs manual reconciliation (retcode %d, state %d, last error %d). %s",
                                         ticket,(int)retcode,status,callError,result.comment);
         Print(g_lastOrderError);
         return false;
      }
      if(sent && retcode == TRADE_RETCODE_POSITION_CLOSED)
      {
         int status = ReconcileCloseState(existing,closeState);
         if(status == 0)
         {
            PrintFormat("Ticket %I64u was already closed; history confirmed the flat state",ticket);
            return true;
         }
         g_orderOutcomeReviewRequired = true;
         g_lastOrderError = StringFormat("Broker reports ticket %I64u closed, but current state/history is not reconciled (state %d)",ticket,status);
         Print(g_lastOrderError);
         return false;
      }
      if(!sent || !IsExplicitNonExecutionRetcode(retcode))
      {
         g_orderOutcomeReviewRequired = true;
         g_lastOrderError = StringFormat("Close ticket %I64u has an uncertain outcome (retcode %d, last error %d); manual review is required. %s",ticket,(int)retcode,callError,result.comment);
         Print(g_lastOrderError);
         return false;
      }
      g_lastOrderError = StringFormat("Close ticket %I64u was not executed: retcode %d; last error %d; %s",ticket,(int)retcode,callError,result.comment);
      if(retcode != TRADE_RETCODE_INVALID_FILL)
         break;
   }
   Print(g_lastOrderError);
   return false;
}

void ManageSessionCutoff()
{
   if(!UseSessionCutoff)
      return;
   bool open = false;
   string reason = "";
   if(!SessionGate(TimeTradeServer(),open,reason) || open)
      return;
   ulong tickets[];
   ArrayResize(tickets,0);
   int total = PositionsTotal();
   bool snapshotValid = total >= 0;
   for(int i=0; i<total; i++)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0)
      {
         snapshotValid = false;
         break;
      }
      if(PositionGetString(POSITION_SYMBOL) == _Symbol && (ulong)PositionGetInteger(POSITION_MAGIC) == MagicNumber)
      {
         int position = ArraySize(tickets);
         ArrayResize(tickets,position+1);
         tickets[position] = ticket;
      }
   }
   if(!snapshotValid)
   {
      g_metadataWarning = true;
      g_lastOrderError = "Session close paused: the open-position list could not be read completely";
      Print(g_lastOrderError);
      return;
   }
   if(ArraySize(tickets) == 0)
      return;
   string permission = "";
   if(!CanSendOrderRequest(permission))
   {
      if(TimeCurrent()-g_lastSessionWarning >= 60)
      {
         PrintFormat("Session cutoff is active (%s), but positions cannot be closed: %s",reason,permission);
         g_lastSessionWarning = TimeCurrent();
      }
      return;
   }
   if(TimeCurrent()-g_lastSessionCloseAttempt < 60)
      return;
   g_lastSessionCloseAttempt = TimeCurrent();
   for(int i=0; i<ArraySize(tickets); i++)
      ClosePositionTicket(tickets[i],"PW session cutoff");
}

string CustomExitReason(TradeState &trade, const int index)
{
   if(!trade.metadataValid || trade.timeframeBit != g_currentTimeframeBit || !g_ruleReady[trade.ruleId])
      return "";
   int id = trade.ruleId;
   int direction = trade.direction;
   double close = g_bars[index].close;
   if(id == 20)
      return Finite(g_study.sma50[index]) && (direction == 1 ? close < g_study.sma50[index] : close > g_study.sma50[index]) ? "Close back across SMA(50)" : "";
   if(id == 21)
   {
      bool crossed = direction == 1 ? CrossBelow(g_study.plusDI[index],g_study.plusDI[index-1],g_study.minusDI[index],g_study.minusDI[index-1])
                                    : CrossAbove(g_study.plusDI[index],g_study.plusDI[index-1],g_study.minusDI[index],g_study.minusDI[index-1]);
      return crossed ? "Opposite DI cross" : "";
   }
   if(id == 22)
      return g_study.superDirection[index] != direction ? "Supertrend direction flip" : "";
   if(id == 23)
      return g_study.sarDirection[index] != direction ? "Parabolic SAR flip" : "";
   if(id == 24)
      return Finite(g_study.cloudLower[index]) && Finite(g_study.cloudUpper[index]) && close >= g_study.cloudLower[index] && close <= g_study.cloudUpper[index] ? "Close back inside the Ichimoku cloud" : "";
   if(id == 27)
      return Finite(g_study.roc20[index]) && (direction == 1 ? g_study.roc20[index] <= 0.0 : g_study.roc20[index] >= 0.0) ? "ROC zero-line recross" : "";
   if(id == 29)
   {
      int higher = Rule29HigherDirection(g_bars,index,g_h1Bars,g_h1Study);
      if(higher != 0 && higher != direction)
         return "Completed H1 CCI direction changed against the position";
      bool adverse = direction == 1 ? CrossBelow(g_study.cci20[index],g_study.cci20[index-1],0.0,0.0)
                                    : CrossAbove(g_study.cci20[index],g_study.cci20[index-1],0.0,0.0);
      return adverse ? "M5 CCI crossed zero against the position" : "";
   }
   if(id == 30)
   {
      int higher = Rule30HigherDirection(g_bars,index,g_h4Bars,g_h4Study);
      return higher != 0 && higher != direction ? "Completed H4 EMA direction changed against the position" : "";
   }
   if(id == 31)
   {
      double edge = direction == 1 ? RollingLow(g_bars,10,index-1) : RollingHigh(g_bars,10,index-1);
      return Finite(edge) && (direction == 1 ? close < edge : close > edge) ? "Close past the opposite 10-bar channel" : "";
   }
   if(id == 33)
      return Finite(g_study.ema20[index]) && (direction == 1 ? close < g_study.ema20[index] : close > g_study.ema20[index]) ? "Close through the central EMA" : "";
   if(id == 38)
      return Finite(g_study.rsi14[index]) && (direction == 1 ? g_study.rsi14[index] >= 50.0 : g_study.rsi14[index] <= 50.0) ? "RSI reached 50" : "";
   if(id == 39)
      return Finite(g_study.sma5[index]) && (direction == 1 ? close > g_study.sma5[index] : close < g_study.sma5[index]) ? "Close through SMA(5)" : "";
   if(id == 40)
      return Finite(g_study.stochK[index]) && (direction == 1 ? g_study.stochK[index] >= 50.0 : g_study.stochK[index] <= 50.0) ? "Stochastic %K reached 50" : "";
   if(trade.oppositeSignal && g_signalValid[id] && g_signalDirection[id] != direction)
      return "Opposite rule signal";
   return "";
}

bool PrepareRule(const int id, const int index)
{
   if(!g_implemented[id] || (g_timeframeMask[id] & g_currentTimeframeBit) == 0 || g_h2Blocked)
      return false;
   if(index <= 0 || index >= g_barCount || index+1 < g_minimumBars[id])
      return false;
   if(id == 29)
   {
      if(g_timeframe != PERIOD_M5 || ArraySize(g_h1Bars) < 21 || FindCompletedHigherBar(g_bars,index,PERIOD_M5,g_h1Bars,PERIOD_H1) < 0)
         return false;
   }
   if(id == 30)
   {
      if(g_timeframe != PERIOD_M15 || ArraySize(g_h4Bars) < 51 || FindCompletedHigherBar(g_bars,index,PERIOD_M15,g_h4Bars,PERIOD_H4) < 0)
         return false;
   }
   g_ruleReady[id] = true;
   bool hasSignal = EvaluateRule(id,index,g_signal);
   if(hasSignal)
      StoreCurrentSignal(id);
   else
      ResetSignal(g_signal);
   return true;
}

void LoadAllStudies()
{
   g_barCount = LoadClosedBars(g_timeframe,g_bars);
   if(g_barCount > 0)
      BuildStudy(g_bars,g_study);
   int h1Count = LoadClosedBars(PERIOD_H1,g_h1Bars);
   if(h1Count > 0)
      BuildStudy(g_h1Bars,g_h1Study);
   int h4Count = LoadClosedBars(PERIOD_H4,g_h4Bars);
   if(h4Count > 0)
      BuildStudy(g_h4Bars,g_h4Study);
}

void ProcessClosedBar()
{
   LoadAllStudies();
   if(g_barCount < 2)
   {
      g_lastOrderError = "Closed-bar history is unavailable; no evaluation or order was attempted";
      Print(g_lastOrderError);
      return;
   }
   ReconcileTrades();
   int index = g_barCount-1;
   g_lastProcessedClose = g_bars[index].time;
   ClearRuleEvaluations();

   // Evaluate every needed rule once before managing any old position.
   for(int id=1; id<=72; id++)
      if(g_requested[id] || HasOpenTradeForRule(id))
         PrepareRule(id,index);

   // Monitor all old positions before considering any new entry.
   ulong tickets[];
   ArrayResize(tickets,0);
   for(int i=0; i<ArraySize(g_trades); i++)
   {
      int position = ArraySize(tickets);
      ArrayResize(tickets,position+1);
      tickets[position] = g_trades[i].ticket;
   }
   for(int t=0; t<ArraySize(tickets); t++)
   {
      int stateIndex = FindTradeIndex(tickets[t]);
      if(stateIndex < 0)
         continue;
      TradeState trade = g_trades[stateIndex];
      if(trade.timeframeBit != g_currentTimeframeBit || g_bars[index].time <= trade.entryBarTime)
         continue;
      if(!trade.metadataValid)
      {
         g_lastOrderError = StringFormat("Ticket %I64u rule-based exits are paused until its metadata is recovered; session/manual controls remain separate",trade.ticket);
         continue;
      }
      string reason = "";
      if(trade.hasTarget && (trade.direction == 1 ? g_bars[index].high >= trade.target : g_bars[index].low <= trade.target))
         reason = "PW target";
      else if(trade.hasCenter && (trade.direction == 1 ? g_bars[index].low <= trade.center : g_bars[index].high >= trade.center))
         reason = "PW mean centre";
      else
      {
         string custom = CustomExitReason(trade,index);
         if(custom != "")
            reason = custom;
      }
      if(reason != "")
      {
         // An exit attempt bars same-bar re-entry even when the close is
         // rejected or needs review; a later bar may evaluate afresh.
         g_exitedThisBar[trade.ruleId] = true;
         string permission = "";
         if(CanSendOrderRequest(permission))
            ClosePositionTicket(trade.ticket,reason);
         else
            g_lastOrderError = permission;
      }
   }

   string entryPermission = "";
   if(!CanPlaceEntries(entryPermission))
      return;
   if(UseSessionCutoff)
   {
      bool sessionOpen = false;
      string sessionReason = "";
      datetime closeTime = g_bars[index].time+PeriodSeconds(g_timeframe);
      if(!SessionGate(closeTime,sessionOpen,sessionReason) || !sessionOpen)
         return;
   }

   for(int id=1; id<=72; id++)
   {
      int openPositions = CountEAPositions();
      if(g_metadataWarning || g_orderOutcomeReviewRequired || openPositions >= MaxOpenPositions)
         break;
      if(!g_requested[id] || !g_ruleReady[id] || !g_signalValid[id] || g_exitedThisBar[id] || HasOpenTradeForRule(id))
         continue;
      ulong ticket = OpenStoredSignal(id);
      if(ticket == 0 && g_metadataWarning)
         break;
   }
}

// -----------------------------------------------------------------------------
// Chart status, two-click manual close, initialization and closed-bar events
// -----------------------------------------------------------------------------
string g_buttonName = "PW72_MANUAL_CLOSE";
string g_labelName = "PW72_STATUS";
bool g_manualArmed = false;
uint g_lastHistoryRetry = 0;

bool ValidateInputs()
{
   bool valid = true;
   if(HistoryBars < 256 || HistoryBars > 2000) { Print("HistoryBars must be from 256 to 2000."); valid = false; }
   if(RiskPercent <= 0.0 || RiskPercent > 5.0) { Print("RiskPercent must be above 0 and no more than 5.");
      valid = false; }
   if(FixedLots < 0.0) { Print("FixedLots cannot be negative."); valid = false; }
   if(MaxOpenPositions < 1 || MaxOpenPositions > 10) { Print("MaxOpenPositions must be from 1 to 10."); valid = false; }
   if(DeviationPoints < 0) { Print("DeviationPoints cannot be negative."); valid = false; }
   if(BrokerUtcOffsetHours < -12 || BrokerUtcOffsetHours > 14) { Print("BrokerUtcOffsetHours must be from -12 to +14."); valid = false; }
   return valid;
}

void EnforceRegistry()
{
   for(int id=1; id<=72; id++)
   {
      bool originallyRequested = g_requested[id];
      string status = "";
      if(!g_implemented[id])
      {
         status = originallyRequested ? "FORCED OFF (input was ON)" : "FORCED OFF";
         g_requested[id] = false;
      }
      else if((g_timeframeMask[id] & g_currentTimeframeBit) == 0)
      {
         status = "implemented / NOT THIS TIMEFRAME";
         g_requested[id] = false;
      }
      else if(g_h2Blocked)
      {
         status = "implemented / H2 CATALOGUE BLOCK";
         g_requested[id] = false;
      }
      else
         status = g_requested[id] ? "implemented / REQUESTED" : "implemented / OFF";
      if(g_approximation[id])
         status += " / APPROXIMATION";
      if(PrintCatalogueOnInit || (originallyRequested && !g_implemented[id]))
         PrintFormat("Rule %02d | %s | %s | %s | min bars %d | %s",
                     id,g_ruleName[id],status,TimeframeMaskText(g_timeframeMask[id]),g_minimumBars[id],
                     g_implemented[id] ? "Research port; validate in MetaEditor/tester" : g_disabledReason[id]);
   }
}

void CreateInterface()
{
   if(ObjectFind(0,g_labelName) < 0)
      ObjectCreate(0,g_labelName,OBJ_LABEL,0,0,0);
   ObjectSetInteger(0,g_labelName,OBJPROP_CORNER,CORNER_LEFT_UPPER);
   ObjectSetInteger(0,g_labelName,OBJPROP_XDISTANCE,12);
   ObjectSetInteger(0,g_labelName,OBJPROP_YDISTANCE,12);
   ObjectSetInteger(0,g_labelName,OBJPROP_COLOR,clrDarkSlateGray);
   ObjectSetInteger(0,g_labelName,OBJPROP_BGCOLOR,clrWhite);
   ObjectSetInteger(0,g_labelName,OBJPROP_FONTSIZE,9);
   ObjectSetString(0,g_labelName,OBJPROP_FONT,"Consolas");
   ObjectSetInteger(0,g_labelName,OBJPROP_SELECTABLE,false);
   if(ShowManualCloseButton && ObjectFind(0,g_buttonName) < 0)
      ObjectCreate(0,g_buttonName,OBJ_BUTTON,0,0,0);
   if(ShowManualCloseButton)
   {
      ObjectSetInteger(0,g_buttonName,OBJPROP_CORNER,CORNER_LEFT_UPPER);
      ObjectSetInteger(0,g_buttonName,OBJPROP_XDISTANCE,12);
      ObjectSetInteger(0,g_buttonName,OBJPROP_YDISTANCE,170);
      ObjectSetInteger(0,g_buttonName,OBJPROP_XSIZE,285);
      ObjectSetInteger(0,g_buttonName,OBJPROP_YSIZE,32);
      ObjectSetInteger(0,g_buttonName,OBJPROP_COLOR,clrWhite);
      ObjectSetInteger(0,g_buttonName,OBJPROP_BGCOLOR,clrFireBrick);
      ObjectSetInteger(0,g_buttonName,OBJPROP_BORDER_COLOR,clrFireBrick);
      ObjectSetInteger(0,g_buttonName,OBJPROP_FONTSIZE,9);
      ObjectSetInteger(0,g_buttonName,OBJPROP_SELECTABLE,true);
      ObjectSetString(0,g_buttonName,OBJPROP_TEXT,"Pipwise manual close (2 clicks)");
   }
   else if(ObjectFind(0,g_buttonName) >= 0)
      ObjectDelete(0,g_buttonName);
   ChartRedraw(0);
}

void UpdateStatusLabel()
{
   if(ObjectFind(0,g_labelName) < 0)
      return;
   int openPositions = CountEAPositions();
   string terminalReason = "";
   bool terminalAllowed = CanSendTrade(terminalReason);
   string entryReason = "";
   bool entriesAllowed = CanPlaceEntries(entryReason);
   bool sessionOpen = false;
   string sessionReason = "";
   bool sessionValid = SessionGate(TimeTradeServer(),sessionOpen,sessionReason);
   if(!UseSessionCutoff)
   {
      sessionOpen = true;
      sessionReason = "session cutoff disabled by input";
      sessionValid = true;
   }
   string terminalText = terminalAllowed ? "Algo/permissions ON" : terminalReason;
   string entryText = entriesAllowed ? "ENABLED (both required gates ON)" : entryReason;
   string sessionText = !sessionValid ? "CLOCK ERROR: "+sessionReason : sessionOpen ? "OPEN" : "CLOSED: "+sessionReason;
   string text = "Pipwise 72-rule RESEARCH PORT - backtest/demo first\n";
   text += "Closed bars: "+TimeframeText(g_timeframe)+" | EA positions: "+IntegerToString(openPositions)+"\n";
   text += "Terminal: "+terminalText+"\n";
   text += "Entries: "+entryText+"\n";
   text += "Broker UTC offset: "+IntegerToString(BrokerUtcOffsetHours)+" h; confirmed: "+(ConfirmBrokerUtcOffset ? "yes" : "no")+"\n";
   text += "New York session: "+sessionText+"\n";
   if(g_orderOutcomeReviewRequired)
      text += "ORDER OUTCOME REVIEW REQUIRED: inspect Positions; reattach after review\n";
   if(g_h2Blocked)
      text += "H2 catalogue entries are BLOCKED\n";
   if(g_metadataWarning)
      text += "METADATA WARNING: new entries blocked; review open tickets\n";
   if(g_lastOrderError != "")
      text += "Last order message: "+StringSubstr(g_lastOrderError,0,90)+"\n";
   text += "No stop-loss / maxBars / time exits. Manual close needs 2 clicks.";
   ObjectSetString(0,g_labelName,OBJPROP_TEXT,text);
   if(ShowManualCloseButton && ObjectFind(0,g_buttonName) >= 0)
      ObjectSetString(0,g_buttonName,OBJPROP_TEXT,g_manualArmed ? "CONFIRM: close all Pipwise positions" : "Pipwise manual close (2 clicks)");
   ChartRedraw(0);
}

void ManualCloseAll()
{
   ulong tickets[];
   ArrayResize(tickets,0);
   int total = PositionsTotal();
   bool snapshotValid = total >= 0;
   for(int i=0; i<total; i++)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0)
      {
         snapshotValid = false;
         break;
      }
      if(PositionGetString(POSITION_SYMBOL) == _Symbol && (ulong)PositionGetInteger(POSITION_MAGIC) == MagicNumber)
      {
         int position = ArraySize(tickets);
         ArrayResize(tickets,position+1);
         tickets[position] = ticket;
      }
   }
   if(!snapshotValid)
   {
      g_metadataWarning = true;
      g_lastOrderError = "Manual close aborted: the open-position list could not be read completely; no close was attempted";
      Print(g_lastOrderError);
      g_manualArmed = false;
      g_manualArmedAt = 0;
      UpdateStatusLabel();
      return;
   }
   string permission = "";
   if(ArraySize(tickets) > 0 && !CanSendOrderRequest(permission))
      g_lastOrderError = "Manual close blocked: "+permission;
   else
      for(int i=0; i<ArraySize(tickets); i++)
         ClosePositionTicket(tickets[i],"PW manual close");
   g_manualArmed = false;
   g_manualArmedAt = 0;
   ReconcileTrades();
   UpdateStatusLabel();
   PrintFormat("Manual close requested for %d Pipwise position(s). Review any rejected order in Experts log.",ArraySize(tickets));
}

void EnsureHistory()
{
   if(g_barCount >= 2 || GetTickCount()-g_lastHistoryRetry < 30000)
      return;
   g_lastHistoryRetry = GetTickCount();
   LoadAllStudies();
   ReconcileTrades();
}

int OnInit()
{
   if(!ValidateInputs())
      return INIT_PARAMETERS_INCORRECT;
   g_timeframe = TradeTimeframe == PERIOD_CURRENT ? Period() : TradeTimeframe;
   g_currentTimeframeBit = TimeframeBit(g_timeframe);
   if(g_currentTimeframeBit == 0)
   {
      Print("TradeTimeframe must be M1, M5, M15, M30, H1, H2 or H4. D1 and unsupported custom intervals are not catalogue intervals.");
      return INIT_PARAMETERS_INCORRECT;
   }
   g_h2Blocked = g_timeframe == PERIOD_H2;
   InitializeRegistry();
   EnforceRegistry();
   LoadAllStudies();
   if(g_barCount < 2)
      Print("Closed-bar history is not ready. The EA will retry; it will not use the forming bar or backfill entries.");
   RecoverOpenPositions();
   CreateInterface();
   g_lastChartBar = iTime(_Symbol,g_timeframe,0);
   g_lastProcessedClose = iTime(_Symbol,g_timeframe,1);
   EventSetTimer(1);
   UpdateStatusLabel();
   Print("Pipwise research EA initialized. Initialization never backfills orders; only a newly observed closed bar can create an entry.");
   Print("No automatic stop-loss, maxBars or bar-time expiration. Target/mean/custom/opposite/session/manual exits only. Compile and test before use.");
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   EventKillTimer();
   ObjectDelete(0,g_buttonName);
   ObjectDelete(0,g_labelName);
   ChartRedraw(0);
}

void OnTick()
{
   EnsureHistory();
   ManageSessionCutoff();
   datetime formingBar = iTime(_Symbol,g_timeframe,0);
   if(formingBar <= 0)
      return;
   if(formingBar < g_lastChartBar)
   {
      // A history/account change is not permission to replay old signals.
      g_lastChartBar = formingBar;
      LoadAllStudies();
      ReconcileTrades();
      return;
   }
   if(formingBar == g_lastChartBar)
      return;
   g_lastChartBar = formingBar;
   ProcessClosedBar();
   UpdateStatusLabel();
}

void OnTimer()
{
   EnsureHistory();
   ManageSessionCutoff();
   if(g_manualArmed && GetTickCount()-g_manualArmedAt > 5000)
      g_manualArmed = false;
   if(GetTickCount()-g_lastStatusUpdate >= 5000)
   {
      g_lastStatusUpdate = GetTickCount();
      ReconcileTrades();
      UpdateStatusLabel();
   }
}

void OnChartEvent(const int id, const long &lparam, const double &dparam, const string &sparam)
{
   if(id != CHARTEVENT_OBJECT_CLICK || !ShowManualCloseButton || sparam != g_buttonName)
      return;
   uint now = GetTickCount();
   if(g_manualArmed && now-g_manualArmedAt <= 5000)
      ManualCloseAll();
   else
   {
      g_manualArmed = true;
      g_manualArmedAt = now;
      Print("Manual close armed. Click the same button again within five seconds to confirm; no order was sent by the first click.");
      UpdateStatusLabel();
   }
}

