(function () {
  var D = window.MKN_HISTORY_DATA;
  function esc(s) { return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function tr(state, zh, en) { return state.lang === "en" ? en : zh; }

  function renderActivity(state) {
    var box = document.getElementById("activity-groups");
    var html = "";
    D.EV_GROUPS.forEach(function (g) {
      var list = g.items.filter(function (it) { return state.actFilter === "all" || it.kind === state.actFilter; });
      if (!list.length) return;
      html += '<section class="stack" style="gap:6px;">'
        + '<h2 class="ev-group-title">' + esc(tr(state, g.dayZh, g.dayEn)) + '</h2>'
        + '<div class="qp-panel ev-list">';
      list.forEach(function (it) {
        var ex = state.openEv === it.id;
        var rowOpen = state.openActionsRow === it.id;
        var cls = "ev-row" + (rowOpen ? " actions-open" : "");
        var accHtml = it.accText ? ' <span class="ev-acc qp-mono">' + esc(it.accText) + '</span>' : '';
        var appBtn = '<button type="button" class="ev-app-link" data-toast="' + esc(tr(state, "示意：打开 ", "Mockup: Open ") + it.app) + '">' + esc(it.app) + '</button>';
        html += '<div class="' + cls + '" tabindex="0" data-ev-row="' + it.id + '">'
          + '<div class="ev-main">'
          + '<span class="ev-icon ' + it.cls + '" aria-hidden="true">' + it.icon + '</span>'
          + '<div class="stack" style="gap:4px;min-width:0;flex:1;">'
          + '<div class="qp-body" style="line-height:1.45;">'
          + appBtn + '<span class="qp-tertiary" style="margin:0 5px;">·</span>'
          + '<span>' + esc(tr(state, it.textZh, it.textEn)) + '</span>' + accHtml
          + '</div>'
          + (ex ? '<div class="qp-subpanel-inset qp-caption" style="margin-top:4px;padding:7px 10px;">' + esc(tr(state, it.detailZh, it.detailEn)) + '</div>' : '')
          + '</div></div>'
          + '<div class="ev-right">'
          + '<span class="ev-time qp-tertiary qp-mono">' + it.time + '</span>'
          + '<div class="ev-actions">'
          + '<button type="button" class="qp-btn qp-btn-ghost" data-ev-toggle="' + it.id + '" style="min-height:26px;padding:0 7px;">' + (ex ? tr(state, "收起", "Hide") : tr(state, "查看", "View")) + '</button>'
          + (it.canUndo ? '<button type="button" class="qp-btn qp-btn-ghost" data-toast="' + esc(tr(state, "示意：后续无依赖改动，先备份再撤销", "Mockup: No later dependent edits; backup & undo")) + '" style="min-height:26px;padding:0 7px;">' + tr(state, "撤销", "Undo") + '</button>' : '')
          + (it.retry ? '<button type="button" class="qp-btn qp-btn-ghost" data-toast="' + esc(tr(state, "示意：按相同范围再次练习", "Mockup: Retry session")) + '" style="min-height:26px;padding:0 7px;">' + tr(state, "再次练习", "Retry") + '</button>' : '')
          + '</div></div></div>';
      });
      html += '</div></section>';
    });
    box.innerHTML = html || '<div class="qp-panel empty-box" style="padding:28px;"><p class="qp-caption">' + tr(state, "当前筛选下暂无记录", "No matching events") + '</p></div>';
  }
  window.MKN_HISTORY_RENDER = { renderActivity: renderActivity, esc: esc, tr: tr };
})();

(function () {
  var D = window.MKN_HISTORY_DATA;
  var R = window.MKN_HISTORY_RENDER;

  R.renderTrend = function (state) {
    var d = D.TREND[state.range] || D.TREND["30"];
    var lbl = state.range === "7" ? R.tr(state, "近 7 天正确率", "7-day accuracy") : state.range === "365" ? R.tr(state, "近 1 年正确率", "1-year accuracy") : R.tr(state, "近 30 天正确率", "30-day accuracy");
    document.getElementById("stat-acc-label").textContent = lbl;
    document.getElementById("stat-acc-val").textContent = d.acc;
    document.getElementById("stat-acc-sub").textContent = R.tr(state, d.subZh, d.subEn);
    var svg = document.getElementById("trend-svg");
    var padL = 34, padR = 14, padT = 12, padB = 22, W = 480, H = 142, iw = W - padL - padR, ih = H - padT - padB;
    var out = "";
    [50, 75, 100].forEach(function (v) {
      var y = (padT + ih * (1 - (v - 40) / 60)).toFixed(1);
      out += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y + '" y2="' + y + '" stroke="var(--qp-border-subtle)" stroke-dasharray="3 3" stroke-width="1"/>'
        + '<text x="' + (padL - 6) + '" y="' + (parseFloat(y) + 3).toFixed(1) + '" text-anchor="end" fill="var(--qp-text-tertiary)" font-size="10" font-family="var(--qp-font-mono)">' + v + '%</text>';
    });
    var pts = d.pts, step = iw / Math.max(1, pts.length - 1), cs = [];
    pts.forEach(function (val, i) { if (val !== null) cs.push({ x: padL + i * step, y: padT + ih * (1 - (val - 40) / 60), v: val, i: i }); });
    for (var k = 1; k < cs.length; k++) {
      var pr = cs[k - 1], c = cs[k], gap = (c.i - pr.i) > 1;
      out += '<line x1="' + pr.x.toFixed(1) + '" y1="' + pr.y.toFixed(1) + '" x2="' + c.x.toFixed(1) + '" y2="' + c.y.toFixed(1) + '" stroke="var(--qp-accent-default)" stroke-width="2"' + (gap ? ' stroke-dasharray="4 4" stroke-opacity="0.6"' : '') + '/>';
    }
    cs.forEach(function (c) {
      out += '<circle cx="' + c.x.toFixed(1) + '" cy="' + c.y.toFixed(1) + '" r="3.2" fill="var(--qp-bg-panel)" stroke="var(--qp-accent-default)" stroke-width="2"><title>' + c.v + '%</title></circle>';
    });
    svg.innerHTML = out;
  };

  R.renderHeatmap = function (state) {
    var box = document.getElementById("heat-grid");
    var cols = state.narrow ? 12 : 52, cells = "", total = cols * 7;
    document.getElementById("heat-scope-label").textContent = state.narrow
      ? R.tr(state, "窄屏自动切为近 12 周", "12 weeks (narrow view)")
      : R.tr(state, "宽屏近 1 年（窄屏自动切为近 12 周）", "1 year wide (12 weeks narrow)");
    for (var i = 0; i < total; i++) {
      var seed = (i * 37 + 13) % 23;
      var lv = seed < 9 ? 0 : seed < 14 ? 1 : seed < 18 ? 2 : seed < 21 ? 3 : 4;
      if (i > total - 7) lv = Math.max(1, (i % 4) + 1);
      cells += '<span class="heat-cell h' + lv + '" title="' + (lv === 0 ? R.tr(state, "0 题", "0 prompts") : (lv * 6) + R.tr(state, " 题", " prompts")) + '"></span>';
    }
    box.innerHTML = cells;
  };
})();

(function () {
  var D = window.MKN_HISTORY_DATA, R = window.MKN_HISTORY_RENDER;

  R.renderMasteryAndMissed = function (state) {
    var mBox = document.getElementById("mastery-list");
    mBox.innerHTML = D.APPS.map(function (a) {
      var d = D.ICONS[a.id];
      var ic = d ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="' + d + '"/></svg>' : a.name.slice(0, 2);
      return '<div class="row-start" style="flex-wrap:nowrap;gap:10px;">'
        + '<span class="app-icon ' + a.cls + '">' + ic + '</span>'
        + '<div class="stack" style="gap:4px;flex:1;min-width:0;">'
        + '<div class="row" style="gap:6px;"><span class="qp-body" style="font-weight:500;">' + R.esc(a.name) + '</span>'
        + '<span class="qp-tertiary qp-mono">' + a.m + '/' + a.t + ' · ' + a.acc + '%</span></div>'
        + '<div class="row-start" style="gap:8px;flex-wrap:nowrap;"><div class="bar-track"><div class="bar-fill" style="width:' + a.pct + '%"></div></div>'
        + '<span class="qp-caption qp-mono" style="width:32px;text-align:right;">' + a.pct + '%</span></div>'
        + '</div></div>';
    }).join("");

    var kBox = document.getElementById("missed-list");
    kBox.innerHTML = D.MISSED.map(function (it, idx) {
      return '<button type="button" class="missed-row" data-toast="' + R.esc(R.tr(state, "示意：定向练习 ", "Mockup: Practice ") + it.app + " · " + it.key) + '">'
        + '<div class="row-start" style="gap:6px;min-width:0;flex:1;flex-wrap:nowrap;">'
        + '<span class="qp-tertiary qp-mono" style="width:16px;flex-shrink:0;">' + (idx + 1) + '</span>'
        + '<span class="qp-kbd">' + R.esc(it.key) + '</span>'
        + '<span class="qp-caption" style="color:var(--qp-text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + R.esc(it.app + " · " + R.tr(state, it.actZh, it.actEn)) + '</span></div>'
        + '<div class="row-start" style="gap:6px;flex-shrink:0;">'
        + '<span class="qp-badge qp-badge-danger qp-mono">' + R.tr(state, "错 ", "Miss ") + it.w + '/' + it.n + '</span>'
        + '<span class="qp-tertiary">' + R.esc(R.tr(state, it.lastZh, it.lastEn)) + '</span></div></button>';
    }).join("");
  };
})();

(function () {
  var D = window.MKN_HISTORY_DATA, R = window.MKN_HISTORY_RENDER;

  R.renderVersions = function (state) {
    var list = (D.VER_DATA[state.verApp] || []).filter(function (v) { return !state.web || !v.isSnap; });
    document.getElementById("ver-update-banner").style.display = state.verApp === "blender" ? "flex" : "none";
    document.getElementById("ver-web-notice").style.display = state.web ? "block" : "none";
    document.getElementById("ver-snap-count").textContent = state.web ? "0" : "14";
    var box = document.getElementById("ver-timeline");
    if (!list.length) {
      box.innerHTML = '<div class="qp-panel empty-box" style="padding:28px;"><p class="qp-caption">' + R.tr(state, "当前模式下无版本记录", "No version records in this mode") + '</p></div>';
      return;
    }
    box.innerHTML = list.map(function (v) {
      var open = state.openVer === v.id, conf = state.confirmVer === v.id;
      var badges = (v.add ? '<span class="qp-badge qp-badge-ready qp-mono">+' + v.add + ' ' + R.tr(state, "新增", "add") + '</span>' : '')
        + (v.del ? '<span class="qp-badge qp-badge-danger qp-mono">-' + v.del + ' ' + R.tr(state, "删除", "del") + '</span>' : '')
        + (v.mod ? '<span class="qp-badge qp-badge-warning qp-mono">~' + v.mod + ' ' + R.tr(state, "修改", "mod") + '</span>' : '');
      var diffHtml = open ? '<div class="qp-subpanel-inset tl-diff">' + v.diffs.map(function (df) {
        var bcls = df[0] === "+" ? "qp-badge-ready" : df[0] === "-" ? "qp-badge-danger" : "qp-badge-warning";
        return '<div class="diff-line"><div class="row-start" style="gap:6px;"><span class="qp-badge ' + bcls + ' qp-mono">' + df[0] + '</span><span class="qp-mono">' + R.esc(df[1]) + '</span></div><span class="qp-caption">' + R.esc(df[2]) + '</span></div>';
      }).join("") + '</div>' : '';
      var act = state.web ? '' : (conf
        ? '<button type="button" class="qp-btn qp-btn-primary" data-ver-do="' + v.id + '">' + R.tr(state, "确认恢复（先备份）", "Confirm (backup first)") + '</button><button type="button" class="qp-btn qp-btn-ghost" data-ver-cancel="1">' + R.tr(state, "取消", "Cancel") + '</button>'
        : '<button type="button" class="qp-btn qp-btn-secondary" data-ver-conf="' + v.id + '">' + R.tr(state, "恢复到此时", "Restore") + '</button>');
      return '<article class="qp-panel tl-item"><span class="tl-dot' + (v.isSnap ? '' : ' tl-dot-warn') + '" aria-hidden="true"></span>'
        + '<div class="row"><div class="row-start" style="gap:8px;"><span class="qp-body" style="font-weight:600;">' + R.esc(R.tr(state, v.timeZh, v.timeEn)) + '</span>' + badges + '</div>'
        + '<div class="row-start" style="gap:6px;"><button type="button" class="qp-btn qp-btn-ghost" data-ver-toggle="' + v.id + '">' + (open ? R.tr(state, "收起明细", "Hide diff") : R.tr(state, "展开明细", "Show diff")) + '</button>' + act + '</div></div>'
        + diffHtml + '</article>';
    }).join("");
  };
})();
