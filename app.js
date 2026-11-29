"use strict";
/* Evergreen Photography — plain JS client for Supabase REST + Auth */

var CFG = window.EVERGREEN_CONFIG || {};
var SUPABASE_URL = (CFG.SUPABASE_URL || "").replace(/\/$/, "");
var ANON_KEY = CFG.SUPABASE_ANON_KEY || "";
var CONFIG_OK = ANON_KEY && ANON_KEY !== "PASTE_PUBLISHABLE_KEY";

var app = document.getElementById("app");
var overlayRoot = document.getElementById("overlay-root");

/* ---------- helpers ---------- */
function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function fmtDate(d) {
  if (!d) return "";
  var dt = new Date(d.length <= 10 ? d + "T12:00:00" : d);
  if (isNaN(dt)) return esc(d);
  return dt.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}
function albumLink(code) {
  return location.origin + location.pathname + "#/album/" + encodeURIComponent(code);
}
function heartSvg() {
  return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 20.5C7 16.5 3.5 13.2 3.5 9.6 3.5 7 5.4 5 7.9 5c1.6 0 3.2.9 4.1 2.3C12.9 5.9 14.5 5 16.1 5c2.5 0 4.4 2 4.4 4.6 0 3.6-3.5 6.9-8.5 10.9z"/></svg>';
}
function downloadSvg() {
  return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14"/></svg>';
}
function copyText(text, btn) {
  function done() { if (btn) { var o = btn.textContent; btn.textContent = "Copied"; setTimeout(function () { btn.textContent = o; }, 1600); } }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, function () { window.prompt("Copy this link:", text); });
  } else { window.prompt("Copy this link:", text); }
}
function downloadOne(url) {
  var a = document.createElement("a");
  a.href = url; a.download = ""; a.target = "_blank"; a.rel = "noopener";
  document.body.appendChild(a); a.click(); a.remove();
}

/* ---------- theme ---------- */
function applyTheme(t) {
  document.documentElement.setAttribute("data-theme", t);
  var b = document.getElementById("theme-toggle");
  if (b) b.textContent = t === "dark" ? "Light" : "Dark";
  try { localStorage.setItem("evergreen_theme", t); } catch (e) {}
}
applyTheme((function () { try { return localStorage.getItem("evergreen_theme") || "light"; } catch (e) { return "light"; } })());
document.getElementById("theme-toggle").addEventListener("click", function () {
  applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
});

/* ---------- Supabase REST ---------- */
function adminSession() {
  try { var s = JSON.parse(localStorage.getItem("evergreen_admin_session") || "null"); return s && s.access_token ? s : null; } catch (e) { return null; }
}
function rest(path, opts) {
  opts = opts || {};
  var token = opts.token || ANON_KEY;
  var headers = { "apikey": ANON_KEY, "Authorization": "Bearer " + token, "Content-Type": "application/json" };
  if (opts.prefer) headers["Prefer"] = opts.prefer;
  return fetch(SUPABASE_URL + "/rest/v1/" + path, {
    method: opts.method || "GET", headers: headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined
  }).then(function (r) {
    return r.text().then(function (txt) {
      var data = null;
      try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
      if (!r.ok) { var err = new Error((data && data.message) || ("Request failed (" + r.status + ")")); err.status = r.status; err.data = data; throw err; }
      if (opts.count) return { rows: data, total: parseInt(((r.headers.get("content-range") || "0").split("/")[1] || "0"), 10) };
      return data;
    });
  });
}
function rpcVerify(code, password) {
  return fetch(SUPABASE_URL + "/rest/v1/rpc/verify_album_password", {
    method: "POST",
    headers: { "apikey": ANON_KEY, "Authorization": "Bearer " + ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ p_code: code, p_password: password })
  }).then(function (r) { return r.json(); }).then(function (v) { return v === true; })
    .catch(function () { return false; });
}
function logEvent(albumId, type, photoId) {
  if (!CONFIG_OK) return Promise.resolve();
  return rest("album_events", { method: "POST", prefer: "return=minimal", body: { album_id: albumId, event_type: type, photo_id: photoId || null } }).catch(function () {});
}
function configNotice() {
  return '<div class="notice">This site is not connected yet. The publishable key still needs to be added to <strong>config.js</strong> (SUPABASE_ANON_KEY). Nothing can load until that is done.</div>';
}

