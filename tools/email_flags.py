"""Flag email-link visits that look automated (security scanners opening every link as mail arrives).

Usage: python3 -I tools/email_flags.py <pages.csv> <cities.csv> [--write]

Inputs are two GA4 pulls (Supermetrics, GAWA 489265998, America/New_York) over the same dates, for
email sources only (filter: sessionSourceMedium contains listmonk, beehiiv, owned_audience, newsletter,
email, mailmodo, optin or atm-media):
  pages.csv : date,sessionSource,sessionCampaignName,sessionManualAdContent,landingPage,sessions,userEngagementDuration
  cities.csv: date,sessionSource,landingPage,city,sessions

A group is one day, one email source and one landing page. It is flagged when all three hold:
  - 20 or more sessions;
  - under 3 seconds of engaged time per session on average;
  - half or more of the sessions with a known city come from towns that host cloud data centers
    (DATA_CENTER_TOWNS below: Amazon, Google and Microsoft regions, where mail security scanners run).
Scanners open every link within minutes of delivery, so flagged groups also bunch into one hour;
the hour is not needed for the rule, and the README notes it as supporting evidence.

With --write, rewrites data/ga4/email_flags.csv (date,source,campaign,content,landing_page,sessions,
avg_secs,datacenter_share) for the dates the inputs cover, keeping rows for other dates. It never
changes data/ga4/email_sources.csv, which people edit by hand to record the probable source of a burst.
"""
import csv
import os
import sys
from collections import Counter, defaultdict

DATA_CENTER_TOWNS = {
    # Amazon Web Services
    "ashburn", "boardman", "hilliard", "dublin",
    # Google Cloud
    "council bluffs", "the dalles", "moncks corner", "pryor", "lenoir", "midlothian",
    # Microsoft Azure
    "moses lake", "quincy", "des moines", "west des moines", "san antonio", "cheyenne", "boydton",
    "san jose", "santa clara",
    # Europe and Asia
    "amsterdam", "frankfurt am main", "singapore",
}
MIN_SESSIONS, MAX_SECS, MIN_DC = 20, 3.0, 0.5
OUT = "data/ga4/email_flags.csv"
COLS = ["date", "source", "campaign", "content", "landing_page", "sessions", "avg_secs", "datacenter_share"]


def num(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return 0.0


def read(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def flags(pages, cities):
    g = defaultdict(lambda: {"s": 0.0, "e": 0.0, "camp": Counter(), "cont": Counter()})
    for r in pages:
        k = (r["date"], r["sessionSource"], r["landingPage"])
        s = num(r["sessions"])
        g[k]["s"] += s
        g[k]["e"] += num(r["userEngagementDuration"])
        g[k]["camp"][r["sessionCampaignName"]] += s
        g[k]["cont"][r["sessionManualAdContent"]] += s
    dc, known = defaultdict(float), defaultdict(float)
    for r in cities:
        k = (r["date"], r["sessionSource"], r["landingPage"])
        city = (r["city"] or "").strip().lower()
        if city in ("", "(not set)"):
            continue
        known[k] += num(r["sessions"])
        if city in DATA_CENTER_TOWNS:
            dc[k] += num(r["sessions"])
    out = []
    for k, v in g.items():
        if v["s"] < MIN_SESSIONS or k[2] in ("", "(not set)"):
            continue
        avg = v["e"] / v["s"]
        share = dc[k] / known[k] if known[k] else 0.0
        if avg < MAX_SECS and share >= MIN_DC:
            out.append({"date": k[0], "source": k[1], "campaign": v["camp"].most_common(1)[0][0],
                        "content": v["cont"].most_common(1)[0][0], "landing_page": k[2],
                        "sessions": int(v["s"]), "avg_secs": round(avg, 1), "datacenter_share": round(share, 2)})
    return sorted(out, key=lambda r: (r["date"], r["source"], r["landing_page"]))


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(args) != 2:
        sys.exit(__doc__)
    pages, cities = read(args[0]), read(args[1])
    rows = flags(pages, cities)
    dates = {r["date"] for r in pages}
    by_src = Counter()
    for r in rows:
        by_src[r["source"]] += r["sessions"]
    print(f"{len(rows)} flagged groups, {sum(by_src.values())} sessions: " + ", ".join(f"{s} {n}" for s, n in by_src.most_common()))
    if "--write" in sys.argv:
        keep = [r for r in (read(OUT) if os.path.exists(OUT) else []) if r["date"] not in dates]
        allrows = sorted(keep + rows, key=lambda r: (r["date"], r["source"], r["landing_page"]))
        with open(OUT, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=COLS)
            w.writeheader()
            w.writerows(allrows)
        print(f"{OUT}: {len(allrows)} rows")
    else:
        for r in rows:
            print(r)


if __name__ == "__main__":
    main()
