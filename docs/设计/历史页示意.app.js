(function () {
  var R = window.MKN_HISTORY_RENDER;
  var state = { lang: "zh", theme: "light", narrow: false, empty: false, tab: "activity", web: false, shard: false, range: "30", actFilter: "all", verApp: "blender", openEv: null, openActionsRow: null, openVer: "v1", confirmVer: null };
  var toastTimer = null, lpTimer = null, lpFired = false;

  function tr(zh, en) { return state.lang === "en" ? en : zh; }
  function showToast(msg) {
    var el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2200);
  }
  function applyLang() {
    document.documentElement.lang = state.lang === "en" ? "en" : "zh-CN";
    document.querySelectorAll("[data-zh][data-en]").forEach(function (el) {
      el.textContent = el.getAttribute(state.lang === "en" ? "data-en" : "data-zh");
    });
    document.getElementById("btn-lang").textContent = state.lang === "en" ? "中文" : "English";
    document.getElementById("btn-theme").textContent = state.theme === "dark" ? tr("切至浅色", "Light mode") : tr("切至深色", "Dark mode");
    document.getElementById("btn-width").textContent = state.narrow ? tr("宽屏 900px", "Wide 900px") : tr("窄屏 480px", "Narrow 480px");
  }
  function syncUI() {
    document.documentElement.setAttribute("data-theme", state.theme);
    document.getElementById("shell").classList.toggle("narrow", state.narrow);
    document.getElementById("btn-view-empty").classList.toggle("qp-layer-seg-btn-active", state.empty);
    document.getElementById("btn-view-data").classList.toggle("qp-layer-seg-btn-active", !state.empty);
    document.getElementById("btn-export").disabled = state.empty;
    document.getElementById("btn-clear").disabled = state.empty;
    document.getElementById("shard-banner").style.display = state.shard ? "flex" : "none";
    document.getElementById("btn-shard").setAttribute("aria-pressed", String(state.shard));
    document.getElementById("btn-web").setAttribute("aria-pressed", String(state.web));
    ["empty", "activity", "learning", "versions"].forEach(function (id) {
      document.getElementById("pane-" + id).classList.toggle("active", state.empty ? id === "empty" : id === state.tab);
    });
    document.querySelectorAll("#main-tabs [data-tab]").forEach(function (b) {
      var sel = b.getAttribute("data-tab") === state.tab && !state.empty;
      b.classList.toggle("qp-layer-seg-btn-active", sel);
      b.setAttribute("aria-selected", String(sel));
    });
    document.querySelectorAll("#learn-range [data-range]").forEach(function (b) {
      b.classList.toggle("qp-layer-seg-btn-active", b.getAttribute("data-range") === state.range);
    });
    applyLang();
    R.renderActivity(state); R.renderTrend(state); R.renderHeatmap(state);
    R.renderMasteryAndMissed(state); R.renderVersions(state);
  }
  window.MKN_HISTORY_APP = { state: state, syncUI: syncUI, showToast: showToast, tr: tr, lpTimer: lpTimer, lpFired: lpFired };
})();