/* ---------- router ---------- */
function route() {
  overlayRoot.innerHTML = "";
  var hash = location.hash || "#/";
  var mAlbum = hash.match(/^#\/album\/(.+)$/);
  if (mAlbum) { renderAlbum(decodeURIComponent(mAlbum[1])); }
  else if (hash.indexOf("#/admin") === 0) { renderAdmin(); }
  else { renderHome(); }
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);

/* ---------- home ---------- */
function renderHome() {
  var cardsHtml = CONFIG_OK ? '<div class="loading">Loading albums…</div>' : "";
  app.innerHTML =
    '<section class="hero">' +
      '<div class="kicker">Evergreen Photography</div>' +
      '<h1>Your photos, delivered <em>like an album</em>,<br>not a folder.</h1>' +
      '<p>Mr. William photographs your day. Evergreen arranges it into a private album you can turn through, page by page, and keep.</p>' +
      '<div class="code-entry"><h2>Open your album</h2><p>Enter the album code Mr. William sent you, for example on WhatsApp.</p>' +
        '<form id="code-form" class="code-row"><input id="code-input" type="text" placeholder="Album code, e.g. amara-daniel" autocomplete="off" required>' +
        '<button class="btn" type="submit">Open</button></form></div>' +
    '</section>' +
    (CONFIG_OK ? "" : configNotice()) +
    '<div class="section-head"><h2>Published albums</h2><span>Tap to open</span></div>' +
    '<div id="home-albums" class="album-cards">' + cardsHtml + '</div>';

  document.getElementById("code-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var code = document.getElementById("code-input").value.trim().toLowerCase();
    if (code) location.hash = "#/album/" + encodeURIComponent(code);
  });

  if (!CONFIG_OK) { document.getElementById("home-albums").innerHTML = ""; return; }

  // Cover thumbnails: fetch published albums, then a cover photo per album (best effort).
  rest("albums?published=eq.true&select=id,title,album_code,cover_photo_id,created_at&order=created_at.desc").then(function (albums) {
    var box = document.getElementById("home-albums");
    if (!box) return;
    if (!albums.length) { box.innerHTML = '<div class="empty">No albums are published yet.</div>'; return; }
    box.innerHTML = albums.map(function (a) {
      return '<a class="album-card" href="#/album/' + encodeURIComponent(a.album_code) + '">' +
        '<div class="card-img" data-cover-for="' + esc(a.id) + '"></div>' +
        '<div class="card-body"><h3>' + esc(a.title) + '</h3><p>Private album · code ' + esc(a.album_code) + '</p></div></a>';
    }).join("");
    albums.forEach(function (a) {
      rest("photos?album_id=eq." + a.id + "&is_hidden=eq.false&select=external_url,is_cover,sort_order&order=sort_order.asc").then(function (photos) {
        var el = document.querySelector('[data-cover-for="' + a.id + '"]');
        if (!el || !photos.length) return;
        var cover = photos.filter(function (p) { return p.is_cover; })[0] || photos[0];
        if (cover && cover.external_url) el.innerHTML = '<img src="' + esc(cover.external_url) + '" alt="">';
      }).catch(function () {});
    });
  }).catch(function (err) {
    var box = document.getElementById("home-albums");
    if (box) box.innerHTML = '<div class="notice">Albums could not be loaded: ' + esc(err.message) + '</div>';
  });
}

/* ---------- album ---------- */
var storyTimer = null;
function stopStory() { if (storyTimer) { clearInterval(storyTimer); storyTimer = null; } }

