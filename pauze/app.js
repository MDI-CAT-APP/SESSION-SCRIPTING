/* Pauze — coffee-break observations. Data stays on the phone. */
(function () {
  "use strict";

  var KEY = "pauze-v1";
  var MAIL = "maarten.vanneste@meetingsupport.org";
  var ACTIVITIES = [
    { id: "onbekende", label: "Praten met onbekende", hint: "nieuw contact van vandaag", talk: true },
    { id: "collega", label: "Praten met collega", hint: "van het werk", talk: true },
    { id: "bekenden", label: "Praten met oude bekenden", hint: "", talk: true },
    { id: "vrienden", label: "Praten met vrienden", hint: "", talk: true },
    { id: "app", label: "Bezig met app op gsm", hint: "", talk: false },
    { id: "laptop", label: "Werken op laptop", hint: "", talk: false },
    { id: "telefoon", label: "Telefoongesprek naar buiten", hint: "klant/werk", talk: false },
    { id: "wachten", label: "Alleen, staat te wachten", hint: "bv. koffierij", talk: false }
  ];
  var TOPICS = [
    { id: "werk", label: "Over het werk" },
    { id: "job", label: "Over hun job" },
    { id: "product", label: "Over hun product" },
    { id: "presentatie", label: "Over een presentatie die ze zagen" },
    { id: "divers", label: "Fait divers (weer, politiek, …)" }
  ];
  var AGES = [{ id: "u", code: "<30", label: "<30" }, { id: "m", code: "30-50", label: "30–50" }, { id: "o", code: "50+", label: "50+" }];

  var state = load();
  var screen = "day";
  var dayEdit = false;
  var draft = null;
  var listAt = 0;
  var exportId = null;

  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || "");
      if (raw && Array.isArray(raw.sessions)) return raw;
    } catch (e) {}
    return { conference: "", location: "", setupDay: "", sessions: [] };
  }

  function save() {
    localStorage.setItem(KEY, JSON.stringify(state));
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function yymmdd(d) {
    return String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate());
  }

  function todayKey(d) {
    d = d || new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  var MONTHS = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];

  function dutchDate(d) {
    return d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear();
  }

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

  function activityById(id) {
    for (var i = 0; i < ACTIVITIES.length; i++) if (ACTIVITIES[i].id === id) return ACTIVITIES[i];
    return null;
  }

  function topicById(id) {
    for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i].id === id) return TOPICS[i];
    return null;
  }

  function ageById(id) {
    for (var i = 0; i < AGES.length; i++) if (AGES[i].id === id) return AGES[i];
    return null;
  }

  function openSession() {
    var list = state.sessions;
    var s = null;
    for (var i = list.length - 1; i >= 0; i--) if (!list[i].closedAt) { s = list[i]; break; }
    if (!s) {
      s = {
        id: Date.now().toString(36),
        createdAt: new Date().toISOString(),
        closedAt: null,
        conference: state.conference,
        location: state.location,
        observations: []
      };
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
      (s.observations || []).forEach(function (o) {
        out.push({ session: s, obs: o });
      });
    });
    out.sort(function (a, b) { return a.obs.at < b.obs.at ? 1 : -1; });
    return out;
  }

  function blankDraft() {
    return { groupSize: 0, talking: null, persons: [], activity: "", topic: "" };
  }

  function syncPersons() {
    var n = draft.groupSize;
    while (draft.persons.length < n) draft.persons.push({ g: "", a: "" });
    draft.persons.length = n;
  }

  function personsReady() {
    if (!draft || !draft.groupSize) return false;
    for (var i = 0; i < draft.groupSize; i++) {
      var p = draft.persons[i];
      if (!p || (p.g !== "M" && p.g !== "V") || !ageById(p.a)) return false;
    }
    return true;
  }

  function isTalk(id) {
    var a = activityById(id);
    return !!(a && a.talk);
  }

  function readSetup() {
    var c = document.getElementById("conf");
    var l = document.getElementById("loc");
    if (c) state.conference = c.value;
    if (l) state.location = l.value;
    save();
  }

  function personCode(p) {
    var age = ageById(p.a);
    return p.g + (age ? age.code : "");
  }

  function counts(obs) {
    var c = { m: 0, f: 0, u: 0, mid: 0, o: 0 };
    (obs.persons || []).forEach(function (p) {
      if (p.g === "M") c.m += 1;
      if (p.g === "V") c.f += 1;
      if (p.a === "u") c.u += 1;
      if (p.a === "m") c.mid += 1;
      if (p.a === "o") c.o += 1;
    });
    return c;
  }

  function buildReport(session) {
    var obs = session.observations || [];
    var when = session.closedAt ? new Date(session.closedAt) : new Date();
    var lines = ["PAUZE SCRIPT", "For research only", "", headerLine(session.conference, session.location, dutchDate(when)), "Observaties: " + obs.length, ""];
    var act = {};
    var top = {};
    var g = { m: 0, f: 0, u: 0, mid: 0, o: 0 };
    var sizeSum = 0;
    obs.forEach(function (o) {
      var a = activityById(o.activity);
      var name = a ? a.label : (o.activity || "—");
      act[name] = (act[name] || 0) + 1;
      if (o.topic) {
        var t = topicById(o.topic);
        var tn = t ? t.label : o.topic;
        top[tn] = (top[tn] || 0) + 1;
      }
      var n = counts(o);
      g.m += n.m; g.f += n.f; g.u += n.u; g.mid += n.mid; g.o += n.o;
      sizeSum += o.groupSize || 0;
    });
    lines.push("TOTALEN");
    lines.push("Gemiddelde groepsgrootte: " + (obs.length ? String(Math.round((sizeSum / obs.length) * 10) / 10) : "—"));
    lines.push("Activiteit:");
    Object.keys(act).forEach(function (k) { lines.push("  " + k + ": " + act[k]); });
    if (!Object.keys(act).length) lines.push("  —");
    lines.push("Onderwerp:");
    Object.keys(top).forEach(function (k) { lines.push("  " + k + ": " + top[k]); });
    if (!Object.keys(top).length) lines.push("  —");
    lines.push("Geslacht: man " + g.m + ", vrouw " + g.f);
    lines.push("Leeftijd: <30 " + g.u + ", 30–50 " + g.mid + ", 50+ " + g.o);
    lines.push("", "OBSERVATIES");
    obs.forEach(function (o) {
      var d = new Date(o.at);
      var a = activityById(o.activity);
      var t = topicById(o.topic);
      lines.push(pad(d.getHours()) + ":" + pad(d.getMinutes()) + "  groep " + o.groupSize + "  gesprek " + (o.talking ? "ja" : "nee"));
      lines.push("  personen: " + (o.persons || []).map(personCode).join("; "));
      lines.push("  activiteit: " + (a ? a.label : "—"));
      if (t) lines.push("  onderwerp: " + t.label);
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
    var head = ["timestamp", "conference", "location", "group_size", "conversation", "persons", "n_male", "n_female", "n_u30", "n_30_50", "n_50p", "activity", "topic"];
    var lines = [head.join(",")];
    (session.observations || []).forEach(function (o) {
      var n = counts(o);
      var a = activityById(o.activity);
      var t = topicById(o.topic);
      lines.push([
        csvCell(o.at),
        csvCell(o.conference != null ? o.conference : (session.conference || "")),
        csvCell(o.location != null ? o.location : (session.location || "")),
        String(o.groupSize || ""),
        o.talking ? "ja" : "nee",
        csvCell((o.persons || []).map(personCode).join(";")),
        String(n.m), String(n.f), String(n.u), String(n.mid), String(n.o),
        csvCell(a ? a.label : ""),
        csvCell(t ? t.label : "")
      ].join(","));
    });
    return lines.join("\r\n") + "\r\n";
  }

  function fileBase(session) {
    var d = new Date(session.closedAt || Date.now());
    var slug = String(session.conference || "pauze").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "pauze";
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
    setTimeout(function () {
      a.remove();
      URL.revokeObjectURL(url);
    }, 1500);
  }

  function filesFor(session) {
    var base = fileBase(session);
    return {
      txtName: base + ".txt",
      csvName: base + ".csv",
      txt: buildReport(session),
      csv: buildCsv(session)
    };
  }

  function asFile(name, text, mime) {
    try { return new File([text], name, { type: mime }); } catch (e) { return null; }
  }

  function emailSession(session) {
    var files = filesFor(session);
    var packed = [asFile(files.txtName, files.txt, "text/plain"), asFile(files.csvName, "\ufeff" + files.csv, "text/csv")].filter(Boolean);
    var title = "Pauze — " + MAIL;
    if (navigator.share && navigator.canShare && packed.length === 2) {
      try {
        if (navigator.canShare({ files: packed })) {
          navigator.share({ files: packed, title: title, text: "To: " + MAIL + "\n\n" + files.txt }).catch(function () {});
          return;
        }
      } catch (e) {}
    }
    var body = files.txt + "\n\n---\nVoeg ook " + files.csvName + " toe.";
    var href = "mailto:" + MAIL + "?subject=" + encodeURIComponent("Pauze " + files.txtName) + "&body=" + encodeURIComponent(body);
    if (href.length > 1800) {
      download(files.txtName, files.txt, "text/plain");
      href = "mailto:" + MAIL + "?subject=" + encodeURIComponent("Pauze " + files.txtName) + "&body=" + encodeURIComponent("Rapport is lang. Voeg " + files.txtName + " en " + files.csvName + " toe.");
    }
    window.location.href = href;
  }

  function shareSession(session) {
    var files = filesFor(session);
    var packed = [asFile(files.txtName, files.txt, "text/plain"), asFile(files.csvName, "\ufeff" + files.csv, "text/csv")].filter(Boolean);
    if (navigator.share && navigator.canShare && packed.length === 2) {
      try {
        if (navigator.canShare({ files: packed })) {
          navigator.share({ files: packed, title: "Pauze", text: files.txt }).catch(function () {});
          return;
        }
      } catch (e) {}
    }
    if (navigator.share) navigator.share({ title: "Pauze", text: files.txt }).catch(function () {});
  }

  function bar(title) {
    return '<div class="row"><button type="button" class="btn ghost" data-act="back">Terug</button><h1>' + esc(title) + "</h1></div>";
  }

  function nav(label, act) {
    return '<div class="nav"><button type="button" class="btn primary" data-act="' + act + '">' + label + "</button></div>";
  }

  function render() {
    var html = "";
    if (screen === "day") html = viewDay();
    else if (screen === "home") html = viewHome();
    else if (screen === "a") html = viewA();
    else if (screen === "b") html = viewB();
    else if (screen === "c") html = viewC();
    else if (screen === "d") html = viewD();
    else if (screen === "list") html = viewList();
    else if (screen === "done") html = viewDone();
    document.getElementById("app").innerHTML = html;
  }

  function placeLabel() {
    var c = String(state.conference || "").trim();
    var l = String(state.location || "").trim();
    if (c && l) return c + " · " + l;
    return c || l || "Congres · Locatie";
  }

  function viewDay() {
    var title = dayEdit ? '<div class="row"><button type="button" class="btn ghost" data-act="back">Terug</button><h1>Vandaag</h1></div>' : "<h1>Vandaag</h1>";
    return title +
      '<p class="lbl">Congres</p><input id="conf" type="text" placeholder="Bv. Marketingcongres" value="' + esc(state.conference) + '" autocomplete="off">' +
      '<p class="lbl">Locatie</p><input id="loc" type="text" placeholder="Bv. België" value="' + esc(state.location) + '" autocomplete="off">' +
      nav("Volgende", "day-ok");
  }

  function viewHome() {
    return '<button type="button" class="place" data-act="edit-day">' + esc(placeLabel()) + "</button>" +
      '<button type="button" class="btn primary big" data-act="new">Nieuwe pauze</button>' +
      '<div class="nav"><button type="button" class="btn" data-act="list">Overzicht</button>' +
      '<button type="button" class="btn" data-act="finish">Sessie afronden</button></div>';
  }

  function viewA() {
    var sizes = "";
    for (var n = 1; n <= 6; n++) {
      sizes += '<button type="button" class="tile" data-size="' + n + '" aria-pressed="' + (draft.groupSize === n ? "true" : "false") + '">' + n + "</button>";
    }
    return bar("Groep (op afstand)") +
      '<div class="sizes">' + sizes + "</div>" +
      '<p class="sub">Gesprek gaande?</p>' +
      '<div class="nav"><button type="button" class="tile" data-talk="1" aria-pressed="' + (draft.talking === true ? "true" : "false") + '">Ja</button>' +
      '<button type="button" class="tile" data-talk="0" aria-pressed="' + (draft.talking === false ? "true" : "false") + '">Nee</button></div>' +
      nav("Volgende", "next-a");
  }

  function viewB() {
    var rows = "";
    for (var i = 0; i < draft.groupSize; i++) {
      var p = draft.persons[i];
      rows += '<div class="person"><span>' + (i + 1) + "</span>" +
        mini("g", i, "M", "Man", p.g === "M") + mini("g", i, "V", "Vrouw", p.g === "V") +
        mini("a", i, "u", "<30", p.a === "u") + mini("a", i, "m", "30–50", p.a === "m") + mini("a", i, "o", "50+", p.a === "o") +
        "</div>";
    }
    return bar("Personen") + '<div class="grow">' + rows + "</div>" + nav("Volgende", "next-b");
  }

  function mini(kind, index, value, label, on) {
    return '<button type="button" class="mini" data-kind="' + kind + '" data-i="' + index + '" data-v="' + value + '" aria-pressed="' + (on ? "true" : "false") + '">' + label + "</button>";
  }

  function viewC() {
    var tiles = ACTIVITIES.map(function (a) {
      return '<button type="button" class="tile" data-activity="' + a.id + '" aria-pressed="' + (draft.activity === a.id ? "true" : "false") + '">' +
        esc(a.label) + (a.hint ? "<small>" + esc(a.hint) + "</small>" : "") + "</button>";
    }).join("");
    var last = isTalk(draft.activity);
    return bar("Wat doen ze?") + '<div class="grow tiles2">' + tiles + "</div>" + nav(last ? "Volgende" : "Opslaan", last ? "next-c" : "save");
  }

  function viewD() {
    var tiles = TOPICS.map(function (t) {
      return '<button type="button" class="tile" data-topic="' + t.id + '" aria-pressed="' + (draft.topic === t.id ? "true" : "false") + '">' + esc(t.label) + "</button>";
    }).join("");
    return bar("Waarover praten ze?") + '<div class="grow tiles2">' + tiles + "</div>" + nav("Opslaan", "save");
  }

  function viewList() {
    var all = allObservations();
    if (!all.length) return bar("Overzicht") + '<p class="sub">Nog geen observaties.</p>' + nav("Terug", "home");
    if (listAt >= all.length) listAt = 0;
    var item = all[listAt];
    var o = item.obs;
    var d = new Date(o.at);
    var a = activityById(o.activity);
    var t = topicById(o.topic);
    return bar("Overzicht") +
      '<p class="sub">' + (listAt + 1) + " / " + all.length + "</p>" +
      '<div class="card"><strong>' + pad(d.getHours()) + ":" + pad(d.getMinutes()) + " · groep " + o.groupSize + "</strong>" +
      esc(a ? a.label : "—") + (t ? "<br>" + esc(t.label) : "") + "</div>" +
      '<button type="button" class="btn" data-act="del" data-sid="' + esc(item.session.id) + '" data-oid="' + esc(o.id) + '">Verwijder</button>' +
      '<div class="nav"><button type="button" class="btn" data-act="prev">Vorige</button><button type="button" class="btn" data-act="next">Volgende</button></div>';
  }

  function viewDone() {
    var s = sessionById(exportId);
    var n = s ? (s.observations || []).length : 0;
    return '<h1>Sessie afgerond</h1><p class="sub">' + n + " observaties</p>" +
      '<div class="nav"><button type="button" class="btn primary" data-act="txt">Download .txt</button>' +
      '<button type="button" class="btn" data-act="csv">Download .csv</button></div>' +
      '<div class="nav"><button type="button" class="btn" data-act="mail">E-mail</button>' +
      '<button type="button" class="btn" data-act="share">Deel</button></div>' +
      nav("Terug", "home");
  }

  function goHome() { readSetup(); screen = "home"; render(); }

  function onClick(ev) {
    var t = ev.target.closest("[data-act],[data-size],[data-talk],[data-kind],[data-activity],[data-topic]");
    if (!t) return;
    if (t.hasAttribute("data-size")) {
      draft.groupSize = Number(t.getAttribute("data-size"));
      render();
      return;
    }
    if (t.hasAttribute("data-talk")) {
      draft.talking = t.getAttribute("data-talk") === "1";
      render();
      return;
    }
    if (t.hasAttribute("data-kind")) {
      var p = draft.persons[Number(t.getAttribute("data-i"))];
      if (p) p[t.getAttribute("data-kind") === "g" ? "g" : "a"] = t.getAttribute("data-v");
      render();
      return;
    }
    if (t.hasAttribute("data-activity")) {
      draft.activity = t.getAttribute("data-activity");
      if (!isTalk(draft.activity)) draft.topic = "";
      render();
      return;
    }
    if (t.hasAttribute("data-topic")) {
      draft.topic = t.getAttribute("data-topic");
      render();
      return;
    }
    var act = t.getAttribute("data-act");
    if (act === "back") {
      if (screen === "b") screen = "a";
      else if (screen === "c") screen = "b";
      else if (screen === "d") screen = "c";
      else if (screen === "day" && dayEdit) screen = "home";
      else if (screen !== "day") screen = "home";
      render();
      return;
    }
    if (act === "edit-day") {
      dayEdit = true;
      screen = "day";
      render();
      return;
    }
    if (act === "day-ok") {
      readSetup();
      state.setupDay = todayKey();
      dayEdit = false;
      save();
      screen = "home";
      render();
      return;
    }
    if (act === "home") { goHome(); return; }
    if (act === "new") {
      readSetup();
      openSession();
      draft = blankDraft();
      screen = "a";
      render();
      return;
    }
    if (act === "list") {
      readSetup();
      listAt = 0;
      screen = "list";
      render();
      return;
    }
    if (act === "finish") {
      readSetup();
      var s = openSession();
      s.closedAt = new Date().toISOString();
      exportId = s.id;
      save();
      screen = "done";
      render();
      return;
    }
    if (act === "next-a") {
      if (!draft.groupSize || draft.talking === null) return;
      syncPersons();
      screen = "b";
      render();
      return;
    }
    if (act === "next-b") {
      if (!personsReady()) return;
      screen = "c";
      render();
      return;
    }
    if (act === "next-c") {
      if (!draft.activity || !isTalk(draft.activity)) return;
      screen = "d";
      render();
      return;
    }
    if (act === "save") {
      if (!draft.activity) return;
      if (isTalk(draft.activity) && !draft.topic) return;
      var session = openSession();
      session.observations.push({
        id: Date.now().toString(36),
        at: new Date().toISOString(),
        groupSize: draft.groupSize,
        conference: state.conference,
        location: state.location,
        date: todayKey(),
        talking: !!draft.talking,
        persons: draft.persons.map(function (p) { return { g: p.g, a: p.a }; }),
        activity: draft.activity,
        topic: draft.topic || ""
      });
      save();
      draft = null;
      screen = "home";
      render();
      return;
    }
    if (act === "del") {
      var sid = t.getAttribute("data-sid");
      var oid = t.getAttribute("data-oid");
      var sess = sessionById(sid);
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

  if (state.setupDay === todayKey()) screen = "home";
  document.getElementById("app").addEventListener("click", onClick);
  document.getElementById("app").addEventListener("input", readSetup);
  render();
  if ("serviceWorker" in navigator && /^https?:$/i.test(location.protocol)) {
    navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(function () {});
  }
})();
