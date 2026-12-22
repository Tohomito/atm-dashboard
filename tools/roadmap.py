"""Refresh data/roadmap.csv from the ATM Optimization Roadmap (monday.com board 18437816926).

Input: a JSON export of the board's items, as returned by the monday get_board_items_page tool with
includeColumns and columnIds ["color_mm8m6er", "color_mm8mmdr1", "dropdown_mm8m4zzj", "timerange_mm8m47wc", "text_mm8mwdmp"]
(Type, Status, Channel, Timeline, Business goal). Read only: this never writes to the board.

Usage: python3 -I tools/roadmap.py roadmap_export.json [repo_dir]

One row per board item that is planned or live (Idea Bank, Scheduled, Running): the Briefings view draws the
2027 overlay from it and, with data/event_fit.csv, the "Coming up" cards in Client and partner proof.
Items without a Timeline are kept, so an event whose dates are not out yet still shows as "dates to come".
"""
import csv, json, os, sys

KEEP = {"Idea Bank", "Scheduled", "Running"}
FIELDS = ["item_id", "item", "type", "status", "channel", "start", "end", "goal"]


def main(src, repo="."):
    path = os.path.join(repo, "data", "roadmap.csv")
    data = json.load(open(src))
    items = data["items"] if isinstance(data, dict) else data
    if len(items) < 50:
        sys.exit(f"Refusing to write: only {len(items)} items read. Check the export is complete (the board has 100+).")
    rows = []
    for it in items:
        cv = it.get("column_values", {})
        status = cv.get("color_mm8mmdr1") or ""
        if status not in KEEP:
            continue
        tl = cv.get("timerange_mm8m47wc") or ""
        start, _, end = tl.partition(" - ")
        rows.append({"item_id": it["id"], "item": it["name"].replace("\n", " ").strip(), "type": cv.get("color_mm8m6er") or "",
                     "status": status, "channel": (cv.get("dropdown_mm8m4zzj") or "").replace(", ", ";"),
                     "start": start.strip(), "end": (end or start).strip(), "goal": (cv.get("text_mm8mwdmp") or "").replace("\n", " ")})
    rows.sort(key=lambda r: (r["start"] or "9999", r["item"]))
    with open(path, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS, lineterminator="\n"); w.writeheader(); w.writerows(rows)
    print(f"{len(rows)} roadmap items written to {path}")


if __name__ == "__main__":
    main(*sys.argv[1:3])