function renderAlbum(code) {
  if (!CONFIG_OK) { app.innerHTML = configNotice(); return; }
  app.innerHTML = '<div class="loading">Opening your album…</div>';
  rest("albums?album_code=eq." + encodeURIComponent(code) + "&published=eq.true&select=*").then(function (rows) {
    if (!rows.length) { app.innerHTML = '<div class="empty">That album was not found, or it is not published yet.<br><br><a class="btn ghost" href="#/">Back to albums</a></div>'; return; }
    var album = rows[0];
    var flagKey = "evergreen_unlocked_" + code;
    var unlocked = false;
    try { unlocked = localStorage.getItem(flagKey) === "1"; } catch (e) {}
    if (unlocked) { loadAlbumContent(album); return; }
    // A signed-in admin (Mr. William) can always view his own albums without the client password.
    if (getAdminSession()) { loadAlbumContent(album); return; }
    // Detect open vs password: the RPC returns true for open albums with an empty password.
    rpcVerify(code, "").then(function (isOpen) {
      if (isOpen) { try { localStorage.setItem(flagKey, "1"); } catch (e) {} loadAlbumContent(album); }
      else { renderGate(album, flagKey); }
    });
  }).catch(function (err) {
    app.innerHTML = '<div class="notice">This album could not be loaded: ' + esc(err.message) + '</div>';
  });
}

function renderGate(album, flagKey) {
  app.innerHTML =
    '<div class="gate"><div class="kicker" style="letter-spacing:.3em;text-transform:uppercase;font-size:.72rem;color:var(--gold)">Private album</div>' +
    '<h2>' + esc(album.title) + '</h2><p>This album is protected with a password. Mr. William will have sent it with your link.</p>' +
    '<form id="gate-form"><div class="field"><label for="gate-pass">Album password</label>' +
    '<input id="gate-pass" type="password" autocomplete="off" required></div>' +
    '<button class="btn" type="submit" style="width:100%">Open album</button>' +
    '<div id="gate-error"></div></form></div>';
  document.getElementById("gate-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var pw = document.getElementById("gate-pass").value;
    rpcVerify(album.album_code, pw).then(function (ok) {
      if (ok) { try { localStorage.setItem(flagKey, "1"); } catch (err) {} loadAlbumContent(album); }
      else {
        logEvent(album.id, "password_failed");
        document.getElementById("gate-error").innerHTML = '<p class="error-text">That password is not right. Please check it and try again.</p>';
      }
    });
  });
}

function loadAlbumContent(album) {
  Promise.all([
    rest("chapters?album_id=eq." + album.id + "&select=*&order=sort_order.asc"),
    rest("photos?album_id=eq." + album.id + "&is_hidden=eq.false&select=*&order=sort_order.asc"),
    rest("projects?id=eq." + album.project_id + "&select=event_date,location,event_type").catch(function () { return []; })
  ]).then(function (res) {
    var chapters = res[0] || [], photos = res[1] || [], project = (res[2] || [])[0] || {};
    logEvent(album.id, "view");
    buildAlbumView(album, chapters, photos, project);
  }).catch(function (err) {
    app.innerHTML = '<div class="notice">Album photos could not be loaded: ' + esc(err.message) + '</div>';
  });
}

