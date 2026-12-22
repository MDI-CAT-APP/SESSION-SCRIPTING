/* Pauze — coffee-break observations. Data stays on the phone. */
(function () {
  "use strict";

  var KEY = "pauze-v1";
  var MAIL = "maarten.vanneste@meetingsupport.org";
  var HOUR = 60 * 60 * 1000;
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var BREAKS = [
    { id: "welcome", label: "Welcome moment" },
    { id: "reception", label: "Welcome reception" },
    { id: "coffee", label: "Coffee break" },
    { id: "lunch", label: "Lunch" },
    { id: "dinner", label: "Dinner" },
    { id: "party", label: "Party" },
    { id: "closing", label: "Closing reception" },
    { id: "during", label: "During sessions" }
  ];
  var SESSION_BREAKS = [
    { id: "left", label: "Left the room" },
    { id: "stepped", label: "Stepped out of the session" },
    { id: "unknown", label: "Unknown" }
  ];
  var TALKS = [
    { id: "colleagues", label: "Colleagues" },
    { id: "business_partner", label: "Business connections" },
    { id: "friends", label: "Friends" },
    { id: "family", label: "Family" },
    { id: "stranger", label: "Stranger/new contact" }
  ];
  var DEVICES = [
    { id: "phone", label: "On mobile phone" },
    { id: "laptop", label: "On laptop" }
  ];
  var MOBILES = [
    { id: "calling", label: "Mobile: calling" },
    { id: "screen", label: "Mobile: on screen" }
  ];
  var ALONE = { id: "waiting", label: "Alone, waiting", hint: "" };
  var TOPICS = [
    { id: "work", label: "Work" },
    { id: "job", label: "Job" },
    { id: "product", label: "Product" },
    { id: "presentation", label: "A presentation" },
    { id: "speaker", label: "A speaker" },
    { id: "divers", label: "Non job topic" },
    { id: "other", label: "Other" }
  ];
  var AGES = [{ id: "u", code: "<30", label: "<30" }, { id: "m", code: "30-50", label: "30–50" }, { id: "o", code: "50+", label: "50+" }];
  var OLD_ACTIVITY = {
    onbekende: "stranger", collega: "colleagues", bekenden: "known", vrienden: "friends",
    app: "phone", laptop: "laptop", telefoon: "phone", wachten: "waiting"
  };
  var OLD_TOPIC = { werk: "work", job: "job", product: "product", presentatie: "presentation", divers: "divers" };
  var REASONS = [
    { id: "learning", label: "Learning" },
    { id: "content", label: "Content" },
    { id: "meet_new", label: "Meet new people" },
    { id: "find_clients", label: "Find new clients" },
    { id: "networking", label: "Networking" },
    { id: "community", label: "Community" },
    { id: "fun", label: "Fun" },
    { id: "inspiration", label: "Inspiration" },
    { id: "motivation", label: "Motivation" },
    { id: "boss", label: "Boss sent me" },
    { id: "other", label: "Other" }
  ];
  var VALUES = [
    { id: "learning", label: "Learning", short: "Learn" },
    { id: "networking", label: "Networking", short: "Netw." },
    { id: "motivation", label: "Motivation", short: "Mot." }
  ];
  var NOT_IN = [
    { id: "topic", label: "No topic for me" },
    { id: "mental", label: "Tired mentally" },
    { id: "physical", label: "Tired physically" },
    { id: "other", label: "Other" }
  ];
  var PART2 = [
    { id: "mainReason", otherKey: "mainReasonOther", prompt: "At this gathering: What creates most value for you?", options: REASONS },
    { id: "notInSession", otherKey: "notInSessionOther", when: "during", prompt: "Why are you not in the sessions?", options: NOT_IN }
  ];

  var state = load();
  var screen = "day";
  var dayEdit = false;
  var draft = null;
  var listAt = 0;
  var exportId = null;
  var afterBreak = "obs";
  var formError = "";
  var part2Obs = null;
  var part2N = 0;
  var part2Answers = { mainReason: "", mainReasonOther: "", notInSession: "", notInSessionOther: "", energySet: false, energy: null };

  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || "");
      if (raw && Array.isArray(raw.sessions)) return raw;
    } catch (e) {}
    return { conference: "", location: "", setupDay: "", breakType: "", sessions: [] };
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function yymmdd(d) { return String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate()); }
  function todayKey(d) {
    d = d || new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function longDate(d) { return d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear(); }
  function headerLine(conference, location, date) {
    var c = String(conference || "").trim();
    var l = String(location || "").trim();
    var left = c ? c + " " + date : date;
    return l ? left + ", " + l : left;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function byId(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function isTalk(id) { return !!byId(TALKS, id); }
  function isDevice(id) { return !!byId(DEVICES, id); }
  function labelOf(list, id) { var x = byId(list, id); return x ? x.label : ""; }
  function normBreak(id) {
    if (id === "During session break" || id === "During session breaks") return "during";
    return id || "";
  }
  function activityLabel(id) {
    return labelOf(TALKS, id) || labelOf(DEVICES, id) || (id === "waiting" ? ALONE.label : "");
  }
  function energyValue(v) {
    if (v === 0 || v === "0") return 0;
    if (typeof v === "number" && v >= 1 && v <= 10 && v === Math.round(v)) return v;
    if (typeof v === "string" && /^(10|[1-9])$/.test(v)) return Number(v);
    return "-";
  }
  function personLabel(p, index) {
    p = p || {};
    var g = p.g === "V" ? "W" : p.g;
    var age = byId(AGES, p.a);
    if ((g === "M" || g === "W") && age) return (g === "M" ? "Man " : "Woman ") + age.label;
    return "Person " + (index + 1);
  }
  function valueLabel(id) {
    var item = byId(VALUES, id);
    return item ? item.label : "";
  }
  function normValues(raw, count) {
    var src = Array.isArray(raw) ? raw : [];
    var out = [];
    for (var i = 0; i < count; i++) out.push(byId(VALUES, src[i]) ? src[i] : "");
    return out;
  }
  function valueLine(o) {
    var bits = [];
    (o.persons || []).forEach(function (p, i) {
      var label = valueLabel((o.personValues || [])[i]);
      if (label) bits.push(personLabel(p, i) + ": " + label);
    });
    return bits.join("; ");
  }
  function valueCounts(list) {
    var counts = { learning: 0, networking: 0, motivation: 0 };
    list.forEach(function (o) {
      (o.personValues || []).forEach(function (id) {
        if (counts[id] != null) counts[id] += 1;
      });
    });
    return counts;
  }

  function orderedTalks(ids) {
    var out = [];
    TALKS.forEach(function (item) { if (ids.indexOf(item.id) !== -1) out.push(item.id); });
    if (ids.indexOf("known") !== -1) out.push("known");
    return out;
  }
  function talkLabel(id) {
    return labelOf(TALKS, id) || (id === "known" ? "With known people" : "");
  }
  function conversationIds(raw) {
    var stored = raw && Array.isArray(raw.conversations) ? raw.conversations : null;
    var ids = [];
    if (stored) {
      stored.forEach(function (id) {
        if ((isTalk(id) || id === "known") && ids.indexOf(id) === -1) ids.push(id);
      });
      return orderedTalks(ids);
    }
    var activity = OLD_ACTIVITY[raw && raw.activity] || (raw && raw.activity) || "";
    if (isTalk(activity) || activity === "known") return [activity];
    return [];
  }
  function deviceIdOf(raw) {
    var activity = OLD_ACTIVITY[raw && raw.activity] || (raw && raw.activity) || "";
    if (activity === "phone" || activity === "laptop" || activity === "waiting") return activity;
    return "";
  }
  function deviceLabel(activity, detail) {
    if (activity === "phone") return detail === "calling" ? "Mobile: calling" : "Mobile: on screen";
    if (activity === "laptop") return "On laptop";
    if (activity === "waiting") return ALONE.label;
    return "";
  }
  function activityParts(o) {
    var parts = (o.conversations || []).map(talkLabel).filter(Boolean);
    var device = deviceLabel(o.activity, o.deviceDetail);
    if (device) parts.push(device);
    return parts;
  }

  function normObs(o) {
    var activity = OLD_ACTIVITY[o.activity] || o.activity || "";
    var topic = OLD_TOPIC[o.topic] || o.topic || "";
    var device = o.deviceDetail || "";
    if (device === "waiting" || device === "call") device = device === "call" ? "calling" : "screen";
    if (!device && (o.activity === "telefoon" || o.activity === "app" || activity === "phone")) device = activity === "phone" && o.activity === "telefoon" ? "calling" : "screen";
    var persons = (o.persons || []).map(function (p) { return { g: p.g === "V" ? "W" : p.g, a: p.a }; });
    var conversations = conversationIds(o);
    var deviceAct = deviceIdOf(o);
    return {
      at: o.at, groupSize: o.groupSize, talking: conversations.length > 0, conversations: conversations, persons: persons,
      activity: deviceAct, topic: topic, deviceDetail: deviceAct === "phone" ? device : "",
      note: o.note || "", observationNote: o.observationNote || "", topicOther: o.topicOther || "", breakType: normBreak(o.breakType),
      sessionBreak: byId(SESSION_BREAKS, o.sessionBreak) ? o.sessionBreak : "",
      mainReason: o.mainReason || "", mainReasonOther: o.mainReason === "other" ? (o.mainReasonOther || "") : "",
      personValues: normValues(o.personValues, persons.length),
      notInSession: normBreak(o.breakType) === "during" && byId(NOT_IN, o.notInSession) ? o.notInSession : "",
      notInSessionOther: normBreak(o.breakType) === "during" && o.notInSession === "other" ? (o.notInSessionOther || "") : "",
      energy: o.energy == null || o.energy === "" ? "" : energyValue(o.energy),
      conference: o.conference, location: o.location, date: o.date
    };
  }

  function lastObsTime() {
    var latest = 0;
    state.sessions.forEach(function (s) {
      (s.observations || []).forEach(function (o) {
        var t = new Date(o.at).getTime();
        if (t > latest) latest = t;
      });
    });
    return latest;
  }
  function ensureBreak() {
    state.breakType = normBreak(state.breakType);
    if (!byId(BREAKS, state.breakType)) state.breakType = "coffee";
    return state.breakType;
  }
  function breakIsStale() {
    var latest = lastObsTime();
    return !!latest && Date.now() - latest > HOUR;
  }

  function openSession() {
    var list = state.sessions;
    var s = null;
    for (var i = list.length - 1; i >= 0; i--) if (!list[i].closedAt) { s = list[i]; break; }
    if (!s) {
      s = { id: Date.now().toString(36), createdAt: new Date().toISOString(), closedAt: null, conference: state.conference, location: state.location, observations: [] };
      list.push(s);
    }
    s.conference = state.conference;
    s.location = state.location;
    save();
    return s;
  }
  function sessionById(id) {
    for (var i = 0; i < state.sessions.length; i++) if (state.sessions[i].id === id) return state.sessions[i];
    return null;
  }
  function allObservations() {
    var out = [];
    state.sessions.forEach(function (s) {
      (s.observations || []).forEach(function (o) { out.push({ session: s, obs: normObs(o), raw: o }); });
    });
    out.sort(function (a, b) { return a.obs.at < b.obs.at ? 1 : -1; });
    return out;
  }
  function blankDraft() {
    var breakType = ensureBreak();
    return {
      groupSize: 0, persons: [], personValues: [], conversations: [], activity: "", deviceDetail: "", note: "", observationNote: "",
      topic: "", topicOther: "", breakType: breakType, split: false,
      sessionBreak: ""
    };
  }
  function syncPersons() {
    while (draft.persons.length < draft.groupSize) draft.persons.push({ g: "", a: "" });
    draft.persons.length = draft.groupSize;
    if (!draft.personValues) draft.personValues = [];
    while (draft.personValues.length < draft.groupSize) draft.personValues.push("");
    draft.personValues.length = draft.groupSize;
  }
  function whyNotReady() {
    if (!draft) return "Nothing to save.";
    if (!draft.breakType) return "Choose a break type.";
    if (!draft.groupSize || draft.groupSize < 2) return "Choose the group size (2–6).";
    syncPersons();
    for (var i = 0; i < draft.groupSize; i++) {
      var p = draft.persons[i] || {};
      if (p.g !== "M" && p.g !== "W") return "Person " + (i + 1) + ": choose Man or Woman.";
      if (!byId(AGES, p.a)) return "Person " + (i + 1) + ": choose an age band.";
    }
    var talksOn = (draft.conversations || []).filter(function (id) { return isTalk(id); });
    if (!talksOn.length) return "Choose who is in the conversation.";
    if (talksOn.length && !draft.topic) return "Choose Conversation about:.";
    return "";
  }
  function readDay() {
    var c = document.getElementById("conf");
    var l = document.getElementById("loc");
    if (c) state.conference = c.value;
    if (l) state.location = l.value;
  }
  function readNote() {
    var n = document.getElementById("note");
    var t = document.getElementById("topicOther");
    var g = document.getElementById("obsNote");
    if (n && draft) draft.note = n.value;
    if (t && draft) draft.topicOther = t.value;
    if (g && draft) draft.observationNote = g.value;
  }
  function personCode(p) {
    var age = byId(AGES, p.a);
    return (p.g === "V" ? "W" : p.g) + (age ? age.code : "");
  }
  function counts(obs) {
    var c = { m: 0, f: 0, u: 0, mid: 0, o: 0 };
    (obs.persons || []).forEach(function (p) {
      var g = p.g === "V" ? "W" : p.g;
      if (g === "M") c.m += 1;
      if (g === "W") c.f += 1;
      if (p.a === "u") c.u += 1;
      if (p.a === "m") c.mid += 1;
      if (p.a === "o") c.o += 1;
    });
    return c;
  }

  function buildReport(session) {
    var obs = (session.observations || []).map(normObs);
    var when = session.closedAt ? new Date(session.closedAt) : new Date();
    var lines = ["Break Conversation Survey", "For research only", "", headerLine(session.conference, session.location, longDate(when)), "Observations: " + obs.length, "", "TOTALS"];
    var act = {}, top = {}, br = {}, duringReasons = {}, duringN = 0, reasons = {}, away = {}, energySum = 0, energyN = 0, energyUnset = 0, energySeen = 0, g = { m: 0, f: 0, u: 0, mid: 0, o: 0 }, sizeSum = 0;
    var values = valueCounts(obs);
    obs.forEach(function (o) {
      var parts = activityParts(o);
      if (!parts.length) act["—"] = (act["—"] || 0) + 1;
      else parts.forEach(function (part) { act[part] = (act[part] || 0) + 1; });
      if (o.topic) top[labelOf(TOPICS, o.topic) || o.topic] = (top[labelOf(TOPICS, o.topic) || o.topic] || 0) + 1;
      if (o.breakType === "during") {
        duringN += 1;
        var rn = labelOf(SESSION_BREAKS, o.sessionBreak);
        if (rn) duringReasons[rn] = (duringReasons[rn] || 0) + 1;
      } else {
        var bn = labelOf(BREAKS, o.breakType);
        if (bn) br[bn] = (br[bn] || 0) + 1;
      }
      var n = counts(o);
      g.m += n.m; g.f += n.f; g.u += n.u; g.mid += n.mid; g.o += n.o;
      sizeSum += o.groupSize || 0;
      if (byId(REASONS, o.mainReason)) reasons[o.mainReason] = (reasons[o.mainReason] || 0) + 1;
      if (byId(NOT_IN, o.notInSession)) away[o.notInSession] = (away[o.notInSession] || 0) + 1;
      if (o.energy !== "") {
        energySeen += 1;
        if (o.energy === "-") energyUnset += 1;
        else { energySum += o.energy; energyN += 1; }
      }
    });
    lines.push("Average group size: " + (obs.length ? String(Math.round((sizeSum / obs.length) * 10) / 10) : "—"));
    lines.push("Break type:");
    Object.keys(br).forEach(function (k) { lines.push("  " + k + ": " + br[k]); });
    if (!Object.keys(br).length) lines.push("  —");
    lines.push("During sessions: " + duringN);
    SESSION_BREAKS.forEach(function (item) {
      if (duringReasons[item.label]) lines.push("  " + item.label + ": " + duringReasons[item.label]);
    });
    lines.push("Activity:");
    Object.keys(act).forEach(function (k) { lines.push("  " + k + ": " + act[k]); });
    if (!Object.keys(act).length) lines.push("  —");
    lines.push("Conversation about:");
    Object.keys(top).forEach(function (k) { lines.push("  " + k + ": " + top[k]); });
    if (!Object.keys(top).length) lines.push("  —");
    lines.push("At this gathering:");
    VALUES.forEach(function (item) { lines.push("  " + item.label + ": " + (values[item.id] || 0)); });
    if (obs.some(function (o) { return !!o.mainReason; })) {
      lines.push("Earlier gathering answers:");
      REASONS.forEach(function (item) { lines.push("  " + item.label + ": " + (reasons[item.id] || 0)); });
    }
    lines.push("Why not in the sessions:");
    NOT_IN.forEach(function (item) { lines.push("  " + item.label + ": " + (away[item.id] || 0)); });
    if (energySeen) {
      lines.push("Energy level:");
      lines.push("  Average: " + (energyN ? String(Math.round((energySum / energyN) * 10) / 10) : "—"));
      lines.push("  -: " + energyUnset);
    }
    lines.push("Gender: men " + g.m + ", women " + g.f);
    lines.push("Age: <30 " + g.u + ", 30–50 " + g.mid + ", 50+ " + g.o);
    lines.push("", "OBSERVATIONS");
    obs.forEach(function (o) {
      var d = new Date(o.at);
      lines.push(pad(d.getHours()) + ":" + pad(d.getMinutes()) + "  group " + o.groupSize + "  conversation " + (o.talking ? "yes" : "no") + "  " + (labelOf(BREAKS, o.breakType) || "—"));
      if (labelOf(SESSION_BREAKS, o.sessionBreak)) lines.push("  session break: " + labelOf(SESSION_BREAKS, o.sessionBreak));
      lines.push("  people: " + (o.persons || []).map(personCode).join("; "));
      lines.push("  activity: " + (activityText(o) || "—"));
      if (o.note) lines.push("  note: " + o.note);
      if (o.observationNote) lines.push("  observation note: " + o.observationNote);
      if (o.topic) lines.push("  Conversation about: " + (labelOf(TOPICS, o.topic) || o.topic));
      if (o.topicOther) lines.push("  other: " + o.topicOther);
      if (valueLine(o)) lines.push("  at this gathering: " + valueLine(o));
      if (o.mainReason) lines.push("  earlier gathering answer: " + (labelOf(REASONS, o.mainReason) || o.mainReason));
      if (o.mainReasonOther) lines.push("  main reason other: " + o.mainReasonOther);
      if (o.notInSession) lines.push("  why not in the sessions: " + (labelOf(NOT_IN, o.notInSession) || o.notInSession));
      if (o.notInSessionOther) lines.push("  why not in the sessions other: " + o.notInSessionOther);
      if (o.energy !== "") lines.push("  energy: " + o.energy);
    });
    lines.push("");
    return lines.join("\n");
  }

  function csvCell(v) {
    var t = v == null ? "" : String(v);
    if (/[",\n\r]/.test(t)) return '"' + t.replace(/"/g, '""') + '"';
    return t;
  }
  function buildCsv(session) {
    var head = ["timestamp", "conference", "location", "group_size", "conversation", "persons", "n_male", "n_female", "n_u30", "n_30_50", "n_50p", "activity", "topic", "device_detail", "note", "topic_other", "break_type", "session_break_type", "observation_note", "main_reason", "main_reason_other", "person_values", "value_1", "value_2", "value_3", "value_4", "value_5", "value_6", "not_in_session_reason", "not_in_session_other", "energy_level"];
    var lines = [head.join(",")];
    (session.observations || []).map(normObs).forEach(function (o) {
      var n = counts(o);
      lines.push([
        csvCell(o.at),
        csvCell(o.conference != null ? o.conference : (session.conference || "")),
        csvCell(o.location != null ? o.location : (session.location || "")),
        String(o.groupSize || ""),
        o.talking ? "yes" : "no",
        csvCell((o.persons || []).map(personCode).join(";")),
        String(n.m), String(n.f), String(n.u), String(n.mid), String(n.o),
        csvCell(activityParts(o).join("; ")),
        csvCell(labelOf(TOPICS, o.topic)),
        csvCell(o.activity === "phone" ? (o.deviceDetail || "") : ""),
        csvCell(o.note || ""),
        csvCell(o.topicOther || ""),
        csvCell(labelOf(BREAKS, o.breakType)),
        csvCell(labelOf(SESSION_BREAKS, o.sessionBreak)),
        csvCell(o.observationNote || ""),
        csvCell(labelOf(REASONS, o.mainReason)),
        csvCell(o.mainReasonOther || ""),
        csvCell(valueLine(o)),
        csvCell(valueLabel((o.personValues || [])[0])),
        csvCell(valueLabel((o.personValues || [])[1])),
        csvCell(valueLabel((o.personValues || [])[2])),
        csvCell(valueLabel((o.personValues || [])[3])),
        csvCell(valueLabel((o.personValues || [])[4])),
        csvCell(valueLabel((o.personValues || [])[5])),
        csvCell(labelOf(NOT_IN, o.notInSession)),
        csvCell(o.notInSessionOther || ""),
        o.energy === "" ? "" : (o.energy === "-" ? "-" : String(o.energy))
      ].join(","));
    });
    return lines.join("\r\n") + "\r\n";
  }
  function breakSlug(id) {
    var label = labelOf(BREAKS, id) || "break";
    return label.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "break";
  }
  function obsFileName(obs, n) {
    var d = new Date(obs.at);
    return yymmdd(d) + "_" + pad(d.getHours()) + pad(d.getMinutes()) + "_" + breakSlug(obs.breakType) + "_obs" + n + ".txt";
  }
  function obsText(obs) {
    var o = normObs(obs);
    var d = new Date(o.at);
    var lines = [
      "Break Conversation Survey",
      "For research only",
      "",
      "Gathering: " + (o.conference || ""),
      "Location: " + (o.location || ""),
      "Date: " + longDate(d),
      "Break type: " + (labelOf(BREAKS, o.breakType) || "")
    ];
    if (labelOf(SESSION_BREAKS, o.sessionBreak)) lines.push("Session break: " + labelOf(SESSION_BREAKS, o.sessionBreak));
    lines.push("Group: " + o.groupSize);
    lines.push("Persons: " + (o.persons || []).map(personCode).join("; "));
    lines.push("Conversation among: " + ((o.conversations || []).map(talkLabel).filter(Boolean).join("; ")));
    var deviceLine = deviceLabel(o.activity, o.deviceDetail);
    if (deviceLine) lines.push("Device: " + deviceLine);
    lines.push("Conversation about: " + (labelOf(TOPICS, o.topic) || ""));
    if (o.observationNote) lines.push("Note: " + o.observationNote);
    if (valueLine(o)) lines.push("At this gathering: " + valueLine(o));
    if (o.mainReason) lines.push("Earlier gathering answer: " + (labelOf(REASONS, o.mainReason) || o.mainReason));
    if (o.mainReasonOther) lines.push("Main reason other: " + o.mainReasonOther);
    if (o.notInSession) lines.push("Why not in the sessions: " + (labelOf(NOT_IN, o.notInSession) || o.notInSession));
    if (o.notInSessionOther) lines.push("Why not in the sessions other: " + o.notInSessionOther);
    if (o.energy !== "") lines.push("Energy level: " + o.energy);
    lines.push("Notes: " + [o.note, o.topicOther].filter(Boolean).join(" — "));
    lines.push("");
    return lines.join("\n");
  }
  function fileBase(session) {
    var d = new Date(session.closedAt || Date.now());
    var slug = String(session.conference || "Break").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "Break";
    return yymmdd(d) + "_" + slug;
  }
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime + ";charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 1500);
  }
  function filesFor(session) {
    var base = fileBase(session);
    return { txtName: base + ".txt", csvName: base + ".csv", txt: buildReport(session), csv: buildCsv(session) };
  }
  function asFile(name, text, mime) { try { return new File([text], name, { type: mime }); } catch (e) { return null; } }
  function emailSession(session) {
    var files = filesFor(session);
    var packed = [asFile(files.txtName, files.txt, "text/plain"), asFile(files.csvName, "\ufeff" + files.csv, "text/csv")].filter(Boolean);
    if (navigator.share && navigator.canShare && packed.length === 2) {
      try {
        if (navigator.canShare({ files: packed })) {
          navigator.share({ files: packed, title: "Break Conversation Survey — " + MAIL, text: "To: " + MAIL + "\n\n" + files.txt }).catch(function () {});
          return;
        }
      } catch (e) {}
    }
    var href = "mailto:" + MAIL + "?subject=" + encodeURIComponent("Break Conversation Survey " + files.txtName) + "&body=" + encodeURIComponent(files.txt + "\n\n---\nAlso attach " + files.csvName + ".");
    if (href.length > 1800) {
      download(files.txtName, files.txt, "text/plain");
      href = "mailto:" + MAIL + "?subject=" + encodeURIComponent("Break Conversation Survey " + files.txtName) + "&body=" + encodeURIComponent("Attach " + files.txtName + " and " + files.csvName + ".");
    }
    window.location.href = href;
  }
  function shareSession(session) {
    var files = filesFor(session);
    var packed = [asFile(files.txtName, files.txt, "text/plain"), asFile(files.csvName, "\ufeff" + files.csv, "text/csv")].filter(Boolean);
    if (navigator.share && navigator.canShare && packed.length === 2) {
      try {
        if (navigator.canShare({ files: packed })) { navigator.share({ files: packed, title: "Break Conversation Survey", text: files.txt }).catch(function () {}); return; }
      } catch (e) {}
    }
    if (navigator.share) navigator.share({ title: "Break Conversation Survey", text: files.txt }).catch(function () {});
  }

  function placeLabel() {
    var c = String(state.conference || "").trim();
    var l = String(state.location || "").trim();
    if (c && l) return c + " · " + l;
    return c || l || "Gathering · Location";
  }
  function ver() { return '<span class="ver">V0.36</span>'; }
  function activityText(o) {
    return activityParts(o).join("; ");
  }
  function part2Questions(obs) {
    var type = normBreak(obs && obs.breakType);
    return PART2.filter(function (q) { return !q.when || q.when === type; });
  }
  function bar(title) {
    return '<div class="row"><button type="button" class="btn ghost" data-act="back">Back</button><h1>' + esc(title) + "</h1>" + ver() + "</div>";
  }
  function nav(label, act) {
    return '<div class="nav"><button type="button" class="btn primary" data-act="' + act + '">' + label + "</button></div>";
  }
  function dock(label, act) {
    var msg = formError ? '<p class="warn">' + esc(formError) + "</p>" : "";
    var general = '<label class="lbl" for="obsNote">Note</label><input id="obsNote" class="note" type="text" placeholder="Anything special? (optional)" value="' + esc((draft && draft.observationNote) || "") + '" autocomplete="off">';
    var skip = act === "save" ? '<button type="button" class="btn" data-act="part2-skip">Skip</button>' : "";
    return '<div class="dock">' + general + msg +
      '<div class="dock-btns"><button type="button" class="btn ghost" data-act="back">Back</button>' + skip + '<button type="button" class="btn primary" data-act="' + act + '">' + label + "</button></div></div>";
  }
  function tile(attr, id, on, label, hint) {
    return '<button type="button" class="tile" ' + attr + '="' + esc(id) + '" aria-pressed="' + (on ? "true" : "false") + '">' + esc(label) + (hint ? "<small>" + esc(hint) + "</small>" : "") + "</button>";
  }
  function breakChip() {
    var name = labelOf(BREAKS, draft && draft.breakType) || "Coffee break";
    var stale = breakIsStale();
    return '<div class="obs-top"><span class="place">' + esc(placeLabel()) + "</span>" +
      '<button type="button" class="chip' + (stale ? " stale" : "") + '" data-act="change-break">' +
      esc(stale ? "Still " + name + "?" : name) + "</button></div>";
  }

  function viewDay() {
    var title = dayEdit ? '<div class="row"><button type="button" class="btn ghost" data-act="back">Back</button><h1>Today</h1>' + ver() + "</div>" : '<div class="row"><h1>Break Conversation Survey</h1>' + ver() + "</div>";
    return title +
      '<p class="lbl">Gathering</p><input id="conf" type="text" placeholder="E.g. ASE ’27" value="' + esc(state.conference) + '" autocomplete="off">' +
      '<p class="lbl">Location</p><input id="loc" type="text" placeholder="E.g. Belgium" value="' + esc(state.location) + '" autocomplete="off">' +
      nav("Next", "day-ok");
  }
  function viewHome() {
    return '<div class="row app-head"><h1>Break Conversation Survey</h1>' + ver() + "</div>" +
      '<button type="button" class="place" data-act="edit-day">' + esc(placeLabel()) + "</button>" +
      '<button type="button" class="btn primary big" data-act="new">New break observation</button>' +
      '<div class="nav"><button type="button" class="btn" data-act="list">Overview</button><button type="button" class="btn" data-act="finish">Finish session</button></div>';
  }
  function viewBreak() {
    var chosen = draft ? draft.breakType : state.breakType;
    var tiles = BREAKS.map(function (b) { return tile("data-break", b.id, chosen === b.id, b.label, ""); }).join("");
    return bar("type of break:") + '<div class="grow tiles3">' + tiles + '</div><div class="dock"><button type="button" class="btn primary" data-act="back">Back</button></div>';
  }
  function viewObs() {
    var sizes = "";
    for (var n = 2; n <= 6; n++) sizes += tile("data-size", String(n), draft.groupSize === n, String(n), "");
    var people = "";
    for (var i = 0; i < draft.groupSize; i++) {
      var p = draft.persons[i] || { g: "", a: "" };
      people += '<div class="person"><span>' + (i + 1) + "</span>" +
        mini("g", i, "M", "Man", p.g === "M") + mini("g", i, "W", "Woman", p.g === "W") +
        mini("a", i, "u", "<30", p.a === "u") + mini("a", i, "m", "30–50", p.a === "m") + mini("a", i, "o", "50+", p.a === "o") + "</div>";
    }
    var chosenTalks = draft.conversations || [];
    var talks = TALKS.map(function (a) { return tile("data-activity", a.id, chosenTalks.indexOf(a.id) !== -1, a.label, ""); }).join("");
    var topic = '<p class="lbl">Conversation about:</p><div class="tiles2">' +
      TOPICS.map(function (item) { return tile("data-topic", item.id, draft.topic === item.id, item.label, ""); }).join("") + "</div>" +
      (draft.topic === "other" ? '<input id="topicOther" class="note" type="text" placeholder="Other" value="' + esc(draft.topicOther) + '">' : "");
    return bar("Break Conversation Survey") + breakChip() +
      '<div class="grow">' +
      '<p class="lbl">Group size</p><div class="sizes">' + sizes + "</div>" +
      people +
      '<p class="lbl">Conversation among:</p><div class="tiles2">' + talks + "</div>" +
      topic +
      part2Block() + "</div>" +
      dock("Save", "save");
  }
  function valueRows(persons, values) {
    if (!persons || !persons.length) return "";
    var rows = persons.map(function (p, i) {
      var chosen = (values && values[i]) || "";
      var btns = VALUES.map(function (item) {
        return '<button type="button" class="mini" data-val="' + item.id + '" data-i="' + i + '" aria-pressed="' + (chosen === item.id ? "true" : "false") + '">' + item.short + "</button>";
      }).join("");
      return '<div class="pval"><span class="who">' + esc(personLabel(p, i)) + '</span><div class="btns">' + btns + "</div></div>";
    }).join("");
    return '<p class="lbl">At this gathering: What creates most value for you?</p><div class="pvals">' + rows + "</div>";
  }
  function part2Block() {
    syncPersons();
    var blocks = valueRows(draft.persons, draft.personValues);
    blocks += part2Questions(draft).filter(function (q) { return q.id !== "mainReason"; }).map(function (q) {
      var chosen = part2Answers[q.id] || "";
      var tiles = q.options.map(function (opt) {
        return tile("data-part", q.id + ":" + opt.id, chosen === opt.id, opt.label, "");
      }).join("");
      var extra = "";
      if (q.otherKey && chosen === "other") {
        extra = '<input id="' + q.otherKey + '" class="note" type="text" placeholder="Other" value="' + esc(part2Answers[q.otherKey] || "") + '" autocomplete="off">';
      }
      return '<p class="lbl">' + esc(q.prompt) + '</p><div class="part2q">' + tiles + "</div>" + extra;
    }).join("");
    return blocks;
  }
  function viewPart2() {
    var persons = (part2Obs && part2Obs.persons) || [];
    var blocks = valueRows(persons, draft && draft.personValues);
    blocks += part2Questions(part2Obs).filter(function (q) { return q.id !== "mainReason"; }).map(function (q) {
      var chosen = part2Answers[q.id] || "";
      var tiles = q.options.map(function (opt) {
        return tile("data-part", q.id + ":" + opt.id, chosen === opt.id, opt.label, "");
      }).join("");
      var extra = "";
      if (q.otherKey && chosen === "other") {
        extra = '<input id="' + q.otherKey + '" class="note" type="text" placeholder="Other" value="' + esc(part2Answers[q.otherKey] || "") + '" autocomplete="off">';
      }
      return '<p class="lbl">' + esc(q.prompt) + '</p><div class="part2q">' + tiles + "</div>" + extra;
    }).join("");
    return '<div class="row"><h1>Break Conversation Survey</h1>' + ver() + '</div><div class="grow">' + blocks + "</div>" +
      '<div class="dock"><div class="dock-btns"><button type="button" class="btn" data-act="part2-skip">Skip</button><button type="button" class="btn primary" data-act="part2-save">Save</button></div></div>';
  }
  function viewTopic() {
    var tiles = TOPICS.map(function (item) { return tile("data-topic", item.id, draft.topic === item.id, item.label, ""); }).join("");
    var other = draft.topic === "other" ? '<input id="topicOther" class="note" type="text" placeholder="Other" value="' + esc(draft.topicOther) + '">' : "";
    return bar("Conversation about:") + breakChip() + '<div class="grow tiles2">' + tiles + "</div>" + other + dock("Save", "save");
  }
  function mini(kind, index, value, label, on) {
    return '<button type="button" class="mini" data-kind="' + kind + '" data-i="' + index + '" data-v="' + value + '" aria-pressed="' + (on ? "true" : "false") + '">' + label + "</button>";
  }
  function viewList() {
    var all = allObservations();
    if (!all.length) return bar("Overview") + '<p class="sub">No observations yet.</p>' + nav("Back", "home");
    if (listAt >= all.length) listAt = 0;
    var item = all[listAt];
    var o = item.obs;
    var d = new Date(o.at);
    var split = countKinds(all.map(function (item) { return item.obs; }));
    var detail = labelOf(SESSION_BREAKS, o.sessionBreak) ? esc(labelOf(SESSION_BREAKS, o.sessionBreak)) + "<br>" : "";
    var countsNow = valueCounts(all.map(function (row) { return row.obs; }));
    var reasonLine = VALUES.map(function (item) {
      return item.label + " " + countsNow[item.id];
    }).join(" · ");
    var awayLine = NOT_IN.map(function (item) {
      return item.label + " " + all.filter(function (row) { return row.obs.notInSession === item.id; }).length;
    }).join(" · ");
    var values = valueLine(o);
    return bar("Overview") + '<p class="sub">' + (listAt + 1) + " / " + all.length + "</p>" +
      '<p class="sub">Breaks ' + split.breaks + " · During sessions " + split.during + "</p>" +
      '<p class="sub">' + esc(reasonLine) + "</p>" +
      '<p class="sub">' + esc(awayLine) + "</p>" +
      '<div class="card"><strong>' + pad(d.getHours()) + ":" + pad(d.getMinutes()) + " · group " + o.groupSize + " · " + esc(labelOf(BREAKS, o.breakType) || "—") + "</strong>" +
      detail +
      esc(activityText(o) || "—") + (o.topic ? "<br>" + esc(labelOf(TOPICS, o.topic)) : "") +
      (values ? "<br>" + esc(values) : "") +
      (o.mainReason ? "<br>" + esc(labelOf(REASONS, o.mainReason) || o.mainReason) : "") + "</div>" +
      '<button type="button" class="btn" data-act="del" data-sid="' + esc(item.session.id) + '" data-oid="' + esc(item.raw.id) + '">Delete</button>' +
      '<div class="nav"><button type="button" class="btn" data-act="prev">Previous</button><button type="button" class="btn" data-act="next">Next</button></div>';
  }
  function countKinds(list) {
    var breaks = 0;
    var during = 0;
    list.forEach(function (o) {
      if (o.breakType === "during") during += 1;
      else breaks += 1;
    });
    return { breaks: breaks, during: during };
  }
  function viewDone() {
    var s = sessionById(exportId);
    var obs = s ? (s.observations || []).map(normObs) : [];
    var split = countKinds(obs);
    return '<div class="row"><h1>Session finished</h1>' + ver() + "</div><p class=\"sub\">" + obs.length + " observations</p>" +
      '<p class="sub">Breaks ' + split.breaks + " · During sessions " + split.during + "</p>" +
      '<div class="nav"><button type="button" class="btn primary" data-act="txt">Download .txt</button><button type="button" class="btn" data-act="csv">Download .csv</button></div>' +
      '<div class="nav"><button type="button" class="btn" data-act="mail">Email</button><button type="button" class="btn" data-act="share">Share</button></div>' +
      nav("Back", "home");
  }

  function render() {
    var html = "";
    if (screen === "day") html = viewDay();
    else if (screen === "home") html = viewHome();
    else if (screen === "break") html = viewBreak();
    else if (screen === "obs") html = viewObs();
    else if (screen === "topic") html = viewTopic();
    else if (screen === "part2") html = viewPart2();
    else if (screen === "list") html = viewList();
    else if (screen === "done") html = viewDone();
    var app = document.getElementById("app");
    app.className = screen === "day" ? "day" : (screen === "obs" ? "scroll" : "");
    document.documentElement.classList.toggle("obs-page", screen === "obs");
    app.innerHTML = html;
    fitApp();
  }

  function flashSaved() {
    screen = "home";
    draft = null;
    render();
    var t = document.createElement("div");
    t.className = "toast";
    t.textContent = "Saved";
    document.body.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.remove(); }, 900);
  }

  function onClick(ev) {
    var t = ev.target.closest("[data-act],[data-size],[data-kind],[data-val],[data-activity],[data-mobile],[data-topic],[data-break],[data-part]");
    if (!t) return;
    readNote();
    if (t.getAttribute("data-act") !== "save") formError = "";
    if (t.hasAttribute("data-size")) {
      draft.groupSize = Number(t.getAttribute("data-size"));
      if (draft.groupSize < 2) return;
      syncPersons();
      draft.activity = "";
      draft.deviceDetail = "";
      draft.note = "";
      draft.split = false;
      render();
      return;
    }
    if (t.hasAttribute("data-kind")) {
      var person = draft.persons[Number(t.getAttribute("data-i"))];
      if (person) person[t.getAttribute("data-kind") === "g" ? "g" : "a"] = t.getAttribute("data-v");
      render();
      return;
    }
    if (t.hasAttribute("data-val")) {
      if (!draft) return;
      syncPersons();
      var vi = Number(t.getAttribute("data-i"));
      var vv = t.getAttribute("data-val");
      if (vi >= 0 && vi < draft.personValues.length) draft.personValues[vi] = draft.personValues[vi] === vv ? "" : vv;
      render();
      return;
    }
    if (t.hasAttribute("data-mobile")) return;
    if (t.hasAttribute("data-activity")) {
      var picked = t.getAttribute("data-activity");
      if (!isTalk(picked)) return;
      if (!draft.conversations) draft.conversations = [];
      var at = draft.conversations.indexOf(picked);
        if (at === -1) draft.conversations.push(picked);
        else draft.conversations.splice(at, 1);
      draft.split = false;
      render();
      return;
    }
    if (t.hasAttribute("data-topic")) {
      draft.topic = t.getAttribute("data-topic");
      if (draft.topic !== "other") draft.topicOther = "";
      render();
      return;
    }
    if (t.hasAttribute("data-part")) {
      readPart2();
      var bits = t.getAttribute("data-part").split(":");
      part2Answers[bits[0]] = bits[1];
      PART2.forEach(function (q) {
        if (q.id === bits[0] && bits[1] !== "other" && q.otherKey) part2Answers[q.otherKey] = "";
      });
      render();
      return;
    }
    if (t.hasAttribute("data-break")) {
      var id = t.getAttribute("data-break");
      state.breakType = id;
      if (draft) {
        draft.breakType = id;
        draft.sessionBreak = "";
      }
      save();
      screen = afterBreak || "obs";
      render();
      return;
    }
    var act = t.getAttribute("data-act");
    if (act === "back") {
      if (screen === "topic") screen = "obs";
      else if (screen === "obs") screen = "home";
      else if (screen === "break") screen = afterBreak || "home";
      else if (screen === "day" && dayEdit) screen = "home";
      else if (screen !== "day") screen = "home";
      render();
      return;
    }
    if (act === "home") { screen = "home"; render(); return; }
    if (act === "edit-day") { dayEdit = true; screen = "day"; render(); return; }
    if (act === "day-ok") {
      readDay();
      state.setupDay = todayKey();
      dayEdit = false;
      save();
      screen = "home";
      render();
      return;
    }
    if (act === "change-break") {
      if (!draft) draft = blankDraft();
      afterBreak = screen === "topic" ? "topic" : "obs";
      screen = "break";
      render();
      return;
    }
    if (act === "new") {
      openSession();
      draft = blankDraft();
      screen = "obs";
      render();
      return;
    }
    if (act === "next-topic") {
      screen = "obs";
      render();
      return;
    }
    if (act === "list") { listAt = 0; screen = "list"; render(); return; }
    if (act === "finish") {
      var fin = openSession();
      fin.closedAt = new Date().toISOString();
      exportId = fin.id;
      save();
      screen = "done";
      render();
      return;
    }
    if (act === "save" || act === "part2" || act === "part2-save") { commitObs(true); return; }
    if (act === "part2-skip") { commitObs(false); return; }
    if (act === "del") {
      var sess = sessionById(t.getAttribute("data-sid"));
      var oid = t.getAttribute("data-oid");
      if (sess) sess.observations = (sess.observations || []).filter(function (o) { return o.id !== oid; });
      save();
      render();
      return;
    }
    if (act === "prev" || act === "next") {
      var all = allObservations();
      if (!all.length) return;
      listAt = (listAt + (act === "next" ? 1 : all.length - 1)) % all.length;
      render();
      return;
    }
    var done = sessionById(exportId);
    if (!done) return;
    var files = filesFor(done);
    if (act === "txt") download(files.txtName, files.txt, "text/plain");
    if (act === "csv") download(files.csvName, "\ufeff" + files.csv, "text/csv");
    if (act === "mail") emailSession(done);
    if (act === "share") shareSession(done);
  }

  function readPart2() {
    PART2.forEach(function (q) {
      if (!q.otherKey) return;
      var other = document.getElementById(q.otherKey);
      if (other) part2Answers[q.otherKey] = other.value;
    });
  }
  function freshPart2() {
    part2Obs = null;
    part2Answers = { mainReason: "", mainReasonOther: "", notInSession: "", notInSessionOther: "", energySet: false, energy: null };
  }
  function commitObs(keep) {
    readNote();
    readPart2();
    var why = whyNotReady();
    if (why) {
      formError = why;
      render();
      return;
    }
    formError = "";
    var session = openSession();
    var obs = {
      id: Date.now().toString(36),
      at: new Date().toISOString(),
      groupSize: draft.groupSize,
      conference: state.conference,
      location: state.location,
      date: todayKey(),
      talking: (draft.conversations || []).length > 0,
      persons: draft.persons.map(function (p) { return { g: p.g, a: p.a }; }),
      conversations: orderedTalks((draft.conversations || []).filter(function (id) { return isTalk(id); })),
      activity: "",
      deviceDetail: "",
      note: "",
      observationNote: draft.observationNote || "",
      topic: (draft.conversations || []).length ? draft.topic : "",
      topicOther: (draft.conversations || []).length && draft.topic === "other" ? draft.topicOther : "",
      breakType: draft.breakType || state.breakType || "",
      sessionBreak: "",
      mainReason: "",
      mainReasonOther: "",
      personValues: [],
      notInSession: "",
      notInSessionOther: ""
    };
    if (keep) {
      syncPersons();
      obs.personValues = (draft.personValues || []).slice(0, draft.groupSize);
      if (normBreak(obs.breakType) === "during") {
        obs.notInSession = part2Answers.notInSession || "";
        obs.notInSessionOther = obs.notInSession === "other" ? (part2Answers.notInSessionOther || "") : "";
      }
    }
    session.observations.push(obs);
    var n = session.observations.length;
    var kept = obs.breakType || state.breakType || "";
    state.breakType = kept;
    save();
    download(obsFileName(obs, n), obsText(obs), "text/plain");
    draft = blankDraft();
    draft.breakType = kept;
    freshPart2();
    screen = "obs";
    render();
    var toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = "Saved";
    document.body.appendChild(toast);
    setTimeout(function () { if (toast.parentNode) toast.remove(); }, 900);
  }
  function labelOf(list, id) { var x = byId(list, id); return x ? x.label : ""; }
  function activityLabel(id) { return talkLabel(id) || labelOf(DEVICES, id) || (id === "waiting" ? ALONE.label : ""); }
  function isTalk(id) { return !!byId(TALKS, id); }
  function isDevice(id) { return !!byId(DEVICES, id); }

  function fitApp() {
    var app = document.getElementById("app");
    if (!app) return;
    if (app.classList.contains("day") || app.classList.contains("scroll")) {
      app.style.height = "";
      app.style.maxHeight = "";
      app.style.top = "";
      app.style.position = "";
      app.style.left = "";
      app.style.right = "";
      app.style.width = "";
      return;
    }
    var vv = window.visualViewport;
    var h = vv ? vv.height : window.innerHeight;
    var top = vv ? vv.offsetTop : 0;
    app.style.position = "fixed";
    app.style.left = "0";
    app.style.right = "0";
    app.style.width = "100%";
    app.style.top = top + "px";
    app.style.height = h + "px";
    app.style.maxHeight = h + "px";
  }
  document.getElementById("app").addEventListener("click", onClick);
  document.getElementById("app").addEventListener("focusin", function (ev) {
    var el = ev.target;
    if (el && el.scrollIntoView) setTimeout(function () { el.scrollIntoView({ block: "nearest" }); }, 80);
  });
  document.getElementById("app").addEventListener("input", function (ev) {
    readDay();
    readNote();
    readPart2();
  });
  if (state.setupDay === todayKey()) screen = "home";
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", fitApp);
    window.visualViewport.addEventListener("scroll", fitApp);
  }
  window.addEventListener("resize", fitApp);
  render();
  if ("serviceWorker" in navigator && /^https?:$/i.test(location.protocol)) {
    var reloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    });
    navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(function () {});
  }
})();
