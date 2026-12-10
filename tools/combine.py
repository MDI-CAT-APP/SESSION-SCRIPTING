#!/usr/bin/env python3
"""Combine Session Script CSV exports into one Excel summary.

Each phone exports one CSV per session, with the same columns:

    session, observer, room_speakers, segment_type, start,
    duration_seconds, group_size, group_size_avg, note

Older exports may still include a per-activity end column. Newer exports
omit it and repeat session_end on every row. Duration is enough either way.

This tool reads every CSV in a folder and writes one summary workbook
(a CSV that Excel opens). It does not need any packages beyond Python 3.

Usage:
    python3 tools/combine.py /path/to/csv-folder
    python3 tools/combine.py /path/to/csv-folder -o /path/to/session-script-summary.csv
"""

from __future__ import annotations

import argparse
import csv
import sys
from collections import defaultdict
from datetime import datetime, timedelta
from pathlib import Path

COLUMNS = [
    "section",
    "session",
    "observer",
    "estimated_participants",
    "average_left_right_away_pct",
    "average_stayed_talking_pct",
    "room_name",
    "room_layout",
    "planned_length_min",
    "session_end",
    "room_speakers",
    "source_file",
    "segment_type",
    "count",
    "total_duration_seconds",
    "average_duration_seconds",
    "share_of_time_percent",
    "average_group_size",
    "plenary_count",
    "session_total_seconds",
    "engagement",
    "passive_min",
    "active_min",
    "interactive_min",
    "unclassified_min",
    "planned_start",
    "participants_end",
    "session_format",
    "conference_name",
    "predefined_format",
    "location",
    "loud_music",
    "planned_end",
    "session_start",
    "start_delay_min",
    "end_delay_min",
]

REQUIRED = {
    "session",
    "observer",
    "room_speakers",
    "segment_type",
    "start",
    "duration_seconds",
    "note",
}

SEGMENT_TYPES = [
    "Introduction",
    "Presentation",
    "Interview",
    "Conversations (CAT)",
    "Participant question",
    "Q&A",
    "Plenary feedback",
    "Survey",
    "Vote: with device",
    "Vote: show of hands",
    "Panel",
    "Panel interview",
    "Panel discussion",
    "Panel debate",
    "Game",
    "Game solo",
    "Game in groups",
    "Physical activity",
    "Watch video",
    "Eating",
    "Drinking",
    "Dancing",
    "Dancing / DJ",
    "Live performance",
    "Closing remarks",
    "Writing",
    "Reading",
    "Drawing",
    "Drawing solo",
    "Drawing in groups",
    "Other activity",
]

BUCKETS = [
    ("Presentation (incl. introduction, closing remarks)", ["Introduction", "Presentation", "Closing remarks"]),
    ("Conversations (CAT)", ["Conversations (CAT)", "Conversations About the Topic (CAT)", "Conversation"]),
    ("Plenary feedback", ["Plenary feedback", "Participants feedback plenary", "Participants feedback", "Participant feedback", "Feedback"]),
    ("Q&A (incl. participant questions)", ["Q&A", "Participant question"]),
    ("Survey", ["Survey"]),
    ("Vote: with device", ["Vote: with device"]),
    ("Vote: show of hands", ["Vote: show of hands"]),
    ("Other", ["Other activity", "Other: Drawing", "Drawing", "Drawing solo", "Drawing in groups", "Writing", "Reading", "Panel", "Panel interview", "Panel discussion", "Panel debate", "Interview", "Game", "Game solo", "Game in groups", "Physical activity", "Watch video", "Eating", "Drinking", "Dancing", "Dancing / DJ", "Live performance"]),
]


def canonical_segment_type(row: dict[str, str]) -> str:
    """Old Drawing rows, and Other activity labelled Drawing, stay readable."""
    name = (row.get("segment_type") or "").strip()
    note = (row.get("note") or "").strip()
    if name in {"Conversation", "Conversations (CAT)", "Conversations About the Topic (CAT)"}:
        return "Conversations (CAT)"
    if name in {"Feedback", "Participant feedback", "Participants feedback", "Participants feedback plenary", "Plenary feedback"}:
        return "Plenary feedback"
    if name in {"Writing", "Reading", "Drawing"}:
        return name
    if name in {"Dancing", "Dancing / DJ"}:
        return "Dancing / DJ"
    if name == "Other: Drawing":
        return "Drawing"
    if name == "Other activity":
        head = activity_head(note)
        if head in {"writing", "typing text on device"}:
            return "Writing"
        if head == "reading":
            return "Reading"
        if head == "drawing":
            return "Drawing"
    return name