function buildAlbumView(album, chapters, photos, project) {
  var cover = photos.filter(function (p) { return p.is_cover; })[0] ||
              photos.filter(function (p) { return album.cover_photo_id && p.id === album.cover_photo_id; })[0] ||
              photos[0] || null;

  // Group photos by chapter, in chapter order; unchaptered photos go last under "The Album".
  var groups = chapters.map(function (c) {
    return { title: c.title, photos: photos.filter(function (p) { return p.chapter_id === c.id; }) };
  }).filter(function (g) { return g.photos.length; });
  var groupedIds = {};
  groups.forEach(function (g) { g.photos.forEach(function (p) { groupedIds[p.id] = 1; }); });
  var restPhotos = photos.filter(function (p) { return !groupedIds[p.id]; });
  if (restPhotos.length) groups.push({ title: "The Album", photos: restPhotos });
  if (!groups.length && photos.length) groups = [{ title: "The Album", photos: photos }];

  // Build book pages: cover, write-up, designed photo pages, thank-you.
  var pages = [];
  pages.push({ type: "cover" });
  if (album.write_up) pages.push({ type: "writeup" });
  groups.forEach(function (g) {
    var i = 0, pattern = [1, 2, 3, 2, 4, 1, 3]; var pi = 0; var first = true;
    while (i < g.photos.length) {
      var n = pattern[pi % pattern.length]; pi++;
      var slice = g.photos.slice(i, i + n); i += slice.length;
      pages.push({ type: slice.length === 1 ? "hero" : (slice.length === 2 ? "pair" : "collage"), photos: slice, chapter: g.title, chapterFirst: first });
      first = false;
    }
  });
  pages.push({ type: "thanks" });

  var state = { page: 0, mode: "book", faved: {} };

  function photoFigure(p, cls) {
    return '<figure class="photo ' + (cls || "") + '">' +
      '<img src="' + esc(p.external_url || "") + '" alt="' + esc(p.caption || "") + '" loading="lazy" data-lightbox="' + esc(p.id) + '">' +
      '<figcaption><span>' + esc(p.caption || "") + '</span><span class="photo-actions">' +
      '<button type="button" class="icon-btn" data-fav="' + esc(p.id) + '" aria-label="Save as favourite" title="Favourite">' + heartSvg() + '</button>' +
      '<button type="button" class="icon-btn" data-dl="' + esc(p.id) + '" aria-label="Download this photo" title="Download">' + downloadSvg() + '</button>' +
      '</span></figcaption></figure>';
  }

  function renderPage() {
    var pg = pages[state.page];
    var html = "";
    if (pg.type === "cover") {
      html = '<div class="cover">' + (cover ? '<img class="cover-img" src="' + esc(cover.external_url || "") + '" alt="">' : '') +
        '<div class="cover-shade"><div class="kicker">Evergreen Photography presents</div><h1>' + esc(album.title) + '</h1>' +
        (project.event_date ? '<div class="cover-date">' + fmtDate(project.event_date) + (project.location ? ' · ' + esc(project.location) : '') + '</div>' : '') +
        '<div class="cover-credit">Photography by Mr. William</div>' +
        '<button class="btn" id="open-album-btn" type="button">Open Album</button></div></div>';
    } else if (pg.type === "writeup") {
      html = '<div class="page-inner writeup-page"><div class="kicker">The Story</div><h2>' + esc(album.title) + '</h2>' +
        album.write_up.split(/\n+/).filter(Boolean).map(function (para) { return '<p>' + esc(para) + '</p>'; }).join("") +
        (cover ? '<img src="' + esc(cover.external_url || "") + '" alt="">' : '') + '</div>';
    } else if (pg.type === "thanks") {
      html = '<div class="page-inner thankyou-page"><div class="kicker" style="letter-spacing:.3em;text-transform:uppercase;font-size:.72rem;color:var(--gold)">With thanks</div>' +
        '<h2>Thank You</h2><p class="note-text">' + esc(album.thank_you_note || "Thank you for trusting Evergreen Photography with your memories. It was a pleasure to photograph your day.") + '</p>' +
        '<p style="color:var(--muted)">Photography by Mr. William · Evergreen Photography</p>' +
        '<div class="actions"><button class="btn" id="download-all-btn" type="button">Download All Photos</button></div>' +
        '<form id="note-form" class="note-form"><h3>Leave a note for Mr. William</h3>' +
        '<div class="field"><label for="note-name">Your name</label><input id="note-name" type="text"></div>' +
        '<div class="field"><label for="note-text">Your note</label><textarea id="note-text" rows="3" required></textarea></div>' +
        '<button class="btn small" type="submit">Send note</button><div id="note-result"></div></form></div>';
    } else {
      var head = pg.chapterFirst ? '<div class="chapter-head"><div class="rule"></div><h2>' + esc(pg.chapter) + '</h2><p>Chapter</p></div>' : "";
      var cls = pg.type === "hero" ? "layout-hero" : (pg.type === "pair" ? "layout-pair" : "layout-collage");
      html = '<div class="page-inner">' + head + '<div class="' + cls + '">' +
        pg.photos.map(function (p) { return photoFigure(p, "tile"); }).join("") + '</div></div>';
    }
    document.getElementById("album-body").innerHTML = html;
    document.getElementById("page-count").textContent = "Page " + (state.page + 1) + " of " + pages.length;
    wirePhotoActions();
    var openBtn = document.getElementById("open-album-btn");
    if (openBtn) openBtn.addEventListener("click", function () { if (state.page < pages.length - 1) { state.page++; renderPage(); window.scrollTo(0, 0); } });
    var dlAll = document.getElementById("download-all-btn");
    if (dlAll) dlAll.addEventListener("click", function () { downloadAll(photos, album.id); });
    var noteForm = document.getElementById("note-form");
    if (noteForm) noteForm.addEventListener("submit", submitNote);
  }

  function submitNote(e) {
    e.preventDefault();
    var name = document.getElementById("note-name").value.trim();
    var note = document.getElementById("note-text").value.trim();
    if (!note) return;
    rest("client_notes", { method: "POST", prefer: "return=minimal", body: { album_id: album.id, client_name: name || null, note: note } })
      .then(function () {
        logEvent(album.id, "note");
        document.getElementById("note-result").innerHTML = '<p class="success-text">Thank you. Your note has been sent to Mr. William.</p>';
        document.getElementById("note-text").value = "";
      })
      .catch(function (err) { document.getElementById("note-result").innerHTML = '<p class="error-text">Your note could not be sent: ' + esc(err.message) + '</p>'; });
  }

  function renderGrid() {
    document.getElementById("album-body").innerHTML = groups.map(function (g) {
      return '<div class="grid-chapter"><h3>' + esc(g.title) + '</h3><div class="grid-photos">' +
        g.photos.map(function (p) { return photoFigure(p); }).join("") + '</div></div>';
    }).join("") || '<div class="empty">No photos in this album yet.</div>';
    document.getElementById("page-count").textContent = photos.length + " photos";
    wirePhotoActions();
  }

  function wirePhotoActions() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-lightbox]"), function (img) {
      img.addEventListener("click", function () { openLightbox(photos, img.getAttribute("data-lightbox")); });
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-fav]"), function (btn) {
      var id = btn.getAttribute("data-fav");
      if (state.faved[id]) btn.classList.add("faved");
      btn.addEventListener("click", function () {
        if (state.faved[id]) return;
        state.faved[id] = 1; btn.classList.add("faved");
        rest("favorites", { method: "POST", prefer: "return=minimal", body: { album_id: album.id, photo_id: id } }).catch(function () {});
        logEvent(album.id, "favorite", id);
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-dl]"), function (btn) {
      btn.addEventListener("click", function () {
        var p = photos.filter(function (x) { return x.id === btn.getAttribute("data-dl"); })[0];
        if (p && p.external_url) { downloadOne(p.external_url); logEvent(album.id, "download", p.id); }
      });
    });
  }

  function setMode(mode) {
    state.mode = mode;
    Array.prototype.forEach.call(document.querySelectorAll(".mode-switch button"), function (b) {
      b.classList.toggle("active", b.getAttribute("data-mode") === mode);
    });
    var nav = document.getElementById("book-nav");
    if (mode === "book") { nav.style.display = ""; renderPage(); }
    else if (mode === "grid") { nav.style.display = "none"; renderGrid(); }
    else if (mode === "story") { nav.style.display = ""; renderPage(); openStory(photos); }
  }

  app.innerHTML =
    '<div class="album-topbar"><span class="album-name">' + esc(album.title) + '</span>' +
    '<div class="mode-switch"><button type="button" data-mode="book" class="active">Book</button>' +
    '<button type="button" data-mode="grid">Grid</button><button type="button" data-mode="story">Story</button></div>' +
    '<button class="btn ghost small" id="copy-link-btn" type="button">Copy Link</button></div>' +
    '<div id="album-body"></div>' +
    '<div class="book-nav" id="book-nav"><button class="btn ghost small" id="prev-btn" type="button">Previous</button>' +
    '<span class="page-count" id="page-count"></span><button class="btn ghost small" id="next-btn" type="button">Next</button></div>';

  document.getElementById("copy-link-btn").addEventListener("click", function () { copyText(albumLink(album.album_code), this); });
  document.getElementById("prev-btn").addEventListener("click", function () { if (state.page > 0) { state.page--; renderPage(); window.scrollTo(0, 0); } });
  document.getElementById("next-btn").addEventListener("click", function () { if (state.page < pages.length - 1) { state.page++; renderPage(); window.scrollTo(0, 0); } });
  Array.prototype.forEach.call(document.querySelectorAll(".mode-switch button"), function (b) {
    b.addEventListener("click", function () { setMode(b.getAttribute("data-mode")); });
  });
  renderPage();
}

