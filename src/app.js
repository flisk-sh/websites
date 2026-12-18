// Search, filters, sorting and the compare view. The rows are already in the HTML;
// this only hides, shows and reorders them, and keeps the state in the address so a link can be shared.
(function () {
  "use strict";

  var MAX_PICKS = 4;
  var tbody = document.getElementById("rows");
  if (!tbody) return;
  var rows = Array.prototype.slice.call(tbody.querySelectorAll("tr"));
  // The text a search looks in: title, address, what it is, kind, model and author.
  var text = {};
  rows.forEach(function (tr) {
    text[tr.id] = [".c-site", ".c-kind", ".c-made", ".c-by"].map(function (sel) {
      return tr.querySelector(sel).textContent;
    }).join(" ").toLowerCase();
  });
  var q = document.getElementById("q");
  var sort = document.getElementById("sort");
  var count = document.getElementById("count");
  var empty = document.getElementById("empty");
  var tray = document.getElementById("tray");
  var trayN = document.getElementById("tray-n");
  var dialog = document.getElementById("compare");
  var body = document.getElementById("compare-body");
  var chips = Array.prototype.slice.call(document.querySelectorAll(".chip"));

  var state = { q: "", made: [], kind: "", site: false, dev: "", sort: "views", pick: [] };
  // The device filter starts on the visitor's own device: phones and tablets (a touch screen as the main
  // pointer) see the sites that work there. A choice in the address or a click wins, and only those go in the link.
  var devFromUrl = false;

  // Read the state from the address.
  var params = new URLSearchParams(location.search);
  state.q = params.get("q") || "";
  state.made = (params.get("made") || "").split(",").filter(Boolean);
  state.kind = params.get("kind") || "";
  state.site = params.get("websites") === "1";
  var dev = params.get("device");
  if (dev === "mobile" || dev === "desktop" || dev === "any") {
    state.dev = dev === "any" ? "" : dev;
    devFromUrl = true;
  } else {
    state.dev = window.matchMedia && matchMedia("(pointer: coarse)").matches ? "mobile" : "desktop";
  }
  state.sort = ["views", "likes", "date"].indexOf(params.get("sort")) >= 0 ? params.get("sort") : "views";
  state.pick = (params.get("pick") || "").split(",").filter(function (id) {
    return document.getElementById(id);
  }).slice(0, MAX_PICKS);

  function writeUrl() {
    var p = new URLSearchParams();
    if (state.q) p.set("q", state.q);
    if (state.made.length) p.set("made", state.made.join(","));
    if (state.kind) p.set("kind", state.kind);
    if (state.site) p.set("websites", "1");
    if (devFromUrl) p.set("device", state.dev || "any");
    if (state.sort !== "views") p.set("sort", state.sort);
    if (state.pick.length) p.set("pick", state.pick.join(","));
    var s = p.toString();
    history.replaceState(null, "", s ? "?" + s : location.pathname);
  }

  function matches(tr) {
    var d = tr.dataset;
    if (state.site && d.site !== "1") return false;
    if (state.dev === "mobile" && d.mobile === "0") return false;
    if (state.kind && d.kind !== state.kind) return false;
    if (state.made.length) {
      var made = d.made.split(" ");
      var any = state.made.some(function (m) { return made.indexOf(m) >= 0; });
      if (!any) return false;
    }
    if (state.q) {
      var words = state.q.toLowerCase().split(/\s+/).filter(Boolean);
      for (var i = 0; i < words.length; i++) if (text[tr.id].indexOf(words[i]) < 0) return false;
    }
    return true;
  }

  function key(tr) {
    if (state.sort === "date") return tr.dataset.date;
    return Number(tr.dataset[state.sort]) || 0;
  }

  function apply() {
    var sorted = rows.slice().sort(function (a, b) {
      var ka = key(a), kb = key(b);
      return ka < kb ? 1 : ka > kb ? -1 : 0;
    });
    var shown = 0;
    var frag = document.createDocumentFragment();
    sorted.forEach(function (tr) {
      var ok = matches(tr);
      tr.hidden = !ok;
      if (ok) shown++;
      frag.appendChild(tr);
    });
    tbody.appendChild(frag);
    count.textContent = shown === rows.length ? rows.length + " sites" : shown + " of " + rows.length + " sites";
    empty.hidden = shown > 0;
    document.querySelector(".table-wrap").hidden = shown === 0;

    chips.forEach(function (c) {
      var g = c.dataset.group, v = c.dataset.value, on = false;
      if (g === "made") on = state.made.indexOf(v) >= 0;
      if (g === "kind") on = state.kind === v;
      if (g === "site") on = state.site;
      if (g === "dev") on = state.dev === v;
      c.setAttribute("aria-pressed", on ? "true" : "false");
    });
    if (q.value !== state.q) q.value = state.q;
    sort.value = state.sort;
    renderPicks();
    writeUrl();
  }

  function renderPicks() {
    rows.forEach(function (tr) {
      var on = state.pick.indexOf(tr.id) >= 0;
      tr.classList.toggle("picked", on);
      var box = tr.querySelector(".pick input");
      box.checked = on;
      box.disabled = !on && state.pick.length >= MAX_PICKS;
    });
    tray.hidden = state.pick.length === 0;
    trayN.textContent = state.pick.length === 1
      ? "1 picked, pick one more"
      : state.pick.length + " picked" + (state.pick.length >= MAX_PICKS ? " (most)" : "");
    document.getElementById("open-compare").disabled = state.pick.length < 2;
  }

  chips.forEach(function (c) {
    c.addEventListener("click", function () {
      var g = c.dataset.group, v = c.dataset.value;
      if (g === "made") {
        var i = state.made.indexOf(v);
        if (i >= 0) state.made.splice(i, 1); else state.made.push(v);
      } else if (g === "kind") {
        state.kind = state.kind === v ? "" : v;
      } else if (g === "site") {
        state.site = !state.site;
      } else if (g === "dev") {
        state.dev = state.dev === v ? "" : v;
        devFromUrl = true;
      }
      apply();
    });
  });

  var typing;
  q.addEventListener("input", function () {
    clearTimeout(typing);
    typing = setTimeout(function () { state.q = q.value.trim(); apply(); }, 120);
  });
  sort.addEventListener("change", function () { state.sort = sort.value; apply(); });
  document.getElementById("clear-filters").addEventListener("click", function () {
    state.q = ""; state.made = []; state.kind = ""; state.site = false; state.dev = ""; devFromUrl = false; apply(); q.focus();
  });

  tbody.addEventListener("change", function (e) {
    var box = e.target;
    if (!box.matches || !box.matches(".pick input")) return;
    var i = state.pick.indexOf(box.value);
    if (box.checked && i < 0 && state.pick.length < MAX_PICKS) state.pick.push(box.value);
    if (!box.checked && i >= 0) state.pick.splice(i, 1);
    renderPicks();
    writeUrl();
  });
  document.getElementById("clear-picks").addEventListener("click", function () {
    state.pick = []; renderPicks(); writeUrl();
  });

  // Compare: sites as columns, facts as rows, the same way cmd.flisk.si puts tools side by side.
  var data = null;
  function loadData() {
    if (data) return Promise.resolve(data);
    return fetch("/sites.json").then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (d) { data = d; return d; });
  }

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    for (var k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  }

  function link(href, text) {
    return el("a", { href: href, target: "_blank", rel: "noopener noreferrer" }, text);
  }

  var nf = new Intl.NumberFormat("en");

  function renderCompare(d) {
    var picked = state.pick.map(function (id) {
      return d.sites.find(function (s) { return s.id === id; });
    }).filter(Boolean);
    var kinds = {}; d.kinds.forEach(function (k) { kinds[k.id] = k.name; });
    var models = {}; d.models.forEach(function (m) { models[m.id] = m.maker + " " + m.name; });
    var best = function (f) { return Math.max.apply(null, picked.map(function (s) { return s[f] || 0; })); };
    var bestViews = best("views"), bestLikes = best("likes");

    var table = el("table", { class: "cmp" });
    var head = el("thead"), hr = el("tr");
    hr.appendChild(el("th", { scope: "col" }, ""));
    picked.forEach(function (s) {
      var th = el("th", { scope: "col" });
      th.appendChild(link(s.url, s.title));
      hr.appendChild(th);
    });
    head.appendChild(hr);
    table.appendChild(head);

    var tb = el("tbody");
    function line(label, cell) {
      var tr = el("tr");
      tr.appendChild(el("th", { scope: "row" }, label));
      picked.forEach(function (s) { tr.appendChild(cell(s)); });
      tb.appendChild(tr);
    }
    line("Address", function (s) { return el("td", { class: "num muted" }, new URL(s.url).host.replace(/^www\./, "")); });
    line("Kind", function (s) { return el("td", null, (kinds[s.kind] || s.kind) + (s.website ? ", website" : "")); });
    line("Works on", function (s) { return el("td", null, s.mobile === false ? "Desktop only" : s.mobile ? "Phone, tablet and desktop" : "Not checked"); });
    line("Made with", function (s) { return el("td", null, s.made_with.map(function (m) { return models[m] || m; }).join(", ")); });
    line("By", function (s) { var td = el("td"); td.appendChild(link(s.post, s.author)); return td; });
    line("Views", function (s) {
      return el("td", { class: "num" + (picked.length > 1 && s.views === bestViews ? " best" : "") }, s.views == null ? "" : nf.format(s.views));
    });
    line("Likes", function (s) {
      return el("td", { class: "num" + (picked.length > 1 && s.likes === bestLikes ? " best" : "") }, s.likes == null ? "" : nf.format(s.likes));
    });
    line("Posted", function (s) { return el("td", null, s.posted); });
    line("What it is", function (s) { return el("td", { class: "muted" }, s.what); });
    line("", function (s) {
      var td = el("td"), a = s.games ? link("https://games.flisk.si/play/" + encodeURIComponent(s.id), "Play on games.flisk.si") : link(s.url, "Open site");
      a.className = "btn";
      a.style.textDecoration = "none";
      a.style.display = "inline-block";
      td.appendChild(a);
      return td;
    });
    table.appendChild(tb);
    body.replaceChildren(table);
  }

  document.getElementById("open-compare").addEventListener("click", function () {
    body.replaceChildren(el("p", { style: "padding:1rem" }, "Loading..."));
    if (dialog.showModal) dialog.showModal(); else dialog.setAttribute("open", "");
    loadData().then(renderCompare).catch(function () {
      body.replaceChildren(el("p", { style: "padding:1rem" }, "Could not load the list. Check your connection and try again."));
    });
  });
  document.getElementById("close-compare").addEventListener("click", function () { dialog.close(); });
  dialog.addEventListener("click", function (e) { if (e.target === dialog) dialog.close(); });

  // Theme toggle, the same as cmd.flisk.si.
  var toggle = document.getElementById("theme-toggle");
  if (toggle) toggle.addEventListener("click", function () {
    var root = document.documentElement;
    var cur = root.getAttribute("data-theme") ||
      (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    var next = cur === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    try { localStorage.setItem("theme", next); } catch (e) {}
  });

  apply();
})();
