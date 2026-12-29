#!/usr/bin/env python3
"""Static delimiter and call-arity audit for the Pipwise MQL5 source.

This is not an MQL5 compiler and does not validate broker runtime behavior.
"""

from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "public" / "downloads" / "Pipwise_72_Rule_Research_EA.mq5"
RETURN_TYPES = "bool|void|int|double|string|ulong|datetime|long|uint"
KEYWORDS = {"if", "for", "while", "switch", "return", "sizeof", "catch"}
VARIADIC = {"Print", "PrintFormat", "StringFormat"}
BUILTINS = {
    "AccountInfoDouble": (1, 2), "AccountInfoInteger": (1, 2),
    "ArrayCopy": (2, 3, 4, 5), "ArrayInitialize": (2,), "ArrayResize": (2,),
    "ArraySetAsSeries": (2,), "ArraySize": (1,), "ArraySort": (1,),
    "ChartRedraw": (0, 1), "CopyRates": (5,), "EnumToString": (1,),
    "EventKillTimer": (0,), "EventSetTimer": (1,), "GetLastError": (0,),
    "GetTickCount": (0,), "GlobalVariableCheck": (1,), "GlobalVariableDel": (1,),
    "GlobalVariableGet": (1,), "GlobalVariableSet": (2,),
    "HistoryDealGetDouble": (2, 3), "HistoryDealGetInteger": (2, 3),
    "HistoryDealGetString": (2, 3), "HistoryDealGetTicket": (1,),
    "HistoryDealsTotal": (0,), "HistorySelectByPosition": (1,),
    "IntegerToString": (1,), "MQLInfoInteger": (1,), "MathAbs": (1,),
    "MathCeil": (1,), "MathFloor": (1,), "MathIsValidNumber": (1,),
    "MathMax": (2,), "MathMin": (2,), "MathSqrt": (1,),
    "NormalizeDouble": (2,), "ObjectCreate": tuple(range(6, 65, 2)),
    "ObjectDelete": (1, 2), "ObjectFind": (1, 2), "ObjectSetInteger": (4,),
    "ObjectSetString": (4,), "OrderCalcProfit": (6,), "OrderSend": (2,),
    "Period": (0,), "PeriodSeconds": (1,), "PositionGetDouble": (1, 2),
    "PositionGetInteger": (1, 2), "PositionGetString": (1, 2),
    "PositionGetTicket": (1,), "PositionSelectByTicket": (1,), "PositionsTotal": (0,),
    "ResetLastError": (0,), "StringGetCharacter": (2,), "StringSplit": (3,),
    "StringSubstr": (2, 3), "StringToInteger": (1,), "StructToTime": (1,),
    "SymbolInfoDouble": (2, 3), "TerminalInfoInteger": (1, 2),
    "TimeCurrent": (0, 1), "TimeToStruct": (2,), "TimeTradeServer": (0, 1),
    "ZeroMemory": (1,), "iTime": (3,),
}


def mask_source(source: str) -> str:
    out = []
    i = 0
    state = "code"
    while i < len(source):
        char = source[i]
        nxt = source[i + 1] if i + 1 < len(source) else ""
        if state == "code":
            if char == "/" and nxt == "/":
                state = "line"; out.extend("  "); i += 2; continue
            if char == "/" and nxt == "*":
                state = "block"; out.extend("  "); i += 2; continue
            if char == '"':
                state = "string"; out.append(" "); i += 1; continue
            if char == "'":
                state = "char"; out.append(" "); i += 1; continue
            out.append(char); i += 1; continue
        if state == "line":
            if char == "\n":
                state = "code"; out.append("\n")
            else:
                out.append(" ")
            i += 1; continue
        if state == "block":
            if char == "*" and nxt == "/":
                state = "code"; out.extend("  "); i += 2
            else:
                out.append("\n" if char == "\n" else " "); i += 1
            continue
        quote = '"' if state == "string" else "'"
        if char == "\\":
            out.extend("  "); i += 2; continue
        if char == quote:
            state = "code"
        out.append("\n" if char == "\n" else " "); i += 1
    if state in {"block", "string", "char"}:
        raise ValueError(f"Unterminated {state}")
    return "".join(out)


def closing_paren(text: str, opening: int) -> int | None:
    depth = 0
    for index in range(opening, len(text)):
        if text[index] == "(":
            depth += 1
        elif text[index] == ")":
            depth -= 1
            if depth == 0:
                return index
    return None


def argument_count(parameters: str) -> int:
    parameters = parameters.strip()
    if not parameters:
        return 0
    count = 1
    level = 0
    for char in parameters:
        if char in "([{":
            level += 1
        elif char in ")]}":
            level -= 1
        elif char == "," and level == 0:
            count += 1
    return count


def check_delimiters(clean: str) -> list[str]:
    stack = []
    pairs = {")": "(", "]": "[", "}": "{"}
    line = 1
    errors = []
    for char in clean:
        if char == "\n":
            line += 1
        elif char in "([{":
            stack.append((char, line))
        elif char in ")]}":
            if not stack or stack[-1][0] != pairs[char]:
                errors.append(f"Delimiter {char} at line {line} does not match {stack[-1] if stack else None}")
                break
            stack.pop()
    errors.extend(f"Unclosed {char} from line {line}" for char, line in stack)
    return errors


def audit(source: str) -> list[str]:
    clean = mask_source(source)
    errors = check_delimiters(clean)
    definitions = {}
    definition_spans = []
    pattern = re.compile(rf"(?m)^(?:{RETURN_TYPES})\s+([A-Za-z_]\w*)\s*\(")
    for match in pattern.finditer(clean):
        name = match.group(1)
        opening = clean.find("(", match.start(1))
        closing = closing_paren(clean, opening)
        if closing is None:
            errors.append(f"Unclosed definition parameter list: {name}")
            continue
        after = closing + 1
        while after < len(clean) and clean[after].isspace():
            after += 1
        if after >= len(clean) or clean[after] != "{":
            continue
        definitions[name] = argument_count(clean[opening + 1:closing])
        definition_spans.append((match.start(), after + 1))

    calls = []
    for match in re.finditer(r"\b([A-Za-z_]\w*)\s*\(", clean):
        name = match.group(1)
        start = match.start(1)
        if name in KEYWORDS or any(left <= start < right for left, right in definition_spans):
            continue
        opening = clean.find("(", start)
        closing = closing_paren(clean, opening)
        if closing is None:
            errors.append(f"Unclosed call to {name} at line {clean.count(chr(10), 0, start) + 1}")
            continue
        calls.append((name, argument_count(clean[opening + 1:closing]), clean.count("\n", 0, start) + 1))

    for name, actual, line in calls:
        if name in definitions:
            expected = definitions[name]
            if actual != expected:
                errors.append(f"Line {line}: {name} received {actual} args; definition requires {expected}")
        elif name in VARIADIC:
            continue
        elif name in BUILTINS:
            if actual not in BUILTINS[name]:
                errors.append(f"Line {line}: {name} received {actual} args; expected one of {BUILTINS[name]}")
        else:
            errors.append(f"Line {line}: no arity definition for external call {name}/{actual}")

    user_calls = sum(name in definitions for name, _, _ in calls)
    external_calls = len(calls) - user_calls
    print(f"Definitions: {len(definitions)}; user calls: {user_calls}; external calls: {external_calls}")
    print(f"Delimiter errors: {len(check_delimiters(clean))}; total audit issues: {len(errors)}")
    return errors


def main() -> int:
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else SOURCE
    errors = audit(path.read_text(encoding="utf-8"))
    for error in errors:
        print(error, file=sys.stderr)
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