function downloadAll(photos, albumId) {
  var withUrl = photos.filter(function (p) { return p.external_url; });
  withUrl.forEach(function (p, i) { setTimeout(function () { downloadOne(p.external_url); }, i * 700); });
  if (albumId) logEvent(albumId, "download");
}

/* ---------- overlays: lightbox + story ---------- */
function overlayShell(caption) {
  overlayRoot.innerHTML =
    '<div class="overlay"><div class="overlay-bar"><span class="caption">' + esc(caption || "") + '</span>' +
    '<span><button class="overlay-btn" data-ov="fav">Favourite</button> <button class="overlay-btn" data-ov="dl">Download</button> ' +
    '<button class="overlay-btn" data-ov="close">Close</button></span></div>' +
    '<img class="stage" src="" alt=""><button class="overlay-nav prev" data-ov="prev" aria-label="Previous photo">&#8249;</button>' +
    '<button class="overlay-nav next" data-ov="next" aria-label="Next photo">&#8250;</button>' +
    '<div class="story-progress"></div></div>';
  return overlayRoot.firstElementChild;
}
function closeOverlay() { stopStory(); overlayRoot.innerHTML = ""; }

function openLightbox(photos, startId) {
  var list = photos.filter(function (p) { return p.external_url; });
  var idx = Math.max(0, list.findIndex(function (p) { return p.id === startId; }));
  var el = overlayShell("");
  function show() {
    var p = list[idx]; if (!p) return;
    el.querySelector("img.stage").src = p.external_url;
    el.querySelector(".caption").textContent = p.caption || "";
    el.querySelector(".story-progress").textContent = (idx + 1) + " / " + list.length;
    el.querySelector('[data-ov="dl"]').onclick = function () { downloadOne(p.external_url); };
    el.querySelector('[data-ov="fav"]').onclick = function () {
      rest("favorites", { method: "POST", prefer: "return=minimal", body: { album_id: p.album_id, photo_id: p.id } }).catch(function () {});
    };
  }
  el.querySelector('[data-ov="close"]').onclick = closeOverlay;
  el.querySelector('[data-ov="prev"]').onclick = function () { idx = (idx - 1 + list.length) % list.length; show(); };
  el.querySelector('[data-ov="next"]').onclick = function () { idx = (idx + 1) % list.length; show(); };
  show();
}