ENGAGEMENT_NAMES = ("Passive", "Active", "Interactive", "Unclassified")
_ENGAGEMENT_CANON = {name.lower(): name for name in ENGAGEMENT_NAMES}
_PASSIVE_NAMES = {
    "panel",
    "panel interview",
    "interview",
    "panel discussion",
    "panel debate",
    "watch video",
    "eating",
    "drinking",
    "introduction",
    "presentation",
    "presentations",
    "participant question",
    "question from a participant",
    "q&a",
    "closing remarks",
    "feedback",
    "participant feedback",
    "participants feedback",
    "participants feedback plenary",
    "plenary feedback",
}
_INTERACTIVE_NAMES = {
    "conversation",
    "conversations (cat)",
    "conversations about the topic (cat)",
}
_ACTIVE_HEADS = {"drawing", "drawing solo", "drawing in groups", "game", "game solo", "game in groups", "physical activity", "voting", "vote", "survey", "other: drawing", "typing text on device", "writing", "reading", "dancing", "dancing / dj"}
_PASSIVE_HEADS = {"watching a video", "watch video", "panel discussion / panel debate", "panel", "panel discussion", "panel interview", "panel debate", "eating", "drinking"}


def activity_head(text: str) -> str:
    return (text or "").strip().lower().split(" - ")[0].strip()


def classify_activity(name: str, note: str) -> str:
    """Same engagement mapping as the phone app. Used when a CSV has no engagement column."""
    key = (name or "").strip().lower()
    if key in {"vote: show of hands", "vote: with device"}:
        return "Active"
    if key in _PASSIVE_NAMES:
        return "Passive"
    if key in _INTERACTIVE_NAMES:
        return "Interactive"
    label = note
    if key.startswith("other activity:"):
        label = name.split(":", 1)[1]
    heads = {activity_head(key), activity_head(label), activity_head(note)}
    if heads & _PASSIVE_HEADS:
        return "Passive"
    if heads & _ACTIVE_HEADS or key in _ACTIVE_HEADS:
        return "Active"
    return "Unclassified"


def engagement_for(row: dict[str, str]) -> str:
    if (row.get("segment_type") or "").strip().lower() in {"vote: show of hands", "vote: with device"}:
        return "Active"
    explicit = _ENGAGEMENT_CANON.get((row.get("engagement") or "").strip().lower())
    if explicit:
        return explicit
    return classify_activity(row.get("segment_type") or "", row.get("note") or "")


def format_minutes(seconds: int) -> str:
    if seconds <= 0:
        return "0"
    text = f"{seconds / 60:.2f}".rstrip("0").rstrip(".")
    return text or "0"


def bucket_for(segment_type: str) -> str:
    for label, types in BUCKETS:
        if segment_type in types:
            return label
    return "Other"


def norm_header(name: str | None) -> str:
    return (name or "").strip().lstrip("\ufeff").lower()


def parse_stamp(value: str) -> datetime | None:
    text = (value or "").strip()
    if not text:
        return None
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%dT%H:%M"):
        try:
            return datetime.strptime(text, fmt)
        except ValueError:
            continue
    return None


def activity_end(row: dict[str, str]) -> datetime | None:
    """Per-activity end from an older end column, or from start plus duration."""
    explicit = parse_stamp(row.get("end") or "")
    if explicit is not None:
        return explicit
    start = parse_stamp(row.get("start") or "")
    seconds = parse_seconds(row.get("duration_seconds") or "")
    if start is None or seconds is None:
        return None
    return start + timedelta(seconds=seconds)


def row_seconds(row: dict[str, str]) -> int | None:
    seconds = parse_seconds(row.get("duration_seconds") or "")
    if seconds is not None:
        return seconds
    start = parse_stamp(row.get("start") or "")
    end = parse_stamp(row.get("end") or "")
    if start is None or end is None:
        return None
    delta = int(round((end - start).total_seconds()))
    return delta if delta >= 0 else None


