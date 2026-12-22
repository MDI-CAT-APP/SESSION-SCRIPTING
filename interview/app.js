/* Networking Interview. One person at a time. Data stays on the phone. */
(function () {
  "use strict";

  var KEY = "networking-interview-v1";
  var MAIL = "maarten.vanneste@meetingsupport.org";
  var COUNTS = ["0", "1", "2", "3", "4", "5", "5+"];
  var CHALLENGES = [
    { id: "no_strangers", label: "I usually don't talk to strangers" },
    { id: "small_talk", label: "Not good at small talk" },
    { id: "interrupt", label: "It is not nice to interrupt a conversation" },
    { id: "network_enough", label: "My network is big enough" },
    { id: "phone", label: "I need time to be on my phone" }
  ];
  var CHALLENGE_LABELS = {
    no_strangers: "I usually don't talk to strangers",
    subject: "What subject to talk about",
    small_talk: "Not good at small talk",
    not_nature: "It is not in my nature to do that",
    shy: "I am shy",
    interrupt: "It is not nice to interrupt a conversation",
    dont_want: "Maybe they don't want to talk",
    ignored: "I could be ignored",
    wrong_person: "This could be the wrong person for me",
    "Could be the wrong person for me": "This could be the wrong person for me",
    stuck: "Risk of getting stuck in a conversation",
    alone: "I prefer to be alone",
    network_enough: "My network is big enough",
    phone: "I need time to be on my phone",
    other: "Other:"
  };
  var COLUMNS = [
    ["interview_number", "Interview number", function (r) { return String(r.n); }],
    ["timestamp", "Date time", function (r) { return stamp(new Date(r.at)); }],
    ["conference", "Conference name", function (r) { return r.conference || ""; }],
    ["location", "Location", function (r) { return r.location || ""; }],
    ["attendee_count", "Attendee count", function (r) { return r.people || ""; }],
    ["gender", "Gender", function (r) { return r.gender || ""; }],
    ["age", "Age", function (r) { return r.age || ""; }],
    ["stranger_comfort", "Stranger comfort", function (r) { return r.strangerComfort || ""; }],
    ["network_challenges", "Networking challenge", function (r) { return challengeExport(r); }],
    ["network_challenge_other", "Other challenge", function (r) { return challengeOtherText(r); }],
    ["session_name", "Session name", function (r) { return r.sessionName || ""; }],
    ["learned_from_participants", "Session learning", function (r) { return r.learned || ""; }],
    ["session_new_people", "Session new people", function (r) { return r.sessionMet || ""; }],
    ["session_contacts_exchanged", "Session contacts", function (r) { return r.sessionContacts || ""; }],
    ["session_reconnect", "Session reconnect", function (r) { return r.sessionReconnect || ""; }],
    ["breaks_new_people", "Breaks new people", function (r) { return r.breakMet || ""; }],
    ["breaks_contacts_exchanged", "Breaks contacts", function (r) { return r.breakContacts || ""; }],
    ["breaks_reconnect", "Breaks reconnect", function (r) { return r.breakReconnect || ""; }],
    ["contact_value_eur", "Connection value", function (r) { return valueExport(r); }],
    ["sell_buy", "Sell / Buy", function (r) { return r.sellBuy || ""; }],
    ["notes", "Notes", function (r) { return r.notes || ""; }]
  ];

  var state = load();
  if (state.dayClosed && state.dayClosed !== dayKey(new Date())) state.dayClosed = "";
  var dayEditing = false;
  var screen = "home";
  var draft = blank();
  var editingId = null;
  var confirmDelete = "";
  var sheetDay = "";
  var sheetConf = "";
  var warn = "";

  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || "");
      if (raw && Array.isArray(raw.interviews)) {
        if (!raw.nextN) raw.nextN = nextFrom(raw.interviews);
        return raw;
      }
    } catch (e) {}
    return { conference: "", location: "", people: "", nextN: 1, sessionStartedAt: "", interviews: [] };
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
  function nextFrom(list) {
    var max = 0;
    list.forEach(function (row) { if (row.n > max) max = row.n; });
    return max + 1;
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function yymmdd(d) { return String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate()); }
  function hhmm(d) { return pad(d.getHours()) + pad(d.getMinutes()); }
  function dayKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function stamp(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function blank() {
    return {
      gender: "", age: "", catComfort: "", strangerComfort: "", challenges: [], challengeOther: "", sessionName: "", learned: "", sessionMet: "", sessionContacts: "", sessionReconnect: "", enjoyed: "",
      breakMet: "", breakContacts: "", breakReconnect: "", valueEur: "", valueUnknown: false, sellBuy: "", notes: ""
    };
  }
  function fileSafe(name) {
    var text = String(name || "").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
    return text || "conference";
  }
  function csvCell(v) {
    var t = v == null ? "" : String(v);
    if (/[",\n\r]/.test(t)) return '"' + t.replace(/"/g, '""') + '"';
    return t;
  }
  function rowValues(record) {
    return COLUMNS.map(function (col) { return col[2](record); });
  }
  function csvText(records) {
    var lines = [COLUMNS.map(function (col) { return col[0]; }).join(",")];
    records.forEach(function (record) {
      lines.push(rowValues(record).map(csvCell).join(","));
    });
    return lines.join("\r\n") + "\r\n";
  }
  function txtOne(record) {
    var lines = ["New Contacts Survey", "For research only", ""];
    COLUMNS.forEach(function (col, i) { lines.push(col[1] + ": " + rowValues(record)[i]); });
    lines.push("");
    return lines.join("\n");
  }
  function txtAll(records) {
    if (!records.length) return "New Contacts Survey\nFor research only\n\nNo interviews.\n";
    return records.map(txtOne).join("\n");
  }
  function download(name, data, mime) {
    var blob = new Blob([data], { type: "application/octet-stream" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 1500);
  }
  function emailFiles(txtName, txt, csvName) {
    var href = "mailto:" + MAIL + "?subject=" + encodeURIComponent("New Contacts Survey " + txtName) + "&body=" + encodeURIComponent(txt + "\n\n---\nAlso attach " + csvName + ".");
    if (href.length > 1800) {
      download(txtName, txt, "text/plain");
      href = "mailto:" + MAIL + "?subject=" + encodeURIComponent("New Contacts Survey " + txtName) + "&body=" + encodeURIComponent("Attach " + txtName + " and " + csvName + ".");
    }
    window.location.href = href;
  }
  function recordNames(record) {
    var d = new Date(record.at);
    var base = yymmdd(d) + "_" + hhmm(d) + "_contacts_interview" + record.n;
    return { txt: base + ".txt", csv: base + ".csv" };
  }
  function allNames() {
    var d = new Date();
    var day = yymmdd(d);
    return { txt: day + "_contacts_all.txt", csv: day + "_contacts.csv" };
  }
  function dayOf(record) { return dayKey(new Date(record.at)); }
  function confOf(record) { return String(record.conference || "").trim(); }
  function pairs() {
    var seen = {};
    var list = [];
    state.interviews.forEach(function (record) {
      var key = dayOf(record) + "\n" + confOf(record);
      if (seen[key]) return;
      seen[key] = true;
      list.push({ day: dayOf(record), conference: confOf(record) });
    });
    var today = dayKey(new Date());
    var current = String(state.conference || "").trim();
    var currentKey = today + "\n" + current;
    if (!seen[currentKey]) list.unshift({ day: today, conference: current });
    list.sort(function (a, b) {
      if (a.day !== b.day) return a.day < b.day ? 1 : -1;
      return a.conference < b.conference ? -1 : 1;
    });
    return list;
  }
  function matching(day, conference) {
    return state.interviews.filter(function (record) {
      return dayOf(record) === day && confOf(record) === String(conference || "").trim();
    }).sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : a.n - b.n; });
  }
  function xlsxName(day, conference) {
    var parts = day.split("-");
    var ymd = parts[0].slice(2) + parts[1] + parts[2];
    return ymd + "_contacts_" + fileSafe(conference) + ".xlsx";
  }
  function downloadSheet(day, conference) {
    var records = matching(day, conference);
    var rows = [COLUMNS.map(function (col) { return col[0]; })].concat(records.map(rowValues));
    if (!self.NetworkingXlsx) { warn = "Spreadsheet writer did not load."; render(); return; }
    download(xlsxName(day, conference), self.NetworkingXlsx.build(rows), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    toast("Spreadsheet saved");
  }
  function openSheet() {
    var list = pairs();
    var today = dayKey(new Date());
    var current = String(state.conference || "").trim();
    var preferred = list.filter(function (pair) { return pair.day === today && pair.conference === current; })[0] || list[0];
    if (list.length <= 1) {
      downloadSheet(preferred.day, preferred.conference);
      return;
    }
    sheetDay = preferred.day;
    sheetConf = preferred.conference;
    screen = "sheet";
    render();
  }

  function chip(group, value, label, on) {
    return '<button type="button" class="chip" data-group="' + esc(group) + '" data-value="' + esc(value) + '" aria-pressed="' + (on ? "true" : "false") + '">' + esc(label) + "</button>";
  }
  function yesNo(group, current) {
    return '<div class="pair">' + chip(group, "Yes", "Yes", current === "Yes") + chip(group, "No", "No", current === "No") + "</div>";
  }
  function counts(group, current) {
    return '<div class="counts">' + COUNTS.map(function (n) { return chip(group, n, n, current === n); }).join("") + "</div>";
  }
  function scaleScore(value, max) {
    if (!/^\d+$/.test(String(value == null ? "" : value))) return "";
    var n = Number(value);
    if (n < 0 || n > max) return "";
    return String(n);
  }
  function scaleControl(id, current, max, label) {
    var score = scaleScore(current, max);
    var set = score !== "";
    return '<div class="scale' + (set ? " is-set" : "") + '">' +
      '<span class="scale-end">0</span>' +
      '<input id="' + id + '" type="range" min="0" max="' + max + '" step="1" value="' + (set ? score : "0") + '"' +
      (set ? "" : ' data-unset="1"') + ' aria-valuemin="0" aria-valuemax="' + max + '" aria-valuenow="' + (set ? score : "") + '" aria-label="' + esc(label) + '">' +
      '<span class="scale-end">' + max + "</span>" +
      '<span class="scale-val" id="' + id + 'Val">' + (set ? score : "–") + "</span>" +
      '<button type="button" class="btn ghost" data-act="scale-clear" data-scale="' + id + '">Clear</button>' +
      "</div>";
  }
  var CURRENCIES = [
    { symbol: "€", code: "EUR", terms: ["belgium", "belgie", "brussels", "antwerp", "ghent", "bruges", "france", "paris", "lyon", "nice", "monaco", "ireland", "dublin", "cork", "galway", "netherlands", "nederland", "amsterdam", "rotterdam", "utrecht", "germany", "deutschland", "duitsland", "berlin", "munich", "frankfurt", "spain", "madrid", "barcelona", "italy", "rome", "milan", "portugal", "lisbon", "austria", "vienna", "luxembourg", "finland", "helsinki", "greece", "athens", "estonia", "latvia", "lithuania", "slovakia", "slovenia", "croatia", "malta", "cyprus"] },
    { symbol: "R", code: "ZAR", terms: ["south africa", "zuid afrika", "afrique du sud", "cape town", "kaapstad", "johannesburg", "durban", "pretoria", "sandton"] },
    { symbol: "£", code: "GBP", terms: ["uk", "united kingdom", "britain", "great britain", "england", "scotland", "wales", "northern ireland", "london", "edinburgh", "manchester", "birmingham", "glasgow", "belfast"] },
    { symbol: "$", code: "USD", terms: ["usa", "us", "united states", "america", "new york", "nyc", "san francisco", "los angeles", "chicago", "las vegas", "boston", "austin", "miami", "seattle", "washington", "orlando", "atlanta", "dallas", "denver"] },
    { symbol: "CHF", code: "CHF", terms: ["switzerland", "zwitserland", "suisse", "schweiz", "zurich", "geneva", "geneve", "basel", "bern", "lausanne"] },
    { symbol: "CA$", code: "CAD", terms: ["canada", "toronto", "montreal", "vancouver", "ottawa", "calgary"] },
    { symbol: "A$", code: "AUD", terms: ["australia", "australie", "sydney", "melbourne", "brisbane", "perth"] },
    { symbol: "NZ$", code: "NZD", terms: ["new zealand", "nieuw zeeland", "auckland", "wellington"] },
    { symbol: "kr", code: "SEK", terms: ["sweden", "zweden", "stockholm", "gothenburg"] },
    { symbol: "kr", code: "NOK", terms: ["norway", "noorwegen", "oslo", "bergen"] },
    { symbol: "kr", code: "DKK", terms: ["denmark", "denemarken", "copenhagen", "kobenhavn"] },
    { symbol: "zł", code: "PLN", terms: ["poland", "polen", "warsaw", "krakow"] },
    { symbol: "Kč", code: "CZK", terms: ["czech", "czechia", "prague", "praha"] },
    { symbol: "Ft", code: "HUF", terms: ["hungary", "hongarije", "budapest"] },
    { symbol: "¥", code: "JPY", terms: ["japan", "tokyo", "osaka", "kyoto"] },
    { symbol: "S$", code: "SGD", terms: ["singapore"] },
    { symbol: "AED", code: "AED", terms: ["uae", "united arab emirates", "dubai", "abu dhabi"] },
    { symbol: "₹", code: "INR", terms: ["india", "mumbai", "delhi", "bengaluru", "bangalore"] },
    { symbol: "R$", code: "BRL", terms: ["brazil", "brazilie", "sao paulo", "rio de janeiro"] },
    { symbol: "MX$", code: "MXN", terms: ["mexico", "mexico city", "cancun"] }
  ];
  function foldLocation(value) {
    return String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, " ").trim();
  }
  function currencyFor(location) {
    var hay = " " + foldLocation(location) + " ";
    var best = null;
    var bestLen = 0;
    if (hay.trim()) {
      CURRENCIES.forEach(function (currency) {
        currency.terms.forEach(function (term) {
          var needle = " " + foldLocation(term) + " ";
          if (needle.trim() && hay.indexOf(needle) !== -1 && needle.length > bestLen) {
            best = currency;
            bestLen = needle.length;
          }
        });
      });
    }
    return best ? { symbol: best.symbol, code: best.code } : { symbol: "€", code: "EUR" };
  }
  function recordCurrency(record) {
    if (record && record.currencySymbol && record.currencyCode) {
      return { symbol: record.currencySymbol, code: record.currencyCode };
    }
    return currencyFor(record && record.location);
  }
  function formCurrency() {
    var row = editingId ? find(editingId) : null;
    if (row) return recordCurrency(row);
    return currencyFor(state.location);
  }
  function valueExport(record) {
    if (record && record.valueUnknown) return "Don't know";
    if (!record || record.valueEur == null || record.valueEur === "") return "";
    return recordCurrency(record).symbol + " " + record.valueEur;
  }
  function challengeList(record) {
    return Array.isArray(record && record.challenges) ? record.challenges : [];
  }
  function otherChallengeText(record) {
    return String(record && record.challengeOther || "").trim();
  }
  function challengeOtherText(record) {
    var text = otherChallengeText(record);
    if (text) return text;
    if (challengeList(record).indexOf("other") === -1) return "";
    return record.challengeOther || "";
  }
  function challengeExport(record) {
    var labels = challengeList(record).filter(function (id) { return id !== "other"; }).map(function (id) {
      return CHALLENGE_LABELS[id] || id;
    }).filter(Boolean);
    if (otherChallengeText(record) || challengeList(record).indexOf("other") !== -1) labels.push("Other:");
    return labels.join("; ");
  }
  function challengeBlock() {
    var chosen = challengeList(draft);
    var buttons = CHALLENGES.map(function (item) {
      return '<button type="button" class="chip" data-multi="challenges" data-value="' + esc(item.id) + '" aria-pressed="' + (chosen.indexOf(item.id) !== -1 ? "true" : "false") + '">' + esc(item.label) + "</button>";
    }).join("");
    var other = '<div class="other-row"><label class="other-label" for="challengeOther">Other:</label><input id="challengeOther" type="text" value="' + esc(draft.challengeOther || "") + '" autocomplete="off" placeholder="Type the other challenge"><button type="button" class="btn ghost" data-act="other-clear">Clear</button></div>';
    return '<p class="ask">What is, for you, the main challenge in \'networking\'? (choose multiple)</p><div class="checks">' + buttons + "</div>" + other;
  }
  function dayComplete() {
    return !!(String(state.conference || "").trim() && String(state.location || "").trim() && String(state.people || "").trim());
  }
  function dayClosedNow() {
    return !dayEditing && state.dayClosed === dayKey(new Date()) && dayComplete();
  }
  function dayFields() {
    if (dayClosedNow()) {
      var people = String(state.people).trim();
      var line = String(state.conference).trim() + " · " + String(state.location).trim() + " · " + people + (people === "1" ? " person" : " people");
      return '<div class="day-sum"><span>' + esc(line) + '</span><button type="button" class="btn ghost" data-act="day-edit">Edit</button></div>';
    }
    return '<p class="lbl">Conference name</p><input id="conf" type="text" value="' + esc(state.conference) + '" autocomplete="off">' +
      '<p class="lbl">Location</p><input id="loc" type="text" value="' + esc(state.location) + '" autocomplete="off">' +
      '<p class="lbl">How many people at the conference in total</p><input id="people" type="number" inputmode="numeric" min="0" step="1" value="' + esc(state.people) + '">' +
      '<button type="button" class="btn" data-act="day-ok">Confirm day settings</button>';
  }
  function head(title, back) {
    var left = back ? '<button type="button" class="btn ghost" data-act="back">Back</button>' : "";
    var banner = back && String(title || "").indexOf("Interview") === 0
      ? '<p class="screen-title">New Contacts Survey</p>'
      : "";
    var home = !back && title === "New Contacts Survey" ? ' class="home-title"' : "";
    return banner + '<div class="row">' + left + "<h1" + home + ">" + esc(title) + "</h1>" + '<span class="ver">V0.27</span></div>';
  }
  function interviewTitle() {
    var n = editingId ? ((find(editingId) || {}).n || state.nextN) : state.nextN;
    return "Interview " + n;
  }
  function formMetaLine() {
    var people = String(state.people || "").trim();
    var bits = [];
    var conf = String(state.conference || "").trim();
    var loc = String(state.location || "").trim();
    if (conf) bits.push(conf);
    if (loc) bits.push(loc);
    if (people) bits.push(people + (people === "1" ? " person" : " people"));
    bits.push(interviewTitle());
    return bits.join(" · ");
  }
  function formHead() {
    return '<div class="row"><button type="button" class="btn ghost" data-act="back">Back</button><h1>New Contacts Survey</h1><span class="ver">V0.27</span></div>' +
      '<p class="place">' + esc(formMetaLine()) + "</p>";
  }
  function home() {
    return head("New Contacts Survey") +
      dayFields() +
      '<button type="button" class="btn primary start-survey" data-act="new">New New-Contact Interview</button>' +
      (warn ? '<p class="warn">' + esc(warn) + "</p>" : "");
  }
  function form() {
    return formHead() +
      '<div class="choice-line"><p class="lbl">Gender</p><div class="pair">' + chip("gender", "Male", "Male", draft.gender === "Male") + chip("gender", "Female", "Female", draft.gender === "Female") + "</div></div>" +
      '<div class="choice-line"><p class="lbl">Age</p><div class="ages">' + chip("age", "Under 30", "Under 30", draft.age === "Under 30") + chip("age", "30-50", "30-50", draft.age === "30-50") + chip("age", "50+", "50+", draft.age === "50+") + "</div></div>" +
      '<p class="ask">When you are standing alone at an event like this, how comfortable are you with walking up to a stranger and starting a conversation?</p>' + scaleControl("strangerComfort", draft.strangerComfort, 5, "When you are standing alone at an event like this, how comfortable are you with walking up to a stranger and starting a conversation?") +
      challengeBlock() +
      "<h2>What was the last session you attended:</h2>" +
      '<input id="sessionName" type="text" value="' + esc(draft.sessionName) + '" autocomplete="off">' +
      '<p class="lbl">1. Did you learn something from other participants in that session?</p>' + yesNo("learned", draft.learned) +
      '<p class="lbl">2. How many NEW people did you meet in that session?</p>' + counts("sessionMet", draft.sessionMet) +
      '<p class="lbl">3. With how many did you exchange contact details?</p>' + counts("sessionContacts", draft.sessionContacts) +
      '<p class="lbl">4. With how many do you plan or hope to reconnect?</p>' + counts("sessionReconnect", draft.sessionReconnect) +
      "<h2>About the breaks: coffee, lunch, dinners, receptions, parties, bar moments, ...</h2>" +
      '<p class="lbl">1. How many NEW people did you meet during the breaks until now?</p>' + counts("breakMet", draft.breakMet) +
      '<p class="lbl">2. With how many did you exchange contact details?</p>' + counts("breakContacts", draft.breakContacts) +
      '<p class="lbl">3. With how many do you plan or hope to reconnect?</p>' + counts("breakReconnect", draft.breakReconnect) +
      '<p class="lbl">What is the average annual financial value of a good new contact?</p><div class="eur"><span>' + esc(formCurrency().symbol) + '</span><input id="valueEur" type="number" inputmode="decimal" min="0" step="1" placeholder="' + esc(formCurrency().code) + '" value="' + esc(draft.valueUnknown ? "" : draft.valueEur) + '"><button type="button" class="chip" data-act="value-unknown" aria-pressed="' + (draft.valueUnknown ? "true" : "false") + '">Don\'t know</button><button type="button" class="btn ghost" data-act="value-clear">Clear</button></div>' +
      '<div class="choice-line"><p class="lbl">Sell / buy</p><div class="ages">' + chip("sellBuy", "I sell", "I sell", draft.sellBuy === "I sell") + chip("sellBuy", "I buy", "I buy", draft.sellBuy === "I buy") + chip("sellBuy", "I do both", "I do both", draft.sellBuy === "I do both") + "</div></div>" +
      '<div class="choice-line"><p class="lbl">Notes</p><textarea id="notes">' + esc(draft.notes) + "</textarea></div>" +
      (warn ? '<p class="warn">' + esc(warn) + "</p>" : "") +
      '<div class="dock"><div class="dock-btns"><button type="button" class="btn ghost" data-act="back">Back</button><button type="button" class="btn primary" data-act="save">Save</button></div></div>';
  }
  function find(id) {
    for (var i = 0; i < state.interviews.length; i++) if (state.interviews[i].id === id) return state.interviews[i];
    return null;
  }
  function list() {
    var cards = state.interviews.slice().sort(function (a, b) { return a.at < b.at ? 1 : -1; }).map(function (record) {
      var d = new Date(record.at);
      var asking = confirmDelete === record.id;
      return '<article class="card"><strong>#' + record.n + " · " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + " · " + esc(record.gender || "—") + " · " + esc(record.age || "—") + "</strong>" +
        esc(record.sessionName || "No session name") +
        (valueExport(record) ? "<br>" + esc(valueExport(record)) : "") +
        (challengeOtherText(record) ? "<br>Other: " + esc(challengeOtherText(record)) : "") +
        '<div class="actions"><button type="button" class="btn" data-act="edit" data-id="' + esc(record.id) + '">Edit</button>' +
        '<button type="button" class="btn" data-act="txt" data-id="' + esc(record.id) + '">.txt</button>' +
        '<button type="button" class="btn" data-act="csv" data-id="' + esc(record.id) + '">.csv</button>' +
        '<button type="button" class="btn" data-act="mail" data-id="' + esc(record.id) + '">Email</button>' +
        '<button type="button" class="btn danger" data-act="' + (asking ? "delete" : "ask-delete") + '" data-id="' + esc(record.id) + '">' + (asking ? "Confirm delete" : "Delete") + "</button></div></article>";
    }).join("");
    return head("Saved interviews", true) +
      '<button type="button" class="btn xl primary" data-act="sheet">Save day spreadsheet</button>' +
      (cards || '<p class="sub">No interviews yet.</p>') +
      '<div class="nav"><button type="button" class="btn" data-act="all-txt">All .txt</button><button type="button" class="btn" data-act="all-csv">All .csv</button><button type="button" class="btn" data-act="all-mail">Email</button></div>';
  }
  function sheet() {
    var days = [];
    var confs = [];
    pairs().forEach(function (pair) {
      if (days.indexOf(pair.day) === -1) days.push(pair.day);
      if (pair.day === sheetDay && confs.indexOf(pair.conference) === -1) confs.push(pair.conference);
    });
    if (confs.indexOf(sheetConf) === -1 && confs.length) sheetConf = confs[0];
    var n = matching(sheetDay, sheetConf).length;
    return head("Save day spreadsheet", true) +
      '<p class="lbl">Day</p><select id="sheetDay">' + days.map(function (day) {
        return '<option value="' + esc(day) + '"' + (day === sheetDay ? " selected" : "") + ">" + esc(day) + "</option>";
      }).join("") + "</select>" +
      '<p class="lbl">Conference</p><select id="sheetConf">' + confs.map(function (name) {
        return '<option value="' + esc(name) + '"' + (name === sheetConf ? " selected" : "") + ">" + esc(name || "(no name)") + "</option>";
      }).join("") + "</select>" +
      '<p class="sub">' + n + (n === 1 ? " interview" : " interviews") + "</p>" +
      '<button type="button" class="btn xl primary" data-act="download-sheet">Download .xlsx</button>';
  }
  function fitQuestions() {
    var labels = document.querySelectorAll("#app > .lbl");
    if (!labels.length) return;
    var probe = 16.25;
    var i;
    var widest = 0;
    var box = 0;
    for (i = 0; i < labels.length; i++) labels[i].style.fontSize = probe + "px";
    for (i = 0; i < labels.length; i++) {
      var el = labels[i];
      if (el.clientWidth <= 0) continue;
      if (!box) box = el.clientWidth;
      if (el.scrollWidth > widest) widest = el.scrollWidth;
    }
    if (!box || !widest) return;
    var size = probe * box / widest;
    if (size > probe) size = probe;
    size = Math.floor(size * 100) / 100;
    for (i = 0; i < labels.length; i++) labels[i].style.fontSize = size + "px";
    var guard = 0;
    while (guard < 40) {
      var overflow = false;
      for (i = 0; i < labels.length; i++) {
        if (labels[i].scrollWidth > labels[i].clientWidth) overflow = true;
      }
      if (!overflow) break;
      size = Math.max(1, Math.round((size - 0.1) * 100) / 100);
      for (i = 0; i < labels.length; i++) labels[i].style.fontSize = size + "px";
      guard++;
    }
  }
  function render() {
    var html = screen === "form" ? form() : screen === "list" ? list() : screen === "sheet" ? sheet() : home();
    var app = document.getElementById("app");
    app.className = screen === "form" ? "form-page" : "";
    document.documentElement.classList.toggle("form-page", screen === "form");
    app.innerHTML = html;
    if (screen !== "form") fitQuestions();
  }
  function readTexts() {
    var conf = document.getElementById("conf");
    var loc = document.getElementById("loc");
    var people = document.getElementById("people");
    if (conf) state.conference = conf.value;
    if (loc) state.location = loc.value;
    if (people) state.people = people.value;
    var sessionName = document.getElementById("sessionName");
    var valueEur = document.getElementById("valueEur");
    var notes = document.getElementById("notes");
    if (sessionName) draft.sessionName = sessionName.value;
    if (valueEur) {
      draft.valueEur = valueEur.value;
      if (String(valueEur.value || "").trim()) draft.valueUnknown = false;
    }
    if (notes) draft.notes = notes.value;
    ["strangerComfort"].forEach(function (id) {
      var input = document.getElementById(id);
      if (!input) return;
      draft[id] = input.getAttribute("data-unset") === "1" ? "" : String(input.value);
    });
    var challengeOther = document.getElementById("challengeOther");
    if (challengeOther) draft.challengeOther = challengeOther.value;
    save();
  }
  function markEnjoyed(input) {
    input.removeAttribute("data-unset");
    input.setAttribute("aria-valuenow", input.value);
    var scale = input.closest(".scale");
    if (scale) scale.classList.add("is-set");
    var val = document.getElementById(input.id + "Val");
    if (val) val.textContent = input.value;
  }
  function snapshot(record) {
    record.conference = String(state.conference || "").trim();
    record.location = String(state.location || "").trim();
    record.people = String(state.people || "").trim();
    record.gender = draft.gender;
    record.age = draft.age;
    if (draft.catComfort) record.catComfort = draft.catComfort;
    else if (!record.catComfort) record.catComfort = "";
    record.strangerComfort = draft.strangerComfort || "";
    var otherText = String(draft.challengeOther || "").trim();
    record.challenges = challengeList(draft).filter(function (id) { return id !== "other"; });
    if (otherText) record.challenges.push("other");
    record.challengeOther = otherText;
    record.sessionName = draft.sessionName;
    record.learned = draft.learned;
    record.sessionMet = draft.sessionMet;
    record.sessionContacts = draft.sessionContacts;
    record.sessionReconnect = draft.sessionReconnect;
    if (draft.enjoyed) record.enjoyed = draft.enjoyed;
    else if (!record.enjoyed) record.enjoyed = "";
    record.breakMet = draft.breakMet;
    record.breakContacts = draft.breakContacts;
    record.breakReconnect = draft.breakReconnect;
    record.valueUnknown = !!draft.valueUnknown;
    record.valueEur = record.valueUnknown ? "" : draft.valueEur;
    var currency = currencyFor(record.location || state.location);
    record.currencySymbol = currency.symbol;
    record.currencyCode = currency.code;
    record.sellBuy = draft.sellBuy;
    record.notes = draft.notes;
  }
  function toast(message) {
    var el = document.createElement("div");
    el.className = "toast";
    el.textContent = message;
    document.body.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.remove(); }, 1200);
  }
  function onClick(ev) {
    var t = ev.target.closest("[data-act],[data-group],[data-multi]");
    if (!t) return;
    readTexts();
    warn = "";
    if (t.hasAttribute("data-multi")) {
      var multi = t.getAttribute("data-multi");
      var picked = t.getAttribute("data-value");
      var list = challengeList(draft).slice();
      var at = list.indexOf(picked);
      if (at === -1) list.push(picked);
      else list.splice(at, 1);
      draft[multi] = list;
      render();
      return;
    }
    if (t.hasAttribute("data-group")) {
      draft[t.getAttribute("data-group")] = t.getAttribute("data-value");
      render();
      return;
    }
    var act = t.getAttribute("data-act");
    var id = t.getAttribute("data-id");
    if (act === "day-ok") {
      if (!dayComplete()) { warn = "Fill in conference, location, and how many people."; render(); return; }
      state.dayClosed = dayKey(new Date());
      state.nextN = 1;
      state.sessionStartedAt = new Date().toISOString();
      dayEditing = false;
      save();
      render();
      return;
    }
    if (act === "value-unknown") {
      draft.valueUnknown = !draft.valueUnknown;
      if (draft.valueUnknown) draft.valueEur = "";
      save();
      render();
      return;
    }
    if (act === "value-clear") {
      draft.valueUnknown = false;
      draft.valueEur = "";
      save();
      render();
      return;
    }
    if (act === "other-clear") {
      draft.challengeOther = "";
      save();
      render();
      return;
    }
    if (act === "day-edit") { dayEditing = true; render(); return; }
    if (act === "enjoy-clear" || act === "scale-clear") {
      draft[t.getAttribute("data-scale") || "enjoyed"] = "";
      save();
      render();
      return;
    }
    if (act === "back") {
      editingId = null;
      confirmDelete = "";
      screen = screen === "form" && document.referrer ? "home" : (screen === "sheet" ? "home" : "home");
      if (screen === "home") draft = blank();
      screen = "home";
      render();
      return;
    }
    if (act === "new") { editingId = null; draft = blank(); screen = "form"; render(); return; }
    if (act === "list") { confirmDelete = ""; screen = "list"; render(); return; }
    if (act === "save") {
      var existing = editingId ? find(editingId) : null;
      var record = existing || { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: new Date().toISOString(), n: state.nextN };
      if (!existing) state.nextN += 1;
      snapshot(record);
      if (!existing) state.interviews.push(record);
      save();
      var names = recordNames(record);
      download(names.txt, txtOne(record), "text/plain");
      editingId = null;
      dayEditing = false;
      draft = blank();
      screen = "form";
      render();
      toast("Saved");
      return;
    }
    if (act === "edit") {
      var row = find(id);
      if (!row) return;
      editingId = id;
      draft = {
        gender: row.gender || "", age: row.age || "",
        catComfort: row.catComfort || "", strangerComfort: row.strangerComfort || "",
        challenges: Array.isArray(row.challenges) ? row.challenges.slice() : [],
        challengeOther: row.challengeOther || "",
        sessionName: row.sessionName || "", learned: row.learned || "",
        sessionMet: row.sessionMet || "", sessionContacts: row.sessionContacts || "", sessionReconnect: row.sessionReconnect || "", enjoyed: row.enjoyed || "",
        breakMet: row.breakMet || "", breakContacts: row.breakContacts || "", breakReconnect: row.breakReconnect || "",
        valueEur: row.valueUnknown ? "" : (row.valueEur || ""), valueUnknown: !!row.valueUnknown, sellBuy: row.sellBuy || "", notes: row.notes || ""
      };
      screen = "form";
      render();
      return;
    }
    if (act === "ask-delete") { confirmDelete = id; render(); return; }
    if (act === "delete") {
      state.interviews = state.interviews.filter(function (record) { return record.id !== id; });
      if (editingId === id) editingId = null;
      confirmDelete = "";
      save();
      render();
      return;
    }
    if (act === "txt" || act === "csv" || act === "mail") {
      var one = find(id);
      if (!one) return;
      var names = recordNames(one);
      if (act === "txt") download(names.txt, txtOne(one), "text/plain");
      if (act === "csv") download(names.csv, "\ufeff" + csvText([one]), "text/csv");
      if (act === "mail") emailFiles(names.txt, txtOne(one), names.csv);
      return;
    }
    if (act === "all-txt" || act === "all-csv" || act === "all-mail") {
      var namesAll = allNames();
      var all = state.interviews.slice().sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : a.n - b.n; });
      if (act === "all-txt") download(namesAll.txt, txtAll(all), "text/plain");
      if (act === "all-csv") download(namesAll.csv, "\ufeff" + csvText(all), "text/csv");
      if (act === "all-mail") emailFiles(namesAll.txt, txtAll(all), namesAll.csv);
      return;
    }
    if (act === "sheet") { openSheet(); return; }
    if (act === "download-sheet") {
      var dayEl = document.getElementById("sheetDay");
      var confEl = document.getElementById("sheetConf");
      downloadSheet(dayEl ? dayEl.value : sheetDay, confEl ? confEl.value : sheetConf);
      return;
    }
  }
  function onInput(ev) {
    if (ev.target && (ev.target.id === "sheetDay" || ev.target.id === "sheetConf")) return;
    if (ev.target && ev.target.closest && ev.target.closest(".scale")) markEnjoyed(ev.target);
    readTexts();
    if (ev.target && ev.target.id === "valueEur" && String(ev.target.value || "").trim()) {
      var unknownBtn = document.querySelector('[data-act="value-unknown"]');
      if (unknownBtn) unknownBtn.setAttribute("aria-pressed", "false");
    }
  }
  function onChange(ev) {
    if (ev.target && ev.target.closest && ev.target.closest(".scale")) { markEnjoyed(ev.target); readTexts(); return; }
    if (ev.target && ev.target.id === "sheetDay") {
      sheetDay = ev.target.value;
      var found = pairs().filter(function (pair) { return pair.day === sheetDay; })[0];
      sheetConf = found ? found.conference : "";
      render();
    }
    if (ev.target && ev.target.id === "sheetConf") sheetConf = ev.target.value;
  }

  window.addEventListener("resize", fitQuestions);
  document.getElementById("app").addEventListener("click", onClick);
  document.getElementById("app").addEventListener("input", onInput);
  document.getElementById("app").addEventListener("change", onChange);
  render();
  if ("serviceWorker" in navigator && /^https?:$/i.test(location.protocol)) {
    navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(function () {});
  }
})();