function openStory(photos) {
  var list = photos.filter(function (p) { return p.external_url; });
  if (!list.length) return;
  var idx = 0, paused = false;
  var el = overlayShell("");
  el.querySelector('[data-ov="fav"]').textContent = "Pause";
  function show() {
    var p = list[idx];
    el.querySelector("img.stage").src = p.external_url;
    el.querySelector(".caption").textContent = p.caption || "";
    el.querySelector(".story-progress").textContent = "Story · " + (idx + 1) + " / " + list.length + (paused ? " · Paused" : "");
  }
  function advance() { idx = (idx + 1) % list.length; show(); }
  stopStory();
  storyTimer = setInterval(function () { if (!paused) advance(); }, 4000);
  el.querySelector('[data-ov="close"]').onclick = closeOverlay;
  el.querySelector('[data-ov="prev"]').onclick = function () { idx = (idx - 1 + list.length) % list.length; show(); };
  el.querySelector('[data-ov="next"]').onclick = function () { advance(); };
  el.querySelector('[data-ov="fav"]').onclick = function (e) { paused = !paused; e.target.textContent = paused ? "Play" : "Pause"; show(); };
  el.querySelector('[data-ov="dl"]').onclick = function () { downloadOne(list[idx].external_url); };
  show();
}

/* ---------- admin ---------- */
function renderAdmin() {
  var s = adminSession();
  if (!s) { renderAdminLogin(); return; }
  app.innerHTML = '<div class="admin-wrap"><div class="loading">Loading dashboard…</div></div>';
  var t = s.access_token;
  Promise.all([
    rest("projects?select=*&order=created_at.desc", { token: t }).catch(function () { return []; }),
    rest("albums?select=*&order=created_at.desc", { token: t }).catch(function () { return []; }),
    rest("photos?select=id", { token: t, count: true, prefer: "count=exact" }).catch(function () { return { total: 0 }; })
  ]).then(function (res) {
    var projects = res[0] || [], albums = res[1] || [], photoCount = (res[2] && res[2].total) || 0;
    var projName = {};
    projects.forEach(function (p) { projName[p.id] = p.client_name; });

    app.innerHTML = '<div class="admin-wrap">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px"><h1 style="font-size:2rem">Admin</h1>' +
      '<span style="color:var(--muted);font-size:.9rem">' + esc(s.email || "") + ' &nbsp;<button class="btn ghost small" id="logout-btn" type="button">Sign out</button></span></div>' +
      '<div class="stat-row"><div class="stat"><div class="num">' + projects.length + '</div><div class="lbl">Projects</div></div>' +
      '<div class="stat"><div class="num">' + albums.length + '</div><div class="lbl">Albums</div></div>' +
      '<div class="stat"><div class="num">' + albums.filter(function (a) { return a.published; }).length + '</div><div class="lbl">Published</div></div>' +
      '<div class="stat"><div class="num">' + photoCount + '</div><div class="lbl">Photos</div></div></div>' +

      '<div class="admin-card"><h2>Projects</h2><p class="sub">One project per client or event.</p>' +
      (projects.length ? '<table class="admin-table"><tr><th>Client</th><th>Event</th><th>Date</th><th>Status</th></tr>' +
        projects.map(function (p) { return '<tr><td>' + esc(p.client_name) + '</td><td>' + esc(p.event_type || "") + '</td><td>' + fmtDate(p.event_date) + '</td><td><span class="pill">' + esc(p.status || "draft") + '</span></td></tr>'; }).join("") + '</table>'
        : '<p class="sub">No projects yet. Create the first one below.</p>') + '</div>' +

      '<div class="admin-card"><h2>New project</h2><p class="sub">For a new client or event.</p>' +
      '<form id="project-form"><div class="grid-2">' +
      '<div class="field"><label>Client name</label><input id="np-client" required></div>' +
      '<div class="field"><label>Event type</label><input id="np-type" placeholder="Wedding, Portrait, Birthday…"></div>' +
      '<div class="field"><label>Event date</label><input id="np-date" type="date"></div>' +
      '<div class="field"><label>Location</label><input id="np-location"></div></div>' +
      '<button class="btn small" type="submit">Create project</button><div id="project-result"></div></form></div>' +

      '<div class="admin-card"><h2>Albums</h2><p class="sub">Share a link, or send it on WhatsApp.</p>' +
      (albums.length ? '<table class="admin-table"><tr><th>Album</th><th>Client</th><th>Sharing</th></tr>' +
        albums.map(function (a) {
          var link = albumLink(a.album_code);
          var wa = "https://wa.me/?text=" + encodeURIComponent("Hello, your photos are ready. Here is your album: " + link);
          return '<tr><td><strong>' + esc(a.title) + '</strong><br><span style="color:var(--muted)">' + esc(a.album_code) + '</span>' +
            '<div class="row-actions"><a href="#/album/' + encodeURIComponent(a.album_code) + '">Open</a>' +
            '<button type="button" data-copy="' + esc(link) + '">Copy link</button>' +
            '<a href="' + wa + '" target="_blank" rel="noopener">WhatsApp</a></div></td>' +
            '<td>' + esc(projName[a.project_id] || "") + '</td>' +
            '<td><span class="pill' + (a.published ? "" : " off") + '">' + (a.published ? "Published" : "Draft") + '</span></td></tr>';
        }).join("") + '</table>' : '<p class="sub">No albums yet.</p>') + '</div>' +

      '<div class="admin-card"><h2>New album</h2><p class="sub">Under one of the projects above. The album code is the last part of the client link.</p>' +
      '<form id="album-form"><div class="grid-2">' +
      '<div class="field"><label>Project</label><select id="na-project" required>' +
        projects.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.client_name) + '</option>'; }).join("") + '</select></div>' +
      '<div class="field"><label>Album title</label><input id="na-title" required placeholder="Amara and Daniel"></div>' +
      '<div class="field"><label>Album code</label><input id="na-code" required placeholder="amara-daniel"></div>' +
      '<div class="field"><label>&nbsp;</label><label class="check-field"><input type="checkbox" id="na-published"> Published (clients can open it)</label></div></div>' +
      '<button class="btn small" type="submit">Create album</button><div id="album-result"></div></form></div>' +
      '</div>';

    document.getElementById("logout-btn").addEventListener("click", function () {
      try { localStorage.removeItem("evergreen_admin_session"); } catch (e) {}
      renderAdmin();
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-copy]"), function (b) {
      b.addEventListener("click", function () { copyText(b.getAttribute("data-copy"), b); });
    });
    document.getElementById("project-form").addEventListener("submit", function (e) {
      e.preventDefault();
      rest("projects", { method: "POST", token: t, prefer: "return=minimal", body: {
        client_name: document.getElementById("np-client").value.trim(),
        event_type: document.getElementById("np-type").value.trim() || null,
        event_date: document.getElementById("np-date").value || null,
        location: document.getElementById("np-location").value.trim() || null
      }}).then(function () { renderAdmin(); })
        .catch(function (err) { document.getElementById("project-result").innerHTML = '<p class="error-text">Could not create the project: ' + esc(err.message) + '</p>'; });
    });
    document.getElementById("album-form").addEventListener("submit", function (e) {
      e.preventDefault();
      rest("albums", { method: "POST", token: t, prefer: "return=minimal", body: {
        project_id: document.getElementById("na-project").value,
        title: document.getElementById("na-title").value.trim(),
        album_code: document.getElementById("na-code").value.trim().toLowerCase(),
        published: document.getElementById("na-published").checked
      }}).then(function () { renderAdmin(); })
        .catch(function (err) { document.getElementById("album-result").innerHTML = '<p class="error-text">Could not create the album: ' + esc(err.message) + '</p>'; });
    });
  });
}

