/* ORIGIN — script.js
   Part 1: splash screen controller (defines window.OriginSplash).
   Part 2: application code (calls OriginSplash.ready() at the end of startup). */

/* ===== Part 1: splash screen controller ===== */
(function(){
  "use strict";
  var MIN_VISIBLE=350,FONT_WAIT=2500,FAILSAFE=5000,FADE=450;
  var root=document.documentElement,splash=document.getElementById("originSplash");
  var t0=Date.now(),done=false;
  function finish(){
    if(done)return;done=true;
    root.classList.remove("splash-active");
    if(!splash)return;
    splash.classList.add("is-leaving");
    var removed=false;
    function rm(){if(removed)return;removed=true;if(splash.parentNode)splash.parentNode.removeChild(splash);}
    splash.addEventListener("transitionend",rm);
    setTimeout(rm,FADE+150);
  }
  var started=false;
  /* Called by the app once its startup sequence has completed. */
  function ready(){
    if(started)return;started=true;
    var fontsOk=false,minOk=false;
    function check(){if(fontsOk&&minOk)finish();}
    var wait=Math.max(0,MIN_VISIBLE-(Date.now()-t0));
    setTimeout(function(){minOk=true;check();},wait);
    if(document.fonts&&document.fonts.ready){
      var ft=setTimeout(function(){fontsOk=true;check();},FONT_WAIT);
      document.fonts.ready.then(function(){clearTimeout(ft);fontsOk=true;check();},function(){clearTimeout(ft);fontsOk=true;check();});
    }else{fontsOk=true;check();}
  }
  window.OriginSplash={ready:ready};
  /* Never stay stuck: if the app never signals ready (e.g. a startup error), reveal it anyway. */
  setTimeout(finish,FAILSAFE);
})();


