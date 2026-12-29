#!/usr/bin/env python3
"""Build and verify the source-only Pipwise MetaTrader download package."""

from pathlib import Path
import csv
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]
DOWNLOADS = ROOT / "public" / "downloads"
PACKAGE = DOWNLOADS / "Pipwise_MetaTrader_EA_Package.zip"
FILES = (
    "Pipwise_72_Rule_Research_EA.mq5",
    "Pipwise_72_Rule_Catalogue.csv",
    "Pipwise_MetaTrader_Installation_Guide.html",
    "Pipwise_MetaTrader_Installation_Guide.md",
    "START_HERE_VALIDATION_STATUS.txt",
)


def main() -> None:
    for name in FILES:
        path = DOWNLOADS / name
        if not path.is_file() or path.stat().st_size == 0:
            raise RuntimeError(f"Missing or empty download input: {name}")

    with (DOWNLOADS / FILES[1]).open(encoding="utf-8", newline="") as handle:
        rows = list(csv.DictReader(handle))
    if len(rows) != 72 or [int(row["rule_id"]) for row in rows] != list(range(1, 73)):
        raise RuntimeError("The catalogue must contain exactly rules 1 through 72")

    source = (DOWNLOADS / FILES[0]).read_text(encoding="utf-8")
    if len(re.findall(r"^\s*SetRule\(\d+,", source, re.MULTILINE)) != 72:
        raise RuntimeError("The MQ5 registry must contain exactly 72 rows")

    guide = (DOWNLOADS / FILES[2]).read_text(encoding="utf-8")
    guide_ids = [int(value) for value in re.findall(r"<tr>\s*<td[^>]*>(\d+)</td>", guide)]
    if guide_ids != list(range(1, 73)):
        raise RuntimeError("The HTML guide must contain all 72 catalogue rows")
    if "Source-only research delivery." not in guide:
        raise RuntimeError("The guide is missing its source-only validation warning")

    temporary = PACKAGE.with_suffix(".zip.tmp")
    try:
        with zipfile.ZipFile(temporary, "w", compression=zipfile.ZIP_STORED) as archive:
            for name in FILES:
                archive.write(DOWNLOADS / name, arcname=name)
        with zipfile.ZipFile(temporary) as archive:
            if archive.namelist() != list(FILES):
                raise RuntimeError("ZIP entry list differs from the promised package contents")
            if archive.testzip() is not None:
                raise RuntimeError("ZIP CRC verification failed")
            for name in FILES:
                if archive.read(name) != (DOWNLOADS / name).read_bytes():
                    raise RuntimeError(f"ZIP content differs from source file: {name}")
            if any(name.lower().endswith(".ex5") for name in archive.namelist()):
                raise RuntimeError("An EX5 must not be included in this source-only package")
        temporary.replace(PACKAGE)
    finally:
        if temporary.exists():
            temporary.unlink()

    print(f"Verified {PACKAGE.name}: {len(FILES)} files, {PACKAGE.stat().st_size} bytes, CRC and byte equality OK")


if __name__ == "__main__":
    main()