function renderAdminLogin() {
  app.innerHTML = '<div class="admin-wrap"><div class="admin-card" style="max-width:480px;margin:40px auto">' +
    '<h2>Admin sign in</h2><p class="sub">For Mr. William only. Clients never need an account: they open their album link.</p>' +
    (CONFIG_OK ? "" : configNotice()) +
    '<form id="login-form"><div class="field"><label for="login-email">Email</label><input id="login-email" type="email" required autocomplete="username"></div>' +
    '<div class="field"><label for="login-pass">Password</label><input id="login-pass" type="password" required autocomplete="current-password"></div>' +
    '<button class="btn" type="submit" style="width:100%">Sign in</button><div id="login-error"></div></form></div></div>';
  document.getElementById("login-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var email = document.getElementById("login-email").value.trim();
    var password = document.getElementById("login-pass").value;
    fetch(SUPABASE_URL + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: { "apikey": ANON_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ email: email, password: password })
    }).then(function (r) { return r.json().then(function (data) { return { ok: r.ok, data: data }; }); })
      .then(function (res) {
        if (!res.ok || !res.data.access_token) {
          document.getElementById("login-error").innerHTML = '<p class="error-text">Sign in failed. Please check the email and password. Note: if no admin user has been created yet in Supabase Auth for Evergreen, no login will work until that user is created.</p>';
          return;
        }
        try { localStorage.setItem("evergreen_admin_session", JSON.stringify({ access_token: res.data.access_token, email: email, expires_at: Date.now() + (res.data.expires_in || 3600) * 1000 })); } catch (err) {}
        renderAdmin();
      })
      .catch(function () {
        document.getElementById("login-error").innerHTML = '<p class="error-text">Sign in could not reach Supabase. Note: if no admin user has been created yet in Supabase Auth for Evergreen, no login will work until that user is created.</p>';
      });
  });
}

route();
