/* Session Activities Survey — segment timer for observers.
   Stays on the phone (localStorage). Optional server.py can still collect files.
   The activity time is taken when the activity is chosen, not when a dialog opens. */
(function () {
  "use strict";

  var STORAGE_KEY = "session-script-v2";
  var LEGACY_KEY = "session-script-v1";
  var COORDINATOR = "maarten.vanneste@meetingsupport.org";
  var DOUBLE_TAP_MS = 2000;

  var ACTIVITY_TYPES = [
    "Introduction",
    "Presentation",
    "Interview",
    "Conversation",
    "Participant question",
    "Q&A",
    "Feedback",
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
    "Live performance",
    "Closing remarks",
    "Writing",
    "Reading",
    "Drawing",
    "Drawing solo",
    "Drawing in groups",
    "Other activity"
  ];

  var BUCKETS = [
    { id: "presentation", label: "Presentation (incl. introduction, closing remarks)", types: ["Introduction", "Presentation", "Closing remarks"] },
    { id: "conversation", label: "Conversations (CAT)", types: ["Conversation"] },
    { id: "feedback", label: "Plenary feedback", types: ["Feedback"] },
    { id: "qa", label: "Q&A (incl. participant questions)", types: ["Q&A", "Participant question"] },
    { id: "survey", label: "Survey", types: ["Survey"] },
    { id: "vote-device", label: "Vote: with device", types: ["Vote: with device"] },
    { id: "vote", label: "Vote: show of hands", types: ["Vote: show of hands"] },
    { id: "other", label: "Other", types: ["Other activity", "Writing", "Reading", "Drawing", "Drawing solo", "Drawing in groups", "Panel", "Panel interview", "Panel discussion", "Panel debate", "Interview", "Game", "Game solo", "Game in groups", "Physical activity", "Watch video", "Eating", "Drinking", "Dancing", "Live performance"] }
  ];

  var CLOSING_OPTIONS = [
    "People left right away",
    "People stayed talking",
    "Mixed",
    "Other"
  ];

  var CSV_HEADERS = [
    "session",
    "observer",
    "estimated_participants",
    "left_right_away_pct",
    "room_name",
    "room_speakers",
    "segment_type",
    "start",
    "duration_seconds",
    "group_size",
    "group_size_avg",
    "note",
    "conversation_topic_task",
    "room_layout",
    "planned_length_min",
    "session_end",
    "engagement",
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
    "end_delay_min"
  ];

  var LENGTH_PRESETS = ["90", "60", "45", "30"];

  var LOCATIONS = [
    "Africa",
    "America North",
    "America Central",
    "America South",
    "Australia/NZ",
    "Asia",
    "Europe West",
    "Europe East",
    "Middle East"
  ];

  var ROOM_LAYOUTS = [
    { id: "auditorium", label: "Auditorium" },
    { id: "theatre", label: "Theatre" },
    { id: "classroom", label: "Classroom" },
    { id: "dinner", label: "Large Round (dinner) Tables" },
    { id: "small", label: "Small tables" },
    { id: "u-shape", label: "U-shape" },
    { id: "standing-tables", label: "Standing tables" },
    { id: "standing", label: "Standing participants" },
    { id: "other", label: "Other" }
  ];

  var LEGACY_TYPES = {
    "Introduction": "Introduction",
    "Presentations": "Presentation",
    "Presentation": "Presentation",
    "Question from a participant": "Participant question",
    "Participant question": "Participant question",
    "Conversation": "Conversation",
    "Conversations About the Topic (CAT)": "Conversation",
    "Conversations (CAT)": "Conversation",
    "Feedback": "Feedback",
    "Participant feedback": "Feedback",
    "Participants feedback": "Feedback",
    "Participants feedback plenary": "Feedback",
    "Plenary feedback": "Feedback",
    "Q&A": "Q&A",
    "Survey": "Survey",
    "Other activity": "Other activity"
  };

  var state = { version: 2, currentId: null, screen: null, sessions: [] };
  var exportNote = { text: "", error: false };
  var serverAvailable = false;
  var lastFocused = null;
  var lastTap = { type: "", at: 0 };
  var pendingOtherAt = null;
  var otherLoudDismissed = false;
  var noteSegmentId = null;
  var editingId = null;
  var setupEditCloseTouched = false;
  var liveCloseTouched = false;
  var closeTouched = false;
  var layoutTarget = "setup";
  var layoutDraft = { ids: [], other: "" };
  var setupVisitKey = null;
  var pendingSetupStart = "";
  var editOtherGroupKept = null;
  var deletingId = null;

  var $ = function (id) { return document.getElementById(id); };

  function pad(n) { return String(n).padStart(2, "0"); }

  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  function toDatetimeLocal(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
      "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function parseDatetimeLocal(value) {
    if (!value) return null;
    var m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
    if (!m) {
      var d = new Date(value);
      return isNaN(d.getTime()) ? null : d;
    }
    return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], m[6] ? +m[6] : 0);
  }

  function formatHMS(d) {
    return pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }

  function formatHM(d) {
    return pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function formatReportClock(d) {
    return pad(d.getHours()) + "h" + pad(d.getMinutes());
  }

  function formatReportLength(total) {
    total = Math.round(Number(total) || 0);
    if (total < 0) total = 0;
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    if (h > 0) return h + "h" + pad(m) + "min" + pad(s);
    return m + "min" + pad(s);
  }

  function formatStamp(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
      " " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }

  function formatIsoLocal(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
      "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }

  function clockValue(stored) {
    var parsed = parseDatetimeLocal(stored);
    if (parsed) return formatHM(parsed);
    var match = String(stored || "").match(/^(\d{1,2}):(\d{2})/);
    return match ? pad(+match[1]) + ":" + match[2] : "";
  }

  function dateAnchor(session) {
    var planned = parseDatetimeLocal(session && session.plannedStart);
    if (planned) return planned;
    if (session && session.segments && session.segments.length) {
      var first = new Date(orderedSegments(session)[0].start);
      if (!isNaN(first.getTime())) return first;
    }
    if (session && session.createdAt) {
      var created = new Date(session.createdAt);
      if (!isNaN(created.getTime())) return created;
    }
    return new Date();
  }

  function applyClock(anchor, hhmm) {
    var match = String(hhmm || "").match(/^(\d{1,2}):(\d{2})/);
    if (!match || !anchor) return "";
    return toDatetimeLocal(new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate(), +match[1], +match[2], 0, 0));
  }

  function readPlannedTimes(startId, endId, session) {
    var anchor = dateAnchor(session);
    var start = $(startId).value ? applyClock(anchor, $(startId).value) : "";
    var startDate = parseDatetimeLocal(start);
    var end = "";
    if ($(endId).value) {
      end = applyClock(startDate || anchor, $(endId).value);
      var endDate = parseDatetimeLocal(end);
      if (startDate && endDate && endDate.getTime() < startDate.getTime()) {
        end = toDatetimeLocal(new Date(endDate.getTime() + 24 * 60 * 60 * 1000));
      }
    }
    return { start: start, end: end };
  }

  function effectiveStartDate(session) {
    var segs = orderedSegments(session);
    if (!segs.length || !segs[0].start) return null;
    var started = new Date(segs[0].start);
    return isNaN(started.getTime()) ? null : started;
  }

  function delayMinutes(actual, planned) {
    if (!actual || !planned) return null;
    return Math.round((actual.getTime() - planned.getTime()) / 60000);
  }

  function formatStampHM(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
      " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function formatDateLong(d) {
    try {
      return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    } catch (e) {
      return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    }
  }

  function formatDateShort(d) {
    try {
      return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    } catch (e) {
      return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    }
  }

  function yymmdd(d) {
    return String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate());
  }

  function formatSeconds(total) {
    total = Math.round(Number(total) || 0);
    if (total < 0) total = 0;
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    if (h > 0 && m > 0) return h + " h " + m + " min";
    if (h > 0) return h + " h";
    if (m > 0 && s > 0) return m + " min " + s + " s";
    if (m > 0) return m + " min";
    return s + " s";
  }

  function formatElapsed(startIso, endIso) {
    var endMs = endIso ? new Date(endIso).getTime() : Date.now();
    var ms = endMs - new Date(startIso).getTime();
    if (!isFinite(ms) || ms < 0) ms = 0;
    var total = Math.floor(ms / 1000);
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    if (h > 0) return h + ":" + pad(m) + ":" + pad(s);
    return pad(m) + ":" + pad(s);
  }

  function slugPart(value, fallback) {
    var t = String(value || "")
      .trim()
      .replace(/[^\w\s-]+/g, "")
      .replace(/[\s_]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40)
      .replace(/-+$/g, "");
    return t || fallback;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }

  function wantsGroup(type) {
    return type === "Other activity";
  }

  function parseParticipants(value) {
    if (value == null || value === "") return null;
    var text = String(value).trim();
    if (!text) return null;
    var n = Number(text);
    if (!isFinite(n) || n < 0) return null;
    n = Math.round(n);
    if (n > 99999) n = 99999;
    return n;
  }

  function parseGroupSize(value) {
    if (value == null) return null;
    var text = String(value).trim();
    if (!text) return null;
    var n = Number(text);
    if (!isFinite(n) || n < 1) return null;
    n = Math.round(n);
    if (n > 999) n = 999;
    return n;
  }

  function normalizeGroupAvg(rawAvg, groupSize) {
    var text = String(rawAvg || "").trim().toLowerCase();
    if (text === "plenary" || text === "whole room" || text === "plenary/whole room") return "plenary";
    var fromAvg = parseGroupSize(text);
    if (fromAvg != null) return String(fromAvg);
    if (groupSize != null) return String(groupSize);
    return "";
  }

  function applyGroupAvg(seg, value) {
    var text = String(value || "").trim().toLowerCase();
    if (!text) {
      seg.groupSizeAvg = "";
      seg.groupSize = null;
      return;
    }
    if (text === "plenary" || text === "whole room") {
      seg.groupSizeAvg = "plenary";
      seg.groupSize = null;
      return;
    }
    var size = parseGroupSize(text);
    if (size == null) {
      seg.groupSizeAvg = "";
      seg.groupSize = null;
      return;
    }
    seg.groupSizeAvg = String(size);
    seg.groupSize = size;
  }

  function groupPlain(seg) {
    if (!seg) return "";
    if (seg.groupSizeAvg === "plenary") return "Group size avg: Plenary";
    if (seg.type === "Conversation" && (seg.groupSize != null || seg.groupSizeAvg)) {
      return "Group size avg: " + (seg.groupSize != null ? seg.groupSize : seg.groupSizeAvg);
    }
    if (seg.groupSize != null) return "Group size: " + seg.groupSize;
    return "";
  }

  function groupPhrase(seg) {
    var plain = groupPlain(seg);
    if (!plain) return "";
    if (seg.groupSizeAvg === "plenary") return " · group size avg plenary";
    if (seg.type === "Conversation") return " · group size avg " + (seg.groupSize != null ? seg.groupSize : seg.groupSizeAvg);
    return " · group size " + seg.groupSize;
  }

  function csvGroupAvg(seg) {
    if (seg.groupSizeAvg === "plenary") return "plenary";
    if (seg.groupSizeAvg) return String(seg.groupSizeAvg);
    if (seg.groupSize != null) return String(seg.groupSize);
    return "";
  }

  function blankSession(observer) {
    var now = new Date();
    return {
      id: uid(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      title: "",
      conferenceName: "",
      location: "",
      predefinedFormat: "",
      speakers: "",
      sessionFormat: "",
      plannedStart: "",
      plannedEnd: "",
      plannedStartEdited: false,
      observer: observer || "",
      estimatedParticipants: null,
      participantsEnd: null,
      roomName: "",
      roomLayouts: [],
      roomLayoutOther: "",
      plannedLengthChoice: "",
      plannedLengthMin: null,
      status: "setup",
      segments: [],
      closing: null,
      endedAt: null,
      endHoldAt: null,
      lastFiles: null,
      dirtyExport: false
    };
  }

  function findSession(id) {
    if (!id) return null;
    for (var i = 0; i < state.sessions.length; i++) {
      if (state.sessions[i].id === id) return state.sessions[i];
    }
    return null;
  }

  function currentSession() {
    return findSession(state.currentId);
  }

  function findSegment(session, id) {
    if (!session) return null;
    for (var i = 0; i < session.segments.length; i++) {
      if (session.segments[i].id === id) return session.segments[i];
    }
    return null;
  }

  function runningSegment(session) {
    if (!session || session.status === "ended") return null;
    for (var i = session.segments.length - 1; i >= 0; i--) {
      if (!session.segments[i].end) return session.segments[i];
    }
    return null;
  }

  function heldSegment(session) {
    if (!session || session.status === "ended" || !session.endHoldAt) return null;
    var last = session.segments[session.segments.length - 1];
    if (!last || last.end !== session.endHoldAt) return null;
    return last;
  }

  function shownRunning(session) {
    return runningSegment(session) || heldSegment(session);
  }

  function orderedSegments(session) {
    return session.segments.slice().sort(function (a, b) {
      return new Date(a.start).getTime() - new Date(b.start).getTime();
    });
  }

  function isBlank(session) {
    if (!session || session.status === "ended") return false;
    if (session.segments.length) return false;
    if ((session.title || "").trim()) return false;
    if ((session.speakers || "").trim()) return false;
    if (session.estimatedParticipants != null) return false;
    if ((session.roomName || "").trim()) return false;
    if (session.roomLayouts && session.roomLayouts.length) return false;
    if (session.plannedLengthChoice) return false;
    if (session.plannedLengthMin != null) return false;
    if (session.closing) return false;
    return true;
  }

  function isListed(session) {
    if (!session || isBlank(session)) return false;
    if (session.status === "ended") return true;
    if (session.segments.length) return true;
    return !!(session.title || "").trim();
  }

  function knownLocation(value) {
    var text = String(value || "").trim();
    return LOCATIONS.indexOf(text) === -1 ? "" : text;
  }

  function lastLocation() {
    for (var i = state.sessions.length - 1; i >= 0; i--) {
      var name = knownLocation(state.sessions[i].location);
      if (name) return name;
    }
    return "";
  }

  function lastConference() {
    for (var i = state.sessions.length - 1; i >= 0; i--) {
      var name = (state.sessions[i].conferenceName || "").trim();
      if (name) return name;
    }
    return "";
  }

  function lastObserver() {
    for (var i = state.sessions.length - 1; i >= 0; i--) {
      var name = (state.sessions[i].observer || "").trim();
      if (name) return name;
    }
    return "";
  }

  var SESSION_FORMATS = ["Panel", "Serial presentations", "Presentations plus closing-panel"];

  function knownSessionFormat(stored) {
    if (stored === "Presentations plus end panel") return "Presentations plus closing-panel";
    return SESSION_FORMATS.indexOf(stored) === -1 ? "" : stored;
  }

  function parseSpeakerNames(text) {
    return String(text || "")
      .split(/\r?\n|[,;]|\s+and\s+/i)
      .map(function (part) { return part.trim(); })
      .filter(Boolean);
  }

  function speakersList(session) {
    return parseSpeakerNames(session && session.speakers);
  }

  function sessionFormatValue(speakersText, stored) {
    if (parseSpeakerNames(speakersText).length < 2) return "";
    return knownSessionFormat(stored);
  }

  function readSessionFormat(radioName, speakersText) {
    var picked = document.querySelector('input[name="' + radioName + '"]:checked');
    return sessionFormatValue(speakersText, picked ? picked.value : "");
  }

  function syncFormatUI(wrapId, radioName, speakersText, stored) {
    var wrap = $(wrapId);
    if (!wrap) return;
    var value = sessionFormatValue(speakersText, stored);
    var show = parseSpeakerNames(speakersText).length >= 2;
    wrap.classList.toggle("hidden", !show);
    var radios = document.querySelectorAll('input[name="' + radioName + '"]');
    for (var i = 0; i < radios.length; i++) radios[i].checked = show && radios[i].value === value;
  }

  function segmentSeconds(seg) {
    if (!seg || !seg.start || !seg.end) return null;
    var ms = new Date(seg.end).getTime() - new Date(seg.start).getTime();
    if (!isFinite(ms)) return null;
    return ms < 0 ? 0 : Math.round(ms / 1000);
  }

  function sessionSeconds(session) {
    var total = 0;
    session.segments.forEach(function (seg) {
      if (seg.end) {
        var secs = segmentSeconds(seg);
        if (secs != null) total += secs;
      } else if (session.status !== "ended") {
        var ms = Date.now() - new Date(seg.start).getTime();
        if (ms > 0) total += Math.round(ms / 1000);
      }
    });
    return total;
  }

  function sessionDate(session) {
    var planned = parseDatetimeLocal(session.plannedStart);
    if (planned) return planned;
    if (session.segments.length) return new Date(session.segments[0].start);
    return new Date(session.createdAt || Date.now());
  }

  function bucketIdFor(type) {
    for (var i = 0; i < BUCKETS.length; i++) {
      if (BUCKETS[i].types.indexOf(type) !== -1) return BUCKETS[i].id;
    }
    return "other";
  }

  function shareTenths(parts, total) {
    var zeros = parts.map(function () { return 0; });
    if (!total) return zeros;
    var floors = [];
    var fracs = [];
    var used = 0;
    for (var i = 0; i < parts.length; i++) {
      var exact = (parts[i] * 1000) / total;
      var base = Math.floor(exact);
      floors.push(base);
      fracs.push(exact - base);
      used += base;
    }
    var left = 1000 - used;
    var order = fracs.map(function (frac, index) {
      return { i: index, f: frac, p: parts[index] };
    });
    order.sort(function (a, b) {
      if (b.f !== a.f) return b.f - a.f;
      return b.p - a.p;
    });
    var guard = 0;
    while (left > 0 && order.length && guard < 5000) {
      floors[order[guard % order.length].i] += 1;
      left -= 1;
      guard += 1;
    }
    guard = 0;
    while (left < 0 && order.length && guard < 5000) {
      var idx = order[order.length - 1 - (guard % order.length)].i;
      if (floors[idx] > 0) {
        floors[idx] -= 1;
        left += 1;
      }
      guard += 1;
    }
    return floors;
  }

  function computeTotals(session) {
    var byId = {};
    BUCKETS.forEach(function (bucket) { byId[bucket.id] = 0; });
    var total = 0;
    var groups = [];
    var plenaryCount = 0;
    session.segments.forEach(function (seg) {
      var secs = segmentSeconds(seg);
      if (secs == null) return;
      byId[bucketIdFor(seg.type)] += secs;
      total += secs;
      if (seg.groupSizeAvg === "plenary") plenaryCount += 1;
      else if (seg.groupSize != null) groups.push(seg.groupSize);
    });
    var parts = BUCKETS.map(function (bucket) { return byId[bucket.id]; });
    var tenths = shareTenths(parts, total);
    var average = null;
    if (groups.length) {
      var sum = groups.reduce(function (acc, n) { return acc + n; }, 0);
      average = sum / groups.length;
    }
    return {
      totalSeconds: total,
      averageGroup: average,
      plenaryCount: plenaryCount,
      buckets: BUCKETS.map(function (bucket, index) {
        return {
          id: bucket.id,
          label: bucket.label,
          seconds: byId[bucket.id],
          tenths: tenths[index]
        };
      })
    };
  }

  function shownBuckets(totals) {
    var rows = totals.buckets.filter(function (bucket) { return bucket.seconds > 0; });
    var tenths = shareTenths(rows.map(function (bucket) { return bucket.seconds; }), totals.totalSeconds);
    return rows.map(function (bucket, index) {
      return {
        id: bucket.id,
        label: bucket.label,
        seconds: bucket.seconds,
        tenths: tenths[index]
      };
    });
  }

  function formatAvg(value) {
    if (value == null || !isFinite(value)) return null;
    var rounded = Math.round(value * 100) / 100;
    if (Math.abs(rounded - Math.round(rounded)) < 1e-9) return String(Math.round(rounded));
    return String(rounded);
  }

  function activityLabel(type) {
    if (type === "Conversation") return "Conversations (CAT)";
    if (type === "Feedback") return "Plenary feedback";
    if (type === "Dancing" || type === "Dancing / DJ") return "Dancing / DJ";
    return type || "";
  }

  var OTHER_LABELS = {
    "typing text on device": "Writing",
    "writing": "Writing",
    "reading": "Reading",
    "drawing": "Drawing",
    "watching a video": "Watch video",
    "watch video": "Watch video",
    "panel discussion / panel debate": "Panel discussion",
    "panel": "Panel discussion",
    "panel discussion": "Panel discussion",
    "panel interview": "Panel interview",
    "panel debate": "Panel debate"
  };

  function promotedDeskActivity(label) {
    var name = canonicalOtherLabel(label);
    if (name === "Writing" || name === "Reading" || name === "Drawing") return name;
    return "";
  }

  function canonicalOtherLabel(text) {
    var raw = String(text || "").trim();
    if (!raw) return "";
    return OTHER_LABELS[raw.toLowerCase()] || raw;
  }

  function isDrinkingLabel(text) {
    return canonicalOtherLabel(text) === "Drinking";
  }

  function segmentLabel(seg) {
    var label = canonicalOtherLabel(seg && seg.otherLabel);
    if (seg && seg.loudMusic && isDrinkingLabel(label)) label += " (loud music)";
    if (seg && seg.type === "Other activity" && label) return "Other activity: " + label;
    if (seg && seg.type === "Other activity") {
      var written = (seg.note || "").trim();
      return written ? "Other: " + written : "Other";
    }
    return activityLabel(seg && seg.type);
  }

  function otherHead(text) {
    return String(text || "").trim().toLowerCase().split(" - ")[0].trim();
  }

  function otherHeadIs(seg, names) {
    var label = otherHead(seg && seg.otherLabel);
    var note = otherHead(seg && seg.note);
    return names.indexOf(label) !== -1 || names.indexOf(note) !== -1;
  }

  function engagementOf(seg) {
    var type = seg && seg.type;
    if (type === "Conversation") return "Interactive";
    if (type === "Introduction" || type === "Presentation" || type === "Participant question" || type === "Q&A" || type === "Closing remarks" || type === "Feedback") return "Passive";
    if (type === "Survey" || type === "Writing" || type === "Reading" || type === "Drawing" || type === "Drawing solo" || type === "Drawing in groups" || type === "Vote: with device" || type === "Vote: show of hands" || type === "Game" || type === "Game solo" || type === "Game in groups" || type === "Physical activity" || type === "Dancing" || type === "Dancing / DJ") return "Active";
    if (type === "Panel" || type === "Panel interview" || type === "Panel discussion" || type === "Panel debate" || type === "Interview" || type === "Watch video" || type === "Eating" || type === "Drinking") return "Passive";
    if (type === "Other activity") {
      if (otherHeadIs(seg, ["watching a video", "watch video", "panel discussion / panel debate", "panel", "panel discussion", "panel interview", "panel debate", "eating", "drinking"])) return "Passive";
      if (otherHeadIs(seg, ["drawing", "game", "physical activity", "voting", "vote", "typing text on device", "writing", "reading", "dancing"])) return "Active";
      return "Unclassified";
    }
    return "Unclassified";
  }

  function engagementDuration(seconds) {
    return seconds ? formatSeconds(seconds) : "0 min";
  }

  function engagementTotals(session) {
    var order = ["Passive", "Active", "Interactive", "Unclassified"];
    var seconds = { Passive: 0, Active: 0, Interactive: 0, Unclassified: 0 };
    (session && session.segments ? session.segments : []).forEach(function (seg) {
      var secs = segmentSeconds(seg);
      if (secs == null) return;
      var name = engagementOf(seg);
      if (seconds[name] == null) name = "Unclassified";
      seconds[name] += secs;
    });
    var total = 0;
    order.forEach(function (name) { total += seconds[name]; });
    var present = order.filter(function (name) { return seconds[name] > 0; });
    var tenths = shareTenths(present.map(function (name) { return seconds[name]; }), total);
    var share = {};
    present.forEach(function (name, index) { share[name] = tenths[index]; });
    return order.map(function (name) {
      return { name: name, seconds: seconds[name], tenths: share[name] || 0 };
    });
  }

  function engagementSummaryLines(session) {
    return engagementTotals(session).filter(function (row) {
      return row.name !== "Unclassified" || row.seconds > 0;
    }).map(function (row) {
      return row.name + ": " + engagementDuration(row.seconds) + " (" + (row.tenths / 10).toFixed(1) + "%)";
    });
  }

  function exportNoteText(seg) {
    var label = canonicalOtherLabel(seg.otherLabel);
    var note = (seg.note || "").trim();
    if (seg.type === "Other activity" && label && note) return label + " - " + note;
    if (seg.type === "Other activity" && label) return label;
    return note;
  }

  function fileBase(session) {
    var when = parseDatetimeLocal(session.plannedStart);
    if (!when && session.segments.length) when = new Date(session.segments[0].start);
    if (!when) when = new Date();
    var title = slugPart(session.title, "session");
    var firstWord = String(session.observer || "").trim().split(/\s+/)[0] || "";
    var first = slugPart(firstWord, "");
    var name = yymmdd(when) + "_session_script_" + title;
    if (first) name += "_" + first;
    return name;
  }

  function knownLayout(id) {
    for (var i = 0; i < ROOM_LAYOUTS.length; i++) {
      if (ROOM_LAYOUTS[i].id === id) return ROOM_LAYOUTS[i];
    }
    return null;
  }

  function legacyLayoutId(id) {
    var key = String(id || "").trim().toLowerCase();
    if (key === "large round tables" || key === "dinner tables" || key === "large round (dinner) tables") return "dinner";
    return knownLayout(id) ? id : "";
  }

  function normalizeRoomLayouts(raw) {
    if (!Array.isArray(raw)) return [];
    var out = [];
    raw.forEach(function (id) {
      var mapped = legacyLayoutId(id);
      if (mapped && out.indexOf(mapped) === -1) out.push(mapped);
    });
    return out;
  }

  function normalizeLayoutOther(text, layouts) {
    var raw = String(text || "").trim();
    if (legacyLayoutId(raw) !== "dinner") return raw;
    if (layouts.indexOf("dinner") === -1) layouts.push("dinner");
    var chips = layouts.indexOf("u-shape") !== -1 || layouts.indexOf("standing-tables") !== -1 || layouts.indexOf("standing") !== -1;
    var otherAt = layouts.indexOf("other");
    if (!chips && otherAt !== -1) layouts.splice(otherAt, 1);
    return "";
  }

  function layoutSummaryFrom(ids, otherText) {
    var parts = [];
    var list = ids || [];
    ROOM_LAYOUTS.forEach(function (item) {
      if (list.indexOf(item.id) === -1) return;
      if (item.id === "other") {
        var extra = String(otherText || "").trim();
        var chipOn = list.indexOf("u-shape") !== -1 || list.indexOf("standing-tables") !== -1 || list.indexOf("standing") !== -1;
        if (extra) parts.push("Other (" + extra + ")");
        else if (!chipOn) parts.push("Other");
      } else {
        parts.push(item.label);
      }
    });
    return parts.join(", ");
  }

  function layoutSummary(session) {
    if (!session) return "";
    return layoutSummaryFrom(session.roomLayouts || [], session.roomLayoutOther || "");
  }

  function paintLayoutButton(buttonId, ids, otherText) {
    var el = $(buttonId);
    if (!el) return;
    var text = layoutSummaryFrom(ids || [], otherText || "");
    el.textContent = text || "Furniture setup";
    el.classList.toggle("is-empty", !text);
  }

  function layoutOtherBox() {
    return document.querySelector('#layoutChoices input[value="other"]');
  }

  function setLayoutChips(ids) {
    var selected = {};
    (ids || []).forEach(function (id) { selected[id] = true; });
    var chips = document.querySelectorAll("#layoutChips [data-layout-chip]");
    for (var i = 0; i < chips.length; i++) {
      if (selected[chips[i].getAttribute("data-layout-chip")]) chips[i].setAttribute("aria-pressed", "true");
      else chips[i].removeAttribute("aria-pressed");
    }
  }

  function layoutDetailOpen(ids, otherText) {
    var list = ids || [];
    if (String(otherText || "").trim()) return true;
    if (list.indexOf("other") !== -1) return true;
    return list.indexOf("u-shape") !== -1 || list.indexOf("standing-tables") !== -1 || list.indexOf("standing") !== -1;
  }

  function syncLayoutInfo() {
    var otherBox = layoutOtherBox();
    var open = !!(otherBox && otherBox.checked);
    $("layoutChips").classList.toggle("hidden", !open);
    $("layoutOtherWrap").classList.toggle("hidden", !open);
  }

  function onLayoutChoiceChange(ev) {
    var box = ev.target;
    if (box && box.value === "other" && !box.checked) {
      setLayoutChips([]);
      $("layoutOtherText").value = "";
    }
    syncLayoutInfo();
  }

  function onLayoutChipClick(ev) {
    var chip = ev.target.closest("[data-layout-chip]");
    if (!chip || !$("layoutChips").contains(chip)) return;
    if (chip.getAttribute("aria-pressed") === "true") {
      chip.removeAttribute("aria-pressed");
    } else {
      chip.setAttribute("aria-pressed", "true");
      var otherBox = layoutOtherBox();
      if (otherBox) otherBox.checked = true;
    }
    syncLayoutInfo();
  }

  function fillLayoutSheet(ids, otherText) {
    var selected = {};
    (ids || []).forEach(function (id) { selected[id] = true; });
    var boxes = document.querySelectorAll("#layoutChoices input[type=checkbox]");
    for (var i = 0; i < boxes.length; i++) boxes[i].checked = !!selected[boxes[i].value];
    var otherBox = layoutOtherBox();
    if (otherBox && layoutDetailOpen(ids, otherText)) otherBox.checked = true;
    setLayoutChips(ids);
    $("layoutOtherText").value = otherText || "";
    syncLayoutInfo();
  }

  function readLayoutSheet() {
    var ids = [];
    var boxes = document.querySelectorAll("#layoutChoices input[type=checkbox]");
    for (var i = 0; i < boxes.length; i++) if (boxes[i].checked) ids.push(boxes[i].value);
    var chips = document.querySelectorAll("#layoutChips [data-layout-chip]");
    for (var j = 0; j < chips.length; j++) {
      if (chips[j].getAttribute("aria-pressed") === "true") ids.push(chips[j].getAttribute("data-layout-chip"));
    }
    return { ids: ids, other: $("layoutOtherText").value };
  }

  function openLayoutSheet(target) {
    layoutTarget = target;
    var ids = [];
    var other = "";
    if (target === "edit") {
      ids = layoutDraft.ids || [];
      other = layoutDraft.other || "";
    } else {
      var session = currentSession();
      var usable = session && (target === "live" || session.status === "setup");
      if (usable) {
        ids = session.roomLayouts || [];
        other = session.roomLayoutOther || "";
      }
    }
    fillLayoutSheet(ids, other);
    openModal("layoutModal");
  }

  function applyLayoutSheet() {
    var picked = readLayoutSheet();
    if (layoutTarget === "edit") {
      layoutDraft = { ids: picked.ids.slice(), other: picked.other };
      paintLayoutButton("setupEditLayoutBtn", layoutDraft.ids, layoutDraft.other);
    } else if (layoutTarget === "live") {
      var live = currentSession();
      if (live) {
        live.roomLayouts = picked.ids.slice();
        live.roomLayoutOther = picked.other;
        paintLayoutButton("liveLayoutBtn", live.roomLayouts, live.roomLayoutOther);
        onLiveDetails();
      }
    } else {
      var session = draftSession();
      session.roomLayouts = picked.ids.slice();
      session.roomLayoutOther = picked.other;
      paintLayoutButton("roomLayoutBtn", session.roomLayouts, session.roomLayoutOther);
      persistSetupFromForm();
    }
    closeModal("layoutModal");
  }

  function normalizeLengthChoice(choice) {
    var value = String(choice || "");
    if (value === "other" || LENGTH_PRESETS.indexOf(value) !== -1) return value;
    return "";
  }

  function parseLengthMinutes(value) {
    if (value == null || String(value).trim() === "") return null;
    var n = Math.round(Number(value));
    if (!isFinite(n) || n < 1 || n > 999) return null;
    return n;
  }

  function plannedMinutesFor(choice, raw) {
    if (LENGTH_PRESETS.indexOf(choice) !== -1) return parseLengthMinutes(choice);
    if (choice === "other") return parseLengthMinutes(raw);
    return null;
  }

  function plannedLengthText(session) {
    if (!session || session.plannedLengthMin == null) return "";
    return session.plannedLengthMin + " min";
  }

  function readLength(rootId, inputId) {
    var root = $(rootId);
    var selected = root ? root.querySelector('[aria-checked="true"]') : null;
    var choice = normalizeLengthChoice(selected ? selected.getAttribute("data-length") : "");
    var input = $(inputId);
    return { choice: choice, minutes: plannedMinutesFor(choice, input ? input.value : "") };
  }

  function paintLength(rootId, wrapId, inputId, choice, minutes) {
    var root = $(rootId);
    if (!root) return;
    var picked = normalizeLengthChoice(choice);
    var buttons = root.querySelectorAll("[data-length]");
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute("aria-checked", buttons[i].getAttribute("data-length") === picked ? "true" : "false");
    }
    $(wrapId).classList.toggle("hidden", picked !== "other");
    if (picked === "other") setIdle(inputId, minutes == null ? "" : String(minutes));
  }

  function chooseLength(ev, target) {
    var button = ev.target.closest("[data-length]");
    if (!button) return;
    var choice = button.getAttribute("data-length");
    if (target === "edit") {
      var kept = $("setupEditLengthOther").value;
      paintLength("setupEditLengthChoices", "setupEditLengthOtherWrap", "setupEditLengthOther", choice, parseLengthMinutes(kept));
      if (choice !== "other") $("setupEditLengthOther").value = kept;
      if (choice === "other") $("setupEditLengthOther").focus();
      return;
    }
    if (target === "live") {
      var liveKept = $("liveLengthOther").value;
      paintLength("liveLengthChoices", "liveLengthOtherWrap", "liveLengthOther", choice, parseLengthMinutes(liveKept));
      if (choice !== "other") $("liveLengthOther").value = liveKept;
      onLiveDetails();
      if (choice === "other") $("liveLengthOther").focus();
      return;
    }
    var typed = $("lengthOther").value;
    paintLength("lengthChoices", "lengthOtherWrap", "lengthOther", choice, parseLengthMinutes(typed));
    if (choice !== "other") $("lengthOther").value = typed;
    persistSetupFromForm();
    if (choice === "other") $("lengthOther").focus();
  }

  function csvCell(value) {
    var text = value == null ? "" : String(value);
    if (/^[=+\-@\t]/.test(text)) text = "'" + text;
    if (/[",\r\n]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
    return text;
  }

  function sessionEndDate(session) {
    if (!session || session.status !== "ended" || !session.endedAt) return null;
    var ended = new Date(session.endedAt);
    return isNaN(ended.getTime()) ? null : ended;
  }

  function formatPlannedStart(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + formatHM(d);
  }

  function buildCsv(session) {
    var room = speakersList(session).join("; ");
    var sessionEnd = sessionEndDate(session);
    var started = effectiveStartDate(session);
    var planned = parseDatetimeLocal(session.plannedStart);
    var plannedEnd = parseDatetimeLocal(session.plannedEnd);
    var startDelay = delayMinutes(started, planned);
    var endDelay = delayMinutes(sessionEnd, plannedEnd);
    var lines = [CSV_HEADERS.join(",")];
    orderedSegments(session).forEach(function (seg) {
      var secs = segmentSeconds(seg);
      lines.push([
        csvCell(session.title || "-"),
        csvCell(session.observer || "-"),
        session.estimatedParticipants == null ? "-" : String(session.estimatedParticipants),
        closingCsv(session),
        csvCell(session.roomName || "-"),
        csvCell(room || "-"),
        csvCell(activityLabel(seg.type)),
        csvCell(seg.start ? formatStampHM(new Date(seg.start)) : ""),
        secs == null ? "" : String(secs),
        seg.groupSize == null ? "" : String(seg.groupSize),
        csvCell(csvGroupAvg(seg)),
        csvCell(exportNoteText(seg)),
        csvCell(seg.type === "Conversation" ? (seg.conversationTopic || "") : ""),
        csvCell(layoutSummary(session) || "-"),
        session.plannedLengthMin == null ? "-" : String(session.plannedLengthMin),
        csvCell(sessionEnd ? formatIsoLocal(sessionEnd) : ""),
        csvCell(engagementOf(seg)),
        csvCell(planned ? formatPlannedStart(planned) : "-"),
        session.participantsEnd == null ? "-" : String(session.participantsEnd),
        csvCell(sessionFormatValue(session.speakers, session.sessionFormat) || "-"),
        csvCell((session.conferenceName || "").trim() || "-"),
        csvCell((session.predefinedFormat || "").trim() || "-"),
        csvCell(knownLocation(session.location) || "-"),
        csvCell(seg.loudMusic && isDrinkingLabel(seg.otherLabel) ? "yes" : ""),
        csvCell(plannedEnd ? formatPlannedStart(plannedEnd) : "-"),
        csvCell(started ? formatIsoLocal(started) : ""),
        startDelay == null ? "" : String(startDelay),
        endDelay == null ? "" : String(endDelay)
      ].join(","));
    });
    return lines.join("\r\n") + "\r\n";
  }

  function segmentScriptLine(seg) {
    var start = formatReportClock(new Date(seg.start));
    var extra = groupPhrase(seg);
    var label = segmentLabel(seg) + " [" + engagementOf(seg) + "]";
    if (!seg.end) return start + " (running) " + label + extra;
    return start + " (" + formatReportLength(segmentSeconds(seg)) + ") " + label + extra;
  }

  function topicLine(seg) {
    var topic = seg && seg.type === "Conversation" ? String(seg.conversationTopic || "").trim() : "";
    return topic ? "Topic or task: " + topic : "";
  }

  function snapLeftPct(value) {
    var n = Math.round(Number(value) / 10) * 10;
    if (!isFinite(n)) return 50;
    if (n < 0) return 0;
    if (n > 100) return 100;
    return n;
  }

  function closingCsv(session) {
    var closing = session && session.closing;
    if (!closing) return "";
    if (typeof closing.leftRightAwayPct !== "number") return "-";
    return String(closing.leftRightAwayPct);
  }

  function closingAnswerText(session) {
    if (!session.closing) return "-";
    if (typeof session.closing.leftRightAwayPct === "number") {
      var left = session.closing.leftRightAwayPct;
      var stayed = 100 - left;
      return stayed + "% stayed talking, " + left + "% left right away";
    }
    if (session.closing.answer === "Other") return "Other — " + (session.closing.otherText || "");
    if (session.closing.answer) return session.closing.answer;
    return "-";
  }

  function timingFacts(session) {
    var planned = parseDatetimeLocal(session.plannedStart);
    var plannedEnd = parseDatetimeLocal(session.plannedEnd);
    var started = effectiveStartDate(session);
    var ended = sessionEndDate(session);
    return {
      planned: planned,
      plannedEnd: plannedEnd,
      started: started,
      ended: ended,
      startDelay: delayMinutes(started, planned),
      endDelay: delayMinutes(ended, plannedEnd)
    };
  }

  function clockOrDash(date) {
    return date ? formatReportClock(date) : "-";
  }

  function delayOrDash(mins) {
    return mins == null ? "-" : String(mins);
  }

  function buildReport(session) {
    var times = timingFacts(session);
    var planned = times.planned;
    var segs = orderedSegments(session);
    var first = times.started;
    var totals = computeTotals(session);
    var lines = [
      "Session Activities Survey",
      "For research only",
      ""
    ];
    lines.push("Gathering: " + ((session.conferenceName || "").trim() || "-"));
    lines.push("Location: " + (knownLocation(session.location) || "-"));
    lines.push(
      "Session: " + (session.title || "-"),
      "Room: " + ((session.roomName || "").trim() || "-"),
      "Room layout: " + (layoutSummary(session) || "-"),
      "Speakers: " + (speakersList(session).join(", ") || "-")
    );
    if (speakersList(session).length >= 2) {
      lines.push("Multi speaker format: " + (sessionFormatValue(session.speakers, session.sessionFormat) || "-"));
    }
    lines.push("Pre-defined session format: " + ((session.predefinedFormat || "").trim() || "-"));
    lines.push(
      "Observer: " + (session.observer || "-"),
      "Est. nr. of participants at start: " + (session.estimatedParticipants == null ? "-" : String(session.estimatedParticipants)),
      "Estimated participants (at close): " + (session.participantsEnd == null ? "-" : String(session.participantsEnd)),
      "Date: " + formatDateLong(planned || first || new Date(session.createdAt || Date.now())),
      "Planned start: " + clockOrDash(times.planned),
      "Planned end: " + clockOrDash(times.plannedEnd),
      "Effective start: " + clockOrDash(times.started),
      "Effective end: " + clockOrDash(times.ended),
      "Minutes late (start): " + delayOrDash(times.startDelay),
      "Minutes late (end): " + delayOrDash(times.endDelay),
      "Planned duration: " + (plannedLengthText(session) || "-"),
      "Actual duration: " + (totals.totalSeconds ? formatSeconds(totals.totalSeconds) : "-"),
      "",
      "After the session closed: " + closingAnswerText(session)
    );
    if (session.closing && session.closing.comment) lines.push("Comment: " + session.closing.comment);
    lines.push("", "TOTALS");
    shownBuckets(totals).forEach(function (bucket) {
      lines.push(bucket.label + ": " + formatSeconds(bucket.seconds) + " (" + (bucket.tenths / 10).toFixed(1) + "%)");
    });
    lines.push("Average group size: " + (formatAvg(totals.averageGroup) || "—"));
    lines.push("", "ENGAGEMENT");
    engagementSummaryLines(session).forEach(function (line) { lines.push(line); });
    lines.push("", "ACTIVITIES");
    if (!segs.length) {
      lines.push("(no activities)");
    } else {
      segs.forEach(function (seg) {
        lines.push(segmentScriptLine(seg));
        if (topicLine(seg)) lines.push("  " + topicLine(seg));
        if ((seg.note || "").trim()) lines.push("  " + seg.note.trim());
      });
    }
    lines.push("");
    return lines.join("\n");
  }

  function makeFile(name, contents, mime) {
    try {
      return new File([contents], name, { type: mime });
    } catch (e) {
      return null;
    }
  }

  function buildFiles(session) {
    var base = fileBase(session);
    var txtName = base + ".txt";
    var csvName = base + ".csv";
    var txt = buildReport(session);
    var csv = buildCsv(session);
    return {
      txtName: txtName,
      csvName: csvName,
      txt: txt,
      csv: csv,
      txtFile: makeFile(txtName, txt, "text/plain"),
      csvFile: makeFile(csvName, "\ufeff" + csv, "text/csv")
    };
  }

  function normalizeSegment(raw) {
    if (!raw || typeof raw !== "object" || !raw.start) return null;
    var storedType = raw.type === "Conversations About the Topic (CAT)" || raw.type === "Conversations (CAT)" ? "Conversation" : raw.type === "Participant feedback" || raw.type === "Participants feedback" || raw.type === "Participants feedback plenary" || raw.type === "Plenary feedback" ? "Feedback" : raw.type === "Dancing / DJ" ? "Dancing" : raw.type;
    var type = ACTIVITY_TYPES.indexOf(storedType) === -1 ? "Other activity" : storedType;
    var otherLabel = canonicalOtherLabel(raw.otherLabel);
    var promoted = type === "Other activity" ? promotedDeskActivity(otherLabel) : "";
    if (promoted) {
      type = promoted;
      otherLabel = "";
    }
    if (type === "Other activity" && storedType !== "Other activity" && !otherLabel) otherLabel = String(storedType || "");
    var storedSize = parseGroupSize(raw.groupSize);
    var avg = normalizeGroupAvg(raw.groupSizeAvg, storedSize);
    var segment = {
      id: raw.id || uid(),
      type: type,
      otherLabel: otherLabel,
      start: raw.start,
      end: raw.end || null,
      note: raw.note || "",
      loudMusic: isDrinkingLabel(otherLabel) && !!raw.loudMusic,
      conversationTopic: "",
      groupSize: null,
      groupSizeAvg: ""
    };
    if (type === "Conversation") segment.conversationTopic = String(raw.conversationTopic || "");
    if (avg === "plenary") {
      segment.groupSizeAvg = "plenary";
    } else if (avg) {
      segment.groupSizeAvg = avg;
      segment.groupSize = parseGroupSize(avg);
    } else if (storedSize != null) {
      segment.groupSize = storedSize;
      segment.groupSizeAvg = String(storedSize);
    }
    return segment;
  }

  function normalizeClosing(raw) {
    if (!raw || typeof raw !== "object") return null;
    var comment = String(raw.comment || "").trim();
    var pctText = raw.leftRightAwayPct == null ? "" : String(raw.leftRightAwayPct).trim();
    if (pctText !== "") {
      var pct = Number(pctText);
      if (isFinite(pct)) {
        pct = Math.round(pct);
        if (pct >= 0 && pct <= 100) {
          return {
            leftRightAwayPct: pct,
            answer: "",
            otherText: "",
            comment: comment
          };
        }
      }
    }
    if (CLOSING_OPTIONS.indexOf(raw.answer) === -1) return null;
    var otherText = String(raw.otherText || "").trim();
    if (raw.answer === "Other" && !otherText) return null;
    return {
      leftRightAwayPct: null,
      answer: raw.answer,
      otherText: raw.answer === "Other" ? otherText : "",
      comment: comment
    };
  }

  function normalizeSession(raw) {
    if (!raw || typeof raw !== "object") return null;
    var session = blankSession("");
    session.id = raw.id || session.id;
    session.createdAt = raw.createdAt || session.createdAt;
    session.updatedAt = raw.updatedAt || session.updatedAt;
    session.title = raw.title || "";
    session.conferenceName = String(raw.conferenceName || "");
    session.location = knownLocation(raw.location);
    session.predefinedFormat = String(raw.predefinedFormat || "");
    session.speakers = raw.speakers || "";
    session.sessionFormat = sessionFormatValue(session.speakers, raw.sessionFormat);
    session.plannedStart = raw.plannedStart || "";
    session.plannedEnd = raw.plannedEnd || "";
    session.plannedStartEdited = !!raw.plannedStartEdited;
    session.observer = raw.observer || "";
    session.estimatedParticipants = parseParticipants(raw.estimatedParticipants);
    session.participantsEnd = parseParticipants(raw.participantsEnd);
    session.roomName = raw.roomName || "";
    session.roomLayouts = normalizeRoomLayouts(raw.roomLayouts);
    session.roomLayoutOther = normalizeLayoutOther(raw.roomLayoutOther, session.roomLayouts);
    session.plannedLengthChoice = normalizeLengthChoice(raw.plannedLengthChoice);
    session.plannedLengthMin = plannedMinutesFor(session.plannedLengthChoice, raw.plannedLengthMin);
    session.status = raw.status === "ended" || raw.status === "live" ? raw.status : "setup";
    session.segments = Array.isArray(raw.segments) ? raw.segments.map(normalizeSegment).filter(Boolean) : [];
    session.closing = normalizeClosing(raw.closing);
    session.endedAt = raw.endedAt || null;
    session.endHoldAt = raw.endHoldAt || null;
    if (session.status === "live" && session.endHoldAt) {
      var held = session.segments[session.segments.length - 1];
      if (held && held.end === session.endHoldAt) held.end = null;
      if (session.endedAt === session.endHoldAt) session.endedAt = null;
      session.endHoldAt = null;
    }
    session.lastFiles = raw.lastFiles && raw.lastFiles.txtName ? raw.lastFiles : null;
    session.dirtyExport = !!raw.dirtyExport;
    session.manualSave = !!raw.manualSave;
    return session;
  }

  function repairRunning(session) {
    if (session.status === "ended") {
      var end = session.endedAt || new Date().toISOString();
      session.segments.forEach(function (seg) {
        if (!seg.end) seg.end = end;
      });
      return;
    }
    var open = session.segments.filter(function (seg) { return !seg.end; });
    if (open.length <= 1) return;
    open.sort(function (a, b) { return new Date(a.start) - new Date(b.start); });
    for (var i = 0; i < open.length - 1; i++) open[i].end = open[i + 1].start;
  }

  function sessionFromLegacy(data) {
    var setup = data.setup || {};
    var activities = Array.isArray(data.activities) ? data.activities.slice() : [];
    activities.sort(function (a, b) { return new Date(a.time) - new Date(b.time); });
    if (!activities.length && !(setup.title || "").trim()) return null;
    var session = blankSession(setup.observer || "");
    session.title = setup.title || "";
    session.speakers = setup.speakers || "";
    session.plannedStart = setup.plannedStart || session.plannedStart;
    session.status = activities.length ? "live" : "setup";
    activities.forEach(function (activity, index) {
      var mapped = LEGACY_TYPES[activity.type];
      var type = mapped || "Other activity";
      var otherLabel = "";
      if (type === "Other activity") {
        otherLabel = String(activity.other || "").trim();
        if (!otherLabel && !mapped) otherLabel = String(activity.type || "Other");
      }
      var next = activities[index + 1];
      session.segments.push({
        id: activity.id || uid(),
        type: type,
        otherLabel: otherLabel,
        start: activity.time,
        end: next ? next.time : null,
        note: activity.note || "",
        groupSize: null,
        groupSizeAvg: ""
      });
    });
    session.updatedAt = new Date().toISOString();
    return session;
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var data = JSON.parse(raw);
        if (data && Array.isArray(data.sessions)) {
          state.sessions = data.sessions.map(normalizeSession).filter(Boolean);
          state.currentId = data.currentId || null;
          if (!findSession(state.currentId)) state.currentId = null;
          state.sessions.forEach(repairRunning);
          return;
        }
      }
    } catch (e) {
      console.warn("Could not load Session Activities Survey", e);
    }
    migrateLegacy();
  }

  function migrateLegacy() {
    try {
      var raw = localStorage.getItem(LEGACY_KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      var session = sessionFromLegacy(data || {});
      if (!session) return;
      state.sessions = [session];
      state.currentId = session.id;
      save();
    } catch (e) {
      console.warn("Could not migrate the previous session", e);
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 2,
        currentId: state.currentId,
        sessions: state.sessions
      }));
    } catch (e) {
      toast("Could not save on this phone");
    }
  }

  function toast(message, ms) {
    var el = $("toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove("show"); }, ms || 2400);
  }

  function setStatus(message, isError) {
    exportNote = { text: message || "", error: !!isError };
    var el = $("exportStatus");
    if (el) {
      el.textContent = exportNote.text;
      el.classList.toggle("error", exportNote.error);
    }
    if (message && document.body.dataset.view !== "report") toast(message);
  }

  function buzz() {
    if (!navigator.vibrate) return;
    try { navigator.vibrate(12); } catch (e) { /* ignore */ }
  }

  function noteSheetEl() {
    return $("noteModal").querySelector(".modal");
  }

  function fitNoteSheet() {
    var sheet = noteSheetEl();
    if (!sheet || $("noteModal").classList.contains("hidden")) return;
    var vv = window.visualViewport;
    if (!vv) return;
    var height = Math.max(160, Math.floor(vv.height - 8));
    sheet.style.maxHeight = height + "px";
    var obscured = window.innerHeight - vv.offsetTop - vv.height;
    sheet.style.marginBottom = obscured > 1 ? Math.round(obscured) + "px" : "0px";
    revealNoteComposer();
  }

  function revealNoteComposer() {
    var sheet = noteSheetEl();
    var actions = $("noteModal").querySelector(".note-actions");
    if (!sheet || !actions || $("noteModal").classList.contains("hidden")) return;
    var sheetRect = sheet.getBoundingClientRect();
    var overflow = actions.getBoundingClientRect().bottom - (sheetRect.bottom - 6);
    if (overflow > 1) sheet.scrollTop += overflow;
  }

  function watchNoteViewport(on) {
    var vv = window.visualViewport;
    if (vv) {
      vv.removeEventListener("resize", fitNoteSheet);
      vv.removeEventListener("scroll", fitNoteSheet);
    }
    if (!on) {
      var sheet = noteSheetEl();
      if (sheet) {
        sheet.style.maxHeight = "";
        sheet.style.marginBottom = "";
      }
      return;
    }
    if (vv) {
      vv.addEventListener("resize", fitNoteSheet);
      vv.addEventListener("scroll", fitNoteSheet);
    }
    fitNoteSheet();
  }

  function openModal(id) {
    lastFocused = document.activeElement;
    $(id).classList.remove("hidden");
    document.body.classList.add("modal-open");
    var dialog = $(id).querySelector(".modal");
    if (dialog && dialog.focus) dialog.focus();
    if (id === "noteModal") watchNoteViewport(true);
    var auto = $(id).querySelector("[data-autofocus]");
    if (auto) setTimeout(function () { try { auto.focus(); } catch (e) { /* ignore */ } }, 40);
  }

  function closeModal(id) {
    if (id === "noteModal") watchNoteViewport(false);
    $(id).classList.add("hidden");
    if (!document.querySelector(".modal-backdrop:not(.hidden)")) {
      document.body.classList.remove("modal-open");
    }
    if (lastFocused && lastFocused.focus) {
      try { lastFocused.focus(); } catch (e) { /* ignore */ }
    }
  }

  function setIdle(id, value) {
    var el = $(id);
    if (!el || document.activeElement === el) return;
    var next = value || "";
    if (el.value !== next) el.value = next;
  }

  function draftSession() {
    var current = currentSession();
    if (current && current.status === "setup") return current;
    var fresh = blankSession(lastObserver());
    fresh.conferenceName = lastConference();
    fresh.location = lastLocation();
    state.sessions.push(fresh);
    state.currentId = fresh.id;
    return fresh;
  }

  function persistSetupFromForm() {
    if (document.body.dataset.view !== "setup") return null;
    var session = draftSession();
    session.title = $("sessionTitle").value;
    session.conferenceName = $("conferenceName").value;
    session.location = knownLocation($("location").value);
    session.predefinedFormat = $("predefinedFormat").value;
    session.speakers = $("speakers").value;
    session.sessionFormat = readSessionFormat("sessionFormat", session.speakers);
    var keptTimes = readPlannedTimes("plannedStart", "plannedEnd", session);
    session.plannedStart = keptTimes.start;
    session.plannedEnd = keptTimes.end;
    session.observer = $("observer").value;
    session.estimatedParticipants = parseParticipants($("participants").value);
    session.roomName = $("roomName").value;
    var length = readLength("lengthChoices", "lengthOther");
    session.plannedLengthChoice = length.choice;
    session.plannedLengthMin = length.minutes;
    if (!session.roomLayouts) session.roomLayouts = [];
    session.updatedAt = new Date().toISOString();
    save();
    return session;
  }

  function captureRunningFields() {
    var session = currentSession();
    var seg = runningSegment(session);
    if (!seg) return;
    var note = $("runNote");
    var group = $("runGroup");
    if (note) seg.note = note.value.trim();
    if (group) applyGroupAvg(seg, group.value);
  }

  function startSegment(session, type, when, extra) {
    extra = extra || {};
    var iso = when.toISOString();
    var running = runningSegment(session);
    if (running) running.end = iso;
    var groupSize = extra.groupSize != null ? extra.groupSize : null;
    var groupSizeAvg = extra.groupSizeAvg || (groupSize != null ? String(groupSize) : "");
    session.segments.push({
      id: uid(),
      type: type,
      otherLabel: extra.otherLabel || "",
      loudMusic: !!extra.loudMusic && isDrinkingLabel(extra.otherLabel),
      start: iso,
      end: null,
      note: extra.note || "",
      conversationTopic: "",
      groupSize: groupSizeAvg === "plenary" ? null : groupSize,
      groupSizeAvg: groupSizeAvg
    });
    session.status = "live";
    session.updatedAt = iso;
    save();
    render();
  }

  function chooseActivity(type) {
    var session = currentSession();
    if (!session || (session.status !== "live" && session.status !== "setup")) return;
    var nowMs = Date.now();
    if (lastTap.type === type && nowMs - lastTap.at < DOUBLE_TAP_MS) {
      toast("Double tap ignored");
      return;
    }
    if (type === "Other activity") {
      $("otherNameText").value = "";
      openModal("otherNameModal");
      window.setTimeout(function () {
        var field = $("otherNameText");
        if (field) field.focus();
      }, 30);
      return;
    }
    lastTap = { type: type, at: nowMs };
    captureRunningFields();
    startSegment(session, type, new Date(), {});
    buzz();
  }

  function markOtherQuick(containerId, value) {
    var box = $(containerId);
    if (!box) return;
    var chips = box.querySelectorAll("[data-other-quick]");
    for (var i = 0; i < chips.length; i++) {
      if (chips[i].getAttribute("data-other-quick") === value) chips[i].setAttribute("aria-pressed", "true");
      else chips[i].removeAttribute("aria-pressed");
    }
  }

  function bindOtherQuick(containerId, fieldId, saveId) {
    var box = $(containerId);
    if (!box) return;
    box.addEventListener("click", function (ev) {
      var chip = ev.target.closest("[data-other-quick]");
      if (!chip || !box.contains(chip)) return;
      var label = chip.getAttribute("data-other-quick");
      var field = $(fieldId);
      if (chip.getAttribute("aria-pressed") === "true") {
        if (field.value.trim() === label) field.value = "";
        chip.removeAttribute("aria-pressed");
      } else {
        field.value = label;
        markOtherQuick(containerId, label);
      }
      if (saveId && $(saveId)) $(saveId).disabled = false;
      if (fieldId === "otherText" || fieldId === "editOther") syncDrinkingLoud(fieldId === "otherText" ? "other" : "edit");
    });
  }

  function syncDrinkingLoud(which) {
    if (which === "other") {
      var drinking = isDrinkingLabel($("otherText").value);
      if (!drinking) {
        $("otherLoudMusic").checked = false;
        otherLoudDismissed = false;
      }
      $("otherLoud").classList.toggle("hidden", !drinking || otherLoudDismissed);
      return;
    }
    var editDrinking = $("editType").value === "Other activity" && isDrinkingLabel($("editOther").value);
    if (!editDrinking) $("editLoudMusic").checked = false;
    $("editLoud").classList.toggle("hidden", !editDrinking);
  }

  function openOther(when) {
    pendingOtherAt = when;
    $("otherText").value = "";
    setChips("otherGroupChips", "");
    $("otherSave").disabled = false;
    $("otherLoudMusic").checked = false;
    otherLoudDismissed = false;
    syncDrinkingLoud("other");
    markOtherQuick("otherQuick", "");
    openModal("otherModal");
    buzz();
  }

  function closeOtherName() {
    closeModal("otherNameModal");
  }

  function confirmOtherName() {
    var text = $("otherNameText").value.trim();
    closeOtherName();
    if (!text) return;
    var session = currentSession();
    if (!session || (session.status !== "live" && session.status !== "setup")) return;
    var nowMs = Date.now();
    if (lastTap.type === "Other activity" && nowMs - lastTap.at < DOUBLE_TAP_MS) {
      toast("Double tap ignored");
      return;
    }
    lastTap = { type: "Other activity", at: nowMs };
    captureRunningFields();
    startSegment(session, "Other activity", new Date(), { note: text, otherLabel: "" });
    buzz();
  }

  function confirmOther() {
    var label = $("otherText").value.trim();
    if (!pendingOtherAt) return;
    var session = currentSession();
    if (!session || (session.status !== "live" && session.status !== "setup")) return;
    captureRunningFields();
    var when = pendingOtherAt;
    pendingOtherAt = null;
    closeModal("otherModal");
    var size = parseGroupSize(readGroupAvg("otherGroupChips"));
    var drinking = isDrinkingLabel(label);
    startSegment(session, "Other activity", when, {
      otherLabel: canonicalOtherLabel(label),
      loudMusic: drinking && $("otherLoudMusic").checked,
      groupSize: size,
      groupSizeAvg: size != null ? String(size) : "",
      note: ""
    });
  }

  function bindChipRow(containerId) {
    $(containerId).addEventListener("click", function (ev) {
      var chip = ev.target.closest("[data-chip]");
      if (!chip || !$(containerId).contains(chip)) return;
      var next = chip.getAttribute("aria-pressed") === "true" ? "" : chip.getAttribute("data-chip");
      setChips(containerId, next);
    });
  }

  function setChips(containerId, value) {
    var chips = $(containerId).querySelectorAll("[data-chip]");
    for (var i = 0; i < chips.length; i++) {
      if (value && chips[i].getAttribute("data-chip") === value) chips[i].setAttribute("aria-pressed", "true");
      else chips[i].removeAttribute("aria-pressed");
    }
  }

  function readGroupAvg(containerId) {
    var pressed = $(containerId).querySelector("[aria-pressed='true']");
    return pressed ? pressed.getAttribute("data-chip") : "";
  }

  function showGroupAvg(containerId, value) {
    var presets = { "2": true, "3": true, "4": true, "5": true, "6": true };
    setChips(containerId, value && presets[value] ? value : "");
  }

  function commitGroupAvg(seg, containerId) {
    var picked = readGroupAvg(containerId);
    var previous = seg.groupSizeAvg || "";
    var chips = { "2": true, "3": true, "4": true, "5": true, "6": true };
    if (picked) applyGroupAvg(seg, picked);
    else if (chips[previous]) applyGroupAvg(seg, "");
  }

  function openNoteSheet(seg) {
    noteSegmentId = seg.id;
    $("noteTitle").textContent = activityLabel(seg.type);
    $("noteActivity").textContent = "Activity: " + activityLabel(seg.type);
    $("noteText").value = seg.note || "";
    var conversation = seg.type === "Conversation";
    $("noteGroupWrap").classList.toggle("hidden", !conversation);
    if (conversation) showGroupAvg("noteChips", seg.groupSizeAvg || "");
    openModal("noteModal");
  }

  function saveNoteSheet() {
    var session = currentSession();
    var seg = findSegment(session, noteSegmentId);
    if (seg) {
      seg.note = $("noteText").value.trim();
      if (seg.type === "Conversation") commitGroupAvg(seg, "noteChips");
      session.updatedAt = new Date().toISOString();
      if (session.status === "ended") session.dirtyExport = true;
      save();
    }
    noteSegmentId = null;
    closeModal("noteModal");
    render();
  }

  function skipNoteSheet() {
    noteSegmentId = null;
    closeModal("noteModal");
  }

  function cancelOther() {
    pendingOtherAt = null;
    lastTap = { type: "", at: 0 };
    closeModal("otherModal");
  }

  function undoLast() {
    var session = currentSession();
    if (!session || session.status !== "live" || !session.segments.length) return;
    session.segments.pop();
    if (session.segments.length) session.segments[session.segments.length - 1].end = null;
    lastTap = { type: "", at: 0 };
    session.updatedAt = new Date().toISOString();
    save();
    render();
    toast("Last tap undone");
  }

  function paintCloseSlider(sliderId, stayedId, leftId, stayedValue) {
    var stayed = snapLeftPct(stayedValue);
    var left = 100 - stayed;
    var slider = $(sliderId);
    slider.value = String(stayed);
    slider.style.setProperty("--split", stayed + "%");
    if (slider.parentElement) slider.parentElement.style.setProperty("--split", stayed + "%");
    $(stayedId).textContent = stayed + "% stayed talking";
    $(leftId).textContent = left + "% left right away";
    return left;
  }

  function emptyDetailItems(session) {
    var items = [];
    if (!(session.title || "").trim()) items.push({ id: "liveTitle", label: "Session title *", required: true });
    if (!speakersList(session).length) items.push({ id: "liveSpeakers", label: "Speaker name(s) *", required: true });
    if (session.estimatedParticipants == null) items.push({ id: "liveParticipants", label: "Est. nr. of participants at start *", required: true });
    if (!layoutSummary(session)) items.push({ id: "liveLayoutBtn", label: "Room layout *", required: true });
    if (!clockValue(session.plannedStart)) items.push({ id: "livePlanned", label: "Planned start", required: false });
    if (session.plannedLengthMin == null) items.push({ id: "liveLengthChoices", label: "Planned duration", required: false });
    return items;
  }

  function syncEmptyCount(session) {
    var el = $("emptyCount");
    if (!el || !session) return;
    var n = emptyDetailItems(session).filter(function (item) { return item.required; }).length;
    el.textContent = n ? (n + (n === 1 ? " required field empty" : " required fields empty")) : "";
  }

  var dayUserOpen = null;
  var dayForId = null;
  var daySyncing = false;

  function syncDayCard(session) {
    var card = $("dayCard");
    if (!card || !session) return;
    if (dayForId !== session.id) {
      dayForId = session.id;
      dayUserOpen = null;
    }
    var focusInside = card.contains(document.activeElement);
    var wantOpen = dayUserOpen === true || focusInside;
    daySyncing = true;
    if (wantOpen) card.setAttribute("open", "");
    else card.removeAttribute("open");
    daySyncing = false;
    var bits = [];
    var conf = (session.conferenceName || "").trim();
    var loc = knownLocation(session.location);
    var obs = (session.observer || "").trim();
    if (conf) bits.push(conf);
    if (loc) bits.push(loc);
    if (obs) bits.push(obs);
    var summary = $("daySummary");
    if (summary) summary.textContent = bits.length ? bits.join(" · ") : "This gathering";
  }

  var detailsUserOpen = null;
  var detailsForId = null;
  var detailsSyncing = false;

  function syncDetailsCard(session) {
    var details = $("liveDetails");
    if (!details || !session) return;
    if (detailsForId !== session.id) {
      detailsForId = session.id;
      detailsUserOpen = null;
    }
    var wantOpen = detailsUserOpen === true || details.contains(document.activeElement);
    detailsSyncing = true;
    if (wantOpen) details.setAttribute("open", "");
    else details.removeAttribute("open");
    detailsSyncing = false;
  }

  function showEmptyFields(items) {
    $("emptyFieldsList").innerHTML = items.map(function (item) {
      return "<li>" + escapeHtml(item.label) + "</li>";
    }).join("");
    openModal("emptyFieldsModal");
  }

  function fillEmptyNow() {
    closeModal("emptyFieldsModal");
    var session = currentSession();
    var missing = session ? emptyDetailItems(session) : [];
    var details = $("liveDetails");
    detailsUserOpen = true;
    if (details) details.setAttribute("open", "");
    var first = missing.length ? $(missing[0].id) : details;
    if (first && first.scrollIntoView) first.scrollIntoView({ block: "center", behavior: "smooth" });
    if (first && first.focus) {
      try { first.focus(); } catch (err) { /* length chips are not focusable */ }
    }
  }

  function closeAnyway() {
    closeModal("emptyFieldsModal");
    proceedEnd();
  }

  function openEnd() {
    var session = currentSession();
    if (!session || session.status !== "live" || !session.segments.length) return;
    var missing = emptyDetailItems(session);
    if (missing.length) {
      showEmptyFields(missing);
      return;
    }
    proceedEnd();
  }

  function proceedEnd() {
    var session = currentSession();
    if (!session || session.status !== "live" || !session.segments.length) return;
    if (!session.endHoldAt) {
      captureRunningFields();
      var running = runningSegment(session);
      if (running) {
        var iso = new Date().toISOString();
        running.end = iso;
        session.endedAt = iso;
        session.endHoldAt = iso;
        session.updatedAt = iso;
        save();
        render();
      }
    }
    closeTouched = false;
    paintCloseSlider("closeSlider", "closeStayed", "closeLeft", 50);
    $("closingComment").value = "";
    var endCount = session.participantsEnd != null ? session.participantsEnd : session.estimatedParticipants;
    $("closeParticipants").value = endCount == null ? "" : String(endCount);
    openModal("endModal");
  }

  function cancelEnd() {
    var session = currentSession();
    if (session && session.status === "live" && session.endHoldAt) {
      var last = session.segments[session.segments.length - 1];
      if (last && last.end === session.endHoldAt) last.end = null;
      if (session.endedAt === session.endHoldAt) session.endedAt = null;
      session.endHoldAt = null;
      session.updatedAt = new Date().toISOString();
      save();
      render();
    }
    closeModal("endModal");
  }

  function isIOS() {
    var ua = navigator.userAgent || "";
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    return navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  }

  function canShareFiles(files) {
    if (!files || !files[0] || !files[1] || !navigator.share || !navigator.canShare) return false;
    try { return navigator.canShare({ files: files }); } catch (e) { return false; }
  }

  function clickDownload(job) {
    var blob = new Blob([(job.bom ? "\ufeff" : "") + job.text], { type: job.mime + ";charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = job.name;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    setTimeout(function () {
      link.remove();
      URL.revokeObjectURL(url);
    }, 4000);
  }

  function downloadBoth(jobs) {
    return new Promise(function (resolve) {
      var index = 0;
      function next() {
        if (index >= jobs.length) {
          resolve();
          return;
        }
        clickDownload(jobs[index]);
        index += 1;
        if (index >= jobs.length) {
          resolve();
          return;
        }
        setTimeout(next, 1000);
      }
      next();
    });
  }

  function downloadBlocked() {
    try {
      var link = document.createElement("a");
      if (typeof link.download === "undefined") return true;
      var ua = navigator.userAgent || "";
      if (/\b(FBAN|FBAV|Instagram|Line\/|Twitter|LinkedInApp|Snapchat|MicroMessenger|; wv\)|\bwv\b)/i.test(ua)) return true;
      return false;
    } catch (err) {
      return true;
    }
  }

  function rememberFiles(session, files) {
    session.lastFiles = {
      txtName: files.txtName,
      csvName: files.csvName,
      method: isIOS() ? "share" : "download",
      savedAt: new Date().toISOString()
    };
    session.dirtyExport = false;
  }

  function showManualSave(session, message) {
    session.manualSave = true;
    exportNote = { text: message, error: true };
    save();
    render();
  }

  function sendExportFiles(session, files) {
    if (isIOS()) {
      var packed = [files.txtFile, files.csvFile];
      if (!canShareFiles(packed)) {
        showManualSave(session, "This browser cannot save the files on its own. Tap Save to try again.");
        return;
      }
      navigator.share({
        files: packed,
        title: "Session Activities Survey — " + COORDINATOR,
        text: "Save both files to Files, then email them to " + COORDINATOR + ".\n\n" + files.txtName + "\n" + files.csvName
      }).catch(function (err) {
        if (err && err.name === "AbortError") return;
        showManualSave(session, "The files were not saved. Tap Save to try again.");
      });
      return;
    }
    downloadBoth([
      { name: files.txtName, text: files.txt, mime: "text/plain", bom: false },
      { name: files.csvName, text: files.csv, mime: "text/csv", bom: true }
    ]);
  }

  function autoSaveFiles(session) {
    var files = buildFiles(session);
    rememberFiles(session, files);
    if (downloadBlocked()) {
      showManualSave(session, "This browser cannot save the files on its own. Tap Save to try again.");
      return;
    }
    exportNote = { text: "", error: false };
    session.manualSave = false;
    save();
    render();
    try {
      sendExportFiles(session, files);
    } catch (err) {
      showManualSave(session, "The files were not saved. Tap Save to try again.");
    }
  }

  function retrySaveFiles() {
    var session = currentSession();
    if (!session) return;
    var files = buildFiles(session);
    rememberFiles(session, files);
    save();
    try {
      sendExportFiles(session, files);
    } catch (err) {
      setStatus("The files were not saved. Tap Save to try again.", true);
    }
  }

  function finalizeSession(storeClose) {
    var session = currentSession();
    if (!session || session.status !== "live" || !session.segments.length) return;
    captureRunningFields();
    var last = session.segments[session.segments.length - 1];
    var whenIso = (last && last.end) || session.endHoldAt || session.endedAt || new Date().toISOString();
    if (last && !last.end) last.end = whenIso;
    if (storeClose) {
      session.participantsEnd = parseParticipants($("closeParticipants").value);
      session.closing = {
        leftRightAwayPct: closeTouched ? paintCloseSlider("closeSlider", "closeStayed", "closeLeft", $("closeSlider").value) : null,
        answer: "",
        otherText: "",
        comment: $("closingComment").value.trim()
      };
    } else {
      session.closing = null;
    }
    session.status = "ended";
    session.endedAt = (last && last.end) || whenIso;
    session.endHoldAt = null;
    session.updatedAt = session.endedAt;
    state.screen = null;
    closeModal("endModal");
    autoSaveFiles(session);
  }

  function clearDirty(session) {
    if (!session || !session.dirtyExport) return;
    session.dirtyExport = false;
    save();
    var note = $("dirtyNote");
    if (note) note.remove();
  }

  function openMailto(session, files) {
    var subject = "Session Activities Survey: " + (session.title || "session") +
      (session.observer ? " — " + session.observer : "");
    var body = files.txt + "\n\n---\nPlease attach the CSV file " + files.csvName + " as well.";
    var href = "mailto:" + COORDINATOR +
      "?subject=" + encodeURIComponent(subject) +
      "&body=" + encodeURIComponent(body);
    var message = "Your mail app should open a message to " + COORDINATOR +
      " with the text report. Attach the CSV file " + files.csvName + ".";
    if (href.length > 1900) {
      copyText(files.txt, true);
      message = "The report is long for an email link, so the text was copied. Email " +
        COORDINATOR + " and attach " + files.csvName + ".";
      setStatus(message, true);
      return;
    }
    setStatus(message);
    window.location.href = href;
  }

  function emailToMaarten(session) {
    if (!session) return;
    var files = buildFiles(session);
    var packed = [files.txtFile, files.csvFile];
    var payload = {
      files: packed,
      title: "Session Activities Survey — " + COORDINATOR,
      text: "To: " + COORDINATOR + "\n\n" + files.txt
    };
    if (canShareFiles(packed)) {
      navigator.share(payload).then(function () {
        clearDirty(session);
        setStatus("Shared. Send both files to " + COORDINATOR + ".");
      }).catch(function (err) {
        if (err && err.name === "AbortError") return;
        openMailto(session, files);
      });
      return;
    }
    openMailto(session, files);
  }

  function shareReport(session) {
    var files = buildFiles(session);
    var packed = [files.txtFile, files.csvFile];
    var title = "Session Activities Survey: " + (session.title || "session");
    if (canShareFiles(packed)) {
      navigator.share({ files: packed, title: title, text: files.txt }).then(function () {
        clearDirty(session);
        setStatus("Shared.");
      }).catch(function (err) {
        if (err && err.name === "AbortError") return;
        shareText(files, title);
      });
      return;
    }
    shareText(files, title);
  }

  function shareText(files, title) {
    if (navigator.share) {
      navigator.share({ title: title, text: files.txt }).then(function () {
        setStatus("Shared the text report. Use Save CSV if you still need the spreadsheet.");
      }).catch(function (err) {
        if (err && err.name === "AbortError") return;
        copyText(files.txt, true);
        setStatus("Sharing did not work. The text report was copied.", true);
      });
      return;
    }
    copyText(files.txt, true);
    setStatus("Sharing is not available in this browser. The text report was copied.");
  }

  function copyText(value, silent) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(value).then(function () {
        if (!silent) {
          setStatus("Copied the text report.");
          toast("Copied");
        }
      }).catch(function () { return fallbackCopy(value, silent); });
    }
    return fallbackCopy(value, silent);
  }

  function fallbackCopy(value, silent) {
    return new Promise(function (resolve) {
      var area = document.createElement("textarea");
      area.value = value;
      area.setAttribute("readonly", "readonly");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      area.remove();
      if (!silent) {
        if (ok) {
          setStatus("Copied the text report.");
          toast("Copied");
        } else {
          setStatus("Could not copy. Select the text report and copy it yourself.", true);
        }
      }
      resolve(ok);
    });
  }

  function openWhatsApp(session) {
    var text = buildReport(session);
    var url = "https://wa.me/?text=" + encodeURIComponent(text);
    if (url.length > 1800) {
      copyText(text, true);
      setStatus("The report is long for a WhatsApp link, so it was copied. Open WhatsApp and paste it.", true);
      toast("Copied — paste in WhatsApp");
      return;
    }
    window.location.href = url;
  }

  function sendToServer() {
    var session = currentSession();
    if (!session || !serverAvailable) {
      setStatus("Send to server only works when this app is opened from the optional local server.", true);
      return;
    }
    var files = buildFiles(session);
    fetch("./submit", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({
        filename: files.txtName,
        text: files.txt,
        csvFilename: files.csvName,
        csv: "\ufeff" + files.csv,
        title: session.title || "",
        observer: session.observer || ""
      })
    }).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok || !data || !data.ok) throw new Error((data && data.error) || "Server could not save the report");
        return data;
      });
    }).then(function (data) {
      clearDirty(session);
      var extra = data.csvFilename ? " and “" + data.csvFilename + "”" : "";
      setStatus("Saved on the server as “" + data.filename + "”" + extra + ".");
      toast("Sent to server");
    }).catch(function (err) {
      setStatus((err && err.message) || "Could not send to the server.", true);
    });
  }

  function createNewSession() {
    var current = currentSession();
    if (isBlank(current)) {
      current.conferenceName = lastConference();
      current.location = lastLocation();
      current.observer = lastObserver() === current.observer ? current.observer : (lastObserver() || current.observer);
      current.plannedStart = "";
      current.plannedEnd = "";
      current.plannedStartEdited = false;
      current.title = "";
      current.speakers = "";
      current.sessionFormat = "";
      current.predefinedFormat = "";
      current.estimatedParticipants = null;
      current.participantsEnd = null;
      current.roomName = "";
      current.roomLayouts = [];
      current.roomLayoutOther = "";
      current.plannedLengthChoice = "";
      current.plannedLengthMin = null;
      current.updatedAt = new Date().toISOString();
      state.screen = null;
      exportNote = { text: "", error: false };
      save();
      render();
      return;
    }
    var fresh = blankSession(lastObserver());
    fresh.conferenceName = lastConference();
    fresh.location = lastLocation();
    state.sessions.push(fresh);
    state.currentId = fresh.id;
    state.screen = null;
    exportNote = { text: "", error: false };
    save();
    render();
  }

  function requestNewSession() {
    var session = currentSession();
    if (session && session.status === "live" && (session.segments.length || (session.title || "").trim())) {
      openModal("newModal");
      return;
    }
    createNewSession();
  }

  function openSession(id) {
    if (!findSession(id)) return;
    state.currentId = id;
    state.screen = null;
    exportNote = { text: "", error: false };
    save();
    render();
  }

  function openSessionSetup() {
    var session = currentSession();
    if (!session || session.status !== "ended") return;
    $("setupEditConference").value = session.conferenceName || "";
    $("setupEditLocation").value = knownLocation(session.location);
    $("setupEditPredefined").value = session.predefinedFormat || "";
    $("setupEditTitle").value = session.title || "";
    $("setupEditSpeakers").value = session.speakers || "";
    syncFormatUI("setupEditFormatWrap", "setupEditFormat", session.speakers, session.sessionFormat);
    $("setupEditRoom").value = session.roomName || "";
    $("setupEditPlanned").value = clockValue(session.plannedStart);
    $("setupEditPlannedEnd").value = clockValue(session.plannedEnd);
    $("setupEditObserver").value = session.observer || "";
    $("setupEditParticipants").value = session.estimatedParticipants == null ? "" : String(session.estimatedParticipants);
    $("setupEditParticipantsEnd").value = session.participantsEnd == null ? "" : String(session.participantsEnd);
    layoutDraft = { ids: (session.roomLayouts || []).slice(), other: session.roomLayoutOther || "" };
    paintLayoutButton("setupEditLayoutBtn", layoutDraft.ids, layoutDraft.other);
    paintLength("setupEditLengthChoices", "setupEditLengthOtherWrap", "setupEditLengthOther", session.plannedLengthChoice || "", session.plannedLengthMin);
    var closing = session.closing;
    var hasPct = !!(closing && typeof closing.leftRightAwayPct === "number");
    paintCloseSlider("setupEditCloseSlider", "setupEditCloseStayed", "setupEditCloseLeft", hasPct ? 100 - closing.leftRightAwayPct : 50);
    var legacy = closing && !hasPct && closing.answer ? "Saved answer: " + closingAnswerText(session) + ". Move the slider to replace it." : "";
    $("setupEditLegacy").textContent = legacy;
    $("setupEditLegacy").classList.toggle("hidden", !legacy);
    setupEditCloseTouched = false;
    $("setupEditError").textContent = "";
    openModal("setupEditModal");
  }

  function saveSessionSetup() {
    var session = currentSession();
    if (!session || session.status !== "ended") return;
    var title = $("setupEditTitle").value.trim();
    var observer = $("setupEditObserver").value.trim();
    if (!title) {
      $("setupEditError").textContent = "Add a session title.";
      $("setupEditTitle").focus();
      return;
    }
    if (!observer) {
      $("setupEditError").textContent = "Add your name so the file can be identified.";
      $("setupEditObserver").focus();
      return;
    }
    session.conferenceName = $("setupEditConference").value.trim();
    session.location = knownLocation($("setupEditLocation").value);
    session.predefinedFormat = $("setupEditPredefined").value.trim();
    session.title = title;
    session.speakers = $("setupEditSpeakers").value;
    session.sessionFormat = readSessionFormat("setupEditFormat", session.speakers);
    session.roomName = $("setupEditRoom").value.trim();
    var editedTimes = readPlannedTimes("setupEditPlanned", "setupEditPlannedEnd", session);
    session.plannedStart = editedTimes.start;
    session.plannedEnd = editedTimes.end;
    session.observer = observer;
    session.estimatedParticipants = parseParticipants($("setupEditParticipants").value);
    session.participantsEnd = parseParticipants($("setupEditParticipantsEnd").value);
    session.roomLayouts = (layoutDraft.ids || []).slice();
    session.roomLayoutOther = layoutDraft.other || "";
    var length = readLength("setupEditLengthChoices", "setupEditLengthOther");
    session.plannedLengthChoice = length.choice;
    session.plannedLengthMin = length.minutes;
    var hasPct = !!(session.closing && typeof session.closing.leftRightAwayPct === "number");
    if (hasPct || setupEditCloseTouched) {
      var keptComment = session.closing && session.closing.comment ? session.closing.comment : "";
      session.closing = {
        leftRightAwayPct: paintCloseSlider("setupEditCloseSlider", "setupEditCloseStayed", "setupEditCloseLeft", $("setupEditCloseSlider").value),
        answer: "",
        otherText: "",
        comment: keptComment
      };
    }
    session.updatedAt = new Date().toISOString();
    session.dirtyExport = true;
    save();
    closeModal("setupEditModal");
    render();
    toast("Session updated");
  }

  function askDelete(id) {
    var session = findSession(id);
    if (!session) return;
    deletingId = id;
    var title = session.title || "Untitled session";
    $("deleteBody").textContent = title + " will be removed from this phone. Files already saved in Downloads or Files stay there. This cannot be undone.";
    openModal("deleteModal");
  }

  function confirmDelete() {
    if (!deletingId) return;
    var id = deletingId;
    deletingId = null;
    state.sessions = state.sessions.filter(function (session) { return session.id !== id; });
    if (state.currentId === id) {
      state.currentId = null;
      state.screen = "past";
    }
    save();
    closeModal("deleteModal");
    render();
    toast("Session deleted");
  }

  function showPast() {
    if (document.body.dataset.view === "setup" && ($("conferenceName").value || $("location").value || $("predefinedFormat").value || $("sessionTitle").value || $("observer").value || $("speakers").value || $("participants").value || $("roomName").value)) {
      persistSetupFromForm();
    }
    if (document.body.dataset.view === "live") {
      captureRunningFields();
      save();
    }
    state.screen = "past";
    render();
  }

  function togglePast() {
    if (state.screen === "past") {
      state.screen = null;
      render();
      return;
    }
    showPast();
  }

  function logSuffix(seg) {
    var bits = [];
    if (seg.groupSizeAvg === "plenary") bits.push("plenary");
    else if (seg.type === "Conversation" && seg.groupSize != null) bits.push("avg " + seg.groupSize);
    else if (seg.groupSize != null) bits.push("group " + seg.groupSize);
    var note = (seg.note || "").trim().replace(/\s+/g, " ");
    if (seg.type === "Other activity" && !String(seg.otherLabel || "").trim()) note = "";
    if (note.length > 24) note = note.slice(0, 23).trim() + "…";
    if (note) bits.push(note);
    var topic = topicLine(seg).replace(/\s+/g, " ");
    if (topic.length > 36) topic = topic.slice(0, 35).trim() + "…";
    if (topic) bits.push(topic);
    return bits.length ? " · " + bits.join(" · ") : "";
  }

  function liveLength(startIso) {
    var ms = Date.now() - new Date(startIso).getTime();
    var total = !isFinite(ms) || ms < 0 ? 0 : Math.floor(ms / 1000);
    return formatReportLength(total);
  }

  function segmentItemHtml(seg) {
    var ended = !!seg.end;
    var badge = ended
      ? '<span class="dur">' + escapeHtml(formatReportLength(segmentSeconds(seg))) + "</span>"
      : '<span class="dur" data-live-start="' + escapeHtml(seg.start) + '">' + escapeHtml(liveLength(seg.start)) + "</span>";
    var suffix = logSuffix(seg);
    var started = seg.start ? formatReportClock(new Date(seg.start)) : "";
    return '<li class="log-item" data-id="' + escapeHtml(seg.id) + '" data-type="' + escapeHtml(seg.type) + '" data-running="' + (ended ? "false" : "true") + '" data-seconds="' + (ended ? String(segmentSeconds(seg)) : "") + '">' +
      '<button type="button" class="log-line" data-edit="' + escapeHtml(seg.id) + '">' +
        (started ? '<span class="log-time">' + escapeHtml(started) + "</span>" : "") +
        '<span class="log-name">' + escapeHtml(segmentLabel(seg)) +
          (suffix ? '<span class="log-suffix">' + escapeHtml(suffix) + "</span>" : "") +
        "</span>" +
        badge +
      "</button></li>";
  }

  function renderLog(list, emptyEl, session) {
    var segs = orderedSegments(session);
    if (emptyEl) emptyEl.classList.toggle("hidden", !!segs.length);
    list.innerHTML = segs.map(segmentItemHtml).join("");
  }

  function renderStrip(session) {
    var speakers = speakersList(session).join(", ") || "No speakers yet";
    var planned = parseDatetimeLocal(session.plannedStart);
    $("sessionStrip").innerHTML =
      '<p class="strip-title">' + escapeHtml(session.title || "Untitled session") + "</p>" +
      '<p class="strip-sub">' + escapeHtml(speakers) + " · Planned " + escapeHtml(planned ? formatHM(planned) : "-") + "</p>";
  }

  function bindRunning(seg) {
    var note = $("runNote");
    var group = $("runGroup");
    var undo = $("undoBtn");
    if (undo) {
      undo.disabled = !currentSession().segments.length;
      undo.addEventListener("click", undoLast);
    }
    var notes = $("runNotesBtn");
    if (notes) {
      notes.addEventListener("click", function () {
        var live = runningSegment(currentSession());
        if (live) openNoteSheet(live);
      });
    }
    if (note) {
      note.value = seg && seg.note ? seg.note : "";
      note.addEventListener("input", function () {
        var live = runningSegment(currentSession());
        if (!live) return;
        live.note = note.value;
        liveSessionTouch();
      });
      note.addEventListener("blur", function () {
        captureRunningFields();
        save();
      });
    }
    if (group) {
      group.value = seg && seg.groupSize != null ? String(seg.groupSize) : "";
      group.addEventListener("input", function () {
        var live = runningSegment(currentSession());
        if (!live) return;
        live.groupSize = parseGroupSize(group.value);
        liveSessionTouch();
      });
    }
    var chips = $("runGroupChips");
    if (chips && seg && seg.type === "Conversation") {
      var preset = seg.groupSize != null && seg.groupSize >= 2 && seg.groupSize <= 8 ? String(seg.groupSize) : "";
      setChips("runGroupChips", preset);
      bindChipRow("runGroupChips");
      chips.addEventListener("click", function () {
        var live = runningSegment(currentSession());
        if (!live || live.type !== "Conversation") return;
        applyGroupAvg(live, readGroupAvg("runGroupChips"));
        liveSessionTouch();
        render();
      });
    }
    var topic = $("runTopic");
    if (topic && seg && seg.type === "Conversation") {
      topic.value = seg.conversationTopic || "";
      topic.addEventListener("input", function () {
        var live = runningSegment(currentSession());
        if (!live || live.type !== "Conversation") return;
        live.conversationTopic = topic.value;
        liveSessionTouch();
        render();
      });
      topic.addEventListener("focus", function () {
        topic.classList.add("grown");
        revealRunTopic();
      });
      topic.addEventListener("blur", function () {
        topic.classList.remove("grown");
        var live = runningSegment(currentSession());
        if (!live || live.type !== "Conversation") return;
        live.conversationTopic = topic.value.trim();
        topic.value = live.conversationTopic;
        liveSessionTouch();
      });
    }
  }

  function revealRunTopic() {
    var area = $("runTopic");
    if (!area || document.activeElement !== area) return;
    var vv = window.visualViewport;
    if (vv) {
      var rect = area.getBoundingClientRect();
      var visibleBottom = vv.offsetTop + vv.height - 12;
      if (rect.bottom > visibleBottom || rect.top < vv.offsetTop + 8) {
        try { area.scrollIntoView({ block: "center", inline: "nearest" }); } catch (e) { area.scrollIntoView(false); }
      }
    } else {
      try { area.scrollIntoView({ block: "center" }); } catch (e2) { /* ignore */ }
    }
  }

  function liveSessionTouch() {
    var session = currentSession();
    if (!session) return;
    session.updatedAt = new Date().toISOString();
    save();
  }

  function renderRunning(session) {
    var card = $("runningCard");
    var seg = shownRunning(session);
    var key = seg ? [seg.id, seg.type, seg.otherLabel || "", seg.groupSizeAvg || ""].join("|") : "none";
    markPressed(seg ? seg.type : "");
    if (card.getAttribute("data-key") === key && card.contains(document.activeElement)) {
      var ticking = $("runTimer");
      if (ticking && seg) ticking.textContent = formatElapsed(seg.start, seg.end);
      var undoLive = $("undoBtn");
      if (undoLive) undoLive.disabled = !session.segments.length;
      return;
    }
    card.setAttribute("data-key", key);
    if (!seg) {
      card.innerHTML =
        '<p class="run-empty-title">Tap an activity to start timing</p>' +
        '<button type="button" class="undo-btn" id="undoBtn">Undo last tap</button>';
      bindRunning(null);
      return;
    }
    var groupLine = seg.type === "Conversation" ? "" : groupPlain(seg);
    var groupField = groupLine ? '<p class="run-group">' + escapeHtml(groupLine) + "</p>" : "";
    var catFields = "";
    if (seg.type === "Conversation") {
      catFields =
        '<div class="run-cat">' +
          '<label id="runGroupLabel">Estimated average group size</label>' +
          '<div class="chip-row size-choices" id="runGroupChips" role="radiogroup" aria-labelledby="runGroupLabel">' +
            '<button type="button" class="chip" data-chip="2">2</button>' +
            '<button type="button" class="chip" data-chip="3">3</button>' +
            '<button type="button" class="chip" data-chip="4">4</button>' +
            '<button type="button" class="chip" data-chip="5">5</button>' +
            '<button type="button" class="chip" data-chip="6">6</button>' +
            '<button type="button" class="chip" data-chip="7">7</button>' +
            '<button type="button" class="chip" data-chip="8">8</button>' +
          "</div>" +
          '<label for="runTopic">Topic or task for conversation</label>' +
          '<textarea id="runTopic" rows="1" placeholder="Specific instructions given for these conversations"></textarea>' +
        "</div>";
    }
    card.innerHTML =
      '<p class="run-kicker"><span class="run-dot" aria-hidden="true"></span><span class="run-kicker-label">Running:</span><span class="run-kicker-name">' + escapeHtml(segmentLabel(seg)) + "</span></p>" +
      '<div class="run-clock-row">' +
        '<p class="run-timer" id="runTimer">' + escapeHtml(formatElapsed(seg.start, seg.end)) + "</p>" +
        '<div class="run-actions">' +
          '<button type="button" class="undo-btn" id="runNotesBtn">Note</button>' +
          '<button type="button" class="undo-btn" id="undoBtn">Undo last tap</button>' +
        "</div>" +
      "</div>" +
      catFields +
      groupField;
    bindRunning(seg);
  }

  function markPressed(type) {
    var buttons = $("activityGrid").querySelectorAll("button[data-type]");
    for (var i = 0; i < buttons.length; i++) {
      if (type && buttons[i].getAttribute("data-type") === type) buttons[i].setAttribute("aria-pressed", "true");
      else buttons[i].removeAttribute("aria-pressed");
    }
  }

  function saveCardHtml(session) {
    var files = session.lastFiles;
    var names = files
      ? '<div class="file-row"><p class="file-name">' + escapeHtml(files.txtName) + '</p><p class="file-name">' + escapeHtml(files.csvName) + "</p></div>"
      : "";
    var dirty = session.dirtyExport
      ? '<p id="dirtyNote">Details changed after these files were saved. Save them again before you email.</p>'
      : "";
    return '<p class="save-kicker">Session ended</p>' + names + dirty;
  }

  function totalsHtml(session) {
    var totals = computeTotals(session);
    var rows = shownBuckets(totals).map(function (bucket) {
      var shown = formatSeconds(bucket.seconds);
      var pct = (bucket.tenths / 10).toFixed(1);
      return '<div class="total-row" data-bucket="' + bucket.id + '" data-seconds="' + bucket.seconds + '" data-percent="' + pct + '">' +
        '<div class="top"><strong>' + escapeHtml(bucket.label) + '</strong><span class="nums">' +
        escapeHtml(shown) + " · " + pct + "%</span></div>" +
        '<div class="bar" aria-hidden="true"><span style="width:' + pct + '%"></span></div></div>';
    }).join("");
    var avg = formatAvg(totals.averageGroup);
    var comment = session.closing && session.closing.comment ? "<br>" + escapeHtml(session.closing.comment) : "";
    var times = timingFacts(session);
    var clockLines =
      '<p class="avg-line">Planned start: ' + escapeHtml(clockOrDash(times.planned)) + "</p>" +
      '<p class="avg-line">Planned end: ' + escapeHtml(clockOrDash(times.plannedEnd)) + "</p>" +
      '<p class="avg-line">Effective start: ' + escapeHtml(clockOrDash(times.started)) + "</p>" +
      '<p class="avg-line">Effective end: ' + escapeHtml(clockOrDash(times.ended)) + "</p>" +
      '<p class="avg-line">Minutes late (start): ' + escapeHtml(delayOrDash(times.startDelay)) + "</p>" +
      '<p class="avg-line">Minutes late (end): ' + escapeHtml(delayOrDash(times.endDelay)) + "</p>" +
      '<p class="avg-line">Actual duration: ' + escapeHtml(totals.totalSeconds ? formatSeconds(totals.totalSeconds) : "-") + "</p>";
    var conferenceLine = '<p class="avg-line">Gathering: ' + escapeHtml((session.conferenceName || "").trim() || "-") + "</p>";
    var locationLine = '<p class="avg-line">Location: ' + escapeHtml(knownLocation(session.location) || "-") + "</p>";
    var predefinedLine = '<p class="avg-line">Pre-defined session format: ' + escapeHtml((session.predefinedFormat || "").trim() || "-") + "</p>";
    var formatLine = speakersList(session).length >= 2
      ? '<p class="avg-line">Multi speaker format: ' + escapeHtml(sessionFormatValue(session.speakers, session.sessionFormat) || "-") + "</p>"
      : "";
    return conferenceLine + locationLine + formatLine + predefinedLine + clockLines +
      '<p class="avg-line">Est. nr. of participants at start: ' + escapeHtml(session.estimatedParticipants == null ? "-" : String(session.estimatedParticipants)) + "</p>" +
      '<p class="avg-line">Estimated participants (at close): ' + escapeHtml(session.participantsEnd == null ? "-" : String(session.participantsEnd)) + "</p>" +
      '<div class="total-head"><h2>Totals</h2><div class="session-len" data-total-seconds="' + totals.totalSeconds + '">' +
      escapeHtml(totals.totalSeconds ? formatSeconds(totals.totalSeconds) : "0 min") + "</div></div>" +
      rows +
      '<p class="engagement-kicker">Engagement</p>' +
      engagementTotals(session).filter(function (row) { return row.name !== "Unclassified" || row.seconds > 0; }).map(function (row) {
        var pct = (row.tenths / 10).toFixed(1);
        return '<div class="total-row" data-engagement="' + row.name + '" data-seconds="' + row.seconds + '" data-percent="' + pct + '">' +
          '<div class="top"><strong>' + escapeHtml(row.name) + '</strong><span class="nums">' +
          escapeHtml(engagementDuration(row.seconds)) + " · " + pct + "%</span></div>" +
          '<div class="bar" aria-hidden="true"><span style="width:' + pct + '%"></span></div></div>';
      }).join("") +
      '<p class="avg-line" data-group-avg="' + escapeHtml(avg == null ? "" : avg) + '">Average group size: ' +
      escapeHtml(avg == null ? "—" : avg) + "</p>" +
      (totals.plenaryCount ? '<p class="avg-line">Plenary (whole room): ' + totals.plenaryCount + "</p>" : "") +
      '<p class="closing-line"><strong>After the session closed</strong>' +
      escapeHtml(closingAnswerText(session)) + comment + "</p>";
  }

  function pastCardHtml(session) {
    var badgeClass = session.status === "ended" ? "ended" : (session.status === "live" ? "live" : "setup");
    var badgeText = session.status === "ended" ? "Ended" : (session.status === "live" ? "In progress" : "Not started");
    var speakers = speakersList(session).join(", ");
    var showEmail = session.status === "ended" || session.segments.length > 0;
    var email = showEmail ? '<button type="button" class="btn btn-primary" data-email>Email to Maarten</button>' : "";
    return '<article class="card session-card" data-id="' + escapeHtml(session.id) + '">' +
      '<div class="session-top"><h3>' + escapeHtml(session.title || "Untitled session") + '</h3>' +
      '<span class="badge ' + badgeClass + '">' + badgeText + "</span></div>" +
      '<p class="session-meta">' + escapeHtml(formatDateShort(sessionDate(session)) + " · " + (session.observer || "No observer name")) + "</p>" +
      '<p class="session-meta">' + escapeHtml([formatSeconds(sessionSeconds(session)), (session.roomName || "").trim(), speakers, session.estimatedParticipants == null ? "" : session.estimatedParticipants + " participants"].filter(Boolean).join(" · ")) + "</p>" +
      '<div class="session-actions' + (showEmail ? "" : " two") + '">' +
      '<button type="button" class="btn" data-open>Open</button>' + email +
      '<button type="button" class="btn btn-danger" data-delete>Delete</button></div></article>';
  }

  function markPlannedStartEdited() {
    var session = draftSession();
    session.plannedStartEdited = true;
  }

  function ensurePlannedStart() {}

  function renderSetup(session) {
    var model = session || {
      title: "",
      conferenceName: lastConference(),
      location: lastLocation(),
      speakers: "",
      plannedStart: "",
      plannedEnd: "",
      observer: lastObserver(),
      estimatedParticipants: null,
      roomName: ""
    };
    setIdle("conferenceName", model.conferenceName || "");
    setIdle("location", knownLocation(model.location));
    setIdle("predefinedFormat", model.predefinedFormat || "");
    setIdle("sessionTitle", model.title);
    setIdle("speakers", model.speakers);
    syncFormatUI("formatWrap", "sessionFormat", model.speakers, model.sessionFormat);
    setIdle("plannedStart", clockValue(model.plannedStart));
    setIdle("plannedEnd", clockValue(model.plannedEnd));
    setIdle("observer", model.observer);
    setIdle("participants", model.estimatedParticipants == null ? "" : String(model.estimatedParticipants));
    setIdle("roomName", model.roomName || "");
    paintLayoutButton("roomLayoutBtn", model.roomLayouts || [], model.roomLayoutOther || "");
    paintLength("lengthChoices", "lengthOtherWrap", "lengthOther", model.plannedLengthChoice || "", model.plannedLengthMin);
  }

  function renderLive(session) {
    renderStrip(session);
    setIdle("liveConference", session.conferenceName || "");
    setIdle("liveLocation", knownLocation(session.location));
    setIdle("livePlanned", clockValue(session.plannedStart));
    setIdle("livePlannedEnd", clockValue(session.plannedEnd));
    setIdle("liveTitle", session.title);
    setIdle("liveSpeakers", session.speakers);
    syncFormatUI("liveFormatWrap", "liveSessionFormat", session.speakers, session.sessionFormat);
    setIdle("liveRoomName", session.roomName || "");
    setIdle("livePredefined", session.predefinedFormat || "");
    paintLayoutButton("liveLayoutBtn", session.roomLayouts || [], session.roomLayoutOther || "");
    paintLength("liveLengthChoices", "liveLengthOtherWrap", "liveLengthOther", session.plannedLengthChoice || "", session.plannedLengthMin);
    setIdle("liveParticipants", session.estimatedParticipants == null ? "" : String(session.estimatedParticipants));
    setIdle("liveObserver", session.observer);
    var ended = session.status === "ended";
    $("liveEndedFields").classList.toggle("hidden", !ended);
    if (ended) {
      setIdle("liveParticipantsEnd", session.participantsEnd == null ? "" : String(session.participantsEnd));
      var closing = session.closing;
      var hasPct = !!(closing && typeof closing.leftRightAwayPct === "number");
      if (document.activeElement !== $("liveCloseSlider")) {
        paintCloseSlider("liveCloseSlider", "liveCloseStayed", "liveCloseLeft", hasPct ? 100 - closing.leftRightAwayPct : 50);
      }
      var legacy = closing && !hasPct && closing.answer ? "Saved answer: " + closingAnswerText(session) + ". Move the slider to replace it." : "";
      $("liveCloseLegacy").textContent = legacy;
      $("liveCloseLegacy").classList.toggle("hidden", !legacy);
    }
    renderRunning(session);
    renderLog($("logList"), null, session);
    $("logSection").classList.toggle("hidden", session.segments.length === 0);
    var endBtn = $("endSessionBtn");
    var started = session.segments.length > 0;
    endBtn.disabled = !started;
    endBtn.setAttribute("aria-disabled", started ? "false" : "true");
    syncEmptyCount(session);
    syncDayCard(session);
    syncDetailsCard(session);
  }

  function renderReport(session) {
    if (!session) return;
    $("saveFilesBlock").innerHTML = saveCardHtml(session);
    $("totalsCard").innerHTML = totalsHtml(session);
    renderLog($("reportLog"), null, session);
    var manual = $("manualSaveBtn");
    if (manual) manual.classList.toggle("hidden", !session.manualSave);
    var status = $("exportStatus");
    status.textContent = exportNote.text;
    status.classList.toggle("error", exportNote.error);
  }

  function listedSessions() {
    return state.sessions.filter(isListed);
  }

  function isRunningSession(session) {
    return !!(session && session.status === "live");
  }

  function deletableSessions() {
    return listedSessions().filter(function (session) { return !isRunningSession(session); });
  }

  function archiveChartHtml() {
    var sessions = listedSessions();
    var byType = {};
    ACTIVITY_TYPES.forEach(function (type) { byType[type] = 0; });
    var total = 0;
    sessions.forEach(function (session) {
      session.segments.forEach(function (seg) {
        var secs = segmentSeconds(seg);
        if (secs == null) return;
        var type = ACTIVITY_TYPES.indexOf(seg.type) === -1 ? "Other activity" : seg.type;
        byType[type] += secs;
        total += secs;
      });
    });
    var types = ACTIVITY_TYPES.filter(function (type) { return byType[type] > 0; });
    var tenths = shareTenths(types.map(function (type) { return byType[type]; }), total);
    var countLabel = sessions.length === 1 ? "1 session" : sessions.length + " sessions";
    var summary = countLabel + " · " + (total ? formatSeconds(total) : "0 min");
    var rows = types.map(function (type, index) {
      var pct = (tenths[index] / 10).toFixed(1);
      return '<div class="archive-row" data-activity="' + escapeHtml(activityLabel(type)) + '" data-seconds="' + byType[type] + '" data-percent="' + pct + '">' +
        '<div class="top"><span class="name">' + escapeHtml(activityLabel(type)) + '</span><span class="nums">' +
        escapeHtml(formatSeconds(byType[type])) + " · " + pct + "%</span></div>" +
        '<div class="bar" aria-hidden="true"><span style="width:' + pct + '%"></span></div></div>';
    }).join("");
    if (!rows) rows = '<p class="archive-empty">No timed activity yet.</p>';
    return '<p class="archive-summary" data-sessions="' + sessions.length + '" data-total-seconds="' + total + '">' + escapeHtml(summary) + "</p>" + rows;
  }

  function renderPast() {
    var list = listedSessions().sort(function (a, b) {
      return new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt);
    });
    $("archiveChart").innerHTML = archiveChartHtml();
    $("pastEmpty").classList.toggle("hidden", list.length > 0);
    $("pastList").innerHTML = list.map(pastCardHtml).join("");
    $("deleteAllBtn").classList.toggle("hidden", deletableSessions().length === 0);
  }

  function askDeleteAll() {
    var count = deletableSessions().length;
    if (!count) return;
    var noun = count === 1 ? "session" : "sessions";
    var running = state.sessions.some(isRunningSession);
    var extra = running ? " The session that is still running stays." : "";
    $("deleteAllBody").textContent = count + " " + noun + " will be deleted from this phone." + extra + " This cannot be undone.";
    openModal("deleteAllModal");
  }

  function confirmDeleteAll() {
    var removed = deletableSessions().length;
    if (!removed) {
      closeModal("deleteAllModal");
      return;
    }
    state.sessions = state.sessions.filter(function (session) {
      return isRunningSession(session) || !isListed(session);
    });
    if (!findSession(state.currentId)) {
      var live = state.sessions.filter(isRunningSession)[0];
      state.currentId = live ? live.id : null;
    }
    save();
    closeModal("deleteAllModal");
    render();
    toast(removed === 1 ? "1 session deleted" : removed + " sessions deleted");
  }

  function render() {
    var session = currentSession();
    var view = "live";
    if (state.screen === "past") view = "past";
    else if (session && session.status === "ended") view = "report";
    else {
      if (!session) session = draftSession();
      view = "live";
    }
    document.body.dataset.view = view;
    $("pastBtn").textContent = view === "past" ? "Back" : "Past";
    $("pastBtn").setAttribute("aria-label", view === "past" ? "Back to the session" : "Past sessions");
    if (view !== "setup") setupVisitKey = null;
    if (view === "live") renderLive(session);
    if (view === "report") renderReport(session);
    if (view === "past") renderPast();
  }

  function openEdit(id) {
    var session = currentSession();
    var seg = findSegment(session, id);
    if (!seg) return;
    editingId = id;
    $("editType").value = seg.type;
    $("editOther").value = seg.otherLabel || "";
    markOtherQuick("editQuick", seg.otherLabel || "");
    var otherSize = seg.type === "Other activity" || seg.type === "Conversation" ? seg.groupSize : null;
    var otherPreset = otherSize != null && otherSize >= 2 && otherSize <= 8 ? String(otherSize) : "";
    setChips("editGroupChips", otherPreset);
    if ((seg.type === "Other activity" || seg.type === "Conversation") && seg.groupSizeAvg === "plenary") editOtherGroupKept = "plenary";
    else editOtherGroupKept = otherPreset || otherSize == null ? null : String(otherSize);
    if ($("editTopic")) $("editTopic").value = seg.type === "Conversation" ? (seg.conversationTopic || "") : "";
    showGroupAvg("editChips", seg.type === "Conversation" ? (seg.groupSizeAvg || "") : "");
    $("editNote").value = seg.note || "";
    $("editLoudMusic").checked = !!seg.loudMusic && isDrinkingLabel(seg.otherLabel);
    $("editStart").textContent = formatHMS(new Date(seg.start));
    $("editDuration").textContent = seg.end ? formatSeconds(segmentSeconds(seg)) : "Still running";
    toggleEditFields();
    openModal("editModal");
  }

  function toggleEditFields() {
    var type = $("editType").value;
    $("editOtherWrap").classList.toggle("hidden", type !== "Other activity");
    $("editGroupWrap").classList.toggle("hidden", type !== "Other activity" && type !== "Conversation");
    $("editAvgWrap").classList.add("hidden");
    if ($("editTopicWrap")) $("editTopicWrap").classList.toggle("hidden", type !== "Conversation");
    syncDrinkingLoud("edit");
  }

  function saveEdit() {
    var session = currentSession();
    var seg = findSegment(session, editingId);
    if (!session || !seg) {
      editingId = null;
      closeModal("editModal");
      return;
    }
    var type = $("editType").value;
    var otherLabel = type === "Other activity" ? $("editOther").value.trim() : "";
    seg.type = type;
    seg.otherLabel = canonicalOtherLabel(otherLabel);
    seg.loudMusic = seg.otherLabel === "Drinking" && $("editLoudMusic").checked;
    if (type === "Conversation" || type === "Other activity") applyGroupAvg(seg, readGroupAvg("editGroupChips") || editOtherGroupKept || "");
    else applyGroupAvg(seg, "");
    seg.conversationTopic = type === "Conversation" && $("editTopic") ? $("editTopic").value.trim() : "";
    seg.note = $("editNote").value.trim();
    if (session.status === "ended") session.dirtyExport = true;
    session.updatedAt = new Date().toISOString();
    editingId = null;
    save();
    closeModal("editModal");
    render();
    toast("Activity updated");
  }

  function askDeleteLine() {
    var session = currentSession();
    var seg = findSegment(session, editingId);
    if (!session || !seg) return;
    var ordered = orderedSegments(session);
    var index = -1;
    for (var i = 0; i < ordered.length; i++) {
      if (ordered[i].id === seg.id) index = i;
    }
    var prev = index > 0 ? ordered[index - 1] : null;
    var next = index >= 0 && index < ordered.length - 1 ? ordered[index + 1] : null;
    var body;
    if (!seg.end && prev) {
      body = segmentLabel(seg) + " will be removed. " + segmentLabel(prev) + " will be running again.";
    } else if (prev && next) {
      body = segmentLabel(seg) + " will be removed. " + segmentLabel(prev) + " will run until " + segmentLabel(next) + " starts.";
    } else if (prev && seg.end) {
      body = segmentLabel(seg) + " will be removed. " + segmentLabel(prev) + " will cover the time through the end of this line.";
    } else {
      body = segmentLabel(seg) + " will be removed from this session.";
    }
    $("lineDeleteBody").textContent = body;
    openModal("lineDeleteModal");
  }

  function confirmDeleteLine() {
    var session = currentSession();
    var seg = findSegment(session, editingId);
    if (!session || !seg) {
      closeModal("lineDeleteModal");
      closeModal("editModal");
      editingId = null;
      return;
    }
    var ordered = orderedSegments(session);
    var index = -1;
    for (var i = 0; i < ordered.length; i++) {
      if (ordered[i].id === seg.id) index = i;
    }
    var prev = index > 0 ? ordered[index - 1] : null;
    var next = index >= 0 && index < ordered.length - 1 ? ordered[index + 1] : null;
    if (!seg.end) {
      if (prev) prev.end = null;
    } else if (prev && next) {
      prev.end = next.start;
    } else if (prev && seg.end) {
      prev.end = seg.end;
    }
    session.segments = session.segments.filter(function (item) { return item.id !== seg.id; });
    if (session.status === "ended") session.dirtyExport = true;
    session.updatedAt = new Date().toISOString();
    editingId = null;
    lastTap = { type: "", at: 0 };
    save();
    closeModal("lineDeleteModal");
    closeModal("editModal");
    render();
    toast("Line deleted");
  }

  function onLogClick(ev) {
    var button = ev.target.closest("[data-edit]");
    if (!button) return;
    openEdit(button.getAttribute("data-edit"));
  }

  function onLiveDetails() {
    var session = currentSession();
    if (!session || (session.status !== "live" && session.status !== "setup" && session.status !== "ended")) return;
    session.conferenceName = $("liveConference").value;
    session.location = knownLocation($("liveLocation").value);
    var liveTimes = readPlannedTimes("livePlanned", "livePlannedEnd", session);
    session.plannedStart = liveTimes.start;
    session.plannedEnd = liveTimes.end;
    session.title = $("liveTitle").value;
    session.speakers = $("liveSpeakers").value;
    session.sessionFormat = readSessionFormat("liveSessionFormat", session.speakers);
    syncFormatUI("liveFormatWrap", "liveSessionFormat", session.speakers, session.sessionFormat);
    session.roomName = $("liveRoomName").value;
    session.predefinedFormat = $("livePredefined").value;
    session.observer = $("liveObserver").value;
    session.estimatedParticipants = parseParticipants($("liveParticipants").value);
    var length = readLength("liveLengthChoices", "liveLengthOther");
    session.plannedLengthChoice = length.choice;
    session.plannedLengthMin = length.minutes;
    if (session.status === "ended") {
      session.participantsEnd = parseParticipants($("liveParticipantsEnd").value);
      var hasPct = !!(session.closing && typeof session.closing.leftRightAwayPct === "number");
      if (hasPct || liveCloseTouched) {
        var keptComment = session.closing && session.closing.comment ? session.closing.comment : "";
        session.closing = {
          leftRightAwayPct: paintCloseSlider("liveCloseSlider", "liveCloseStayed", "liveCloseLeft", $("liveCloseSlider").value),
          answer: "",
          otherText: "",
          comment: keptComment
        };
      }
      session.dirtyExport = true;
    }
    session.updatedAt = new Date().toISOString();
    save();
    syncEmptyCount(session);
    syncDayCard(session);
    if (document.body.dataset.view === "live") renderStrip(session);
  }

  function startTiming(ev) {
    ev.preventDefault();
    var session = draftSession();
    session.conferenceName = $("conferenceName").value.trim();
    session.location = knownLocation($("location").value);
    session.predefinedFormat = $("predefinedFormat").value.trim();
    session.title = $("sessionTitle").value.trim();
    session.speakers = $("speakers").value;
    session.sessionFormat = readSessionFormat("sessionFormat", session.speakers);
    var chosenTimes = readPlannedTimes("plannedStart", "plannedEnd", session);
    session.plannedStart = chosenTimes.start;
    session.plannedEnd = chosenTimes.end;
    session.observer = $("observer").value.trim();
    session.estimatedParticipants = parseParticipants($("participants").value);
    session.roomName = $("roomName").value.trim();
    var length = readLength("lengthChoices", "lengthOther");
    session.plannedLengthChoice = length.choice;
    session.plannedLengthMin = length.minutes;
    $("setupError").textContent = "";
    $("sessionTitle").value = session.title;
    $("observer").value = session.observer;
    // Next only opens the activity screen. Timing starts on the first activity tap.
    session.status = "live";
    session.updatedAt = new Date().toISOString();
    state.screen = null;
    save();
    render();
  }

  function fillEditTypes() {
    $("editType").innerHTML = ACTIVITY_TYPES.map(function (type) {
      return '<option value="' + escapeHtml(type) + '">' + escapeHtml(activityLabel(type)) + "</option>";
    }).join("");
  }

  function bind() {
    $("setupForm").addEventListener("submit", startTiming);
    ["conferenceName", "location", "predefinedFormat", "sessionTitle", "speakers", "roomName", "plannedStart", "plannedEnd", "observer", "participants"].forEach(function (id) {
      $(id).addEventListener("input", function () {
        if (id === "plannedStart" || id === "plannedEnd") markPlannedStartEdited();
        $("setupError").textContent = "";
        persistSetupFromForm();
        if (id === "speakers") {
          var current = currentSession();
          syncFormatUI("formatWrap", "sessionFormat", $("speakers").value, current ? current.sessionFormat : "");
        }
      });
      $(id).addEventListener("change", function () {
        if (id === "plannedStart" || id === "plannedEnd") markPlannedStartEdited();
        persistSetupFromForm();
      });
    });
    document.querySelectorAll('input[name="sessionFormat"]').forEach(function (radio) {
      radio.addEventListener("change", persistSetupFromForm);
    });
    $("setupEditSpeakers").addEventListener("input", function () {
      syncFormatUI("setupEditFormatWrap", "setupEditFormat", $("setupEditSpeakers").value, readSessionFormat("setupEditFormat", $("setupEditSpeakers").value));
    });
    $("lengthChoices").addEventListener("click", function (ev) { chooseLength(ev, "setup"); });
    $("setupEditLengthChoices").addEventListener("click", function (ev) { chooseLength(ev, "edit"); });
    $("lengthOther").addEventListener("input", function () {
      $("setupError").textContent = "";
      persistSetupFromForm();
    });
    $("roomLayoutBtn").addEventListener("click", function () { openLayoutSheet("setup"); });
    $("setupEditLayoutBtn").addEventListener("click", function () { openLayoutSheet("edit"); });
    $("layoutChoices").addEventListener("change", onLayoutChoiceChange);
    $("layoutChips").addEventListener("click", onLayoutChipClick);
    $("layoutDone").addEventListener("click", applyLayoutSheet);
    $("layoutModal").addEventListener("click", function (ev) {
      if (ev.target === $("layoutModal")) closeModal("layoutModal");
    });
    $("setupPastBtn").addEventListener("click", showPast);
    $("pastBtn").addEventListener("click", togglePast);

    ["liveConference", "liveLocation", "livePlanned", "livePlannedEnd", "liveTitle", "liveSpeakers", "liveRoomName", "livePredefined", "liveObserver", "liveParticipants", "liveParticipantsEnd", "liveLengthOther"].forEach(function (id) {
      $(id).addEventListener("input", onLiveDetails);
      $(id).addEventListener("change", onLiveDetails);
    });
    document.querySelectorAll('input[name="liveSessionFormat"]').forEach(function (radio) {
      radio.addEventListener("change", onLiveDetails);
    });
    $("liveLengthChoices").addEventListener("click", function (ev) { chooseLength(ev, "live"); });
    $("liveLayoutBtn").addEventListener("click", function () { openLayoutSheet("live"); });
    $("liveCloseSlider").addEventListener("input", function () {
      liveCloseTouched = true;
      onLiveDetails();
    });
    $("liveCloseSlider").addEventListener("change", function () {
      liveCloseTouched = true;
      onLiveDetails();
    });

    $("activityGrid").addEventListener("click", function (ev) {
      var button = ev.target.closest("button[data-type]");
      if (!button) return;
      chooseActivity(button.getAttribute("data-type"));
    });
    $("dayCard").addEventListener("toggle", function () {
      if (daySyncing) return;
      dayUserOpen = $("dayCard").open;
    });
    $("liveDetails").addEventListener("toggle", function () {
      if (detailsSyncing) return;
      detailsUserOpen = $("liveDetails").open;
    });
    $("emptyFill").addEventListener("click", fillEmptyNow);
    $("emptyClose").addEventListener("click", closeAnyway);
    $("emptyFieldsModal").addEventListener("click", function (ev) {
      if (ev.target === $("emptyFieldsModal")) closeModal("emptyFieldsModal");
    });
    $("endSessionBtn").addEventListener("click", openEnd);
    $("logList").addEventListener("click", onLogClick);
    $("reportLog").addEventListener("click", onLogClick);

    var otherInline = $("otherInline");
    if (otherInline) {
      otherInline.addEventListener("input", function () {
        var session = currentSession();
        var seg = runningSegment(session);
        if (!seg || seg.type !== "Other activity" || String(seg.otherLabel || "").trim()) return;
        seg.note = otherInline.value.trim();
        var name = document.querySelector(".run-kicker-name");
        if (name) name.textContent = seg.note ? "Other: " + seg.note : "Other";
        liveSessionTouch();
      });
    }
    $("editOther").addEventListener("input", function () {
      markOtherQuick("editQuick", $("editOther").value.trim());
      syncDrinkingLoud("edit");
    });
    bindOtherQuick("editQuick", "editOther");
    $("noteSkip").addEventListener("click", skipNoteSheet);
    $("noteSave").addEventListener("click", saveNoteSheet);
    $("noteText").addEventListener("focus", function () {
      setTimeout(revealNoteComposer, 60);
    });
    bindChipRow("noteChips");
    bindChipRow("editChips");
    bindChipRow("editGroupChips");
    $("editGroupChips").addEventListener("click", function () { editOtherGroupKept = null; });
    $("noteModal").addEventListener("click", function (ev) {
      if (ev.target === $("noteModal")) skipNoteSheet();
    });

    $("closeSlider").addEventListener("input", function () {
      closeTouched = true;
      paintCloseSlider("closeSlider", "closeStayed", "closeLeft", $("closeSlider").value);
    });
    $("closeSlider").addEventListener("change", function () {
      closeTouched = true;
      paintCloseSlider("closeSlider", "closeStayed", "closeLeft", $("closeSlider").value);
    });
    $("setupEditCloseSlider").addEventListener("input", function () {
      setupEditCloseTouched = true;
      paintCloseSlider("setupEditCloseSlider", "setupEditCloseStayed", "setupEditCloseLeft", $("setupEditCloseSlider").value);
    });
    $("setupEditCloseSlider").addEventListener("change", function () {
      setupEditCloseTouched = true;
      paintCloseSlider("setupEditCloseSlider", "setupEditCloseStayed", "setupEditCloseLeft", $("setupEditCloseSlider").value);
    });
    $("endCancel").addEventListener("click", cancelEnd);
    $("endSkip").addEventListener("click", function () { finalizeSession(false); });
    $("endSave").addEventListener("click", function () { finalizeSession(true); });
    $("endModal").addEventListener("click", function (ev) {
      if (ev.target === $("endModal")) cancelEnd();
    });

    $("editType").addEventListener("change", toggleEditFields);
    $("editCancel").addEventListener("click", function () {
      editingId = null;
      closeModal("editModal");
    });
    $("editSave").addEventListener("click", saveEdit);
    $("editDelete").addEventListener("click", askDeleteLine);
    $("lineDeleteKeep").addEventListener("click", function () { closeModal("lineDeleteModal"); });
    $("lineDeleteConfirm").addEventListener("click", confirmDeleteLine);
    $("lineDeleteModal").addEventListener("click", function (ev) {
      if (ev.target === $("lineDeleteModal")) closeModal("lineDeleteModal");
    });
    $("editModal").addEventListener("click", function (ev) {
      if (ev.target === $("editModal")) {
        editingId = null;
        closeModal("editModal");
      }
    });

    $("deleteKeep").addEventListener("click", function () {
      deletingId = null;
      closeModal("deleteModal");
    });
    $("deleteConfirm").addEventListener("click", confirmDelete);
    $("deleteModal").addEventListener("click", function (ev) {
      if (ev.target === $("deleteModal")) {
        deletingId = null;
        closeModal("deleteModal");
      }
    });

    $("newCancel").addEventListener("click", function () { closeModal("newModal"); });
    $("newConfirm").addEventListener("click", function () {
      closeModal("newModal");
      createNewSession();
    });
    $("newModal").addEventListener("click", function (ev) {
      if (ev.target === $("newModal")) closeModal("newModal");
    });

    $("pastNewBtn").addEventListener("click", requestNewSession);
    $("deleteAllBtn").addEventListener("click", askDeleteAll);
    $("deleteAllKeep").addEventListener("click", function () { closeModal("deleteAllModal"); });
    $("deleteAllConfirm").addEventListener("click", confirmDeleteAll);
    $("deleteAllModal").addEventListener("click", function (ev) {
      if (ev.target === $("deleteAllModal")) closeModal("deleteAllModal");
    });
    $("reportNewBtn").addEventListener("click", requestNewSession);
    $("pastList").addEventListener("click", function (ev) {
      var button = ev.target.closest("button");
      if (!button) return;
      var card = button.closest("[data-id]");
      if (!card) return;
      var id = card.getAttribute("data-id");
      if (button.hasAttribute("data-open")) openSession(id);
      if (button.hasAttribute("data-email")) emailToMaarten(findSession(id));
      if (button.hasAttribute("data-delete")) askDelete(id);
    });

    $("emailMaartenBtn").addEventListener("click", function () { emailToMaarten(currentSession()); });
    $("shareBtn").addEventListener("click", function () { shareReport(currentSession()); });
    if (window.visualViewport) window.visualViewport.addEventListener("resize", revealRunTopic);
    $("otherNameCancel").addEventListener("click", closeOtherName);
    $("otherNameOk").addEventListener("click", confirmOtherName);
    $("otherNameText").addEventListener("keydown", function (ev) {
      if (ev.key !== "Enter") return;
      ev.preventDefault();
      confirmOtherName();
    });
    $("otherNameModal").addEventListener("click", function (ev) {
      if (ev.target === $("otherNameModal")) closeOtherName();
    });
    $("editSessionBtn").addEventListener("click", openSessionSetup);
    $("manualSaveBtn").addEventListener("click", retrySaveFiles);
    $("setupEditCancel").addEventListener("click", function () { closeModal("setupEditModal"); });
    $("setupEditSave").addEventListener("click", saveSessionSetup);
    $("setupEditModal").addEventListener("click", function (ev) {
      if (ev.target === $("setupEditModal")) closeModal("setupEditModal");
    });

    document.addEventListener("keydown", function (ev) {
      if (ev.key !== "Escape") return;
      if (!$("otherNameModal").classList.contains("hidden")) closeOtherName();
      else if (!$("layoutModal").classList.contains("hidden")) closeModal("layoutModal");
      else if (!$("lineDeleteModal").classList.contains("hidden")) closeModal("lineDeleteModal");
      else if (!$("noteModal").classList.contains("hidden")) skipNoteSheet();
      else if (!$("endModal").classList.contains("hidden")) cancelEnd();
      else if (!$("editModal").classList.contains("hidden")) {
        editingId = null;
        closeModal("editModal");
      } else if (!$("deleteModal").classList.contains("hidden")) {
        deletingId = null;
        closeModal("deleteModal");
      } else if (!$("deleteAllModal").classList.contains("hidden")) closeModal("deleteAllModal");
      else if (!$("setupEditModal").classList.contains("hidden")) closeModal("setupEditModal");
      else if (!$("newModal").classList.contains("hidden")) closeModal("newModal");
    });

    window.addEventListener("beforeunload", function () {
      if (document.body.dataset.view === "setup") persistSetupFromForm();
      if (document.body.dataset.view === "live") captureRunningFields();
      save();
    });
  }

  function probeServer() {
    if (!/^https?:$/i.test(location.protocol)) return;
    fetch("./api/status", { headers: { "Accept": "application/json" } })
      .then(function (res) { return res.ok ? res.json() : Promise.reject(); })
      .then(function (data) {
        serverAvailable = !!(data && data.ok);
      })
      .catch(function () {
        serverAvailable = false;
      });
  }

  function registerWorker() {
    if (!("serviceWorker" in navigator)) return;
    if (!/^https?:$/i.test(location.protocol)) return;
    navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(function (err) {
      console.warn("Service worker not registered", err);
    });
  }

  function tick() {
    if (document.body.dataset.view !== "live") return;
    var session = currentSession();
    if (session && session.endHoldAt) return;
    var seg = runningSegment(session);
    if (!seg) return;
    var label = formatElapsed(seg.start);
    var timer = $("runTimer");
    if (timer) timer.textContent = label;
    var badges = document.querySelectorAll("[data-live-start]");
    for (var i = 0; i < badges.length; i++) badges[i].textContent = liveLength(badges[i].getAttribute("data-live-start"));
  }

  fillEditTypes();
  load();
  bind();
  render();
  probeServer();
  registerWorker();
  setInterval(tick, 1000);
})();