/* ===== Part 2: application ===== */
(function () {
  "use strict";

  /* ---------- CONFIG ---------- */
  var KEYS = {
    sessions: "origin.sessions.v1", goal: "origin.goal.v1", todos: "origin.todos.v1",
    tests: "origin.tests.v1", exams: "origin.exams.v1", timer: "origin.timer.v1",
    daysGoal: "origin.goalDays.v1", reminderSettings: "origin.reminderSettings.v1",
    reminders: "origin.reminders.v1", postTests: "origin.postTests.v1", examArchive: "origin.examArchive.v1",
    subjectColors: "origin.subjectColors.v1", profile: "origin.profile.v1", theme: "origin.theme.v1", coach: "origin.coach.v1"
  };
  var SUBJECT_MAX = 40, MINUTES_MAX = 1440;
  var C_PROD = "#2F9BFF", C_STUDY = "#8B5CF6", C_SKILL = "#34E27A";
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function uid(p) { return p + Date.now() + Math.random().toString(36).slice(2, 7); }

  /* ---------- DATE HELPERS (local time, no UTC drift) ---------- */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function toISO(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parseISO(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    if (d.getFullYear() !== +m[1] || d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) return null;
    return d;
  }
  function todayISO() { return toISO(new Date()); }
  function addDays(iso, n) { var d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d); }
  function daysBetween(a, b) { return Math.round((parseISO(b) - parseISO(a)) / 86400000); }
  function fmtDate(iso) { var d = parseISO(iso); return d ? d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : iso; }
  function fmtShort(iso) { var d = parseISO(iso); return d ? d.toLocaleDateString(undefined, { day: "numeric", month: "short" }) : iso; }
  function fmtHM(min) {
    min = Math.round(min);
    var h = Math.floor(min / 60), m = min % 60;
    return h ? h + "h " + pad(m) + "m" : m + "m";
  }

  /* ---------- STORAGE ---------- */
  function readJSON(key, fb) {
    try { var raw = localStorage.getItem(key); if (!raw) return fb; var v = JSON.parse(raw); return v == null ? fb : v; }
    catch (e) { return fb; }
  }
  function writeJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; }
    catch (e) { toast("Could not save: browser storage is full or blocked."); return false; }
  }
  function loadList(key) { var a = readJSON(key, []); return Array.isArray(a) ? a : []; }
  function loadGoal() { var v = parseFloat(localStorage.getItem(KEYS.goal)); return isFinite(v) && v > 0 ? v : null; }
  function saveGoal(h) { try { localStorage.setItem(KEYS.goal, String(h)); } catch (e) {} }
  function clearGoal() { try { localStorage.removeItem(KEYS.goal); } catch (e) {} }
  function loadDaysGoal() {
    var raw = localStorage.getItem(KEYS.daysGoal);
    if (raw == null || raw === "") return null;
    var v = Number(raw);
    if (!isFinite(v) || Math.floor(v) !== v || v < 1) return null;
    if (v > 7) { saveDaysGoal(7); return 7; }
    return v;
  }
  function saveDaysGoal(v) { v = Number(v); if (!isFinite(v) || Math.floor(v) !== v || v < 1 || v > 7) { toast("Weekly study-day target must be a whole number from 1 to 7."); return false; } try { localStorage.setItem(KEYS.daysGoal, String(v)); return true; } catch (e) { toast("Could not save the weekly days target."); return false; } }
  function clearDaysGoal() { try { localStorage.removeItem(KEYS.daysGoal); } catch (e) {} }
  function loadReminderSettings() {
    var v = readJSON(KEYS.reminderSettings, {});
    if (!v || typeof v !== "object") v = {};
    return { time: /^([01]\d|2[0-3]):[0-5]\d$/.test(v.time || "") ? v.time : "09:00", enabled: v.enabled !== false };
  }
  function saveReminderSettings() { return writeJSON(KEYS.reminderSettings, reminderSettings); }
  function loadReminderState() {
    var v = readJSON(KEYS.reminders, {});
    if (!v || typeof v !== "object") v = {};
    if (!v.fired || typeof v.fired !== "object") v.fired = {};
    if (!Array.isArray(v.notifications)) v.notifications = [];
    return v;
  }
  function saveReminderState() { return writeJSON(KEYS.reminders, reminderState); }
  function loadPostTestState() {
    var v = readJSON(KEYS.postTests, {});
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  }
  function savePostTestState() { return writeJSON(KEYS.postTests, postTestState); }
  function loadExamArchive() { return loadList(KEYS.examArchive); }
  function saveExamArchive() { return writeJSON(KEYS.examArchive, examArchive); }

  var sessions = loadList(KEYS.sessions).filter(function (s) {
    return s && typeof s.subject === "string" && typeof s.minutes === "number" && typeof s.confidence === "number" && parseISO(s.date) && typeof s.id === "string";
  });
  var todos = loadList(KEYS.todos).filter(function (t) { return t && typeof t.id === "string" && typeof t.text === "string"; });
  var tests = loadList(KEYS.tests).filter(function (t) {
    return t && typeof t.id === "string" && (!t.date || parseISO(t.date)) && typeof t.marks === "number" && typeof t.total === "number" && t.total > 0;
  }).map(function (t) { if (typeof t.date !== "string") t.date = ""; return t; });
  var exams = readJSON(KEYS.exams, {});
  if (!exams || typeof exams !== "object" || Array.isArray(exams)) exams = {};
  var reminderSettings = loadReminderSettings();
  var reminderState = loadReminderState();
  var postTestState = loadPostTestState();
  var examArchive = loadExamArchive();
  var subjectColors = readJSON(KEYS.subjectColors, {});
  if (!subjectColors || typeof subjectColors !== "object" || Array.isArray(subjectColors)) subjectColors = {};
  var profileData = readJSON(KEYS.profile, {});
  if (!profileData || typeof profileData !== "object" || Array.isArray(profileData)) profileData = {};
  var coachMessages = loadList(KEYS.coach).filter(function (m) { return m && (m.role === "user" || m.role === "assistant") && typeof m.text === "string"; }).slice(-60);
  var pendingPostTest = null, activePostPromptId = null, achievementTimer = null, achievementCallback = null;

  function saveSessions() { return writeJSON(KEYS.sessions, sessions); }
  function saveTodos() { return writeJSON(KEYS.todos, todos); }
  function saveTests() { return writeJSON(KEYS.tests, tests); }
  function saveExams() { return writeJSON(KEYS.exams, exams); }

  /* ---------- SINGLE SOURCE OF TRUTH: derived study stats ---------- */
  function computeStats(list) {
    var today = todayISO(), weekStart = addDays(today, -6), month = today.slice(0, 7);
    var weekMinutes = 0, todayMinutes = 0, monthMinutes = 0, subj = {}, byDate = {}, first = "";
    list.forEach(function (s) {
      if (!subj[s.subject]) subj[s.subject] = { minutes: 0, confSum: 0, count: 0, last: "" };
      var o = subj[s.subject];
      o.minutes += s.minutes; o.confSum += s.confidence; o.count++;
      if (s.date > o.last) o.last = s.date;
      if (!byDate[s.date]) byDate[s.date] = { minutes: 0, confSum: 0, count: 0 };
      var b = byDate[s.date]; b.minutes += s.minutes; b.confSum += s.confidence; b.count++;
      if (!first || s.date < first) first = s.date;
      if (s.date >= weekStart && s.date <= today) weekMinutes += s.minutes;
      if (s.date === today) todayMinutes += s.minutes;
      if (s.date.slice(0, 7) === month && s.date <= today) monthMinutes += s.minutes;
    });
    var names = Object.keys(subj).sort(), weakest = null;
    names.forEach(function (n) {
      var o = subj[n]; o.avgConf = o.confSum / o.count;
      if (!weakest || o.avgConf < weakest.avgConf) weakest = { name: n, avgConf: o.avgConf };
    });
    var streak = 0, d = byDate[today] ? today : addDays(today, -1);
    while (byDate[d]) { streak++; d = addDays(d, -1); }
    var dayNum = first ? Math.max(1, daysBetween(first, today) + 1) : 0;
    return { today: today, weekStart: weekStart, weekMinutes: weekMinutes, todayMinutes: todayMinutes, monthMinutes: monthMinutes,
             subjects: subj, names: names, weakest: weakest, byDate: byDate, first: first, streak: streak, dayNum: dayNum };
  }
  function minutesBetween(from, to) {
    var t = 0;
    sessions.forEach(function (s) { if (s.date >= from && s.date <= to) t += s.minutes; });
    return t;
  }

  /* ---------- LINE CHART (SVG, neon style) ---------- */
  function lineChart(o) {
    var W = 320, H = o.labels ? 190 : 170, pl = o.yLabels ? 34 : 12, pr = 12, pt = 14, pb = o.labels ? 28 : 14;
    var iw = W - pl - pr, ih = H - pt - pb, n = o.n;
    function X(i) { return n === 1 ? pl + iw / 2 : pl + i * iw / (n - 1); }
    function Y(v) { return pt + (1 - Math.max(0, Math.min(1, v))) * ih; }
    var s = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + o.aria + '" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><filter id="gl-' + o.id + '" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>';
    if (o.grid) {
      [0, 0.5, 1].forEach(function (g) {
        s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(g) + '" y2="' + Y(g) + '" stroke="rgba(120,150,200,.16)" stroke-width="1"/>';
        if (o.yLabels) s += '<text x="' + (pl - 6) + '" y="' + (Y(g) + 3) + '" text-anchor="end" font-size="9" fill="#A5B0C5">' + Math.round(g * 100) + '%</text>';
      });
    } else {
      s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(0) + '" y2="' + Y(0) + '" stroke="rgba(120,150,200,.22)" stroke-width="1"/>';
    }
    s += '<g filter="url(#gl-' + o.id + ')" stroke-linecap="round" stroke-linejoin="round">';
    o.series.forEach(function (ser) {
      var d = "", dots = "";
      ser.pts.forEach(function (v, i) {
        if (v == null) return;
        d += (d ? " L " : "M ") + X(i).toFixed(1) + " " + Y(v).toFixed(1);
        dots += '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(v).toFixed(1) + '" r="3" fill="' + ser.color + '" stroke="#08111F" stroke-width="1.5"/>';
      });
      if (d) s += '<path d="' + d + '" fill="none" stroke="' + ser.color + '" stroke-width="2.4"/>' + dots;
    });
    s += "</g>";
    if (o.labels) {
      o.labels.forEach(function (t, i) {
        if (!t) return;
        var anchor = i === 0 ? "start" : (i === n - 1 ? "end" : "middle");
        s += '<text x="' + X(i) + '" y="' + (H - 8) + '" text-anchor="' + anchor + '" font-size="9.5" fill="#A5B0C5">' + t + "</text>";
      });
    }
    return s + "</svg>";
  }

  /* ---------- ALERTS (computed from data) ---------- */
  function buildAlerts(stats, goal) {
    var out = [], today = stats.today;
    stats.names.forEach(function (n) {
      var gap = daysBetween(stats.subjects[n].last, today);
      if (gap >= 3) out.push({ cls: "warn", text: "You haven't studied " + n + " for " + gap + " days. Time to revise it!" });
    });
    if (goal) {
      var goalMin = goal * 60;
      if (stats.weekMinutes >= goalMin) {
        out.push({ cls: "good", text: "Weekly target reached: " + (stats.weekMinutes / 60).toFixed(1) + " of " + goal + " hours. Great work!" });
      } else {
        out.push({ cls: "", text: "You're " + ((goalMin - stats.weekMinutes) / 60).toFixed(1) + " hours short of this week's target (" + fmtDate(stats.weekStart) + " to " + fmtDate(today) + ")." });
      }
    } else {
      out.push({ cls: "", text: "Set a weekly goal in Profile to track your progress." });
    }
    if (stats.weakest && stats.weakest.avgConf < 3) {
      out.push({ cls: "warn", text: stats.weakest.name + " has the lowest confidence (" + stats.weakest.avgConf.toFixed(1) + "/5). Consider extra revision." });
    }
    if (stats.streak >= 2) out.push({ cls: "good", text: "You're on a " + stats.streak + "-day study streak. Keep it going!" });
    [["next", "Next test", 7], ["main", "Main exam", 30]].forEach(function (k) {
      var e = exams[k[0]];
      if (e && e.date && parseISO(e.date)) {
        var d = daysBetween(today, e.date);
        if (d >= 0 && d <= k[2]) {
          var reminderLine = k[1] + " \u201C" + e.name + "\u201D " + (d === 0 ? "is today." : "is in " + d + " day" + (d === 1 ? "" : "s") + ".");
          if (e.time) reminderLine += " Time: " + e.time + ".";
          if (e.centre) reminderLine += " Centre: " + e.centre + ".";
          out.push({ cls: d <= 3 ? "warn" : "", text: reminderLine });
        }
      }
    });
    if (!stats.names.length) out.push({ cls: "", text: "No sessions yet. Log one or load demo data to begin." });
    return out;
  }

  function weakestTestSubject() {
    var by = {};
    tests.forEach(function (t) {
      if (!t || !(t.total > 0) || !isFinite(t.marks)) return;
      if (!by[t.subject]) by[t.subject] = { total: 0, count: 0 };
      by[t.subject].total += pctOf(t); by[t.subject].count++;
    });
    var names = Object.keys(by);
    if (names.length < 2) return null;
    var ranked = names.map(function (name) { return { name: name, average: by[name].total / by[name].count, count: by[name].count }; }).sort(function (a, b) { return a.average - b.average; });
    return ranked[0];
  }

  /* ---------- RENDER: HOME ---------- */
  function renderHome(stats) {
    var goal = loadGoal();
    $("streakNum").textContent = stats.streak;
    var flame = document.querySelector(".streak-left .flame");
    if (flame) { flame.classList.toggle("active", !!stats.byDate[stats.today]); flame.classList.toggle("inactive", !stats.byDate[stats.today]); }

    $("weekHours").textContent = (stats.weekMinutes / 60).toFixed(1) + " h";
    $("weekRange").textContent = fmtShort(stats.weekStart) + " – " + fmtShort(stats.today);
    var weakTest = weakestTestSubject();
    if (weakTest) {
      $("weakest").textContent = weakTest.name;
      $("weakest").style.color = "var(--danger)";
      $("weakestDetail").textContent = weakTest.average.toFixed(1) + "% average from " + weakTest.count + " test" + (weakTest.count === 1 ? "" : "s");
    } else {
      $("weakest").textContent = "—";
      $("weakest").style.color = "";
      $("weakestDetail").textContent = tests.length ? "Add results across at least two subjects to compare." : "Add test results to compare subjects.";
    }

    var pct = 0;
    if (goal) {
      pct = Math.min(100, Math.round(stats.weekMinutes / (goal * 60) * 100));
      $("goalText").textContent = (stats.weekMinutes / 60).toFixed(1) + " of " + goal + " hours this week";
      $("goalPct").textContent = pct + "% complete";
    } else {
      $("goalText").textContent = "No goal set. Set one in Profile.";
      $("goalPct").textContent = "";
    }
    $("goalBar").style.width = pct + "%";
    $("goalBarWrap").classList.toggle("done", !!goal && pct >= 100);
    var distinctStudyDays = Object.keys(stats.byDate).filter(function (d) { return d >= stats.weekStart && d <= stats.today; }).length;
    var daysTarget = loadDaysGoal();
    $("dayGoalText").textContent = daysTarget ? distinctStudyDays + " of " + daysTarget + " target study days this week" : distinctStudyDays + " distinct study days in the last 7 days";

    var alertsEl = $("alerts");
    if (alertsEl) { alertsEl.innerHTML = ""; buildAlerts(stats, goal).forEach(function (a) { alertsEl.appendChild(el("div", "alert " + a.cls, a.text)); }); }
    syncAlertNotifications(stats, goal);
    updateHomeCountdownCards(stats);

    var barsEl = $("subjectBars"); barsEl.innerHTML = "";
    if (!stats.names.length) {
      barsEl.innerHTML = '<div class="empty"><strong>No study time yet</strong>Log a session to see your subject breakdown.</div>';
    } else {
      var maxMin = 0;
      stats.names.forEach(function (n) { if (stats.subjects[n].minutes > maxMin) maxMin = stats.subjects[n].minutes; });
      stats.names.forEach(function (n) {
        var o = stats.subjects[n], row = el("div", "bar-row"), track = el("div", "bar-track"), fill = el("div", "bar-fill");
        fill.style.width = Math.round(o.minutes / maxMin * 100) + "%";
        track.appendChild(fill);
        row.appendChild(el("div", "", n)); row.appendChild(track); row.appendChild(el("div", "bar-val", (o.minutes / 60).toFixed(1) + " h"));
        barsEl.appendChild(row);
      });
    }
  }

  function computeLegacyProgressMetrics(stats) {
    var days = [], i;
    for (i = 13; i >= 0; i--) days.push(addDays(stats.today, -i));
    var prod = days.map(function (d) { return todos.filter(function (t) { return t.done && t.doneDate === d; }).length; });
    var study = days.map(function (d) { return stats.byDate[d] ? stats.byDate[d].minutes : 0; });
    var skill = days.map(function (d) { var b = stats.byDate[d]; return b ? b.confSum / b.count / 5 : null; });
    var pMax = Math.max.apply(null, prod.concat([1])), sMax = Math.max.apply(null, study.concat([1]));
    return { days: days, productivity: prod, studies: study, skills: skill, productivityPeak: pMax, studyPeak: sMax };
  }

  /* ---------- TO-DO ---------- */
  var editingTodo = null;
  function renderTodos() {
    var box = $("todoList"); box.innerHTML = "";
    var open = todos.filter(function (t) { return !t.done; }).length;
    $("todoCount").textContent = todos.length ? open + " open" : "";
    if (!todos.length) { box.innerHTML = '<div class="empty"><strong>No tasks yet</strong>Add your first task above.</div>'; return; }
    var ordered = todos.filter(function (t) { return !t.done; }).concat(todos.filter(function (t) { return t.done; }));
    ordered.forEach(function (t) {
      var row = el("div", "todo-row" + (t.done ? " done" : ""));
      var cb = el("input"); cb.type = "checkbox"; cb.checked = !!t.done; cb.setAttribute("aria-label", "Mark task done");
      cb.addEventListener("change", function () {
        t.done = cb.checked; t.doneDate = t.done ? todayISO() : null;
        saveTodos(); refreshAll();
      });
      row.appendChild(cb);
      if (editingTodo === t.id) {
        var inp = el("input"); inp.type = "text"; inp.maxLength = 120; inp.value = t.text; inp.setAttribute("aria-label", "Edit task");
        var save = el("button", "btn small", "Save"), cancel = el("button", "btn ghost small", "Cancel");
        function doSave() {
          var v = inp.value.trim();
          if (!v) { toast("A task cannot be empty."); return; }
          t.text = v; editingTodo = null; saveTodos(); renderTodos();
        }
        save.addEventListener("click", doSave);
        cancel.addEventListener("click", function () { editingTodo = null; renderTodos(); });
        inp.addEventListener("keydown", function (e) { if (e.key === "Enter") doSave(); });
        row.appendChild(inp); row.appendChild(save); row.appendChild(cancel);
        setTimeout(function () { inp.focus(); }, 0);
      } else {
        row.appendChild(el("span", "txt", t.text));
        if (t.dueDate && parseISO(t.dueDate)) row.appendChild(el("span", "task-due", "Due " + fmtShort(t.dueDate)));
        var ed = el("button", "task-icon edit-icon"), del = el("button", "task-icon delete-icon");
        ed.type = "button"; ed.setAttribute("aria-label", "Edit task: " + t.text); ed.title = "Edit task";
        ed.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>';
        del.type = "button"; del.setAttribute("aria-label", "Delete task: " + t.text); del.title = "Delete task";
        del.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/></svg>';
        ed.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); editingTodo = t.id; renderTodos(); });
        del.addEventListener("click", function (e) {
          e.preventDefault(); e.stopPropagation();
          confirmAction("Delete this task?", "\u201C" + t.text + "\u201D will be removed.", function () {
            todos = todos.filter(function (x) { return x.id !== t.id; }); saveTodos(); refreshAll();
          });
        });
        row.appendChild(ed); row.appendChild(del);
      }
      box.appendChild(row);
    });
  }
  $("todoForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var v = $("todoInput").value.trim();
    if (!v) { $("todoErr").textContent = "Type a task before adding."; return; }
    $("todoErr").textContent = "";
    todos.push({ id: uid("t"), text: v, done: false, doneDate: null });
    saveTodos(); $("todoInput").value = ""; refreshAll();
  });

  /* ---------- SUBJECT-WISE STUDY TREND GRAPH ---------- */
  var SUBJECT_PALETTE = ["#38BDF8", "#A78BFA", "#34D399", "#FBBF24", "#FB7185", "#22D3EE", "#C084FC", "#A3E635", "#F97316", "#60A5FA"];
  function colorForSubject(name, used) {
    var hash = 0;
    for (var i = 0; i < name.length; i++) hash = ((hash << 5) - hash + name.charCodeAt(i)) | 0;
    var chosen = subjectColors[name], step = 0;
    if (!chosen || used[chosen]) {
      var start = Math.abs(hash) % SUBJECT_PALETTE.length;
      chosen = SUBJECT_PALETTE[start];
      while (used[chosen]) {
        chosen = "hsl(" + ((Math.abs(hash) + step * 47) % 360) + ", 78%, 64%)";
        step++;
      }
      subjectColors[name] = chosen;
      writeJSON(KEYS.subjectColors, subjectColors);
    }
    used[chosen] = true;
    return chosen;
  }
  function svgNode(tag, attrs, textValue) {
    var n = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (textValue != null) n.textContent = textValue;
    return n;
  }
  function renderSubjectStudyTrend() {
    var box = $("subjectTrendChart"), legend = $("subjectTrendLegend"), note = $("subjectTrendNote"), detail = $("subjectTrendDetail");
    box.innerHTML = ""; legend.innerHTML = "";
    var range = clampInt($("subjectTrendRange").value, 7, 90, 14);
    var weekly = range === 90, bucketCount = weekly ? 13 : range;
    var start = addDays(todayISO(), weekly ? -90 : -(range - 1));
    var buckets = [];
    for (var b = 0; b < bucketCount; b++) {
      var bs = addDays(start, weekly ? b * 7 : b);
      var be = weekly ? addDays(bs, 6) : bs;
      if (be > todayISO()) be = todayISO();
      buckets.push({ start: bs, end: be, label: weekly ? fmtShort(bs) : fmtShort(bs), values: {} });
    }
    var subjects = {};
    sessions.forEach(function (session) {
      if (session.date < start || session.date > todayISO()) return;
      subjects[session.subject] = true;
      var idx = weekly ? Math.min(bucketCount - 1, Math.floor(daysBetween(start, session.date) / 7)) : daysBetween(start, session.date);
      if (idx < 0 || idx >= buckets.length) return;
      buckets[idx].values[session.subject] = (buckets[idx].values[session.subject] || 0) + session.minutes;
    });
    var names = Object.keys(subjects).sort();
    if (!names.length) {
      box.innerHTML = '<div class="empty"><strong>No recorded study sessions in this range</strong>Log real study sessions to build your subject-wise trend. No sample values are generated.</div>';
      note.textContent = ""; detail.textContent = "Your graph will use the sessions already saved in Study Time."; return;
    }
    var maxMinutes = 0;
    buckets.forEach(function (bucket) { names.forEach(function (name) { maxMinutes = Math.max(maxMinutes, bucket.values[name] || 0); }); });
    if (!maxMinutes) { box.innerHTML = '<div class="empty"><strong>No study time recorded yet</strong>New sessions will appear here.</div>'; return; }
    var yMax = Math.max(60, Math.ceil(maxMinutes / 60) * 60), W = Math.round(Math.max(300, Math.min(640, box.clientWidth || (window.innerWidth - 56)))), H = Math.round(Math.max(210, Math.min(286, W * 0.62))), L = W < 420 ? 50 : 62, R = 16, T = 18, B = 42;
    var IW = W - L - R, IH = H - T - B;
    function x(i) { return buckets.length === 1 ? L + IW / 2 : L + (i * IW / (buckets.length - 1)); }
    function y(v) { return T + IH - (v / yMax) * IH; }
    var svg = svgNode("svg", { viewBox: "0 0 " + W + " " + H, class: "subject-trend-svg", role: "img", "aria-label": "Subject-wise study time trend in minutes" });
    for (var gy = 0; gy <= 4; gy++) {
      var val = yMax * gy / 4, yy = y(val);
      svg.appendChild(svgNode("line", { x1: L, x2: W - R, y1: yy, y2: yy, stroke: "rgba(120,150,200,.18)", "stroke-width": 1 }));
      svg.appendChild(svgNode("text", { x: L - 9, y: yy + 4, "text-anchor": "end", "font-size": 11, fill: "#A5B0C5" }, val >= 60 ? (val / 60).toFixed(val % 60 ? 1 : 0) + "h" : Math.round(val) + "m"));
    }
    var labelIndices = buckets.length <= 7 ? buckets.map(function (_, i) { return i; }) : [0, Math.floor((buckets.length - 1) / 2), buckets.length - 1];
    labelIndices.forEach(function (idx) {
      svg.appendChild(svgNode("text", { x: x(idx), y: H - 12, "text-anchor": idx === 0 ? "start" : (idx === buckets.length - 1 ? "end" : "middle"), "font-size": 11, fill: "#A5B0C5" }, buckets[idx].label));
    });
    var usedColors = {};
    names.forEach(function (name) {
      var color = colorForSubject(name, usedColors), path = "", hasPoint = false;
      buckets.forEach(function (bucket, idx) {
        var val = bucket.values[name] || 0;
        path += (path ? " L " : "M ") + x(idx).toFixed(1) + " " + y(val).toFixed(1);
        hasPoint = true;
      });
      if (hasPoint && buckets.length > 1) svg.appendChild(svgNode("path", { d: path, fill: "none", stroke: color, "stroke-width": 2.7, "stroke-linecap": "round", "stroke-linejoin": "round" }));
      buckets.forEach(function (bucket, idx) {
        var val = bucket.values[name] || 0, dateLabel = weekly ? (fmtDate(bucket.start) + " – " + fmtDate(bucket.end)) : fmtDate(bucket.start);
        var point = svgNode("circle", { cx: x(idx), cy: y(val), r: 4, fill: color, stroke: "#08111F", "stroke-width": 1.5 });
        svg.appendChild(point);
      });
      var legendItem = el("span"), swatch = el("i"); swatch.style.background = color; swatch.style.boxShadow = "0 0 8px " + color; legendItem.appendChild(swatch); legendItem.appendChild(document.createTextNode(name)); legend.appendChild(legendItem);
    });
    box.appendChild(svg);
    note.textContent = weekly ? "Each line shows the subject's recorded study minutes in each 7-day interval." : "Each line shows the subject's recorded study minutes by date. Zero means no session for that subject was recorded in the interval.";
    detail.textContent = "Subject-wise study time across the selected date range.";
  }
  $("subjectTrendRange").addEventListener("change", renderSubjectStudyTrend);
  /* keep the trend chart legible when the window is resized or the device is rotated */
  var trendResizeTimer;
  window.addEventListener("resize", function () {
    clearTimeout(trendResizeTimer);
    trendResizeTimer = setTimeout(function () { if ($("view-study").classList.contains("active")) renderSubjectStudyTrend(); }, 200);
  });

  /* ---------- STUDY PAGE ---------- */
  function renderStudy(stats) {
    $("stToday").textContent = fmtHM(stats.todayMinutes);
    $("stWeek").textContent = fmtHM(stats.weekMinutes);
    $("stMonth").textContent = fmtHM(stats.monthMinutes);
    renderSubjectStudyTrend();

    var daily = $("dailyBars"); daily.innerHTML = "";
    var vals = [], i, maxV = 1;
    for (i = 6; i >= 0; i--) { var d = addDays(stats.today, -i); var m = stats.byDate[d] ? stats.byDate[d].minutes : 0; vals.push({ d: d, m: m }); if (m > maxV) maxV = m; }
    vals.forEach(function (v) {
      var col = el("div", "dcol"); var bar = el("div", "dbar");
      bar.style.height = v.m ? Math.max(4, Math.round(v.m / maxV * 100 * 0.72)) + "%" : "2px";
      if (!v.m) bar.style.opacity = ".35";
      col.appendChild(el("b", "", v.m ? fmtHM(v.m) : "")); col.appendChild(bar);
      col.appendChild(el("span", "", parseISO(v.d).toLocaleDateString(undefined, { weekday: "short" })));
      daily.appendChild(col);
    });

    var wk = [], j, maxW = 0;
    for (j = 5; j >= 0; j--) {
      var end = addDays(stats.today, -7 * j), start = addDays(end, -6), t = minutesBetween(start, end);
      wk.push({ start: start, t: t }); if (t > maxW) maxW = t;
    }
    if (!maxW) {
      $("weeklyChart").innerHTML = '<div class="empty"><strong>No weekly data yet</strong>Log study sessions to see your trend.</div>';
      $("weeklyNote").textContent = "";
    } else {
      $("weeklyChart").innerHTML = lineChart({
        id: "wk", n: 6, aria: "Line graph of weekly study time over the last six weeks",
        labels: wk.map(function (w) { return fmtShort(w.start); }),
        series: [{ color: C_PROD, name: "Weekly study time", pts: wk.map(function (w) { return w.t / maxW; }), details: wk.map(function (w) { return {title:"Weekly study time", rows:[{label:"Date range",value:fmtDate(w.start)+" – "+fmtDate(w.end)},{label:"Recorded duration",value:fmtHM(w.t)}]}; }) }]
      });
      $("weeklyNote").textContent = "Each point is a 7-day block starting on the date shown. Peak block: " + fmtHM(maxW) + ".";
    }

    var fh = $("focusHistory"); fh.innerHTML = "";
    var fs = sessions.filter(function (s) { return s.source === "focus"; }).sort(byNewest).slice(0, 8);
    if (!fs.length) fh.innerHTML = '<div class="empty"><strong>No focus sessions yet</strong>Finish a timer run and it appears here.</div>';
    fs.forEach(function (s) {
      var row = el("div", "session"), main = el("div", "session-main"), left = el("div");
      left.appendChild(el("span", "session-sub", s.subject)); left.appendChild(el("span", "pill focus", s.minutes + " min"));
      main.appendChild(left); main.appendChild(el("div", "muted", fmtDate(s.date)));
      row.appendChild(main); fh.appendChild(row);
    });
  }
  function byNewest(a, b) { if (a.date !== b.date) return a.date < b.date ? 1 : -1; return a.id < b.id ? 1 : -1; }

  /* ---------- HISTORY ---------- */
  function renderHistory() {
    var q = $("fSearch").value.trim().toLowerCase(), subj = $("fSubjectFilter").value, from = $("fFrom").value, to = $("fTo").value;
    var list = sessions.filter(function (s) {
      if (subj && s.subject !== subj) return false;
      if (from && s.date < from) return false;
      if (to && s.date > to) return false;
      if (q && s.subject.toLowerCase().indexOf(q) < 0) return false;
      return true;
    }).sort(byNewest);
    $("historyCount").textContent = "(" + list.length + " of " + sessions.length + ")";
    var box = $("historyList"); box.innerHTML = "";
    if (!sessions.length) { box.innerHTML = '<div class="empty"><strong>No sessions yet</strong>Log your first study session, or load demo data from Profile.</div>'; return; }
    if (!list.length) { box.innerHTML = '<div class="empty"><strong>No matching sessions</strong>Try clearing the filters.</div>'; return; }
    list.forEach(function (s) {
      var row = el("div", "session"), main = el("div", "session-main"), left = el("div");
      left.appendChild(el("span", "session-sub", s.subject));
      left.appendChild(el("span", "pill" + (s.source === "focus" ? " focus" : ""), s.minutes + " min · confidence " + s.confidence + "/5"));
      main.appendChild(left); main.appendChild(el("div", "muted", fmtDate(s.date)));
      var acts = el("div", "actions"); acts.style.marginTop = "0";
      var ed = el("button", "btn ghost small", "Edit"), del = el("button", "btn danger small", "Delete");
      ed.addEventListener("click", function () { startEdit(s.id); });
      del.addEventListener("click", function () { deleteSession(s.id); });
      acts.appendChild(ed); acts.appendChild(del);
      row.appendChild(main); row.appendChild(acts); box.appendChild(row);
    });
  }
  ["fSearch", "fSubjectFilter", "fFrom", "fTo"].forEach(function (id) {
    $(id).addEventListener("input", renderHistory); $(id).addEventListener("change", renderHistory);
  });
  $("clearFilters").addEventListener("click", function () {
    $("fSearch").value = ""; $("fSubjectFilter").value = ""; $("fFrom").value = ""; $("fTo").value = ""; renderHistory();
  });

  function refreshSubjectOptions() {
    var names = {};
    sessions.forEach(function (s) { names[s.subject] = true; });
    tests.forEach(function (t) { names[t.subject] = true; });
    var list = Object.keys(names).sort(), dl = $("subjectList"), sel = $("fSubjectFilter"), cur = sel.value;
    dl.innerHTML = ""; sel.innerHTML = '<option value="">All subjects</option>';
    var sessNames = {}; sessions.forEach(function (s) { sessNames[s.subject] = true; });
    list.forEach(function (n) {
      var o1 = el("option"); o1.value = n; dl.appendChild(o1);
      if (sessNames[n]) { var o2 = el("option", "", n); o2.value = n; sel.appendChild(o2); }
    });
    sel.value = sessNames[cur] ? cur : "";
  }

  /* ---------- SESSION FORM (add / edit) ---------- */
  function validateForm() {
    var errors = {}, today = todayISO();
    var date = $("fDate").value.trim(), subject = $("fSubject").value.trim(), hoursRaw = $("fHours").value.trim(), minsRaw = $("fMins").value.trim(), conf = $("fConfidence").value;
    if (!date) errors.Date = "Please choose a date.";
    else if (!parseISO(date)) errors.Date = "That date is not valid.";
    else if (date > today) errors.Date = "The date cannot be in the future.";
    else if (date < "2000-01-01") errors.Date = "Please choose a date after 2000.";
    if (!subject) errors.Subject = "Please enter a subject name.";
    else if (subject.length > SUBJECT_MAX) errors.Subject = "Subject must be " + SUBJECT_MAX + " characters or fewer.";
    var h = hoursRaw === "" ? 0 : Number(hoursRaw), mPart = minsRaw === "" ? 0 : Number(minsRaw);
    if ((hoursRaw !== "" && (!/^\d+$/.test(hoursRaw) || h < 0 || h > 24)) || (minsRaw !== "" && (!/^\d+$/.test(minsRaw) || mPart < 0 || mPart > 59))) errors.Minutes = "Enter whole, non-negative hours and minutes from 0 to 59.";
    else if (h * 60 + mPart < 1) errors.Minutes = "Study duration must be greater than zero.";
    else if (h * 60 + mPart > MINUTES_MAX) errors.Minutes = "Study duration cannot exceed 24 hours.";
    if (!conf) errors.Confidence = "Please choose a confidence level from 1 to 5.";
    return { errors: errors, values: { date: date, subject: subject, minutes: h * 60 + mPart, confidence: parseInt(conf, 10) } };
  }
  function showErrors(errors) { ["Date", "Subject", "Minutes", "Confidence"].forEach(function (k) { $("e" + k).textContent = errors[k] || ""; }); }

  function previousLongestSession(subject) {
    var best = null;
    sessions.forEach(function (session) {
      if (session.subject === subject && (best == null || session.minutes > best)) best = session.minutes;
    });
    return best;
  }
  function testBestForSubject(subject) {
    var best = null;
    tests.forEach(function (test) { if (test.subject === subject) { var pct = pctOf(test); if (best == null || pct > best) best = pct; } });
    return best;
  }
  function showAchievement(title, message, afterClose) {
    if ($("achievementDialog").open) { if (afterClose) achievementCallback = afterClose; return; }
    $("achievementTitle").textContent = title;
    $("achievementText").textContent = message;
    achievementCallback = afterClose || null;
    if ($("achievementDialog").showModal) $("achievementDialog").showModal();
    else $("achievementDialog").setAttribute("open", "open");
    clearTimeout(achievementTimer);
    achievementTimer = setTimeout(closeAchievement, 5600);
  }
  function closeAchievement() {
    clearTimeout(achievementTimer);
    if ($("achievementDialog").open && $("achievementDialog").close) $("achievementDialog").close();
    else $("achievementDialog").removeAttribute("open");
    var cb = achievementCallback; achievementCallback = null;
    if (cb) cb();
  }
  $("achievementClose").addEventListener("click", closeAchievement);
  $("achievementDialog").addEventListener("cancel", function (e) { e.preventDefault(); closeAchievement(); });

  $("sessionForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var res = validateForm(); showErrors(res.errors);
    var keys = Object.keys(res.errors);
    if (keys.length) { $({ Date: "fDate", Subject: "fSubject", Minutes: "fHours", Confidence: "fConfidence" }[keys[0]]).focus(); return; }
    var v = res.values, editId = $("editId").value;
    var previousBestMinutes = editId ? null : previousLongestSession(v.subject);
    var newSessionId = null;
    if (editId) {
      sessions = sessions.map(function (s) { return s.id === editId ? Object.assign({}, s, { date: v.date, subject: v.subject, minutes: v.minutes, confidence: v.confidence }) : s; });
      toast("Session updated.");
    } else {
      newSessionId = uid("s");
      sessions.push({ id: newSessionId, date: v.date, subject: v.subject, minutes: v.minutes, confidence: v.confidence });
      toast("Session saved.");
    }
    if (!saveSessions()) return;
    resetForm(); refreshAll(); showView("study");
    if (newSessionId && previousBestMinutes != null && v.minutes > previousBestMinutes) {
      showAchievement("New personal best!", v.subject + ": " + fmtHM(v.minutes) + " is longer than your previous best of " + fmtHM(previousBestMinutes) + ".");
    }
  });
  function resetForm() {
    $("sessionForm").reset(); $("editId").value = "";
    $("formTitle").textContent = "Add a study session"; $("saveBtn").textContent = "Save session";
    showErrors({}); $("fDate").value = todayISO();
  }
  $("cancelEdit").addEventListener("click", function () { resetForm(); showView("study"); });
  function startEdit(id) {
    var s = sessions.filter(function (x) { return x.id === id; })[0]; if (!s) return;
    resetForm();
    $("editId").value = s.id; $("fDate").value = s.date; $("fSubject").value = s.subject;
    $("fHours").value = Math.floor(s.minutes / 60); $("fMins").value = s.minutes % 60; $("fConfidence").value = String(s.confidence);
    $("formTitle").textContent = "Edit study session"; $("saveBtn").textContent = "Update session";
    showView("add");
  }
  function deleteSession(id) {
    var s = sessions.filter(function (x) { return x.id === id; })[0]; if (!s) return;
    confirmAction("Delete this session?", s.subject + " — " + s.minutes + " min on " + fmtDate(s.date) + ". This cannot be undone.", function () {
      sessions = sessions.filter(function (x) { return x.id !== id; });
      saveSessions(); refreshAll(); toast("Session deleted.");
    });
  }
  $("homeLog").addEventListener("click", function () { resetForm(); showView("add"); });
  $("studyLog").addEventListener("click", function () { resetForm(); showView("add"); });

  /* ---------- FOCUS TIMER (state kept in storage, timestamp based) ---------- */
  var CIRC = 339.3;
  function clampInt(v, lo, hi, fb) { v = parseInt(v, 10); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fb; }
  function loadTimer() {
    var t = readJSON(KEYS.timer, {}); if (!t || typeof t !== "object") t = {};
    return {
      phase: t.phase === "break" ? "break" : "focus",
      status: (t.status === "running" || t.status === "paused") ? t.status : "idle",
      focusMin: clampInt(t.focusMin, 1, 180, 25), breakMin: clampInt(t.breakMin, 1, 60, 5),
      endAt: +t.endAt || 0, remainingMs: +t.remainingMs || 0, totalMs: +t.totalMs || 0,
      runId: String(t.runId || ""), subject: typeof t.subject === "string" ? t.subject.slice(0, SUBJECT_MAX) : "",
      confidence: clampInt(t.confidence, 1, 5, 3)
    };
  }
  var timer = loadTimer();
  if (timer.status !== "idle" && !timer.totalMs) { timer.status = "idle"; }
  function saveTimer() { writeJSON(KEYS.timer, timer); }
  function phaseMs() { return (timer.phase === "focus" ? timer.focusMin : timer.breakMin) * 60000; }
  function remainingMs() {
    if (timer.status === "running") return Math.max(0, timer.endAt - Date.now());
    if (timer.status === "paused") return timer.remainingMs;
    return phaseMs();
  }
  function updateTimerDisplay() {
    var rem = remainingMs(), secs = Math.ceil(rem / 1000);
    var txt = pad(Math.floor(secs / 60)) + ":" + pad(secs % 60);
    $("timerText").textContent = txt;
    var total = timer.status === "idle" ? phaseMs() : timer.totalMs;
    var prog = total ? 1 - rem / total : 0;
    $("timerArc").style.strokeDashoffset = (CIRC * (1 - prog)).toFixed(1);
    document.title = timer.status === "running" ? txt + " · ORIGIN" : "ORIGIN — Smart Study Planner";
  }
  function renderTimer() {
    var idle = timer.status === "idle";
    $("timerPhase").textContent = timer.phase === "focus" ? "Focus" : "Break";
    $("dial").classList.toggle("break", timer.phase === "break");
    $("tStart").style.display = idle ? "" : "none";
    $("tPause").style.display = timer.status === "running" ? "" : "none";
    $("tResume").style.display = timer.status === "paused" ? "" : "none";
    ["tSubject", "tFocus", "tBreak", "tConf"].forEach(function (id) { $(id).disabled = !idle; });
    $("tConf").disabled = timer.status === "running" && false;
    updateTimerDisplay();
  }
  function startTimer() {
    if (timer.phase === "focus") {
      var subj = $("tSubject").value.trim();
      if (!subj) { $("eTSubject").textContent = "Enter the subject you're studying."; $("tSubject").focus(); return; }
      if (subj.length > SUBJECT_MAX) { $("eTSubject").textContent = "Subject must be " + SUBJECT_MAX + " characters or fewer."; return; }
      timer.subject = subj;
    }
    $("eTSubject").textContent = "";
    timer.totalMs = phaseMs(); timer.runId = String(Date.now());
    timer.endAt = Date.now() + timer.totalMs; timer.status = "running";
    saveTimer(); renderTimer();
  }
  function pauseTimer() { timer.remainingMs = Math.max(0, timer.endAt - Date.now()); timer.status = "paused"; saveTimer(); renderTimer(); }
  function resumeTimer() { timer.endAt = Date.now() + timer.remainingMs; timer.status = "running"; saveTimer(); renderTimer(); }
  function resetTimer() {
    timer.phase = "focus"; timer.status = "idle"; timer.endAt = 0; timer.remainingMs = 0; timer.totalMs = 0;
    saveTimer(); renderTimer();
  }
  function completeTimer() {
    if (timer.phase === "focus") {
      var id = "focus-" + timer.runId, newFocusMinutes = Math.max(1, Math.round(timer.totalMs / 60000));
      var oldFocusBest = previousLongestSession(timer.subject), savedNewFocus = false;
      if (!sessions.some(function (s) { return s.id === id; })) {
        sessions.push({ id: id, date: toISO(new Date(timer.endAt)), subject: timer.subject, minutes: newFocusMinutes, confidence: timer.confidence, source: "focus" });
        savedNewFocus = saveSessions();
      }
      timer.phase = "break";
      toast("Focus session saved. Time for a break!");
    } else {
      timer.phase = "focus";
      toast("Break over. Ready for the next session?");
    }
    timer.status = "idle"; timer.endAt = 0; timer.remainingMs = 0; timer.totalMs = 0;
    try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) {}
    saveTimer(); renderTimer(); refreshAll();
    if (timer.phase === "break" && savedNewFocus && oldFocusBest != null && newFocusMinutes > oldFocusBest) {
      showAchievement("New personal best!", timer.subject + ": " + fmtHM(newFocusMinutes) + " is longer than your previous best of " + fmtHM(oldFocusBest) + ".");
    }
  }
  function tickTimer() {
    if (timer.status === "running" && Date.now() >= timer.endAt) { completeTimer(); return; }
    if (timer.status === "running") updateTimerDisplay();
  }
  $("tStart").addEventListener("click", startTimer);
  $("tPause").addEventListener("click", pauseTimer);
  $("tResume").addEventListener("click", resumeTimer);
  $("tReset").addEventListener("click", function () {
    if (timer.status === "idle" && timer.phase === "focus") { resetTimer(); return; }
    confirmAction("Reset the timer?", "The current run will be discarded and will not be saved to your study history.", resetTimer);
  });
  $("tFocus").addEventListener("change", function () {
    timer.focusMin = clampInt($("tFocus").value, 1, 180, timer.focusMin); $("tFocus").value = timer.focusMin; saveTimer(); updateTimerDisplay();
  });
  $("tBreak").addEventListener("change", function () {
    timer.breakMin = clampInt($("tBreak").value, 1, 60, timer.breakMin); $("tBreak").value = timer.breakMin; saveTimer(); updateTimerDisplay();
  });
  $("tConf").addEventListener("change", function () { timer.confidence = clampInt($("tConf").value, 1, 5, 3); saveTimer(); });
  $("tSubject").addEventListener("input", function () { timer.subject = $("tSubject").value.trim().slice(0, SUBJECT_MAX); saveTimer(); });
  function initTimerInputs() {
    $("tFocus").value = timer.focusMin; $("tBreak").value = timer.breakMin;
    $("tConf").value = String(timer.confidence); $("tSubject").value = timer.subject;
  }
  setInterval(tickTimer, 250);
  document.addEventListener("visibilitychange", function () { tickTimer(); if (!document.hidden) { processDueReminders(); refreshAll(); } });
  window.addEventListener("pageshow", function () { processDueReminders(); refreshAll(); });

  /* ---------- TESTS PAGE ---------- */
  function numStr(s) { return /^\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN; }
  function pctOf(t) { return t.marks / t.total * 100; }
  function fmtPct(p) { return (Math.round(p * 10) / 10) + "%"; }
  function updateLivePct() {
    var m = numStr($("tMarks").value.trim()), t = numStr($("tTotal").value.trim());
    $("tPctLive").textContent = (isFinite(m) && isFinite(t) && t > 0 && m <= t) ? fmtPct(m / t * 100) : "—";
  }
  ["tMarks", "tTotal"].forEach(function (id) { $(id).addEventListener("input", updateLivePct); });

  function resetTestForm() {
    $("testForm").reset(); $("testEditId").value = ""; $("testEventId").value = ""; $("tDate").value = "";
    $("testFormTitle").textContent = "Add a test result"; $("testSave").textContent = "Save result"; $("testCancel").style.display = "none";
    ["TName", "TSubj", "TDate", "TMarks", "TTotal"].forEach(function (k) { $("e" + k).textContent = ""; });
    updateLivePct();
  }
  function openTestResultModal() {
    resetTestForm();
    $("testActionsMenu").hidden = true; $("testMenuToggle").setAttribute("aria-expanded", "false");
    if ($("testResultDialog").showModal) $("testResultDialog").showModal(); else $("testResultDialog").setAttribute("open", "open");
    setTimeout(function () { $("tName").focus(); }, 0);
  }
  function closeTestResultModal() {
    if ($("testResultDialog").open && $("testResultDialog").close) $("testResultDialog").close();
    else $("testResultDialog").removeAttribute("open");
  }
  $("testMenuToggle").addEventListener("click", function () {
    var menu = $("testActionsMenu"), opening = menu.hidden;
    menu.hidden = !opening; $("testMenuToggle").setAttribute("aria-expanded", String(opening));
  });
  $("openTestForm").addEventListener("click", openTestResultModal);
  document.addEventListener("click", function (e) {
    if (!$("testActionsMenu").hidden && !$("testActionsMenu").contains(e.target) && e.target !== $("testMenuToggle")) {
      $("testActionsMenu").hidden = true; $("testMenuToggle").setAttribute("aria-expanded", "false");
    }
  });
  $("testDialogClose").addEventListener("click", function () { var eventId = $("testEventId").value; closeTestResultModal(); resetTestForm(); if (eventId) snoozePostTest(eventId); });
  $("testDialogCancel").addEventListener("click", function () {
    var eventId = $("testEventId").value;
    closeTestResultModal(); resetTestForm();
    if (eventId) snoozePostTest(eventId);
  });
  $("testResultDialog").addEventListener("cancel", function (e) {
    e.preventDefault();
    var eventId = $("testEventId").value;
    closeTestResultModal(); resetTestForm();
    if (eventId) snoozePostTest(eventId);
  });
  $("testForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var name = $("tName").value.trim(), subj = $("tSubj").value.trim(), date = $("tDate").value.trim();
    var mRaw = $("tMarks").value.trim(), tRaw = $("tTotal").value.trim(), er = {};
    var m = numStr(mRaw), t = numStr(tRaw), eventId = $("testEventId").value.trim();
    if (!name) er.TName = "Please enter the test name."; else if (name.length > 60) er.TName = "Test name must be 60 characters or fewer.";
    if (!subj) er.TSubj = "Please enter the subject."; else if (subj.length > SUBJECT_MAX) er.TSubj = "Subject must be " + SUBJECT_MAX + " characters or fewer.";
    if (date && !parseISO(date)) er.TDate = "That date is not valid.";
    else if (date && date > todayISO()) er.TDate = "Results can only be saved for tests that have already happened.";
    else if (date && date < "2000-01-01") er.TDate = "Please choose a date after 2000.";
    if (mRaw === "") er.TMarks = "Please enter your marks."; else if (!isFinite(m)) er.TMarks = "Marks must be a number, zero or higher.";
    if (tRaw === "") er.TTotal = "Please enter the total marks."; else if (!isFinite(t) || t <= 0) er.TTotal = "Total marks must be a number above zero.";
    else if (t > 100000) er.TTotal = "Total marks is too large.";
    if (!er.TMarks && !er.TTotal && m > t) er.TMarks = "Marks cannot be more than the total (" + t + ").";
    ["TName", "TSubj", "TDate", "TMarks", "TTotal"].forEach(function (k) { $("e" + k).textContent = er[k] || ""; });
    var keys = Object.keys(er);
    if (keys.length) { $({ TName: "tName", TSubj: "tSubj", TDate: "tDate", TMarks: "tMarks", TTotal: "tTotal" }[keys[0]]).focus(); return; }
    var id = $("testEditId").value;
    if (!id && eventId && tests.some(function (x) { return x.eventId === eventId; })) {
      toast("A result has already been recorded for this scheduled event.");
      closeTestResultModal(); resetTestForm(); return;
    }
    var previousBest = id ? null : testBestForSubject(subj), newPct = m / t * 100;
    var savedId = id || uid("x"), isNew = !id;
    if (id) {
      tests = tests.map(function (x) { return x.id === id ? Object.assign({}, x, { name: name, subject: subj, date: date, marks: m, total: t }) : x; });
      toast("Test result updated.");
    } else {
      var record = { id: savedId, name: name, subject: subj, date: date, marks: m, total: t };
      if (eventId) record.eventId = eventId;
      tests.push(record);
      toast("Test result saved.");
    }
    if (!saveTests()) return;
    if (eventId && isNew) markPostTestComplete(eventId, savedId);
    resetTestForm(); closeTestResultModal(); refreshAll();
    var isPersonalBest = isNew && previousBest != null && newPct > previousBest;
    var afterAchievement = function () { if (eventId && isNew) offerNextTestSchedule(eventId); };
    if (isPersonalBest) {
      showAchievement("New personal best!", subj + ": " + fmtPct(newPct) + " is higher than your previous best of " + fmtPct(previousBest) + ".", afterAchievement);
    } else if (eventId && isNew) {
      offerNextTestSchedule(eventId);
    }
  });
  $("testCancel").addEventListener("click", function () { closeTestResultModal(); resetTestForm(); });

  function renderTests() {
    var sorted = tests.slice().sort(byNewest);
    $("tsCount").textContent = tests.length;
    if (tests.length) {
      var ps = tests.map(pctOf), sum = 0; ps.forEach(function (p) { sum += p; });
      $("tsAvg").textContent = fmtPct(sum / ps.length); $("tsBest").textContent = fmtPct(Math.max.apply(null, ps));
    } else { $("tsAvg").textContent = "—"; $("tsBest").textContent = "—"; }

    var chron = tests.filter(function (t) { return parseISO(t.date); }).slice().sort(function (a, b) { return byNewest(b, a); });
    if (chron.length < 2) {
      $("testChart").innerHTML = '<div class="empty"><strong>Add at least two dated tests</strong>Your dated trend line appears once two results include dates.</div>';
    } else {
      $("testChart").innerHTML = lineChart({
        id: "tests", n: chron.length, grid: true, yLabels: true, aria: "Line graph of test percentages over time",
        labels: chron.map(function (t, i) { return (i === 0 || i === chron.length - 1) ? fmtShort(t.date) : ""; }),
        series: [{ color: C_STUDY, name: "Test result", pts: chron.map(function (t) { return pctOf(t) / 100; }), details: chron.map(function (t) { return {title:t.name || "Test result", rows:[{label:"Subject",value:t.subject},{label:"Date",value:parseISO(t.date)?fmtDate(t.date):"Date not recorded"},{label:"Marks",value:t.marks+" / "+t.total},{label:"Percentage",value:fmtPct(pctOf(t))}]}; }) }]
      });
    }

    var sb = $("testSubjects"); sb.innerHTML = "";
    var by = {}; tests.forEach(function (t) { (by[t.subject] = by[t.subject] || []).push(pctOf(t)); });
    var names = Object.keys(by).sort();
    if (!names.length) sb.innerHTML = '<div class="empty"><strong>No results yet</strong>Subject averages appear here.</div>';
    names.forEach(function (n) {
      var arr = by[n], a = arr.reduce(function (x, y) { return x + y; }, 0) / arr.length;
      var row = el("div", "bar-row"), track = el("div", "bar-track"), fill = el("div", "bar-fill");
      fill.style.width = Math.min(100, a) + "%"; track.appendChild(fill);
      row.appendChild(el("div", "", n)); row.appendChild(track); row.appendChild(el("div", "bar-val", fmtPct(a)));
      sb.appendChild(row);
    });

    var list = $("testList"); list.innerHTML = "";
    $("testHistoryCount").textContent = "(" + tests.length + ")";
    if (!sorted.length) list.innerHTML = '<div class="empty"><strong>No test results yet</strong>Use the page actions menu to add your first result, or load demo data from Profile.</div>';
    sorted.forEach(function (t) {
      var row = el("div", "session"), main = el("div", "session-main"), left = el("div");
      left.appendChild(el("span", "session-sub", t.name)); left.appendChild(el("span", "pill", t.subject));
      var right = el("div", "pct", fmtPct(pctOf(t)));
      main.appendChild(left); main.appendChild(right);
      row.appendChild(main);
      row.appendChild(el("div", "muted", t.marks + " / " + t.total + " marks · " + fmtPct(pctOf(t)) + " · " + (parseISO(t.date) ? fmtDate(t.date) : "Date not recorded")));
      var acts = el("div", "actions"); acts.style.marginTop = "0";
      var ed = el("button", "btn ghost small", "Edit"), del = el("button", "btn danger small", "Delete");
      ed.addEventListener("click", function () {
        resetTestForm();
        $("testEditId").value = t.id; $("testEventId").value = t.eventId || "";
        $("tName").value = t.name; $("tSubj").value = t.subject; $("tDate").value = t.date;
        $("tMarks").value = t.marks; $("tTotal").value = t.total; updateLivePct();
        $("testFormTitle").textContent = "Edit test result"; $("testSave").textContent = "Update result"; $("testCancel").style.display = "";
        if ($("testResultDialog").showModal) $("testResultDialog").showModal(); else $("testResultDialog").setAttribute("open", "open");
      });
      del.addEventListener("click", function () {
        confirmAction("Delete this result?", t.name + " (" + fmtPct(pctOf(t)) + "). This cannot be undone.", function () {
          tests = tests.filter(function (x) { return x.id !== t.id; }); saveTests(); refreshAll(); toast("Test result deleted.");
        });
      });
      acts.appendChild(ed); acts.appendChild(del); row.appendChild(acts); list.appendChild(row);
    });
  }

  /* ---------- EXAMS PAGE ---------- */
  function renderTestCountdowns(stats) {
    var box = $("testsCountdowns"); if (!box) return; box.innerHTML = "";
    EXAM_KINDS.forEach(function (kind) {
      var event = exams[kind.k], card = el("div", "card countdown-mini");
      card.appendChild(el("div", "label", kind.title));
      if (!event || !event.name || !parseISO(event.date)) {
        card.appendChild(el("div", "cd-name", "Not scheduled"));
        card.appendChild(el("div", "muted", "Set this in the Countdown page."));
      } else {
        var days = daysBetween(stats.today, event.date);
        card.appendChild(el("div", "cd-name", event.name));
        var number = el("div", "cd-num" + (days < 0 ? " past" : ""), days < 0 ? "Done" : String(days));
        card.appendChild(number);
        card.appendChild(el("div", "cd-unit", days < 0 ? "Completed" : (days === 0 ? "Today" : (days === 1 ? "day to go" : "days to go"))));
        card.appendChild(el("div", "label", "Date: " + fmtDate(event.date)));
        card.appendChild(el("div", "label", "Time: " + (event.time || "Not set")));
        card.appendChild(el("div", "label", "Centre: " + (event.centre || "Not set")));
        if (event.details) card.appendChild(el("div", "label", event.details));
      }
      box.appendChild(card);
    });
  }

  var EXAM_KINDS = [
    { k: "main", title: "Main examination", ph: "e.g. Final board exam", det: "Papers, centre, important notes…" },
    { k: "next", title: "Upcoming test", ph: "e.g. Physics unit test", det: "Syllabus, room, time…" }
  ];
  function buildExamCards() {
    var box = $("examCards"); box.innerHTML = "";
    EXAM_KINDS.forEach(function (x) {
      var c = el("div", "card countdown"); c.id = "cd-" + x.k;
      var subjectField = x.k === "next" ? '<div class="field"><label for="' + x.k + 'Sub">Subject (optional)</label><input type="text" id="' + x.k + 'Sub" maxlength="40" placeholder="e.g. Physics"></div>' : "";
      c.innerHTML =
        '<div class="label">' + x.title + '</div>' +
        '<div class="cd-name" id="' + x.k + 'Name">Not set</div>' +
        '<div class="cd-num" id="' + x.k + 'Num">—</div>' +
        '<div class="cd-unit" id="' + x.k + 'Unit"></div>' +
        '<div class="label" id="' + x.k + 'Date"></div>' +
        '<div class="label" id="' + x.k + 'TimeLine"></div>' +
        '<div class="label" id="' + x.k + 'CentreLine" style="overflow-wrap:anywhere"></div>' +
        '<div class="label" id="' + x.k + 'Det" style="overflow-wrap:anywhere"></div>' +
        '<form class="cd-form" id="' + x.k + 'Form" novalidate>' +
          '<div class="form-grid">' +
            '<div class="field"><label for="' + x.k + 'In">Name</label><input type="text" id="' + x.k + 'In" maxlength="60" placeholder="' + x.ph + '"><div class="err" id="' + x.k + 'EN"></div></div>' +
            subjectField +
            '<div class="field"><label for="' + x.k + 'Dt">Date</label><input type="date" id="' + x.k + 'Dt"><div class="err" id="' + x.k + 'ED"></div></div>' +
            '<div class="field"><label for="' + x.k + 'Tm">Time</label><input type="time" id="' + x.k + 'Tm"><div class="err" id="' + x.k + 'ETm"></div></div>' +
            '<div class="field"><label for="' + x.k + 'Centre">Examination centre</label><input type="text" id="' + x.k + 'Centre" maxlength="120" placeholder="Enter centre (optional)"></div>' +
          '</div>' +
          '<div class="field" style="margin-top:12px"><label for="' + x.k + 'Dtl">Additional details (optional)</label><input type="text" id="' + x.k + 'Dtl" maxlength="200" placeholder="' + x.det + '"></div>' +
          '<div class="actions"><button class="btn" type="submit">Save</button><button class="btn ghost" type="button" id="' + x.k + 'Clear">Clear</button></div>' +
        '</form>';
      box.appendChild(c);
      $(x.k + "Form").addEventListener("submit", function (e) {
        e.preventDefault();
        var name = $(x.k + "In").value.trim(), date = $(x.k + "Dt").value.trim(), time = $(x.k + "Tm").value.trim();
        var centre = $(x.k + "Centre").value.trim(), det = $(x.k + "Dtl").value.trim(), subject = x.k === "next" ? $(x.k + "Sub").value.trim() : "", bad = false;
        $(x.k + "EN").textContent = ""; $(x.k + "ED").textContent = ""; $(x.k + "ETm").textContent = "";
        if (!name) { $(x.k + "EN").textContent = "Please enter a name."; bad = true; }
        if (date && !parseISO(date)) { $(x.k + "ED").textContent = "That date is not valid."; bad = true; }
        else if (date && (date < "2000-01-01" || date > "2100-12-31")) { $(x.k + "ED").textContent = "Choose a date between 2000 and 2100."; bad = true; }
        if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) { $(x.k + "ETm").textContent = "Choose a valid local time."; bad = true; }
        if (bad) return;
        var existing = exams[x.k] || {};
        var eventId = existing.id || (existing.name ? ("legacy-" + x.k) : uid("evt"));
        if (existing.id && (existing.date || "") !== (date || "")) eventId = uid("evt");
        exams[x.k] = { id: eventId, name: name, date: date || "", time: time || "", centre: centre, details: det };
        if (x.k === "next") exams[x.k].subject = subject;
        if (saveExams()) { toast(x.title + " saved."); refreshAll(); }
      });
      $(x.k + "Clear").addEventListener("click", function () {
        confirmAction("Clear " + x.title.toLowerCase() + "?", "The saved name, date, time, centre and details will be removed.", function () {
          delete exams[x.k]; saveExams();
          [x.k + "In", x.k + "Dt", x.k + "Tm", x.k + "Centre", x.k + "Dtl"].forEach(function (id) { $(id).value = ""; });
          if (x.k === "next") $(x.k + "Sub").value = "";
          refreshAll();
        });
      });
    });
  }
  function renderExams(stats) {
    EXAM_KINDS.forEach(function (x) {
      var event = exams[x.k], num = $(x.k + "Num");
      if (!event || !event.name) {
        $(x.k + "Name").textContent = "Not set"; num.textContent = "—"; num.className = "cd-num";
        $(x.k + "Unit").textContent = "Enter a name; a date is optional"; $(x.k + "Date").textContent = "";
        $(x.k + "TimeLine").textContent = ""; $(x.k + "CentreLine").textContent = ""; $(x.k + "Det").textContent = "";
        return;
      }
      if (!parseISO(event.date)) {
        $(x.k + "Name").textContent = event.name; num.textContent = "—"; num.className = "cd-num past";
        $(x.k + "Unit").textContent = "No date set"; $(x.k + "Date").textContent = "Date not set";
        $(x.k + "TimeLine").textContent = event.time ? "Time: " + event.time : "";
        $(x.k + "CentreLine").textContent = event.centre ? "Centre: " + event.centre : "";
        $(x.k + "Det").textContent = event.details || "";
        var activeNoDate = document.activeElement;
        var noDateIds = [x.k + "In", x.k + "Dt", x.k + "Tm", x.k + "Centre", x.k + "Dtl", x.k + "Sub"];
        if (!activeNoDate || noDateIds.indexOf(activeNoDate.id) < 0) {
          $(x.k + "In").value = event.name; $(x.k + "Dt").value = ""; $(x.k + "Tm").value = event.time || "";
          $(x.k + "Centre").value = event.centre || ""; $(x.k + "Dtl").value = event.details || "";
          if (x.k === "next") $(x.k + "Sub").value = event.subject || "";
        }
        return;
      }
      var d = daysBetween(stats.today, event.date);
      $(x.k + "Name").textContent = event.name;
      if (d > 0) { num.textContent = d; num.className = "cd-num"; $(x.k + "Unit").textContent = d === 1 ? "day to go" : "days to go"; }
      else if (d === 0) { num.textContent = "0"; num.className = "cd-num"; $(x.k + "Unit").textContent = "It's today"; }
      else { num.textContent = "Done"; num.className = "cd-num past"; $(x.k + "Unit").textContent = "Completed " + (-d) + " day" + (d === -1 ? "" : "s") + " ago"; }
      $(x.k + "Date").textContent = "Date: " + fmtDate(event.date);
      $(x.k + "TimeLine").textContent = event.time ? "Time: " + event.time : "Time not set";
      $(x.k + "CentreLine").textContent = event.centre ? "Centre: " + event.centre : "Centre not set";
      $(x.k + "Det").textContent = event.details || "";
      var ae = document.activeElement;
      var ids = [x.k + "In", x.k + "Dt", x.k + "Tm", x.k + "Centre", x.k + "Dtl", x.k + "Sub"];
      if (!ae || ids.indexOf(ae.id) < 0) {
        $(x.k + "In").value = event.name; $(x.k + "Dt").value = event.date;
        $(x.k + "Tm").value = event.time || ""; $(x.k + "Centre").value = event.centre || ""; $(x.k + "Dtl").value = event.details || "";
        if (x.k === "next") $(x.k + "Sub").value = event.subject || "";
      }
    });
    renderTestCountdowns(stats);
  }
  function updateHomeCountdownCards(stats) {
    function update(key, id, label) {
      var event = exams[key], target = $(id);
      if (!event || !event.name) { target.textContent = "Not scheduled"; return; }
      if (!parseISO(event.date)) { target.textContent = "No date set"; return; }
      var days = daysBetween(stats.today, event.date);
      if (days < 0) target.textContent = "Completed";
      else if (days === 0) target.textContent = "Today";
      else target.textContent = days + " day" + (days === 1 ? "" : "s") + " remaining";
    }
    update("main", "homeMainDays", "Main Exam");
    update("next", "homeNextDays", "Upcoming Test");
  }
  function openExamDetails(kind) {
    showView("exams");
    setTimeout(function () { var node = $("cd-" + kind); if (node) node.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60);
  }
  $("homeMainExam").addEventListener("click", function () { openExamDetails("main"); });
  $("homeNextTest").addEventListener("click", function () { openExamDetails("next"); });
  $("manageExamsBtn").addEventListener("click", function () { showView("exams"); });
  $("examBackHome").addEventListener("click", function () { showView("home"); });

  /* ---------- EXAM REMINDERS AND POST-TEST WORKFLOW ---------- */
  function eventIdFor(kind, event) { return event.id || ("legacy-" + kind); }
  function eventIsOver(event) {
    if (!event || !parseISO(event.date)) return false;
    var today = todayISO();
    if (event.date < today) return true;
    if (event.date > today) return false;
    if (!event.time) return false;
    var now = new Date(), nowHM = pad(now.getHours()) + ":" + pad(now.getMinutes());
    return nowHM >= event.time;
  }
  function reminderText(kind, event, daysLeft) {
    var parts = ["Your " + event.name + " is approaching."];
    if (daysLeft > 0) parts.push(daysLeft + " day" + (daysLeft === 1 ? "" : "s") + " remaining.");
    else parts.push("It is scheduled for today.");
    parts.push("Date: " + fmtDate(event.date) + ".");
    if (event.time) parts.push("Time: " + event.time + ".");
    if (event.centre) parts.push("Centre: " + event.centre + ".");
    return parts.join(" ");
  }
  function processDueReminders() {
    var now = new Date(), today = todayISO(), nowHM = pad(now.getHours()) + ":" + pad(now.getMinutes());
    if (nowHM < reminderSettings.time) return;
    var offsets = [3, 2, 1, 0];
    EXAM_KINDS.forEach(function (kind) {
      var event = exams[kind.k];
      if (!event || !event.name || !parseISO(event.date)) return;
      offsets.forEach(function (offset) {
        var reminderDate = addDays(event.date, -offset);
        if (reminderDate !== today) return;
        var scheduledKey = eventIdFor(kind.k, event) + "|" + reminderDate;
        var legacyKey = eventIdFor(kind.k, event) + "|" + event.date + "|" + offset;
        if (reminderState.fired[scheduledKey] || reminderState.fired[legacyKey]) return;
        reminderState.fired[scheduledKey] = Date.now();
        var body = reminderText(kind.k, event, offset);
        addLocalNotification("event:" + scheduledKey, kind.title + " reminder", body, "event");
        saveReminderState();
        if ("Notification" in window && Notification.permission === "granted" && reminderSettings.enabled) {
          try { new Notification("Origin · " + event.name, { body: body, tag: "origin-" + key }); }
          catch (e) { toast(body); }
        } else {
          toast(body);
        }
      });
    });
  }
  function markPostTestComplete(eventId, resultId) {
    postTestState[eventId] = Object.assign({}, postTestState[eventId] || {}, { status: "done", resultId: resultId, completedAt: Date.now() });
    savePostTestState(); activePostPromptId = null; pendingPostTest = null;
  }
  function snoozePostTest(eventId) {
    if (!eventId) return;
    var state = postTestState[eventId] || {}, count = (state.snoozeCount || 0) + 1;
    if (count >= 2) {
      postTestState[eventId] = Object.assign({}, state, { status: "dismissed", snoozeCount: count, dismissedAt: Date.now() });
    } else {
      postTestState[eventId] = Object.assign({}, state, { status: "later", snoozeCount: count, snoozeUntil: addDays(todayISO(), 1) });
    }
    savePostTestState(); activePostPromptId = null; pendingPostTest = null;
  }
  function openScheduledResult(kind, event) {
    resetTestForm();
    $("tName").value = event.name || "";
    $("tSubj").value = event.subject || "";
    $("tDate").value = event.date || todayISO();
    $("testEventId").value = eventIdFor(kind, event);
    $("testFormTitle").textContent = "Add result · " + event.name;
    if ($("postTestDialog").open) $("postTestDialog").close();
    if ($("testResultDialog").showModal) $("testResultDialog").showModal(); else $("testResultDialog").setAttribute("open", "open");
    setTimeout(function () { $("tMarks").focus(); }, 0);
  }
  function maybePromptCompletedEvent() {
    if (activePostPromptId || $("postTestDialog").open || $("testResultDialog").open || $("achievementDialog").open || $("nextTestDialog").open) return;
    for (var i = 0; i < EXAM_KINDS.length; i++) {
      var kind = EXAM_KINDS[i], event = exams[kind.k];
      if (!event || !event.name || !parseISO(event.date) || !eventIsOver(event)) continue;
      var eventId = eventIdFor(kind.k, event);
      var existingEventResult = tests.filter(function (test) {
        return test.eventId === eventId || (test.name === event.name && test.date === event.date && (!event.subject || test.subject === event.subject));
      })[0];
      if (existingEventResult) {
        if (!postTestState[eventId] || postTestState[eventId].status !== "done") markPostTestComplete(eventId, existingEventResult.id);
        continue;
      }
      var state = postTestState[eventId] || {};
      if (state.status === "done" || state.status === "dismissed") continue;
      if (state.status === "later" && state.snoozeUntil && todayISO() < state.snoozeUntil) continue;
      postTestState[eventId] = Object.assign({}, state, { status: "pending", signature: event.date + "|" + (event.time || "") });
      savePostTestState();
      pendingPostTest = { kind: kind.k, event: event, eventId: eventId };
      activePostPromptId = eventId;
      $("postTestTitle").textContent = kind.title + " is over";
      $("postTestPrompt").textContent = "Your " + kind.title.toLowerCase() + " is over. Would you like to add your marks?";
      var meta = [event.name, fmtDate(event.date)];
      if (event.time) meta.push("Time: " + event.time);
      if (event.centre) meta.push("Centre: " + event.centre);
      $("postTestMeta").textContent = meta.join(" · ");
      if ($("postTestDialog").showModal) $("postTestDialog").showModal(); else $("postTestDialog").setAttribute("open", "open");
      break;
    }
  }
  $("postTestDialog").addEventListener("cancel", function (e) { e.preventDefault(); if (pendingPostTest) { var id = pendingPostTest.eventId; $("postTestDialog").close(); snoozePostTest(id); } });
  $("postTestAddMarks").addEventListener("click", function () {
    if (!pendingPostTest) return;
    var p = pendingPostTest; openScheduledResult(p.kind, p.event);
  });
  $("postTestLater").addEventListener("click", function () {
    if (!pendingPostTest) return;
    var id = pendingPostTest.eventId; $("postTestDialog").close(); snoozePostTest(id);
  });
  function offerNextTestSchedule(eventId) {
    var state = postTestState[eventId] || {};
    if (state.nextOffered) return;
    state.nextOffered = true; postTestState[eventId] = state; savePostTestState();
    $("nextTestDialogIntro").textContent = "Your result has been recorded. Would you like to schedule your next test?";
    $("nextTestForm").reset(); $("nextScheduleDate").min = todayISO();
    if ($("nextTestDialog").showModal) $("nextTestDialog").showModal(); else $("nextTestDialog").setAttribute("open", "open");
  }
  function closeNextTestDialog() {
    if ($("nextTestDialog").open && $("nextTestDialog").close) $("nextTestDialog").close();
    else $("nextTestDialog").removeAttribute("open");
  }
  $("nextTestClose").addEventListener("click", closeNextTestDialog);
  $("nextScheduleCancel").addEventListener("click", closeNextTestDialog);
  $("nextTestForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var name = $("nextScheduleName").value.trim(), subject = $("nextScheduleSubject").value.trim();
    var date = $("nextScheduleDate").value.trim(), time = $("nextScheduleTime").value.trim(), centre = $("nextScheduleCentre").value.trim();
    var bad = false;
    $("eNextScheduleName").textContent = ""; $("eNextScheduleDate").textContent = ""; $("eNextScheduleTime").textContent = "";
    if (!name) { $("eNextScheduleName").textContent = "Enter the next test name."; bad = true; }
    if (date && (!parseISO(date) || date < todayISO())) { $("eNextScheduleDate").textContent = "Choose a valid date today or later."; bad = true; }
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) { $("eNextScheduleTime").textContent = "Choose a valid time."; bad = true; }
    else if (date && time && date === todayISO()) {
      var now = new Date(), nowHM = pad(now.getHours()) + ":" + pad(now.getMinutes());
      if (time <= nowHM) { $("eNextScheduleTime").textContent = "Choose a time later than now."; bad = true; }
    }
    if (bad) return;
    var current = exams.next;
    if (current && current.date >= todayISO() && !eventIsOver(current)) {
      toast("Your existing upcoming test was kept. Edit it from the Countdown page instead of replacing it.");
      closeNextTestDialog(); return;
    }
    if (current) {
      examArchive.push(Object.assign({}, current, { kind: "next", archivedAt: Date.now() }));
      saveExamArchive();
    }
    exams.next = { id: uid("evt"), name: name, subject: subject, date: date, time: time, centre: centre, details: "" };
    if (saveExams()) { closeNextTestDialog(); refreshAll(); toast("Next test scheduled. Its reminders are active."); }
  });

  /* ---------- PROFILE, THEME AND LOCAL PICTURE ---------- */
  function renderProfile() {
    $("profileName").value = profileData.name || "";
    $("profileGrade").value = profileData.grade || "";
    $("profileTarget").value = profileData.target || "";
    $("profileEmail").value = profileData.email || "";
    var avatar = $("profileAvatar"); avatar.innerHTML = "";
    if (profileData.photo) { var img = el("img"); img.src = profileData.photo; img.alt = "Your profile picture"; avatar.appendChild(img); }
    else { var initials = (profileData.name || "Origin Student").trim().split(/\s+/).slice(0,2).map(function (x) { return x.charAt(0).toUpperCase(); }).join(""); avatar.textContent = initials || "O"; }
  }
  function saveProfileFields() {
    profileData.name = $("profileName").value.trim().slice(0,80);
    profileData.grade = $("profileGrade").value.trim().slice(0,40);
    profileData.target = $("profileTarget").value.trim().slice(0,120);
    profileData.email = $("profileEmail").value.trim().slice(0,120);
    if (profileData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profileData.email)) { toast("Enter a valid email address or leave it blank."); return false; }
    if (!writeJSON(KEYS.profile, profileData)) return false;
    renderProfile(); toast("Profile saved on this device."); return true;
  }
  $("saveProfile").addEventListener("click", saveProfileFields);
  $("profilePhotoInput").addEventListener("change", function () {
    var file = this.files && this.files[0]; $("profilePhotoErr").textContent = "";
    if (!file) return;
    if (!/^image\//.test(file.type)) { $("profilePhotoErr").textContent = "Choose an image file."; return; }
    if (file.size > 8 * 1024 * 1024) { $("profilePhotoErr").textContent = "Choose an image smaller than 8 MB."; this.value = ""; return; }
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, 320 / Math.max(img.width, img.height));
        var canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(img.width * scale)); canvas.height = Math.max(1, Math.round(img.height * scale));
        var ctx = canvas.getContext("2d"); ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        try {
          var previous = profileData.photo; profileData.photo = canvas.toDataURL("image/jpeg", .78);
          if (writeJSON(KEYS.profile, profileData)) { renderProfile(); toast("Profile picture saved locally."); }
          else { profileData.photo = previous || ""; $("profilePhotoErr").textContent = "The picture could not be stored. Try a smaller image."; }
        } catch (e) { $("profilePhotoErr").textContent = "This image could not be processed."; }
      };
      img.onerror = function () { $("profilePhotoErr").textContent = "This image could not be opened."; };
      img.src = reader.result;
    };
    reader.onerror = function () { $("profilePhotoErr").textContent = "This image could not be read."; };
    reader.readAsDataURL(file);
  });
  function applyTheme(mode, persist) {
    var light = mode === "light";
    document.body.classList.toggle("light-theme", light);
    $("lightModeToggle").checked = light;
    if (persist !== false) { try { localStorage.setItem(KEYS.theme, light ? "light" : "dark"); } catch (e) {} }
  }
  $("lightModeToggle").addEventListener("change", function () { applyTheme(this.checked ? "light" : "dark", true); });

  /* ---------- SETTINGS / PROFILE ---------- */
  $("saveGoal").addEventListener("click", function () {
    var raw = $("goalInput").value.trim(), err = $("eGoal"), v = parseFloat(raw);
    if (raw === "" || !isFinite(v)) { err.textContent = "Enter a number of hours."; return; }
    if (v < 0.5 || v > 168) { err.textContent = "Goal must be between 0.5 and 168 hours."; return; }
    err.textContent = ""; saveGoal(v); toast("Weekly goal saved."); refreshAll();
  });
  $("goalDaysInput").addEventListener("input", function () {
    var value = Number($("goalDaysInput").value);
    if ($("goalDaysInput").value.trim() !== "" && (!isFinite(value) || Math.floor(value) !== value || value < 1 || value > 7)) $("eGoalDays").textContent = "Weekly study-day target must be a whole number from 1 to 7.";
    else $("eGoalDays").textContent = "";
  });
  $("saveGoalDays").addEventListener("click", function () {
    var raw = $("goalDaysInput").value.trim(), err = $("eGoalDays"), value = Number(raw);
    if (raw === "" || !isFinite(value) || Math.floor(value) !== value) { err.textContent = "Enter a whole number of days."; return; }
    if (value < 1 || value > 7) { err.textContent = "Weekly study-day target must be between 1 and 7 days."; return; }
    err.textContent = ""; if (saveDaysGoal(value)) { toast("Weekly study-days target saved."); refreshAll(); }
  });
  function updateNotificationSettingsUI() {
    $("reminderTime").value = reminderSettings.time;
    var supported = "Notification" in window;
    if (!supported) {
      $("enableNotifications").disabled = true;
      $("enableNotifications").textContent = "Device notifications unavailable";
      $("notificationStatus").textContent = "This browser does not support device notifications. In-app reminders remain available while Origin is open.";
    } else if (Notification.permission === "granted" && reminderSettings.enabled) {
      $("enableNotifications").disabled = false;
      $("enableNotifications").textContent = "Disable device notifications";
      $("notificationStatus").textContent = "Permission granted. Reminders are checked while Origin is running.";
    } else if (Notification.permission === "granted" && !reminderSettings.enabled) {
      $("enableNotifications").disabled = false;
      $("enableNotifications").textContent = "Enable device notifications";
      $("notificationStatus").textContent = "Device notifications are paused. In-app reminders remain available while Origin is open.";
    } else if (Notification.permission === "denied") {
      $("enableNotifications").disabled = true;
      $("enableNotifications").textContent = "Notifications blocked by browser";
      $("notificationStatus").textContent = "Allow notifications in your browser settings to enable device alerts. In-app reminders remain available.";
    } else {
      $("enableNotifications").disabled = false;
      $("enableNotifications").textContent = "Enable device notifications";
      $("notificationStatus").textContent = "Permission has not been granted. Origin can still show in-app reminders while open.";
    }
  }
  $("reminderTime").addEventListener("change", function () {
    var value = $("reminderTime").value;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) { toast("Choose a valid reminder time."); $("reminderTime").value = reminderSettings.time; return; }
    reminderSettings.time = value; saveReminderSettings(); toast("Daily reminder time saved.");
  });
  $("enableNotifications").addEventListener("click", function () {
    if (!("Notification" in window)) { updateNotificationSettingsUI(); return; }
    if (Notification.permission === "denied") { updateNotificationSettingsUI(); return; }
    if (Notification.permission === "granted") {
      reminderSettings.enabled = !reminderSettings.enabled; saveReminderSettings(); updateNotificationSettingsUI();
      toast(reminderSettings.enabled ? "Device notifications enabled." : "Device notifications paused. In-app reminders remain active.");
      return;
    }
    try {
      var request = Notification.requestPermission();
      if (request && typeof request.then === "function") {
        request.then(function (permission) {
          reminderSettings.enabled = permission === "granted"; saveReminderSettings(); updateNotificationSettingsUI();
          toast(permission === "granted" ? "Device notifications enabled." : "Notification permission was not granted.");
          processDueReminders();
        }).catch(function () { toast("The browser could not request notification permission. In-app reminders remain available."); });
      } else {
        reminderSettings.enabled = Notification.permission === "granted"; saveReminderSettings(); updateNotificationSettingsUI();
      }
    } catch (e) {
      toast("The browser could not request notification permission. In-app reminders remain available.");
      updateNotificationSettingsUI();
    }
  });
  $("loadDemo").addEventListener("click", function () {
    confirmAction("Load demo data?", "This replaces your current sessions, test results and tasks with fictional sample data. Exam dates are kept.", function () {
      var t = todayISO();
      var sample = [
        ["Maths", 0, 90, 4], ["Maths", 2, 60, 3], ["Maths", 5, 75, 4], ["Physics", 1, 120, 2], ["Physics", 4, 60, 2], ["Physics", 8, 90, 3],
        ["English", 0, 40, 5], ["English", 3, 50, 4], ["History", 6, 45, 3], ["History", 12, 60, 4], ["Science", 10, 70, 2], ["Maths", 9, 55, 4], ["English", 7, 35, 4]
      ];
      sessions = sample.map(function (r, i) { return { id: "demo" + i, date: addDays(t, -r[1]), subject: r[0], minutes: r[2], confidence: r[3] }; });
      var tsample = [["Unit test 1", "Maths", 20, 38, 50], ["Unit test 1", "Physics", 18, 27, 50], ["Quiz 2", "English", 13, 21, 25], ["Unit test 2", "Maths", 8, 43, 50], ["Unit test 2", "Physics", 5, 33, 50], ["Quiz 3", "History", 2, 19, 25]];
      tests = tsample.map(function (r, i) { return { id: "demot" + i, name: r[0], subject: r[1], date: addDays(t, -r[2]), marks: r[3], total: r[4] }; });
      todos = [
        { id: "demok0", text: "Revise Physics formulas", done: false, doneDate: null },
        { id: "demok1", text: "Finish Maths worksheet", done: true, doneDate: addDays(t, -1) },
        { id: "demok2", text: "Read English chapter 4", done: true, doneDate: addDays(t, -3) },
        { id: "demok3", text: "Organise History notes", done: true, doneDate: t },
        { id: "demok4", text: "Practice past paper", done: true, doneDate: addDays(t, -5) }
      ];
      saveSessions(); saveTests(); saveTodos(); saveGoal(10);
      refreshAll(); toast("Demo data loaded (fictional).");
    });
  });
  $("clearAll").addEventListener("click", function () {
    confirmAction("Clear all data?", "This deletes every session, test result, task, exam date, reminder state, the focus timer and your weekly goals. This cannot be undone.", function () {
      sessions = []; tests = []; todos = []; exams = {}; examArchive = []; reminderState = { fired: {}, notifications: [] }; postTestState = {};
      profileData = {}; coachMessages = [];
      try { localStorage.removeItem(KEYS.profile); localStorage.removeItem(KEYS.coach); localStorage.removeItem(KEYS.theme); } catch (e) {}
      applyTheme("dark", false); renderProfile();
      timer = loadTimerDefaults();
      saveSessions(); saveTests(); saveTodos(); saveExams(); saveTimer(); clearGoal(); clearDaysGoal();
      saveExamArchive(); saveReminderState(); savePostTestState();
      reminderSettings = { time: "09:00", enabled: true }; saveReminderSettings();
      $("goalInput").value = ""; $("goalDaysInput").value = ""; $("reminderTime").value = reminderSettings.time; initTimerInputs();
      EXAM_KINDS.forEach(function (x) { [x.k + "In", x.k + "Dt", x.k + "Tm", x.k + "Centre", x.k + "Dtl"].forEach(function (id) { if ($(id)) $(id).value = ""; }); if (x.k === "next") $("nextSub").value = ""; });
      renderTimer(); refreshAll(); toast("All data cleared.");
    });
  });
  function loadTimerDefaults() {
    return { phase: "focus", status: "idle", focusMin: 25, breakMin: 5, endAt: 0, remainingMs: 0, totalMs: 0, runId: "", subject: "", confidence: 3 };
  }
  $("profileBtn").addEventListener("click", function () { showView("settings"); });
  $("cloudBtn").addEventListener("click", function () { toast("Saved on this device. Nothing leaves your browser."); });

  /* ---------- ALERTS / LOCAL NOTIFICATION CENTRE ---------- */
  function stableHash(text) { var h = 2166136261; for (var i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  function addLocalNotification(id, title, body, type) {
    var list = reminderState.notifications || (reminderState.notifications = []), found = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) { found = list[i]; break; }
    if (found) { found.title = title; found.body = body; found.type = type; found.updatedAt = Date.now(); }
    else list.push({ id: id, title: title, body: body, type: type, read: false, createdAt: Date.now() });
    if (list.length > 120) reminderState.notifications = list.slice(-120);
    saveReminderState();
  }
  function syncAlertNotifications(stats, goal) {
    buildAlerts(stats, goal).forEach(function (a) {
      var id = "smart:" + stableHash(a.text);
      addLocalNotification(id, "Origin alert", a.text, "smart");
    });
    renderNotificationPanel();
  }
  function renderNotificationPanel() {
    var list = reminderState.notifications || [], unread = list.filter(function (n) { return !n.read; }).length;
    var dot = $("alertsDot"); if (dot) dot.hidden = unread === 0;
    var box = $("notificationList"); if (!box) return;
    box.innerHTML = "";
    if (!list.length) { box.innerHTML = '<div class="empty"><strong>You are all caught up</strong>Study alerts and exam reminders will appear here.</div>'; return; }
    list.slice().sort(function (a,b) { return (b.createdAt || 0) - (a.createdAt || 0); }).forEach(function (n) {
      var item = el("div", "notification-item" + (n.read ? "" : " unread"));
      var head = el("div", "notification-head"), title = el("strong", "", n.title || "Alert");
      head.appendChild(title); if (!n.read) head.appendChild(el("span", "coach-badge", "UNREAD"));
      item.appendChild(head); item.appendChild(el("p", "", n.body || ""));
      var time = n.createdAt ? new Date(n.createdAt).toLocaleString() : "Saved alert"; item.appendChild(el("small", "", time));
      if (!n.read) { var read = el("button", "", "Mark as read"); read.type = "button"; read.addEventListener("click", function () { n.read = true; saveReminderState(); renderNotificationPanel(); }); item.appendChild(read); }
      box.appendChild(item);
    });
  }
  $("alertsBtn").addEventListener("click", function () { renderNotificationPanel(); if ($("alertsDialog").showModal) $("alertsDialog").showModal(); else $("alertsDialog").setAttribute("open", "open"); });
  function closeAlerts() { if ($("alertsDialog").open && $("alertsDialog").close) $("alertsDialog").close(); else $("alertsDialog").removeAttribute("open"); }
  $("alertsClose").addEventListener("click", closeAlerts);
  $("alertsDialog").addEventListener("click", function (e) { if (e.target === this) closeAlerts(); });
  $("markAllRead").addEventListener("click", function () { (reminderState.notifications || []).forEach(function (n) { n.read = true; }); saveReminderState(); renderNotificationPanel(); });

  /* ---------- CENTRAL QUICK-ADD BUTTON ---------- */
  function closeCentralAdd() { if ($("centralAddDialog").open && $("centralAddDialog").close) $("centralAddDialog").close(); else $("centralAddDialog").removeAttribute("open"); }
  $("centralAddBtn").addEventListener("click", function () { if ($("centralAddDialog").showModal) $("centralAddDialog").showModal(); else $("centralAddDialog").setAttribute("open", "open"); });
  $("centralAddClose").addEventListener("click", closeCentralAdd);
  $("centralAddDialog").addEventListener("click", function (e) { if (e.target === this) closeCentralAdd(); });
  $("centralAddStudy").addEventListener("click", function () { closeCentralAdd(); resetForm(); showView("add"); });
  $("centralAddTest").addEventListener("click", function () { closeCentralAdd(); showView("tests"); openTestResultModal(); });

  /* ---------- OFFLINE RULE-BASED STUDY COACH ---------- */
  function saveCoachMessages() { writeJSON(KEYS.coach, coachMessages.slice(-60)); }
  function pushCoachMessage(role, text) { coachMessages.push({ role: role, text: text, at: Date.now() }); coachMessages = coachMessages.slice(-60); saveCoachMessages(); }
  function renderCoachMessages() {
    var box = $("coachMessages"); if (!box) return; box.innerHTML = "";
    var items = coachMessages.slice();
    if (!items.length) items.push({ role: "assistant", text: "Hello! I can review the study sessions, test results and tasks saved in this Origin browser. I can also add tasks to your existing To-do list. Try asking what to study next, or say: ‘Add a task to revise Physics tomorrow.’" });
    items.forEach(function (m) { var bubble = el("div", "coach-message " + m.role, m.text); if (m.at) bubble.appendChild(el("time", "", new Date(m.at).toLocaleString())); box.appendChild(bubble); });
    box.scrollTop = box.scrollHeight;
    updateCoachTaskSummary();
  }
  function updateCoachTaskSummary() {
    var node = $("coachTaskSummary"); if (!node) return;
    var open = todos.filter(function (t) { return !t.done; }).length;
    node.textContent = open + " pending task" + (open === 1 ? "" : "s") + " in your shared To-do list. Tasks created in this chat appear there too.";
  }
  function coachTaskFromText(q) {
    var match = /^(?:please\s*)?(?:add|create|make)\s+(?:a\s+)?(?:task|to-?do)(?:\s+to)?\s+(.+)$/i.exec(q.trim());
    if (!match && /^(?:remind me to|i need to)\s+(.+)$/i.test(q.trim())) match = /^(?:remind me to|i need to)\s+(.+)$/i.exec(q.trim());
    if (!match) return null;
    var textValue = match[1].trim(), dueDate = "";
    if (/\btomorrow\b/i.test(textValue)) { dueDate = addDays(todayISO(), 1); textValue = textValue.replace(/\btomorrow\b/i, ""); }
    else if (/\btoday\b/i.test(textValue)) { dueDate = todayISO(); textValue = textValue.replace(/\btoday\b/i, ""); }
    var isoMatch = /\b(20\d{2}-\d{2}-\d{2})\b/.exec(textValue);
    if (isoMatch && parseISO(isoMatch[1])) { dueDate = isoMatch[1]; textValue = textValue.replace(isoMatch[0], ""); }
    textValue = textValue.replace(/[.,;]+$/g, "").trim();
    if (!textValue) return null;
    return { text: textValue.charAt(0).toUpperCase() + textValue.slice(1), dueDate: dueDate };
  }
  function coachSnapshot() {
    var st = computeStats(sessions), goal = loadGoal(), weak = weakestTestSubject();
    var averages = {};
    tests.forEach(function (t) { if (!averages[t.subject]) averages[t.subject] = []; averages[t.subject].push(pctOf(t)); });
    Object.keys(averages).forEach(function (k) { averages[k] = averages[k].reduce(function (a,b) { return a+b; },0) / averages[k].length; });
    var upcoming = EXAM_KINDS.map(function (k) { var e = exams[k.k]; return e && parseISO(e.date) && e.date >= todayISO() ? { title: k.title, event: e, days: daysBetween(todayISO(),e.date) } : null; }).filter(Boolean).sort(function (a,b) { return a.days-b.days; });
    return { stats: st, goal: goal, weak: weak, averages: averages, tests: tests.slice(), upcoming: upcoming, pending: todos.filter(function (t) { return !t.done; }), done: todos.filter(function (t) { return t.done; }) };
  }
  function coachRecommendation(data) {
    var parts = [];
    if (profileData.target) parts.push("Your saved academic target is: " + profileData.target + ".");
    if (data.upcoming.length) { var event = data.upcoming[0]; parts.push("Your next scheduled event is " + event.event.name + " in " + event.days + " day" + (event.days === 1 ? "" : "s") + "."); }
    if (data.pending.length) parts.push("You have " + data.pending.length + " pending task" + (data.pending.length === 1 ? "" : "s") + "; start with: " + data.pending[0].text + (data.pending[0].dueDate ? " (due " + fmtDate(data.pending[0].dueDate) + ")" : "") + ".");
    if (data.weak) parts.push(data.weak.name + " has the lowest recorded test average at " + data.weak.average.toFixed(1) + "%. Consider a focused revision block, then check your understanding with a practice test.");
    if (data.stats.names.length) {
      var recentFrom = addDays(todayISO(), -13), recent = {};
      sessions.forEach(function (x) { if (x.date >= recentFrom && x.date <= todayISO()) recent[x.subject] = (recent[x.subject] || 0) + x.minutes; });
      var allSubjects = Object.keys(data.stats.subjects);
      var least = allSubjects.sort(function (a,b) { return (recent[a] || 0) - (recent[b] || 0); })[0];
      if (least) parts.push("In the last 14 days, " + least + " has the least recorded study time (" + fmtHM(recent[least] || 0) + "). If it is part of your current priorities, consider revisiting it.");
    } else parts.push("There are no recorded study sessions yet, so I cannot identify a study-time pattern. Log a session to make recommendations more specific.");
    if (!data.tests.length) parts.push("No test results are saved yet, so I cannot compare subject performance.");
    if (!parts.length) parts.push("Start with one focused session, then log it so your recommendations can use real history.");
    return parts.join("\n\n");
  }
  function answerCoach(q) {
    var task = coachTaskFromText(q);
    if (task) {
      var duplicate = todos.some(function (t) { return !t.done && t.text.toLowerCase() === task.text.toLowerCase() && (t.dueDate || "") === task.dueDate; });
      if (duplicate) return "That task is already in your To-do list. I did not create a duplicate.";
      todos.push({ id: uid("t"), text: task.text, done: false, doneDate: null, dueDate: task.dueDate || null, createdBy: "coach" });
      saveTodos(); refreshAll();
      return "Added to your existing To-do list: “" + task.text + "”" + (task.dueDate ? " (due " + fmtDate(task.dueDate) + ")" : "") + ". You can edit, complete or delete it from the normal To-do card.";
    }
    var data = coachSnapshot(), lower = q.toLowerCase();
    if (/\b(what should i study|study next|recommend|make.*plan|plan my study|revise next)\b/.test(lower)) return coachRecommendation(data);
    if (/\b(most studied subject|study(?:ing)? the most|highest study time|subject.*most time)\b/.test(lower)) {
      if (!data.stats.names.length) return "There are no recorded study sessions yet, so I cannot identify your most studied subject.";
      var topSubject = data.stats.names.slice().sort(function(a,b){return data.stats.subjects[b].minutes-data.stats.subjects[a].minutes;})[0];
      return topSubject + " is your most studied subject, with " + fmtHM(data.stats.subjects[topSubject].minutes) + " recorded across " + data.stats.subjects[topSubject].count + " session" + (data.stats.subjects[topSubject].count===1?"":"s") + ".";
    }
    if (/\b(productive|productivity|this week|weekly activity|week)\b/.test(lower)) {
      var days = Object.keys(data.stats.byDate).filter(function(d){return d>=data.stats.weekStart && d<=todayISO();}).length;
      var avg = data.stats.weekMinutes / 7;
      var out = "In the last 7 days (" + fmtDate(data.stats.weekStart) + " to " + fmtDate(todayISO()) + "), you logged " + fmtHM(data.stats.weekMinutes) + " across " + days + " active study day" + (days===1?"":"s") + ".";
      out += " That averages " + fmtHM(Math.round(avg)) + " per calendar day.";
      if (data.goal) out += " Your weekly target is " + data.goal + " hours; you have completed " + Math.round(data.stats.weekMinutes/(data.goal*60)*100) + "% of it.";
      if (!data.stats.weekMinutes) out += " No study time is recorded in this period yet.";
      return out;
    }
    if (/\b(which subject|subject needs|need more attention|needs more attention|focus more|weak subject)\b/.test(lower)) {
      if (data.weak) return data.weak.name + " currently has the lowest recorded test average at " + data.weak.average.toFixed(1) + "%. Prioritise a focused review and a practice test to check progress.";
      if (data.stats.names.length) { var least = data.stats.names.slice().sort(function(a,b){return data.stats.subjects[a].minutes-data.stats.subjects[b].minutes;})[0]; return "I do not have enough comparable test results to rank academic performance. By study time alone, " + least + " has the least recorded time (" + fmtHM(data.stats.subjects[least].minutes) + "). If it is a current priority, consider giving it more attention."; }
      return "There is not enough study-session or test-result data to identify a subject needing attention yet.";
    }
    if (/\b(streak|consecutive days)\b/.test(lower)) return "Your current consecutive study streak is " + data.stats.streak + " day" + (data.stats.streak === 1 ? "" : "s") + ". " + (data.stats.byDate[todayISO()] ? "You have logged a study session today, so the flame is active." : "No study session is logged today, so the flame remains inactive.");
    if (/\b(how much|study time|hours studied|minutes studied|progress|summari[sz]e)\b/.test(lower)) {
      var result = "Recorded study time: " + fmtHM(data.stats.todayMinutes) + " today, " + fmtHM(data.stats.weekMinutes) + " in the last 7 days and " + fmtHM(data.stats.monthMinutes) + " this month. Your streak is " + data.stats.streak + " day" + (data.stats.streak === 1 ? "" : "s") + ".";
      if (data.goal) result += " Weekly target: " + (data.stats.weekMinutes / 60).toFixed(1) + " / " + data.goal + " hours.";
      if (data.stats.names.length) result += " Subjects recorded: " + data.stats.names.join(", ") + ".";
      else result += " No study-session history is recorded yet.";
      return result;
    }
    if (/\b(syllabus|revision history|chapters completed|revision log)\b/.test(lower)) return "The current Origin data model does not contain saved syllabus-completion or revision-history records, so I cannot report those accurately. You can still add revision tasks to your shared To-do list.";
    if (/\b(mark|marks|test|score|percentage|performance|weakest subject|declin|improv)\b/.test(lower)) {
      if (!tests.length) return "There are no test results saved yet. Add a result from the central + button before I compare performance.";
      var lines = Object.keys(data.averages).sort().map(function (n) { return n + ": " + data.averages[n].toFixed(1) + "% average"; });
      var changes = [];
      Object.keys(data.averages).forEach(function (subject) {
        var history = tests.filter(function (t) { return t.subject === subject && parseISO(t.date); }).slice().sort(function (a,b) { return a.date.localeCompare(b.date) || a.id.localeCompare(b.id); });
        if (history.length >= 2) {
          var prev = pctOf(history[history.length - 2]), latest = pctOf(history[history.length - 1]);
          if (latest < prev) changes.push(subject + " is down from " + fmtPct(prev) + " to " + fmtPct(latest) + " across its two most recent recorded tests");
          else if (latest > prev) changes.push(subject + " is up from " + fmtPct(prev) + " to " + fmtPct(latest) + " across its two most recent recorded tests");
        }
      });
      return "Your recorded subject test averages are:\n" + lines.join("\n") + (data.weak ? "\nLowest available subject average: " + data.weak.name + "." : "\nA weakest subject cannot be identified until results exist for at least two subjects.") + (changes.length ? "\nRecent comparisons:\n" + changes.join("\n") : "\nThere are not yet two results for any subject to compare a change over time.");
    }
    if (/\b(pending|todo|to-do|tasks)\b/.test(lower)) {
      if (!data.pending.length) return "Your To-do list has no pending tasks right now.";
      return "Pending tasks:\n" + data.pending.slice(0,12).map(function (t) { return "• " + t.text + (t.dueDate ? " — due " + fmtDate(t.dueDate) : ""); }).join("\n");
    }
    if (/\b(exam|upcoming|deadline|test date)\b/.test(lower)) {
      if (!data.upcoming.length) return "No upcoming dated exams or tests are saved. You can add an event name without a date, then set the date later in the home countdown details.";
      return "Upcoming schedule:\n" + data.upcoming.map(function (x) { return x.event.name + " — " + (x.days === 0 ? "today" : x.days + " days remaining") + (x.event.time ? ", " + x.event.time : "") + "."; }).join("\n");
    }
    return "I can use the records saved in this browser to review study time, streaks, subject test averages, upcoming exam dates and pending tasks. I can also add tasks to your To-do list. Try ‘What should I study next?’ or ‘Add a task to revise Physics tomorrow.’ If a subject or syllabus has not been recorded, I will say so rather than guess.";
  }
  $("coachForm").addEventListener("submit", function (e) {
    e.preventDefault(); var q = $("coachInput").value.trim(); if (!q) return;
    pushCoachMessage("user", q); var answer = answerCoach(q); pushCoachMessage("assistant", answer);
    $("coachInput").value = ""; renderCoachMessages();
  });
  document.querySelectorAll("[data-coach-prompt]").forEach(function (b) { b.addEventListener("click", function () { $("coachInput").value = b.getAttribute("data-coach-prompt"); $("coachForm").requestSubmit(); }); });

  /* ---------- STUDY ACTIVITY CALENDAR ---------- */
  var calendarCursor = new Date(); calendarCursor.setDate(1);
  function renderStreakCalendar() {
    var year=calendarCursor.getFullYear(), month=calendarCursor.getMonth(), firstDay=new Date(year,month,1).getDay(), daysInMonth=new Date(year,month+1,0).getDate();
    $("calendarMonthLabel").textContent=calendarCursor.toLocaleDateString(undefined,{month:"long",year:"numeric"});
    var st=computeStats(sessions), active=Object.keys(st.byDate), grid=$("activityCalendar"); grid.innerHTML="";
    ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].forEach(function(w){grid.appendChild(el("div","weekday",w));});
    for(var i=0;i<firstDay;i++) grid.appendChild(el("div","cal-day empty",""));
    for(var d=1;d<=daysInMonth;d++){
      var date=new Date(year,month,d), iso=toISO(date), isActive=!!st.byDate[iso], cell=el("div","cal-day"+(isActive?" active":"")+(iso===todayISO()?" today":""),String(d));
      cell.setAttribute("aria-label",iso+(isActive?", study session logged":", no study session logged")); grid.appendChild(cell);
    }
    $("calendarSummary").innerHTML="";
    var a=el("div",""),b=el("div",""); a.appendChild(el("strong","",String(st.streak))); a.appendChild(el("span","","Current streak (days)")); b.appendChild(el("strong","",String(active.length))); b.appendChild(el("span","","Total active study days")); $("calendarSummary").appendChild(a); $("calendarSummary").appendChild(b);
  }
  function openStreakCalendar(){calendarCursor=new Date();calendarCursor.setDate(1);renderStreakCalendar();var d=$("streakCalendarDialog");if(d.showModal)d.showModal();else d.setAttribute("open","open");}
  function closeStreakCalendar(){var d=$("streakCalendarDialog");if(d.close&&d.open)d.close();else d.removeAttribute("open");}
  $("streakCalendarClose").addEventListener("click",closeStreakCalendar);
  ["streakNum","streakFlameTrigger"].forEach(function(id){var node=$(id);node.addEventListener("click",function(e){e.stopPropagation();openStreakCalendar();});node.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();openStreakCalendar();}});});
  $("streakCalendarDialog").addEventListener("click",function(e){if(e.target===this)closeStreakCalendar();});
  $("calendarPrev").addEventListener("click",function(){calendarCursor.setMonth(calendarCursor.getMonth()-1);renderStreakCalendar();});
  $("calendarNext").addEventListener("click",function(){calendarCursor.setMonth(calendarCursor.getMonth()+1);renderStreakCalendar();});

  var todoHomePlaceholder=null;
  function openTodoPopup(){
    var card=document.querySelector(".card.todo.info-card");if(!card)return;
    if(!todoHomePlaceholder){todoHomePlaceholder=document.createComment("todo card location");card.parentNode.insertBefore(todoHomePlaceholder,card);}
    $("todoPopupMount").appendChild(card);
    var d=$("todoPopupDialog");if(d.showModal)d.showModal();else d.setAttribute("open","open");
  }
  function closeTodoPopup(){var d=$("todoPopupDialog");if(d.close&&d.open)d.close();else d.removeAttribute("open");var card=document.querySelector("#todoPopupMount .todo.info-card");if(card&&todoHomePlaceholder&&todoHomePlaceholder.parentNode)todoHomePlaceholder.parentNode.insertBefore(card,todoHomePlaceholder);}
  $("todoPopupClose").addEventListener("click",closeTodoPopup);
  $("todoPopupDialog").addEventListener("click",function(e){if(e.target===this)closeTodoPopup();});
  $("todoPopupDialog").addEventListener("cancel",function(){closeTodoPopup();});
  document.addEventListener("click",function(e){var card=e.target.closest&&e.target.closest(".card.todo.info-card");if(!card||$("todoPopupDialog").open)return;if(e.target.closest("button,input,select,textarea,a,form,label"))return;e.preventDefault();openTodoPopup();});


  /* ---------- ORIGIN 2.3: expand the original card in-place ---------- */
  var expandedCardPlaceholder=null, expandedCardNode=null;
  function cardHeading(node){var h=node.querySelector("h1,h2,h3,.label");return h?h.textContent.trim().replace(/\s+/g," "):"Expanded view";}
  function openExpandedCard(node){
    if(!node||$("expandCardDialog").open||$("todoPopupDialog").open)return;
    expandedCardNode=node;expandedCardPlaceholder=document.createComment("expanded card location");
    node.parentNode.insertBefore(expandedCardPlaceholder,node);$("expandCardTitle").textContent=cardHeading(node);
    $("expandCardMount").appendChild(node);var d=$("expandCardDialog");if(d.showModal)d.showModal();else d.setAttribute("open","open");
    requestAnimationFrame(function(){var svg=node.querySelector("svg");if(svg)svg.style.maxWidth="100%";});
  }
  function closeExpandedCard(){var d=$("expandCardDialog");if(d.close&&d.open)d.close();else d.removeAttribute("open");
    if(expandedCardNode&&expandedCardPlaceholder&&expandedCardPlaceholder.parentNode){expandedCardPlaceholder.parentNode.insertBefore(expandedCardNode,expandedCardPlaceholder);expandedCardPlaceholder.parentNode.removeChild(expandedCardPlaceholder);}
    expandedCardNode=null;expandedCardPlaceholder=null;
  }
  $("expandCardClose").addEventListener("click",closeExpandedCard);
  $("expandCardDialog").addEventListener("click",function(e){if(e.target===this)closeExpandedCard();});
  $("expandCardDialog").addEventListener("cancel",function(){closeExpandedCard();});
  function findExpansionCard(target){
    var graph=target.closest("#subjectTrendChart,#dailyBars,#weeklyChart,#testChart,#testSubjects,#subjectBars");
    if(graph)return graph.closest(".card");
    var exact=["#weekHours","#weakest","#goalBar","#stToday","#stWeek","#stMonth","#tsBest","#tsAvg","#tsCount"];
    for(var i=0;i<exact.length;i++){var n=target.closest(exact[i]);if(n)return n.closest(".card");}
    var card=target.closest(".card");if(card){var title=cardHeading(card).toLowerCase();
      if(/studied in the last 7 days|weakest subject|weekly goal progress|study time by subject|today|last 7 days|this month|daily study time|weekly trend|performance trend|average by subject|average|best/.test(title))return card;}
    return null;
  }
  document.addEventListener("click",function(e){
    if($("expandCardDialog").open||$("todoPopupDialog").open)return;
    if(e.target.closest("button,input,select,textarea,a,form,label,summary"))return;
    var card=findExpansionCard(e.target);if(!card)return;
    e.preventDefault();e.stopImmediatePropagation();openExpandedCard(card);
  },true);

  /* ---------- CLICKABLE INFORMATION DETAILS ---------- */
  function detailRow(parent, title, value) { var row = el("div", "detail-row"); row.appendChild(el("strong", "", title)); row.appendChild(el("span", "", value)); parent.appendChild(row); }
  function openInfoDetail(kind) {
    if (kind === "streak") { openStreakCalendar(); return; }
    var content = $("infoDetailContent"); content.innerHTML = "";
    var st = computeStats(sessions), weak = weakestTestSubject(), goal = loadGoal();
    if (kind === "study" || kind === "week" || kind === "subjects") {
      $("infoDetailTitle").textContent = "Study time details";
      detailRow(content, "Today", fmtHM(st.todayMinutes)); detailRow(content, "Last 7 days", fmtHM(st.weekMinutes)); detailRow(content, "This month", fmtHM(st.monthMinutes));
      st.names.forEach(function (name) { detailRow(content, name, fmtHM(st.subjects[name].minutes) + " total · last studied " + fmtDate(st.subjects[name].last)); });
    } else if (kind === "streak") {
      $("infoDetailTitle").textContent = "Study streak history";
      detailRow(content, "Current consecutive streak", st.streak + " day" + (st.streak === 1 ? "" : "s"));
      detailRow(content, "Studied today", st.byDate[todayISO()] ? "Yes — the flame is active" : "Not yet — the flame is inactive");
      var dates = Object.keys(st.byDate).sort().reverse();
      dates.slice(0,30).forEach(function (d) { detailRow(content, fmtDate(d), st.byDate[d].count + " session" + (st.byDate[d].count === 1 ? "" : "s") + " · " + fmtHM(st.byDate[d].minutes)); });
    } else if (kind === "tests" || kind === "weakest") {
      $("infoDetailTitle").textContent = kind === "weakest" ? "Subject performance" : "Test results details";
      if (!tests.length) detailRow(content, "Test history", "No test results are recorded yet.");
      var by = {}; tests.forEach(function (t) { if (!by[t.subject]) by[t.subject] = []; by[t.subject].push(pctOf(t)); });
      Object.keys(by).sort().forEach(function (name) { var avg = by[name].reduce(function(a,b){return a+b;},0)/by[name].length; detailRow(content, name, avg.toFixed(1) + "% average · " + by[name].length + " result" + (by[name].length === 1 ? "" : "s")); });
      if (weak) detailRow(content, "Lowest recorded average", weak.name + " · " + weak.average.toFixed(1) + "%");
      tests.slice().sort(byNewest).forEach(function (t) { detailRow(content, t.name + " · " + t.subject, t.marks + "/" + t.total + " · " + fmtPct(pctOf(t)) + " · " + (parseISO(t.date) ? fmtDate(t.date) : "Date not recorded")); });
    } else if (kind === "goal") {
      $("infoDetailTitle").textContent = "Weekly goal progress";
      detailRow(content, "Weekly hours target", goal ? goal + " hours" : "No target set");
      detailRow(content, "Recorded this week", (st.weekMinutes/60).toFixed(1) + " hours");
      detailRow(content, "Progress", goal ? Math.min(100,Math.round(st.weekMinutes/(goal*60)*100)) + "%" : "Set a target in Profile");
      var days = loadDaysGoal(); detailRow(content, "Weekly study-days target", days ? days + " days" : "Not set");
    }
    if ($("infoDetailDialog").showModal) $("infoDetailDialog").showModal(); else $("infoDetailDialog").setAttribute("open", "open");
  }
  document.addEventListener("click", function (e) {
    var card = e.target.closest && e.target.closest(".info-card");
    if (!card || e.target.closest("button,input,select,textarea,a,form,summary,label")) return;
    var kind = card.getAttribute("data-detail"); if (kind === "todo") return; if (kind) openInfoDetail(kind);
  });
  document.addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target.classList && e.target.classList.contains("info-card")) { e.preventDefault(); var kind = e.target.getAttribute("data-detail"); if (kind === "todo") openTodoPopup(); else if (kind) openInfoDetail(kind); }
  });
  function closeInfoDetail() { if ($("infoDetailDialog").open && $("infoDetailDialog").close) $("infoDetailDialog").close(); else $("infoDetailDialog").removeAttribute("open"); }
  $("infoDetailClose").addEventListener("click", closeInfoDetail); $("infoDetailDone").addEventListener("click", closeInfoDetail);
  $("infoDetailDialog").addEventListener("click", function (e) { if (e.target === this) closeInfoDetail(); });

  /* ---------- CONFIRM DIALOG, TOAST ---------- */
  var dialog = $("confirmDialog"), pendingConfirm = null;
  function confirmAction(title, text, action) {
    $("confirmTitle").textContent = title; $("confirmText").textContent = text; pendingConfirm = action;
    if (dialog.showModal) dialog.showModal(); else if (window.confirm(title + "\n" + text)) action();
  }
  $("confirmYes").addEventListener("click", function () { dialog.close(); var a = pendingConfirm; pendingConfirm = null; if (a) a(); });
  $("confirmNo").addEventListener("click", function () { dialog.close(); pendingConfirm = null; });

  var toastTimer = null;
  function toast(msg) {
    var t = $("toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2400);
  }

  /* ---------- NAVIGATION ---------- */
  var TAB_FOR = { home: "home", study: "study", add: "study", tests: "tests", exams: "home", settings: "", coach: "coach" };
  function showView(name) {
    document.querySelectorAll(".view").forEach(function (v) { v.classList.toggle("active", v.id === "view-" + name); });
    document.querySelectorAll(".tabbar button").forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-view") === TAB_FOR[name]); });
    window.scrollTo(0, 0);
    if (name === "settings") {
      var g = loadGoal(); $("goalInput").value = g || "";
      var dg = loadDaysGoal(); $("goalDaysInput").value = dg || ""; $("eGoalDays").textContent = "";
      updateNotificationSettingsUI(); renderProfile();
    }
    if (name === "coach") renderCoachMessages();
    if (name === "add" && !$("editId").value) $("fDate").value = $("fDate").value || todayISO();
    refreshAll();
  }
  document.querySelectorAll(".tabbar button").forEach(function (b) {
    b.addEventListener("click", function () { showView(b.getAttribute("data-view")); });
  });

  function refreshAll() {
    var stats = computeStats(sessions);
    refreshSubjectOptions();
    renderHome(stats);
    renderTodos();
    renderStudy(stats);
    renderHistory();
    renderTests();
    renderExams(stats);
    processDueReminders();
    renderNotificationPanel();
    updateCoachTaskSummary();
    maybePromptCompletedEvent();
  }

  /* ---------- START ---------- */
  var lastDay = todayISO();
  setInterval(function () {
    if (todayISO() !== lastDay) { lastDay = todayISO(); refreshAll(); }
    else { processDueReminders(); maybePromptCompletedEvent(); }
  }, 60000);
  buildExamCards();
  initTimerInputs();
  resetForm();
  resetTestForm();
  renderProfile();
  applyTheme(localStorage.getItem(KEYS.theme) === "light" ? "light" : "dark", false);
  updateNotificationSettingsUI();
  refreshAll();
  tickTimer();
  renderTimer();
  if (window.OriginSplash) window.OriginSplash.ready();
})();