def session_end_from_rows(rows: list[dict[str, str]]) -> str:
    """Repeated session end. Older files without the column use the latest activity end."""
    if any("session_end" in row for row in rows):
        for row in rows:
            text = (row.get("session_end") or "").strip()
            if text:
                return text
        return ""
    latest: datetime | None = None
    for row in rows:
        end = activity_end(row)
        if end is not None and (latest is None or end > latest):
            latest = end
    if latest is None:
        return ""
    return latest.strftime("%Y-%m-%d %H:%M:%S")


def parse_seconds(value: str) -> int | None:
    text = (value or "").strip()
    if not text:
        return None
    try:
        seconds = int(round(float(text)))
    except ValueError:
        return None
    if seconds < 0:
        return None
    return seconds


def parse_group(value: str) -> int | None:
    text = (value or "").strip()
    if not text:
        return None
    try:
        size = int(round(float(text)))
    except ValueError:
        return None
    if size < 1:
        return None
    return size


def average_seconds(total: int, count: int) -> str:
    if count <= 0:
        return ""
    return str(int(round(total / count)))


def average_group(values: list[int]) -> str:
    if not values:
        return ""
    number = sum(values) / len(values)
    text = f"{number:.2f}".rstrip("0").rstrip(".")
    return text or "0"


def share_percents(parts: list[int], whole: int) -> list[str]:
    """One-decimal percentages that sum to 100.0 when the parts sum to whole."""
    if whole <= 0 or not parts:
        return ["" for _ in parts]
    floors: list[int] = []
    order: list[tuple[float, int, int]] = []
    used = 0
    for index, part in enumerate(parts):
        exact = (part * 1000) / whole
        base = int(exact)  # floor for non-negative values
        floors.append(base)
        used += base
        order.append((exact - base, part, index))
    left = 1000 - used
    order.sort(key=lambda item: (item[0], item[1]), reverse=True)
    guard = 0
    while left > 0 and order and guard < 5000:
        floors[order[guard % len(order)][2]] += 1
        left -= 1
        guard += 1
    guard = 0
    while left < 0 and order and guard < 5000:
        index = order[-(guard % len(order) + 1)][2]
        if floors[index] > 0:
            floors[index] -= 1
            left += 1
        guard += 1
    return [f"{tenth / 10:.1f}" for tenth in floors]


