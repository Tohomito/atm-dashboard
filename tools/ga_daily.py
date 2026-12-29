"""Keep data/ga4/daily.csv: GA4 sessions by day, less email visits that look automated.

The Holiday and event weeks section (js/seasons.js) reads it to set each holiday or event week
against the same weekdays in the four weeks before.

Usage:
  python3 -I tools/ga_daily.py <pull.csv>   merge a GA4 pull (columns date,sessions; date as YYYY-MM-DD or YYYYMMDD)
  python3 -I tools/ga_daily.py              only recompute flagged_email from data/ga4/email_flags.csv

Rows in the pull replace rows for the same date; other dates are kept. flagged_email is the day's
sessions in data/ga4/email_flags.csv, so rerun this after tools/email_flags.py --write.
"""
import csv
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data/ga4/daily.csv"
FLAGS = ROOT / "data/ga4/email_flags.csv"


def main():
    rows = {}
    if OUT.exists():
        for r in csv.DictReader(OUT.open(encoding="utf-8")):
            rows[r["date"]] = int(r["sessions"])
    if len(sys.argv) > 1:
        for r in csv.DictReader(open(sys.argv[1], encoding="utf-8")):
            d = r["date"].strip()
            if len(d) == 8 and d.isdigit():
                d = f"{d[:4]}-{d[4:6]}-{d[6:]}"
            rows[d] = int(float(r["sessions"] or 0))
    flag = Counter()
    if FLAGS.exists():
        for r in csv.DictReader(FLAGS.open(encoding="utf-8")):
            flag[r["date"]] += int(float(r["sessions"] or 0))
    with OUT.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["date", "sessions", "flagged_email", "sessions_excl_flagged"])
        for d in sorted(rows):
            s, fl = rows[d], flag.get(d, 0)
            w.writerow([d, s, fl, max(0, s - fl)])
    print(f"data/ga4/daily.csv: {len(rows)} days, {min(rows)} to {max(rows)}")


if __name__ == "__main__":
    main()