(function () {
  var A = window.MKN_HISTORY_APP, R = window.MKN_HISTORY_RENDER;
  var state = A.state, syncUI = A.syncUI;
  var lpTimer = null, lpFired = false, lpStart = null;
  window.MKN_HISTORY_LP = { fired: function () { var f = lpFired; lpFired = false; return f; } };

  document.getElementById("btn-view-empty").addEventListener("click", function () { state.empty = true; syncUI(); });
  document.getElementById("btn-view-data").addEventListener("click", function () { state.empty = false; syncUI(); });
  document.getElementById("btn-theme").addEventListener("click", function () { state.theme = state.theme === "light" ? "dark" : "light"; syncUI(); });
  document.getElementById("btn-width").addEventListener("click", function () { state.narrow = !state.narrow; syncUI(); });
  document.getElementById("btn-lang").addEventListener("click", function () { state.lang = state.lang === "zh" ? "en" : "zh"; syncUI(); });
  document.getElementById("btn-web").addEventListener("click", function () { state.web = !state.web; state.confirmVer = null; syncUI(); });
  document.getElementById("btn-shard").addEventListener("click", function () { state.shard = !state.shard; syncUI(); });
  document.getElementById("act-filter").addEventListener("change", function (e) { state.actFilter = e.target.value; R.renderActivity(state); });
  document.getElementById("ver-app-filter").addEventListener("change", function (e) { state.verApp = e.target.value; state.confirmVer = null; state.openVer = null; R.renderVersions(state); });
  document.getElementById("btn-rule").addEventListener("click", function () {
    var box = document.getElementById("rule-box"), open = box.style.display === "none";
    box.style.display = open ? "block" : "none";
    this.setAttribute("aria-expanded", String(open));
  });

  document.addEventListener("pointerdown", function (e) {
    if (e.pointerType !== "touch" && e.pointerType !== "pen") return;
    var row = e.target.closest("[data-ev-row]");
    if (!row || e.target.closest("button")) return;
    lpFired = false; lpStart = { x: e.clientX, y: e.clientY };
    var id = row.getAttribute("data-ev-row");
    lpTimer = setTimeout(function () {
      lpFired = true;
      state.openActionsRow = state.openActionsRow === id ? null : id;
      R.renderActivity(state);
    }, 450);
  });
  document.addEventListener("pointermove", function (e) {
    if (!lpTimer || !lpStart) return;
    if (Math.hypot(e.clientX - lpStart.x, e.clientY - lpStart.y) > 8) { clearTimeout(lpTimer); lpTimer = null; }
  });
  ["pointerup", "pointercancel"].forEach(function (evt) {
    document.addEventListener(evt, function () { if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; } });
  });
})();

(function () {
  var A = window.MKN_HISTORY_APP, R = window.MKN_HISTORY_RENDER;
  var state = A.state, syncUI = A.syncUI, showToast = A.showToast, tr = A.tr;

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    var row = e.target;
    if (!row || !row.hasAttribute || !row.hasAttribute("data-ev-row")) return;
    e.preventDefault();
    var rid = row.getAttribute("data-ev-row");
    state.openActionsRow = state.openActionsRow === rid ? null : rid;
    R.renderActivity(state);
  });

  document.addEventListener("click", function (e) {
    var btn = e.target.closest("button");
    if (btn) {
      if (btn.hasAttribute("data-tab")) { state.empty = false; state.tab = btn.getAttribute("data-tab"); syncUI(); return; }
      if (btn.hasAttribute("data-range")) { state.range = btn.getAttribute("data-range"); syncUI(); return; }
      if (btn.hasAttribute("data-ev-toggle")) { var id = btn.getAttribute("data-ev-toggle"); state.openEv = state.openEv === id ? null : id; R.renderActivity(state); return; }
      if (btn.hasAttribute("data-ver-toggle")) { var vid = btn.getAttribute("data-ver-toggle"); state.openVer = state.openVer === vid ? null : vid; R.renderVersions(state); return; }
      if (btn.hasAttribute("data-ver-conf")) { state.confirmVer = btn.getAttribute("data-ver-conf"); R.renderVersions(state); return; }
      if (btn.hasAttribute("data-ver-cancel")) { state.confirmVer = null; R.renderVersions(state); return; }
      if (btn.hasAttribute("data-ver-do")) { state.confirmVer = null; R.renderVersions(state); showToast(tr("示意：已先备份当前状态，仅恢复「" + state.verApp + "」", "Mockup: Backed up and restored " + state.verApp + " only")); return; }
      var msg = btn.getAttribute(state.lang === "en" ? "data-toast-en" : "data-toast-zh") || btn.getAttribute("data-toast");
      if (msg) showToast(msg);
      return;
    }
    var row = e.target.closest("[data-ev-row]");
    if (row) {
      if (window.MKN_HISTORY_LP.fired()) return;
      var rid = row.getAttribute("data-ev-row");
      state.openActionsRow = state.openActionsRow === rid ? null : rid;
      R.renderActivity(state);
    } else if (state.openActionsRow) {
      state.openActionsRow = null;
      R.renderActivity(state);
    }
  });
  var h = (location.hash || "").toLowerCase();
  if (h.includes("empty")) state.empty = true;
  else if (h.includes("learning")) state.tab = "learning";
  else if (h.includes("versions")) state.tab = "versions";
  if (h.includes("dark")) state.theme = "dark";
  if (h.includes("narrow")) state.narrow = true;
  if (h.includes("en")) state.lang = "en";
  if (h.includes("web")) state.web = true;
  if (h.includes("shard")) state.shard = true;
  syncUI();
})();