def read_export(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        return _rows_from_reader(reader)


def _rows_from_reader(reader: csv.DictReader) -> list[dict[str, str]]:
    if not reader.fieldnames:
        raise ValueError("missing header")
    headers = {norm_header(name) for name in reader.fieldnames}
    # Older exports may include closing_mixed and a per-activity end column.
    # conversation_topic_task, room_layout, planned_length_min, session_end, engagement, planned_start, planned_end, session_start, start_delay_min, end_delay_min, participants_end, session_format, conference_name, predefined_format, location, and loud_music may be present or absent. None of these is required.
    if not REQUIRED.issubset(headers) or not ({"group_size", "group_size_avg"} & headers):
        raise ValueError("not a Session Script export")
    rows: list[dict[str, str]] = []
    for raw in reader:
        item = {norm_header(key): (value or "").strip() for key, value in raw.items() if key}
        if not item.get("segment_type"):
            continue
        rows.append(item)
    return rows


def blank_row() -> dict[str, str]:
    return {column: "" for column in COLUMNS}


class Bucket:
    def __init__(self) -> None:
        self.count = 0
        self.seconds = 0
        self.groups: list[int] = []
        self.plenary = 0

    def add(self, seconds: int, group: int | None, plenary: bool = False) -> None:
        self.count += 1
        self.seconds += seconds
        if group is not None:
            self.groups.append(group)
        if plenary:
            self.plenary += 1


PLENARY_WORDS = {"plenary", "whole room", "plenary/whole room"}


def room_name_from_rows(rows: list[dict[str, str]]) -> str:
    for row in rows:
        name = (row.get("room_name") or "").strip()
        if name:
            return name
    return ""


def format_pct(value: float | None) -> str:
    if value is None:
        return ""
    text = f"{value:.1f}".rstrip("0").rstrip(".")
    return text or "0"


def left_pct_from_rows(rows: list[dict[str, str]]) -> float | None:
    """One left-right-away percent for the session. '-' means the slider was not moved."""
    for row in rows:
        raw = (row.get("left_right_away_pct") or "").strip()
        if not raw or raw in {"-", "—"}:
            continue
        try:
            value = float(raw)
        except ValueError:
            continue
        if 0 <= value <= 100:
            return value
    return None


def planned_length_from_rows(rows: list[dict[str, str]]) -> str:
    """Repeated planned length in minutes. Missing on older CSVs."""
    for row in rows:
        raw = (row.get("planned_length_min") or "").strip()
        if not raw:
            continue
        try:
            minutes = int(round(float(raw)))
        except ValueError:
            continue
        if minutes > 0:
            return str(minutes)
    return ""


def predefined_format_from_rows(rows: list[dict[str, str]]) -> str:
    """Pre-defined session format. Missing on older CSVs."""
    for row in rows:
        text = (row.get("predefined_format") or "").strip()
        if text:
            return text
    return ""


def loud_music_marked(row: dict[str, str]) -> bool:
    """True when this activity row was ticked Loud music. Missing on older CSVs."""
    return (row.get("loud_music") or "").strip().lower() in {"yes", "y", "true", "1", "loud music"}


def loud_music_count(rows: list[dict[str, str]], segment_type: str | None = None) -> str:
    """How many activity rows were marked loud. Blank when none. Older files count as none."""
    count = 0
    for row in rows:
        if not loud_music_marked(row):
            continue
        if segment_type is not None and canonical_segment_type(row) != segment_type:
            continue
        count += 1
    return str(count) if count else ""


def location_from_rows(rows: list[dict[str, str]]) -> str:
    """Region. Missing on older CSVs."""
    for row in rows:
        text = (row.get("location") or "").strip()
        if text:
            return text
    return ""


def conference_name_from_rows(rows: list[dict[str, str]]) -> str:
    """Conference name. Missing on older CSVs."""
    for row in rows:
        text = (row.get("conference_name") or "").strip()
        if text:
            return text
    return ""


def session_format_from_rows(rows: list[dict[str, str]]) -> str:
    """Panel, serial, or closing-panel format. Missing on older CSVs. An older end-panel label is accepted."""
    allowed = {
        "Panel": "Panel",
        "Serial presentations": "Serial presentations",
        "Presentations plus end panel": "Presentations plus closing-panel",
        "Presentations plus closing-panel": "Presentations plus closing-panel",
    }
    for row in rows:
        text = (row.get("session_format") or "").strip()
        if text in allowed:
            return allowed[text]
    return ""


def planned_start_from_rows(rows: list[dict[str, str]]) -> str:
    """Planned session start, including the date. Missing on older CSVs."""
    return first_filled(rows, "planned_start")


def first_filled(rows: list[dict[str, str]], key: str) -> str:
    """First non-empty cell. Older files that omit the column stay empty."""
    for row in rows:
        text = (row.get(key) or "").strip()
        if text:
            return text
    return ""


def canonical_room_layout(text: str) -> str:
    """Map the removed large-round explanation, and the old Dinner tables name, onto one label."""
    renames = {
        "large round tables": "Large Round (dinner) Tables",
        "dinner tables": "Large Round (dinner) Tables",
    }
    parts = []
    for part in (text or "").split(","):
        item = part.strip()
        if not item:
            continue
        if item.lower().startswith("other (") and item.endswith(")"):
            inner = item[7:-1].strip()
            item = renames.get(inner.lower(), "Other (" + inner + ")")
        else:
            item = renames.get(item.lower(), item)
        if item not in parts:
            parts.append(item)
    return ", ".join(parts)


def room_layout_from_rows(rows: list[dict[str, str]]) -> str:
    """Repeated room layout text. Missing on older CSVs."""
    for row in rows:
        text = canonical_room_layout(row.get("room_layout") or "")
        if text:
            return text
    return ""


def whole_count(raw: str) -> str:
    text = (raw or "").strip()
    if not text:
        return ""
    try:
        count = int(round(float(text)))
    except ValueError:
        return ""
    if count < 0:
        return ""
    return str(count)


def participants_from_rows(rows: list[dict[str, str]]) -> str:
    for row in rows:
        count = whole_count(row.get("estimated_participants") or "")
        if count:
            return count
    return ""


def participants_end_from_rows(rows: list[dict[str, str]]) -> str:
    """End-of-session count. Missing on older CSVs that only have the setup estimate."""
    for row in rows:
        count = whole_count(row.get("participants_end") or "")
        if count:
            return count
    return ""


def group_from_row(row: dict[str, str]) -> tuple[int | None, bool]:
    avg = (row.get("group_size_avg") or "").strip().lower()
    if avg in PLENARY_WORDS:
        return None, True
    if avg:
        size = parse_group(avg)
        if size is not None:
            return size, False
    return parse_group(row.get("group_size") or ""), False


def ordered_types(found: dict[str, Bucket]) -> list[str]:
    known = [name for name in SEGMENT_TYPES if name in found]
    extra = sorted(name for name in found if name not in SEGMENT_TYPES)
    return known + extra


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Combine Session Script CSV exports into one summary spreadsheet."
    )
    parser.add_argument("folder", type=Path, help="Folder of CSV files exported from Session Script")
    parser.add_argument(
        "-o",
        "--output",
        type=Path,
        help="Summary CSV to write (default: <folder>/session-script-summary.csv)",
    )
    args = parser.parse_args(argv)
    folder = args.folder
    if not folder.is_dir():
        print(f"Folder not found: {folder}", file=sys.stderr)
        return 1
    output = args.output or (folder / "session-script-summary.csv")

    paths = sorted(
        path
        for path in folder.iterdir()
        if path.is_file()
        and path.suffix.lower() == ".csv"
        and not path.name.startswith(".")
        and path.resolve() != output.resolve()
    )
    if not paths:
        print(f"No CSV files in {folder}", file=sys.stderr)
        return 1

    sessions: list[dict[str, object]] = []
    skipped: list[str] = []
    for path in paths:
        try:
            rows = read_export(path)
        except (OSError, UnicodeDecodeError, ValueError, csv.Error) as exc:
            skipped.append(f"{path.name} ({exc})")
            continue
        if not rows:
            skipped.append(f"{path.name} (no activity rows)")
            continue
        grouped: dict[tuple[str, str, str], list[dict[str, str]]] = defaultdict(list)
        for row in rows:
            key = (row.get("session", ""), row.get("observer", ""), row.get("room_speakers", ""))
            grouped[key].append(row)
        for (title, observer, room), group_rows in grouped.items():
            sessions.append(
                {
                    "title": title,
                    "observer": observer,
                    "room": room,
                    "participants": participants_from_rows(group_rows),
                    "participants_end": participants_end_from_rows(group_rows),
                    "left_pct": left_pct_from_rows(group_rows),
                    "room_name": room_name_from_rows(group_rows),
                    "room_layout": room_layout_from_rows(group_rows),
                    "planned_length_min": planned_length_from_rows(group_rows),
                    "session_end": session_end_from_rows(group_rows),
                    "planned_start": planned_start_from_rows(group_rows),
                    "planned_end": first_filled(group_rows, "planned_end"),
                    "session_start": first_filled(group_rows, "session_start"),
                    "start_delay_min": first_filled(group_rows, "start_delay_min"),
                    "end_delay_min": first_filled(group_rows, "end_delay_min"),
                    "session_format": session_format_from_rows(group_rows),
                    "conference_name": conference_name_from_rows(group_rows),
                    "predefined_format": predefined_format_from_rows(group_rows),
                    "location": location_from_rows(group_rows),
                    "loud_music": loud_music_count(group_rows),
                    "source": path.name,
                    "rows": group_rows,
                }
            )

    if not sessions:
        print("No Session Script CSV exports were found.", file=sys.stderr)
        for line in skipped:
            print(f"Skipped {line}", file=sys.stderr)
        return 2

    overall: dict[str, Bucket] = defaultdict(Bucket)
    overall_buckets: dict[str, Bucket] = defaultdict(Bucket)
    grand_seconds = 0
    grand_groups: list[int] = []
    grand_plenary = 0
    left_pcts: list[float] = []
    grand_engagement = {name: 0 for name in ENGAGEMENT_NAMES}
    session_stats = []

    for session in sessions:
        by_type: dict[str, Bucket] = defaultdict(Bucket)
        by_bucket: dict[str, Bucket] = defaultdict(Bucket)
        total = 0
        groups: list[int] = []
        plenary_count = 0
        engagement_seconds = {name: 0 for name in ENGAGEMENT_NAMES}
        engagement_by_type: dict[str, set[str]] = defaultdict(set)
        for row in session["rows"]:  # type: ignore[index]
            seconds = row_seconds(row)
            if seconds is None:
                continue
            segment_type = canonical_segment_type(row)
            kind = engagement_for(row)
            engagement_seconds[kind] += seconds
            grand_engagement[kind] += seconds
            engagement_by_type[segment_type].add(kind)
            group, plenary = group_from_row(row)
            by_type[segment_type].add(seconds, group, plenary)
            by_bucket[bucket_for(segment_type)].add(seconds, group, plenary)
            overall[segment_type].add(seconds, group, plenary)
            overall_buckets[bucket_for(segment_type)].add(seconds, group, plenary)
            total += seconds
            if group is not None:
                groups.append(group)
                grand_groups.append(group)
            if plenary:
                plenary_count += 1
                grand_plenary += 1
        grand_seconds += total
        left_pct = session.get("left_pct")
        if isinstance(left_pct, (int, float)):
            left_pcts.append(float(left_pct))
        session_stats.append(
            {
                "title": session["title"],
                "observer": session["observer"],
                "room": session["room"],
                "participants": session["participants"],
                "participants_end": session.get("participants_end", ""),
                "left_pct": left_pct if isinstance(left_pct, (int, float)) else None,
                "room_name": session.get("room_name", ""),
                "room_layout": session.get("room_layout", ""),
                "planned_length_min": session.get("planned_length_min", ""),
                "session_end": session.get("session_end", ""),
                "planned_start": session.get("planned_start", ""),
                "planned_end": session.get("planned_end", ""),
                "session_start": session.get("session_start", ""),
                "start_delay_min": session.get("start_delay_min", ""),
                "end_delay_min": session.get("end_delay_min", ""),
                "session_format": session.get("session_format", ""),
                "conference_name": session.get("conference_name", ""),
                "predefined_format": session.get("predefined_format", ""),
                "location": session.get("location", ""),
                "loud_music": session.get("loud_music", ""),
                "rows": session["rows"],
                "source": session["source"],
                "total": total,
                "groups": groups,
                "plenary": plenary_count,
                "by_type": by_type,
                "count": sum(bucket.count for bucket in by_type.values()),
                "engagement_seconds": engagement_seconds,
                "engagement_by_type": engagement_by_type,
            }
        )

    rows_out: list[dict[str, str]] = []

    def add(section: str, **values: object) -> None:
        row = blank_row()
        row["section"] = section
        for key, value in values.items():
            row[key] = "" if value is None else str(value)
        rows_out.append(row)

    type_names = ordered_types(overall)
    type_shares = share_percents([overall[name].seconds for name in type_names], grand_seconds)
    for name, share in zip(type_names, type_shares):
        bucket = overall[name]
        add(
            "segment_type",
            segment_type=name,
            count=bucket.count,
            total_duration_seconds=bucket.seconds,
            average_duration_seconds=average_seconds(bucket.seconds, bucket.count),
            share_of_time_percent=share,
            average_group_size=average_group(bucket.groups),
            plenary_count=bucket.plenary,
            session_total_seconds=grand_seconds,
        )

    bucket_names = [label for label, _types in BUCKETS]
    bucket_shares = share_percents(
        [overall_buckets[name].seconds for name in bucket_names],
        grand_seconds,
    )
    for name, share in zip(bucket_names, bucket_shares):
        bucket = overall_buckets[name]
        add(
            "bucket",
            segment_type=name,
            count=bucket.count,
            total_duration_seconds=bucket.seconds,
            average_duration_seconds=average_seconds(bucket.seconds, bucket.count),
            share_of_time_percent=share,
            average_group_size=average_group(bucket.groups),
            plenary_count=bucket.plenary,
            session_total_seconds=grand_seconds,
        )

    for session in session_stats:
        by_type = session["by_type"]
        names = ordered_types(by_type)
        shares = share_percents([by_type[name].seconds for name in names], int(session["total"]))
        add(
            "session",
            session=session["title"],
            observer=session["observer"],
            room_speakers=session["room"],
            estimated_participants=session["participants"],
            participants_end=session.get("participants_end", ""),
            average_left_right_away_pct=format_pct(session["left_pct"] if isinstance(session.get("left_pct"), (int, float)) else None),
            average_stayed_talking_pct=format_pct(
                None if not isinstance(session.get("left_pct"), (int, float)) else 100 - float(session["left_pct"])
            ),
            room_name=session.get("room_name", ""),
            room_layout=session.get("room_layout", ""),
            planned_length_min=session.get("planned_length_min", ""),
            session_end=session.get("session_end", ""),
            planned_start=session.get("planned_start", ""),
            planned_end=session.get("planned_end", ""),
            session_start=session.get("session_start", ""),
            start_delay_min=session.get("start_delay_min", ""),
            end_delay_min=session.get("end_delay_min", ""),
            session_format=session.get("session_format", ""),
            conference_name=session.get("conference_name", ""),
            predefined_format=session.get("predefined_format", ""),
            location=session.get("location", ""),
            loud_music=session.get("loud_music", ""),
            source_file=session["source"],
            count=session["count"],
            total_duration_seconds=session["total"],
            average_duration_seconds=average_seconds(int(session["total"]), int(session["count"])),
            average_group_size=average_group(session["groups"]),
            plenary_count=session["plenary"],
            session_total_seconds=session["total"],
            passive_min=format_minutes(session["engagement_seconds"]["Passive"]),
            active_min=format_minutes(session["engagement_seconds"]["Active"]),
            interactive_min=format_minutes(session["engagement_seconds"]["Interactive"]),
            unclassified_min=format_minutes(session["engagement_seconds"]["Unclassified"]),
        )
        by_engagement = session["engagement_by_type"]
        for name, share in zip(names, shares):
            bucket = by_type[name]
            kinds = by_engagement.get(name) or set()
            add(
                "session_segment",
                session=session["title"],
                observer=session["observer"],
                room_speakers=session["room"],
                source_file=session["source"],
                segment_type=name,
                engagement=next(iter(kinds)) if len(kinds) == 1 else "",
                count=bucket.count,
                total_duration_seconds=bucket.seconds,
                average_duration_seconds=average_seconds(bucket.seconds, bucket.count),
                share_of_time_percent=share,
                average_group_size=average_group(bucket.groups),
                plenary_count=bucket.plenary,
                session_total_seconds=session["total"],
                loud_music=loud_music_count(session["rows"], name),
            )

    overall_left = (sum(left_pcts) / len(left_pcts)) if left_pcts else None
    add(
        "total",
        average_left_right_away_pct=format_pct(overall_left),
        average_stayed_talking_pct=format_pct(None if overall_left is None else 100 - overall_left),
        count=sum(bucket.count for bucket in overall.values()),
        total_duration_seconds=grand_seconds,
        average_duration_seconds=average_seconds(
            grand_seconds,
            sum(bucket.count for bucket in overall.values()),
        ),
        share_of_time_percent="100.0" if grand_seconds else "",
        average_group_size=average_group(grand_groups),
        plenary_count=grand_plenary,
        session_total_seconds=grand_seconds,
        passive_min=format_minutes(grand_engagement["Passive"]),
        active_min=format_minutes(grand_engagement["Active"]),
        interactive_min=format_minutes(grand_engagement["Interactive"]),
        unclassified_min=format_minutes(grand_engagement["Unclassified"]),
    )

    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=COLUMNS, lineterminator="\r\n")
        writer.writeheader()
        writer.writerows(rows_out)

    segment_count = sum(int(session["count"]) for session in session_stats)
    activity_word = "activity" if segment_count == 1 else "activities"
    print(f"Read {len(sessions)} session(s), {segment_count} {activity_word}.")
    print(f"Wrote {output}")
    for line in skipped:
        print(f"Skipped {line}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
