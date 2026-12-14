"use strict";
/* Evergreen Photography — plain JS client for Supabase REST + Auth */

var CFG = window.EVERGREEN_CONFIG || {};
var SUPABASE_URL = (CFG.SUPABASE_URL || "").replace(/\/$/, "");
var ANON_KEY = CFG.SUPABASE_ANON_KEY || "";
var CONFIG_OK = ANON_KEY && ANON_KEY !== "PASTE_PUBLISHABLE_KEY";
// Optional WhatsApp number for the password gate's help button (digits only).
var WHATSAPP_NUMBER = String(CFG.WHATSAPP_NUMBER || "").replace(/\D/g, "");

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
function isNarrowScreen() {
  try { return !!(window.matchMedia && window.matchMedia("(max-width: 640px)").matches); } catch (e) { return false; }
}
/* Smaller, faster variants for slow connections. Unsplash URLs are resized
   via their w=/q= params; Supabase public-storage URLs are resized via the
   storage render endpoint (/render/image/public/ + width/quality params,
   ~5x smaller than the originals). Every other URL passes through
   untouched. Full-size originals are still used for the lightbox and
   downloads, which read external_url directly. */
function imgUrl(url, width) {
  if (!url) return url || "";
  var w = width || 1200;
  if (url.indexOf("images.unsplash.com") !== -1) {
    var q = w <= 900 ? 70 : 80;
    var out = url;
    if (/[?&]w=\d+/.test(out)) out = out.replace(/([?&]w=)\d+/, "$1" + w);
    else out += (out.indexOf("?") === -1 ? "?w=" : "&w=") + w;
    if (/[?&]q=\d+/.test(out)) out = out.replace(/([?&]q=)\d+/, "$1" + q);
    else out += "&q=" + q;
    return out;
  }
  if (url.indexOf("/storage/v1/object/public/") !== -1) {
    var sq = w <= 700 ? 70 : 80;
    var sb = url.replace("/storage/v1/object/public/", "/storage/v1/render/image/public/");
    /* This render endpoint CROPS to the requested box (cover) when only a
       width is given — width alone returns a centre slice at full height.
       A square box with resize=contain scales the whole photo, aspect
       intact, long edge = w. Never request width without height+contain. */
    if (/[?&]width=\d+/.test(sb)) sb = sb.replace(/([?&]width=)\d+/, "$1" + w);
    else sb += (sb.indexOf("?") === -1 ? "?width=" : "&width=") + w;
    if (/[?&]height=\d+/.test(sb)) sb = sb.replace(/([?&]height=)\d+/, "$1" + w);
    else sb += "&height=" + w;
    if (/[?&]resize=\w+/.test(sb)) sb = sb.replace(/([?&]resize=)\w+/, "$1contain");
    else sb += "&resize=contain";
    if (/[?&]quality=\d+/.test(sb)) sb = sb.replace(/([?&]quality=)\d+/, "$1" + sq);
    else sb += "&quality=" + sq;
    return sb;
  }
  return url;
}
function shareOrCopy(text, btn) {
  if (navigator.share) {
    navigator.share({ title: "Evergreen Photography", url: text }).catch(function () { copyText(text, btn); });
  } else { copyText(text, btn); }
}
function heartSvg() {
  return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 20.5C7 16.5 3.5 13.2 3.5 9.6 3.5 7 5.4 5 7.9 5c1.6 0 3.2.9 4.1 2.3C12.9 5.9 14.5 5 16.1 5c2.5 0 4.4 2 4.4 4.6 0 3.6-3.5 6.9-8.5 10.9z"/></svg>';
}
function downloadSvg() {
  return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14"/></svg>';
}
function shareSvg() {
  return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 15V4.2m0 0L8.2 8M12 4.2L15.8 8"/><path d="M5 12.5V19a1.5 1.5 0 001.5 1.5h11A1.5 1.5 0 0019 19v-6.5"/></svg>';
}
/* Bottom-bar icons (phone album navigation): thin outline glyphs in
   the same hand as the heart/download marks above. */
function bookTabSvg() {
  return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 6.2C10.3 4.8 8.2 4.2 5.7 4.2H4v13.6h1.7c2.5 0 4.6.6 6.3 2 1.7-1.4 3.8-2 6.3-2H20V4.2h-1.7c-2.5 0-4.6.6-6.3 2z"/><path d="M12 6.2v13.6"/></svg>';
}
function galleryTabSvg() {
  return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><circle cx="9" cy="9.8" r="1.5"/><path d="M4 17.8l4.6-4.1 3.4 3 3-2.6 5 4.4"/></svg>';
}
function storyTabSvg() {
  return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M10.3 8.7l5 3.3-5 3.3z" fill="currentColor" stroke="none"/></svg>';
}
function copyText(text, btn) {
  function done() { if (btn) { var o = btn.textContent; btn.textContent = "Copied"; setTimeout(function () { btn.textContent = o; }, 1600); } }
  function fallback() {
    // No popups: some in-app browsers (WhatsApp) block window.prompt.
    try {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand && document.execCommand("copy");
      ta.remove();
      if (ok) { done(); return; }
    } catch (e) {}
    if (btn) { var o2 = btn.textContent; btn.textContent = text; setTimeout(function () { btn.textContent = o2; }, 4000); }
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, fallback);
  } else { fallback(); }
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
function saveAdminSession(s) {
  try { localStorage.setItem("evergreen_admin_session", JSON.stringify(s)); } catch (e) {}
}
function clearAdminSession() {
  try { localStorage.removeItem("evergreen_admin_session"); } catch (e) {}
}
/* One-shot flag: when a session dies of old age, the login screen explains
   why — once — instead of the admin silently showing an empty studio. */
var sessionExpiredNotice = false;
function expireAdminSession() {
  clearAdminSession();
  sessionExpiredNotice = true;
  renderAdminLogin();
}
function refreshAdminSession(s) {
  return fetch(SUPABASE_URL + "/auth/v1/token?grant_type=refresh_token", {
    method: "POST",
    headers: { "apikey": ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: s.refresh_token })
  }).then(function (r) { return r.json().then(function (data) { return { ok: r.ok, data: data }; }); })
    .then(function (res) {
      if (!res.ok || !res.data.access_token) return false;
      saveAdminSession({
        access_token: res.data.access_token,
        refresh_token: res.data.refresh_token || s.refresh_token,
        email: s.email,
        expires_at: Date.now() + (res.data.expires_in || 3600) * 1000
      });
      return true;
    })
    .catch(function () { return false; });
}
/* Access tokens live about an hour. Before any admin data loads, renew a
   token that is expired or about to expire using the stored refresh_token.
   Resolves true when a usable session exists; on unrecoverable expiry it
   clears the session, shows the login screen with the expiry notice, and
   resolves false. */
function ensureAdminSession() {
  var s = adminSession();
  if (!s) return Promise.resolve(false);
  if (s.expires_at && s.expires_at - Date.now() > 120000) return Promise.resolve(true);
  if (s.refresh_token) {
    return refreshAdminSession(s).then(function (ok) {
      if (ok) return true;
      expireAdminSession();
      return false;
    });
  }
  expireAdminSession();
  return Promise.resolve(false);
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
  document.body.classList.toggle("admin-mode", hash.indexOf("#/admin") === 0);
  document.body.classList.toggle("immersive", hash.indexOf("#/album") === 0 || hash.indexOf("#/admin") === 0);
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
        if (cover && cover.external_url) el.innerHTML = '<img src="' + esc(imgUrl(cover.external_url, 600)) + '" alt="" loading="lazy" decoding="async">';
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
    if (adminSession()) { loadAlbumContent(album); return; }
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
    '<div class="gate-wrap"><div class="gate"><div class="gate-kicker">Evergreen Photography</div>' +
    '<h2>' + esc(album.title) + '</h2><p>This album is private. Enter the password your photographer gave you.</p>' +
    '<form id="gate-form"><div class="field"><label for="gate-pass">Album password</label>' +
    '<div class="gate-pass-row"><input id="gate-pass" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false" required>' +
    '<button type="button" class="gate-toggle" id="gate-toggle" aria-label="Show password" aria-pressed="false">Show</button></div></div>' +
    '<button class="btn gate-submit" type="submit">Open album</button>' +
    '<div id="gate-error" aria-live="polite"></div></form></div></div>';
  var gatePass = document.getElementById("gate-pass");
  var gateToggle = document.getElementById("gate-toggle");
  gateToggle.addEventListener("click", function () {
    var show = gatePass.type === "password";
    gatePass.type = show ? "text" : "password";
    gateToggle.textContent = show ? "Hide" : "Show";
    gateToggle.setAttribute("aria-label", show ? "Hide password" : "Show password");
    gateToggle.setAttribute("aria-pressed", show ? "true" : "false");
    gatePass.focus();
  });
  document.getElementById("gate-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var pw = document.getElementById("gate-pass").value;
    rpcVerify(album.album_code, pw).then(function (ok) {
      if (ok) { try { localStorage.setItem(flagKey, "1"); } catch (err) {} loadAlbumContent(album); }
      else {
        logEvent(album.id, "password_failed");
        var help = '<p class="error-text">That password did not match. Passwords are case-sensitive, so check capital letters, then try again.</p>' +
          '<p class="gate-help">Still stuck? Ask Mr. William for the password — he can also switch this album to an open link for you.</p>';
        if (WHATSAPP_NUMBER) {
          var waText = encodeURIComponent("Hello Mr. William, I am trying to open the album \u201C" + album.title + "\u201D and my password is not working. Could you help me?");
          help += '<a class="btn ghost gate-wa" href="https://wa.me/' + WHATSAPP_NUMBER + "?text=" + waText + '" target="_blank" rel="noopener">Ask on WhatsApp</a>';
        }
        document.getElementById("gate-error").innerHTML = help;
      }
    });
  });
}

/* ----- book layouts: the page templates -----
   A saved design lives on albums.book_layout as
   [{layout:"pair-portrait", photos:["<photo-id>", ...]}, ...] and covers
   photo pages only; cover, write-up and thank-you stay system pages.
   Slots have fixed shapes per template; photos cover-crop into them. */
var BOOK_LAYOUTS = {
  "full-bleed": { name: "Full bleed", slots: 1 },
  "full-landscape": { name: "Full landscape", slots: 1 },
  "full-portrait": { name: "Full portrait", slots: 1 },
  "pair-portrait": { name: "Pair · Portrait", slots: 2 },
  "pair-landscape": { name: "Pair · Landscape", slots: 2 },
  "hero-mix": { name: "Hero + Two", slots: 3 },
  "trio": { name: "Trio", slots: 3 },
  "text-photo": { name: "Text + Photo", slots: 1 }
};
var BOOK_LAYOUT_ORDER = ["full-bleed", "full-landscape", "full-portrait", "pair-portrait", "pair-landscape", "hero-mix", "trio", "text-photo"];
/* ----- book sizes -----
   The admin picks the book's page shape (albums.book_size); the client
   book then presents every page in that one fixed shape, the way Canva
   fixes a design's dimensions. ratio = width/height of ONE page. */
var BOOK_SIZES = {
  "square": { name: "Square 1:1", ratio: 1, ar: "1/1" },
  "portrait-45": { name: "Portrait 4×5", ratio: 0.8, ar: "4/5" },
  "portrait-34": { name: "Portrait 3×4", ratio: 0.75, ar: "3/4" },
  "landscape-54": { name: "Landscape 5×4", ratio: 1.25, ar: "5/4" },
  "landscape-32": { name: "Landscape 3×2", ratio: 1.5, ar: "3/2" }
};
var BOOK_SIZE_ORDER = ["square", "portrait-45", "portrait-34", "landscape-54", "landscape-32"];
function bookSizeOf(album) { return (album && BOOK_SIZES[album.book_size]) ? album.book_size : "portrait-45"; }
/* ----- cover styles -----
   The cover page has three named treatments: Framed (the original
   Editorial Light title page), Full-bleed (the photo fills the cover
   page, title overlaid on a scrim) and Classic (a smaller print, a
   larger title block). The choice is stored in the book_layout
   envelope (see layoutPagesOf), so it travels with the design and
   needs no column of its own. */
var COVER_STYLES = {
  "framed": { name: "Framed" },
  "bleed": { name: "Full-bleed" },
  "classic": { name: "Classic" }
};
var COVER_STYLE_ORDER = ["framed", "bleed", "classic"];
/* ----- cover colours -----
   The book's cloth colour is an admin design choice, picked from a
   curated row of swatches in the Book Designer. Each swatch defines
   the whole palette by hand (never computed): the board colour, a
   deeper tone for the spine, edges and endpaper family, the title
   text colour that reads on the board, and a foil accent. The choice
   is stored as `color` in the book_layout envelope, next to `cover`,
   so it needs no column of its own; no envelope / no key = Evergreen,
   exactly as every album has always looked. The values reach the book
   as CSS vars (--board, --board-deep, --board-ink, --board-accent,
   --endpaper) set on the book root — see boardVarDecls. Evergreen
   itself emits no vars, so the default book keeps the theme's own
   board colour in light and dark alike. */
var COVER_COLORS = {
  "evergreen": { name: "Evergreen", board: "#1d3b2a", deep: "#132a1e", ink: "#f4efe3", accent: "#c9a24b", endpaper: "#173324" },
  "navy": { name: "Midnight Navy", board: "#1d2c47", deep: "#121e33", ink: "#eef0f6", accent: "#c9a24b", endpaper: "#152238" },
  "charcoal": { name: "Charcoal", board: "#34343a", deep: "#222227", ink: "#f0eee9", accent: "#c9a24b", endpaper: "#26262c" },
  "burgundy": { name: "Burgundy", board: "#5e2129", deep: "#40151c", ink: "#f7ece4", accent: "#d9b26a", endpaper: "#4c1a21" },
  "ivory": { name: "Ivory", board: "#ece4cf", deep: "#d8cca9", ink: "#22301f", accent: "#8a6d2f", endpaper: "#4f4433" },
  "black": { name: "Black", board: "#17171a", deep: "#0b0b0d", ink: "#f2f0ea", accent: "#c9a24b", endpaper: "#101013" },
  "dusty-blue": { name: "Dusty Blue", board: "#5b7186", deep: "#41576a", ink: "#f4f6f7", accent: "#e6c87a", endpaper: "#3d5266" }
};
var COVER_COLOR_ORDER = ["evergreen", "navy", "charcoal", "burgundy", "ivory", "black", "dusty-blue"];
function bookCoverColor(album) {
  var raw = album && album.book_layout;
  if (raw && typeof raw === "object" && !Array.isArray(raw) && COVER_COLORS[raw.color]) return raw.color;
  return "evergreen";
}
/* book_layout is either the plain array of page entries (the original
   shape) or an envelope {pages: [...], cover: "bleed"} used when a
   cover style is saved with the design. Every reader unwraps through
   here, so old albums keep working untouched. */
function layoutPagesOf(raw) {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw.pages;
  return raw;
}
function bookCoverStyle(album) {
  var raw = album && album.book_layout;
  if (raw && typeof raw === "object" && !Array.isArray(raw) && COVER_STYLES[raw.cover]) return raw.cover;
  return "framed";
}
function bookPageRatio(album) { return BOOK_SIZES[bookSizeOf(album)].ratio; }
function fmtRatio(n) { return String(Math.round(n * 1000) / 1000); }
/* Per-photo crop adjustment inside a designed page: x/y are percent
   offsets (-50..50), s is zoom (1..3). One transform string builder is
   shared by the client book and the designer preview, so the crop the
   admin makes is exactly the crop clients see. */
function clampNum(v, lo, hi) {
  v = typeof v === "number" ? v : parseFloat(v);
  if (!isFinite(v)) return null;
  return Math.min(hi, Math.max(lo, v));
}
function round2(v) { return Math.round(v * 100) / 100; }
function adjustTransform(a) {
  if (!a) return "";
  return "translate(" + a.x + "%, " + a.y + "%) scale(" + a.s + ")";
}
/* Validate an adjust map against the photo ids actually on a page:
   entries for other photos are dropped, values are clamped, and the
   identity adjustment (0, 0, 1) is dropped as a no-op. Returns null
   when nothing remains. */
function cleanAdjustMap(raw, idsOnPage) {
  if (!raw || typeof raw !== "object") return null;
  var out = {};
  Object.keys(raw).forEach(function (id) {
    if (idsOnPage.indexOf(id) === -1) return;
    var a = raw[id];
    if (!a || typeof a !== "object") return;
    var x = clampNum(a.x, -50, 50), y = clampNum(a.y, -50, 50), s = clampNum(a.s, 1, 3);
    if (x === null || y === null || s === null) return;
    x = round2(x); y = round2(y); s = round2(s);
    if (x === 0 && y === 0 && s === 1) return;
    out[id] = { x: x, y: y, s: s };
  });
  return Object.keys(out).length ? out : null;
}
/* Shape of each slot, for the designer's crop warnings. "any" never warns. */
var BOOK_SLOT_SHAPES = {
  "full-bleed": ["any"],
  "full-landscape": ["wide"],
  "full-portrait": ["tall"],
  "pair-portrait": ["tall", "tall"],
  "pair-landscape": ["wide", "wide"],
  "hero-mix": ["wide", "any", "any"],
  "trio": ["tall", "wide", "wide"],
  "text-photo": ["any"]
};
function photoOrientation(p) {
  return (p && p.width && p.height && p.height > p.width) ? "portrait" : "landscape";
}
function slotMismatch(layout, slotIdx, photo) {
  var shape = (BOOK_SLOT_SHAPES[layout] || [])[slotIdx];
  if (!shape || shape === "any" || !photo) return false;
  var o = photoOrientation(photo);
  return (shape === "wide" && o === "portrait") || (shape === "tall" && o === "landscape");
}

/* Resolve a saved book_layout into client book pages. Returns null when
   there is no saved design (the caller then auto-groups as before). Ids
   that no longer resolve to a visible photo are skipped, and a page with
   no photos left is skipped entirely. A chapter divider opens a layout
   page when its first photo's chapter differs from the previous page's. */
function resolveLayoutPages(album, chapters, photos) {
  var raw = layoutPagesOf(album.book_layout);
  if (!Array.isArray(raw) || !raw.length) return null;
  var byId = {};
  photos.forEach(function (p) { byId[p.id] = p; });
  var chapTitle = {};
  (chapters || []).forEach(function (c) { chapTitle[c.id] = c.title; });
  function chapterOf(p) { return (p.chapter_id && chapTitle[p.chapter_id]) || "The Album"; }
  var out = [], prevChapter = null;
  raw.forEach(function (entry) {
    if (!entry || !BOOK_LAYOUTS[entry.layout] || !Array.isArray(entry.photos)) return;
    var resolved = entry.photos.map(function (id) { return byId[id]; }).filter(Boolean);
    if (!resolved.length) return;
    var ch = chapterOf(resolved[0]);
    var pg = { type: "layout", layout: entry.layout, photos: resolved, chapter: ch, chapterFirst: ch !== prevChapter, adjust: cleanAdjustMap(entry.adjust, resolved.map(function (p) { return p.id; })) };
    var txt = cleanPageText(entry.text);
    if (txt) pg.text = txt;
    out.push(pg);
    prevChapter = ch;
  });
  return out;
}

/* The words on a Text + Photo page: plain text, trimmed, capped.
   Shared by the client resolver, the designer sanitizer and Save. */
function cleanPageText(raw) {
  if (typeof raw !== "string") return "";
  return raw.replace(/\s+\n/g, "\n").trim().slice(0, 600);
}

/* Auto-design: group visible photos (in sort order) into layout pages.
   Rules, applied per chapter run so a page never mixes chapters:
   - the widest landscape of a run of 5+ photos becomes a full-bleed
     page of its own (at most one per run, never two in a row)
   - two consecutive portraits -> pair-portrait; a lone portrait -> full-portrait
   - the first landscape of a chapter, when at least two more photos follow
     in the run -> hero-mix (the chapter's feature page)
   - two consecutive landscapes -> pair-landscape; a lone landscape -> full-landscape
   - exactly three photos left in the run with mixed orientations -> trio
     when a portrait leads (it takes the tall slot), or hero-mix when a
     landscape leads and it is the chapter's first landscape
   Square photos count as landscape. Deterministic: same input, same book. */
function autoDesignBook(photos, chapters) {
  var runs = [], byChapter = {}, loose = [];
  (chapters || []).forEach(function (c) { byChapter[c.id] = []; });
  (photos || []).forEach(function (p) {
    if (p.chapter_id && byChapter[p.chapter_id]) byChapter[p.chapter_id].push(p);
    else loose.push(p);
  });
  (chapters || []).forEach(function (c) { if (byChapter[c.id].length) runs.push(byChapter[c.id]); });
  if (loose.length) runs.push(loose);
  if (!runs.length && photos && photos.length) runs = [photos.slice()];
  var pages = [];
  runs.forEach(function (run) { designRun(run, pages); });
  return pages;
}
function designRun(run, pages) {
  var i = 0, firstLandscape = true;
  function ids(list) { return list.map(function (p) { return p.id; }); }
  /* One full-bleed page per chapter run, used sparingly: the widest
     landscape (aspect at least 1.4) in a run of five or more photos
     gets a page entirely to itself, edge to edge. Never two in a row —
     the check against the last pushed page also covers the seam
     between two chapter runs. */
  var bleedId = null;
  if (run.length >= 5) {
    var bestAr = 0;
    run.forEach(function (p) {
      if (photoOrientation(p) !== "landscape") return;
      var ar = (p.width && p.height) ? p.width / p.height : 1.5;
      if (ar > bestAr) { bestAr = ar; bleedId = p.id; }
    });
    if (bestAr < 1.4) bleedId = null;
  }
  while (i < run.length) {
    if (bleedId && run[i].id === bleedId && !(pages.length && pages[pages.length - 1].layout === "full-bleed")) {
      pages.push({ layout: "full-bleed", photos: [run[i].id] });
      firstLandscape = false;
      i += 1;
      continue;
    }
    var rem = run.length - i;
    if (rem === 3) {
      var os = [photoOrientation(run[i]), photoOrientation(run[i + 1]), photoOrientation(run[i + 2])];
      var mixed = os.indexOf("portrait") !== -1 && os.indexOf("landscape") !== -1;
      if (mixed && os[0] === "portrait") {
        pages.push({ layout: "trio", photos: ids(run.slice(i, i + 3)) }); i += 3; continue;
      }
      if (mixed && os[0] === "landscape" && firstLandscape) {
        pages.push({ layout: "hero-mix", photos: ids(run.slice(i, i + 3)) }); firstLandscape = false; i += 3; continue;
      }
    }
    if (photoOrientation(run[i]) === "portrait") {
      if (rem >= 2 && photoOrientation(run[i + 1]) === "portrait") {
        pages.push({ layout: "pair-portrait", photos: ids(run.slice(i, i + 2)) }); i += 2;
      } else {
        pages.push({ layout: "full-portrait", photos: [run[i].id] }); i += 1;
      }
    } else if (firstLandscape && rem >= 3) {
      pages.push({ layout: "hero-mix", photos: ids(run.slice(i, i + 3)) }); firstLandscape = false; i += 3;
    } else if (rem >= 2 && photoOrientation(run[i + 1]) === "landscape") {
      pages.push({ layout: "pair-landscape", photos: ids(run.slice(i, i + 2)) }); firstLandscape = false; i += 2;
    } else {
      pages.push({ layout: "full-landscape", photos: [run[i].id] }); firstLandscape = false; i += 1;
    }
  }
}

function loadAlbumContent(album) { return loadAlbumData(album, app, {}); }

function loadAlbumData(album, container, opts) {
  opts = opts || {};
  var tk = opts.token ? { token: opts.token } : {};
  container.innerHTML = '<div class="loading">Opening the album\u2026</div>';
  return Promise.all([
    rest("chapters?album_id=eq." + album.id + "&select=*&order=sort_order.asc", tk),
    rest("photos?album_id=eq." + album.id + "&is_hidden=eq.false&select=*&order=sort_order.asc", tk),
    rest("projects?id=eq." + album.project_id + "&select=*", tk).catch(function () { return []; }),
    rest("album_public_info?album_id=eq." + album.id + "&select=*", tk).catch(function () { return []; })
  ]).then(function (res) {
    var chapters = res[0] || [], photos = res[1] || [], project = (res[2] || [])[0] || (res[3] || [])[0] || {};
    if (!opts.preview) logEvent(album.id, "view");
    buildAlbumView(album, chapters, photos, project, container, opts);
  }).catch(function (err) {
    container.innerHTML = '<div class="notice">Album photos could not be loaded: ' + esc(err.message) + '</div>';
  });
}

function buildAlbumView(album, chapters, photos, project, container, opts) {
  container = container || app;
  opts = opts || {};
  var isPreview = !!opts.preview;
  var coverStyle = bookCoverStyle(album);
  var coverColor = bookCoverColor(album);
  /* The chosen cloth colour as CSS var declarations for the book
     roots. Evergreen (the default) declares nothing: the theme's own
     --board rules, light and dark, keep applying untouched. */
  function boardVarDecls() {
    if (coverColor === "evergreen") return "";
    var c = COVER_COLORS[coverColor];
    return "--board:" + c.board + ";--board-deep:" + c.deep + ";--board-ink:" + c.ink + ";--board-accent:" + c.accent + ";--endpaper:" + c.endpaper;
  }
  function q(sel) { return container.querySelector(sel); }
  function qa(sel) { return container.querySelectorAll(sel); }
  function scrollTop() { if (!isPreview) window.scrollTo(0, 0); }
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

  // Build book pages: cover, write-up, photo pages, thank-you. When the
  // admin saved a book design, the photo pages follow it exactly; with no
  // saved design they auto-group by chapter, as before.
  var pages = [];
  pages.push({ type: "cover" });
  if (album.write_up) pages.push({ type: "writeup" });
  var designedPages = resolveLayoutPages(album, chapters, photos);
  if (designedPages) {
    pages = pages.concat(designedPages);
  } else {
    groups.forEach(function (g) {
      var i = 0, pattern = [1, 2, 3, 2, 4, 1, 3]; var pi = 0; var first = true;
      while (i < g.photos.length) {
        var n = pattern[pi % pattern.length]; pi++;
        var slice = g.photos.slice(i, i + n); i += slice.length;
        pages.push({ type: slice.length === 1 ? "hero" : (slice.length === 2 ? "pair" : "collage"), photos: slice, chapter: g.title, chapterFirst: first });
        first = false;
      }
    });
  }
  pages.push({ type: "thanks" });

  var state = { page: 0, mode: "book", faved: {}, overview: false, opened: false };

  /* ----- favourites: this visitor's own record -----
     The hearts have always kept their state in state.faved and
     mirrored each new favourite into the favorites table. The
     Favourites view needs that record to survive the session, so it
     is also kept in localStorage under the album's id — this
     visitor's own list on this device, no login invented. The admin
     preview keeps its hearts in memory only: it must not write the
     photographer's own record, nor the database. */
  var favKey = "evergreen_favs_" + album.id;
  if (!isPreview) {
    try {
      var savedFavs = JSON.parse(localStorage.getItem(favKey) || "[]");
      if (Array.isArray(savedFavs)) savedFavs.forEach(function (id) { if (typeof id === "string") state.faved[id] = 1; });
    } catch (e) {}
  }
  function saveFavs() {
    if (isPreview) return;
    try { localStorage.setItem(favKey, JSON.stringify(Object.keys(state.faved))); } catch (e) {}
  }
  function favPhotos() { return photos.filter(function (p) { return state.faved[p.id]; }); }
  /* One toggle for every heart in the album — book pages, Grid,
     Favourites, the viewer (through viewerCtx below) — so the state
     can never disagree between surfaces. Un-hearting is a real
     toggle: the local record drops the photo, the database row is
     removed best-effort, and if the Favourites view is on screen it
     re-renders without the photo. */
  function toggleFav(id) {
    var now = !state.faved[id];
    if (now) state.faved[id] = 1; else delete state.faved[id];
    saveFavs();
    Array.prototype.forEach.call(container.querySelectorAll('[data-fav="' + id + '"]'), function (b) { b.classList.toggle("faved", now); });
    if (!isPreview) {
      if (now) {
        rest("favorites", { method: "POST", prefer: "return=minimal", body: { album_id: album.id, photo_id: id } }).catch(function () {});
        logEvent(album.id, "favorite", id);
      } else {
        rest("favorites?album_id=eq." + album.id + "&photo_id=eq." + encodeURIComponent(id), { method: "DELETE", prefer: "return=minimal" }).catch(function () {});
      }
    }
    if (state.mode === "favs") renderFavs();
    return now;
  }
  /* What the photo viewer needs from the album: the share target
     and the shared favourite state. */
  function viewerCtx() {
    return {
      code: album.album_code,
      isFaved: function (id) { return !!state.faved[id]; },
      toggleFav: function (id) { return toggleFav(id); }
    };
  }

  /* opts.noDl renders the figure view-only (Book mode: favourites stay,
     downloads go). opts.adjust applies the admin's saved crop transform. */
  function photoFigure(p, cls, width, opts) {
    opts = opts || {};
    var w = width || (isNarrowScreen() ? 900 : 1200);
    var tf = opts.adjust ? ' style="transform:' + adjustTransform(opts.adjust) + '"' : "";
    return '<figure class="photo ' + (cls || "") + '">' +
      '<div class="print-frame"><img src="' + esc(imgUrl(p.external_url || "", w)) + '" alt="' + esc(p.caption || "") + '" loading="lazy" decoding="async" data-lightbox="' + esc(p.id) + '"' + tf + ' onload="this.classList.add(\'img-in\')"></div>' +
      '<figcaption><span>' + esc(p.caption || "") + '</span><span class="photo-actions">' +
      '<button type="button" class="icon-btn" data-fav="' + esc(p.id) + '" aria-label="Save as favourite" title="Favourite">' + heartSvg() + '</button>' +
      (opts.noDl ? "" : '<button type="button" class="icon-btn" data-dl="' + esc(p.id) + '" aria-label="Download this photo" title="Download">' + downloadSvg() + '</button>') +
      '</span></figcaption></figure>';
  }

  /* The image width a layout page renders at: a full-bleed photo fills
     the whole page so it earns the largest size; a framed full-page
     landscape the next; everything else shares the standard width.
     pageSrcs and pageHtml both go through here so the decode gate
     warms exactly the bytes the page will paint. */
  function layoutImgWidth(pg) {
    if (pg.layout === "full-bleed") return isNarrowScreen() ? 1200 : 1600;
    if (pg.layout === "full-landscape") return isNarrowScreen() ? 900 : 1200;
    return 900;
  }
  // Srcs a page will request, at the exact widths renderPage uses, so
  // neighbouring pages can be fetched and decoded at those same widths
  // while this one is read (see the decode-before-turn machinery below).
  function pageSrcs(pg) {
    if (!pg) return [];
    if (pg.type === "cover") return cover && cover.external_url ? [imgUrl(cover.external_url, isNarrowScreen() ? 900 : 1600)] : [];
    if (pg.type === "writeup") return cover && cover.external_url ? [imgUrl(cover.external_url, 900)] : [];
    if (pg.type === "thanks") return [];
    var w = pg.type === "hero" ? (isNarrowScreen() ? 900 : 1200) : (pg.type === "layout" ? layoutImgWidth(pg) : 900);
    return pg.photos.map(function (p) { return imgUrl(p.external_url || "", w); }).filter(Boolean);
  }
  /* ----- the photo book -----
     Book mode presents the pages inside a physical book: a deep-green cloth
     board peeking out around the page block, a page-edge stack on the side,
     and on wide screens a two-page spread. The cover sits alone on the
     right like a real title page; the remaining pages pair up (indexes
     1&2, 3&4, ...); a final unpaired page lands alone on the left.
     Page turns animate a leaf flipping over the spine, but navigation
     never depends on the animation: the destination is rendered and a
     timeout guarantees the turn finishes even if transitionend never fires. */
  var flipping = false;
  var lastSpreadState = null;

  /* ----- phone layout -----
     The mobile redesign (bottom navigation, the clean cover screen,
     the solid Open Album button) is driven by a class on the album
     container, not by CSS media queries, so the admin's phone-width
     Client Preview — a narrow frame inside a wide window — gets
     exactly the phone treatment a real phone gets. A frame counts
     as a phone when it is at most 640px wide (the preview's phone
     frame always qualifies), or when the window itself is a
     landscape phone: short (at most 500px tall) and turned sideways. */
  function landscapeShortViewport() {
    try { return !!(window.matchMedia && window.matchMedia("(orientation: landscape)").matches && window.innerHeight <= 500); } catch (e) { return false; }
  }
  function phoneLayout() {
    if (isPreview && typeof adminUI !== "undefined" && adminUI.previewWidth === "phone") return true;
    var w = 0;
    try { w = container.clientWidth || 0; } catch (e) {}
    if (w && w <= 640) return true;
    return landscapeShortViewport();
  }
  /* Chrome state as classes on the album container: phone-ui (the
     mobile redesign), land-ui (a landscape phone, where the spread
     fits by height), album-closed (the book is shut — on phones the
     top bar leaves the cover screen entirely). Called after every
     render that changes any of the three. */
  function syncUiClasses() {
    container.classList.toggle("phone-ui", phoneLayout());
    container.classList.toggle("land-ui", landscapeShortViewport());
    container.classList.toggle("album-closed", state.mode === "book" && !state.opened);
  }
  function syncTabbar() {
    Array.prototype.forEach.call(qa(".album-tabbar [data-tab]"), function (b) {
      b.classList.toggle("active", b.getAttribute("data-tab") === state.mode);
    });
  }

  function bookSpread() {
    if (isPreview && typeof adminUI !== "undefined" && adminUI.previewWidth === "phone") return false;
    var w = 0;
    try { w = container.clientWidth || 0; } catch (e) {}
    if (w >= 900) return true;
    /* Landscape phones never reach 900px wide, yet two pages side by
       side is exactly what turning the phone sideways promises: the
       spread is admitted from 640px of container when the viewport
       is a short landscape one, and the .land-ui rules fit the
       book's height to the viewport instead. */
    if (w >= 640 && landscapeShortViewport()) return true;
    if (w) return false;
    try { return !!(window.matchMedia && window.matchMedia("(min-width: 900px)").matches); } catch (e) { return false; }
  }
  function spreadActive() { return state.mode === "book" && bookSpread(); }
  function spreadStartFor(p) {
    if (p <= 0) return 0;
    return p % 2 === 1 ? p : p - 1;
  }
  function spreadOf(start) {
    if (start <= 0) return { left: null, right: 0 };
    return { left: start, right: start + 1 < pages.length ? start + 1 : null };
  }
  function nextTarget() {
    if (!spreadActive()) return state.page < pages.length - 1 ? state.page + 1 : null;
    var s = spreadStartFor(state.page);
    var t = s === 0 ? 1 : s + 2;
    return t <= pages.length - 1 ? t : null;
  }
  function prevTarget() {
    /* In single-page mode the designed endpaper is a page of its own
       before the title page: it lives at index -1, unnumbered like
       the endpaper slot it replaces in a spread. */
    if (!spreadActive()) return state.page > -1 ? state.page - 1 : null;
    var s = spreadStartFor(state.page);
    if (s === 0) return null;
    return s === 1 ? 0 : s - 2;
  }
  function countText() {
    if (!spreadActive() && state.page === -1) return "Endpaper";
    if (spreadActive()) {
      var sp = spreadOf(spreadStartFor(state.page));
      if (sp.left != null && sp.right != null) return "Pages " + (sp.left + 1) + "\u2013" + (sp.right + 1) + " of " + pages.length;
      var only = sp.left != null ? sp.left : sp.right;
      return "Page " + (only + 1) + " of " + pages.length;
    }
    return "Page " + (state.page + 1) + " of " + pages.length;
  }

  /* ----- decode-before-turn -----
     The blink this replaces: a turn used to swap in images that were
     still loading or undecided, so the incoming page flashed blank or
     popped in late. Now a turn is gated on decode: every image the
     destination view needs is fetched AND fully decoded (img.decode())
     before the leaf is allowed to move, and the current page stays
     painted the whole time. A window of pages around the reader —
     previous view, current view, and the next two views — is kept
     decoded, so in practice the gate opens instantly and the turn is
     pure compositor work (transform only, see .flip-leaf). */
  var decodedSrcs = {};
  var decodePromises = {};
  /* One probe of one URL: a fresh Image, fetched and fully decoded,
     resolving the moment the bitmap is in hand. The 3s give-up is
     shared by every consumer — one bad or hung image must never
     wedge the book; the turn (or the swap) proceeds anyway and the
     photo paints the moment it is ready (book photos carry no fade
     — see styles.css). */
  function freshDecode(src) {
    if (!src) return Promise.resolve();
    return new Promise(function (resolve) {
      var im = new Image();
      var settled = false;
      function finish() {
        if (settled) return;
        settled = true;
        decodedSrcs[src] = 1;
        resolve();
      }
      setTimeout(finish, 3000);
      im.src = src;
      if (im.decode) {
        im.decode().then(finish, function () {
          if (im.complete) finish();
          else { im.onload = finish; im.onerror = finish; }
        });
      } else {
        im.onload = finish;
        im.onerror = finish;
      }
    });
  }
  function decodeSrc(src) {
    if (!src) return Promise.resolve();
    if (decodedSrcs[src]) return Promise.resolve();
    if (decodePromises[src]) return decodePromises[src];
    var p = freshDecode(src);
    decodePromises[src] = p;
    return p;
  }
  function decodePage(i) {
    if (i == null || !pages[i]) return Promise.resolve();
    return Promise.all(pageSrcs(pages[i]).map(decodeSrc));
  }
  /* The page indexes visible when the book is anchored at page a. */
  function viewIndices(a) {
    if (!spreadActive()) return [a];
    var sp = spreadOf(spreadStartFor(a));
    var out = [];
    if (sp.left != null) out.push(sp.left);
    if (sp.right != null) out.push(sp.right);
    return out;
  }
  function decodeView(anchor) {
    return Promise.all(viewIndices(anchor).map(decodePage));
  }
  /* Keep the pages around the reader decoded: two pages back and five
     ahead of the current view's start covers the previous view, the
     current view, and the next two views in both single and spread
     presentation. Runs after every render; the cache makes repeats
     free. */
  function warmAround() {
    if (state.mode !== "book") return;
    var start = spreadActive() ? spreadStartFor(state.page) : state.page;
    var lo = Math.max(0, start - 2), hi = Math.min(pages.length - 1, start + 5);
    for (var i = lo; i <= hi; i++) decodePage(i);
  }

  /* ----- the closed book's paint gate -----
     The defect this replaces, seen first-hand on the live site: after
     closing back to the closed book, its cover-photo area sat as a
     blank beige rectangle (the print-frame hold colour) while its
     images were still loading, and only painted on the next view.
     Every closed-book build writes FRESH <img> elements, and a fresh
     element whose URL is not already in the engine's hands — an
     uncached width variant, a cold arrival — paints late no matter
     how often the page has shown that photo before. So the closed
     book is never shown until its images are proven in hand: the
     gate probes each URL with a FRESH decode (bypassing the session
     flags above, which say nothing about a URL variant this build
     is about to request), and the currently painted view — the gate
     screen, the open book — stays on screen while it waits. The
     probe is a few ms when the bitmaps are cached, which is the
     normal case; the shared 3s give-up caps the pathological one.
     As a last line of defence the board's photo area also backs
     onto the board colour itself (see .cb-tipon img in styles.css),
     so even a sub-frame gap reads as the book, never as beige. */
  function coverBoardSrc() {
    return cover ? imgUrl(cover.external_url || "", isNarrowScreen() ? 900 : 1600) : "";
  }
  /* The swing bitmap: while the front board is rotating, iOS
     re-rasterises its layer every frame, and a full-size master
     (the board's resting 1600px variant, over a 2400px original)
     is a flicker/checkerboard suspect. For the swing only, the
     board's photo is swapped to a variant sized at roughly twice
     the cover's rendered CSS width — indistinguishable in motion,
     far cheaper to re-rasterise. The width is derived from the
     stage's own geometry (the stage is min(526px, 88%) of the
     album body, capped by the alignment at the same figure), so
     the URL the gate decodes is the URL the swing will request.
     The resting book keeps its full-quality variant; after a
     close-back settles, finishCloseNow swaps the board back. */
  function swingCoverSrc() {
    if (!cover || !cover.external_url) return "";
    var bodyW = 0;
    var body = q("#album-body");
    try { bodyW = (body && body.clientWidth) || container.clientWidth || 0; } catch (e) {}
    if (!bodyW) bodyW = 1000;
    var boardW = Math.min(526, 0.88 * bodyW);
    /* The tip-on print occupies ~66% of the board's width (80% of
       the padded content box); a full-bleed board is all photo. */
    var frac = coverStyle === "bleed" ? 1 : 0.66;
    var w = Math.max(600, Math.min(1600, Math.round(boardW * frac * 2)));
    return imgUrl(cover.external_url, w);
  }
  function frontCoverImg(root) {
    return root ? root.querySelector(".cb-front img") : null;
  }
  function applySwingBitmap(root) {
    var img = frontCoverImg(root);
    if (!img) return;
    var s = swingCoverSrc();
    if (s && img.getAttribute("src") !== s) img.src = s;
  }
  function restoreCoverBitmap(root) {
    var img = frontCoverImg(root);
    if (!img) return;
    var s = coverBoardSrc();
    if (s && img.getAttribute("src") !== s) img.src = s;
  }
  function closedBookSrcs() {
    var out = [], seen = {};
    function add(s) { if (s && !seen[s]) { seen[s] = 1; out.push(s); } }
    add(coverBoardSrc());
    add(swingCoverSrc());
    viewIndices(0).forEach(function (i) { pageSrcs(pages[i]).forEach(add); });
    return out;
  }
  function gateClosedBookPaint() {
    return Promise.all(closedBookSrcs().map(freshDecode));
  }
  /* Show the closed book through the gate. A generation counter
     keeps a stale gate (a mode switch, an opening, a close already
     in flight) from landing a render after the fact. */
  var closedGateGen = 0;
  function showClosed() {
    var gen = ++closedGateGen;
    gateClosedBookPaint().then(function () {
      if (gen !== closedGateGen) return;
      if (state.mode !== "book" || state.opened || openingBook || closingBook) return;
      renderClosed();
    });
  }

  /* ----- the closed book -----
     Book mode now begins with the album as a physical object: a closed
     hardcover at a slight angle (front board, spine, and the page block
     sunk between the boards), its thickness computed from the page
     count. Structurally the closed stage is a LID, not a state the
     book swaps into: the real open book is rendered underneath it
     (renderClosed), opaque paper backing hides that book completely,
     and opening animates only the lid — the front board swings around
     its hinge while the lid's book un-yaws and recentres — until the
     lid is lifted off a book that never moved. The previous
     architecture ended the swing by swapping the DOM for the real
     spread; on iOS that swap (plus a layout-property animation in
     the phone lift, plus the title page living in the stage's
     transformed context) kept producing a flicker that Chromium
     frame tests could not reproduce, so the swap is gone. Previous
     on the first spread lays the lid back and closes it again. The
     swing obeys the decode gate: the first spread is fully decoded
     before the board may move, and nothing inside the book ever
     fades. */
  var openingBook = false, closingBook = false, openTimer = null, closeTimer = null;
  function reducedMotionNow() {
    try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { return false; }
  }
  /* Closed thickness as a fraction of cover height, from the layflat
     calibration T(in) ≈ 0.23 + 0.0196 × pageCount over a 10in trim. */
  function bookThickFrac() { return (0.23 + 0.0196 * pages.length) / 10; }
  function bookThickPx(stageW) {
    var h = stageW / bookPageRatio(album);
    var t = h * bookThickFrac();
    return Math.max(14, Math.min(t, h * 0.15));
  }

  /* The front board's design: the cover page's visual language with
     the interactive pieces left off it (the three-ways line lives on
     the title page inside, like a real book: jacket outside, title
     page inside; the board's own way in is the "Open the book"
     action under the book, and the book itself is the tap target). */
  function coverBoardHtml() {
    var src = coverBoardSrc();
    /* On a phone the closed cover keeps its text to the essentials:
       the title, set large (see .phone-ui .cb-cover h1 in styles.css),
       and the date alone under the gold rule. The full event line —
       type, date, place — still prints on the title page inside and
       on desktop covers; squeezing it onto one small line was what
       forced the 9.5px type the redesign retires. */
    if (phoneLayout()) {
      var dateMeta = project.event_date ? '<div class="cb-meta">' + esc(fmtDate(project.event_date)) + '</div>' : "";
      if (coverStyle === "bleed" && cover) {
        return '<div class="cb-cover cb-cover-bleed"><img class="cover-bleed-img" src="' + esc(src) + '" alt="" fetchpriority="high" decoding="async">' +
          '<div class="cover-bleed-shade"></div>' +
          '<div class="cover-bleed-text"><div class="cover-kicker">Evergreen Photography</div>' +
          '<h1>' + esc(album.title) + '</h1>' + dateMeta +
          '<div class="gold-rule"></div><div class="cover-foot">Photography by Mr. William</div></div></div>';
      }
      return '<div class="cb-cover' + (coverStyle === "classic" ? " cb-cover-classic" : "") + '">' +
        '<div class="cover-kicker">Evergreen Photography</div>' +
        (cover ? '<div class="print-frame cb-tipon"><img src="' + esc(src) + '" alt="" fetchpriority="high" decoding="async"></div>' : "") +
        '<h1>' + esc(album.title) + '</h1>' + dateMeta +
        '<div class="gold-rule"></div>' +
        '<div class="cb-foot">Photography by Mr. William</div></div>';
    }
    var metaParts = [];
    if (project.event_type) metaParts.push(esc(project.event_type));
    if (project.event_date) metaParts.push(esc(fmtDate(project.event_date)));
    if (project.location) metaParts.push(esc(project.location));
    var meta = metaParts.length ? '<div class="cb-meta">' + metaParts.join(' &nbsp;·&nbsp; ') + '</div>' : "";
    if (coverStyle === "bleed" && cover) {
      return '<div class="cb-cover cb-cover-bleed"><img class="cover-bleed-img" src="' + esc(src) + '" alt="" fetchpriority="high" decoding="async">' +
        '<div class="cover-bleed-shade"></div>' +
        '<div class="cover-bleed-text"><div class="cover-kicker">Evergreen Photography</div>' +
        '<h1>' + esc(album.title) + '</h1>' + meta +
        '<div class="gold-rule"></div><div class="cover-foot">Photography by Mr. William</div></div></div>';
    }
    return '<div class="cb-cover' + (coverStyle === "classic" ? " cb-cover-classic" : "") + '">' +
      '<div class="cover-kicker">Evergreen Photography</div>' +
      (cover ? '<div class="print-frame cb-tipon"><img src="' + esc(src) + '" alt="" fetchpriority="high" decoding="async"></div>' : "") +
      '<h1>' + esc(album.title) + '</h1>' + meta +
      '<div class="gold-rule"></div>' +
      '<div class="cb-foot">Photography by Mr. William</div></div>';
  }

  /* ----- opening geometry: the lid lands on the real book -----
     The opening is no longer a swap. The real open book (view 0,
     the exact DOM renderPage produces) is rendered UNDER the
     closed stage before any swing, at its final resting geometry,
     and it is never re-parented, reflowed or re-rendered by the
     opening: the closed stage is a lid that lifts off it. What the
     alignment below still has to guarantee is that the lid's own
     top page — the title page printed on the page block, rendered
     inside the same .book-spread context the spread gives it, like
     a flip face — lands pixel-for-pixel where the real title page
     sits beneath, so the moment the lid is removed nothing the eye
     is resting on changes. The stage is measured against the real
     under-book (measureBookTarget): its width, page ratio and end
     pose are corrected before the lid is built, then refined
     empirically against the built lid (refineClosedAlign). */
  var cbAlign = null;
  /* The centring lift for the CURRENT lid build, computed once by
     the top-level builders (renderClosed / swapToClosed) from the
     settled layout and reused by every refine rebuild: the refine
     loop rebuilds the lid mid-measurement, and recomputing the
     lift there reads transient layout (see closedLiftPx). */
  var cbLift = null;
  /* Single mode only: the real page's measured size, so the lid's
     top page can be laid out at exactly that size (see
     toppageHtml) instead of at the narrower stage's width — a
     transform can match a page's outer box, but only a same-size
     layout matches its inside: at the stage's width the title
     page's meta line wraps where the real page's does not, and
     the photo frame gives up the height the extra line takes. */
  var cbTargetSize = null;
  /* Solve the stage from a measured title-page rect: top page width
     = stageW - sq and sq = 1.2% of stageW, so stageW = pageWidth /
     0.988; the book's ratio is then nudged so the top page's height
     matches too (the squares eat height twice, width once). The end
     pose (centred stage + translateX(50%)) lands the top page at the
     body's midpoint by construction; --cb-endx absorbs any remainder.
     margin-top is corrected so the top page's head matches as well.
     All deltas are a few px: the rest pose is visually unchanged. */
  function computeAlign(pr, br, W) {
    if (!W || !pr.width || !pr.height) return;
    var S = pr.width / 0.988;
    var sqPx = 0.012 * S;
    cbAlign = {
      stageW: S,
      ratio: S / (pr.height + 2 * sqPx),
      endx: (pr.left - br.left) - W / 2,
      mtop: (pr.top - br.top) - 10 - sqPx
    };
  }
  /* Returns the title page's rect relative to the album body (the
     target the closed stage must land on), or null. The rect is
     measured on the REAL open book already rendered beneath the
     closed stage — the earlier probe build (a throwaway spread
     written into the body, measured, then replaced) is gone: the
     book it probed for is simply there now. */
  function measureBookTarget() {
    cbAlign = null;
    cbTargetSize = null;
    var body = q("#album-body");
    if (!body) return null;
    var bookEl = body.querySelector(".book:not(.cbook)");
    if (!bookEl) return null;
    var br = body.getBoundingClientRect();
    if (!spreadActive()) {
      var sp = bookEl.querySelector(".book-page.single");
      if (!sp) return null;
      var sr = sp.getBoundingClientRect();
      if (!sr.width || !sr.height) return null;
      cbTargetSize = { w: sr.width, h: sr.height };
      /* Single mode: the stage keeps its tuned resting width (the
         cover screen is sized as designed, narrower than the open
         book), so the swing's end pose grows the book onto the
         real page by transform instead — seeded at identity here
         and solved empirically by refineClosedAlign against this
         rect. Without this the lid's top page and the page beneath
         were different sizes, and the hand-over showed the page
         stepping up a size the moment the lid lifted. */
      cbAlign = { single: true, scale: 1, tx: 0, ty: 0 };
      return { left: sr.left - br.left, top: sr.top - br.top, width: sr.width, height: sr.height };
    }
    var pg = bookEl.querySelector(".book-page.right");
    if (!pg) return null;
    var pr = pg.getBoundingClientRect();
    computeAlign(pr, br, body.clientWidth);
    if (!cbAlign) return null;
    return { left: pr.left - br.left, top: pr.top - br.top, width: pr.width, height: pr.height };
  }
  /* Second pass, empirical: the closed stage's first build is close
     but not exact — the top page sits ~28px toward the viewer on its
     page block, so the stage's perspective inflates and shifts it a
     few px, and margin behaviour adds its own constants. Rather than
     model all that, measure the built book in its open pose (the
     swing's end state, transitions off) against the target rect and
     correct width, ratio, end offset and headroom by the measured
     deltas, then rebuild. Two passes converge to under a pixel.
     Everything happens synchronously before paint. */
  function refineClosedAlign(target) {
    var body = q("#album-body");
    var root = q(".cbook");
    if (!body || !root || !cbAlign || !target) return;
    if (cbAlign.single) {
      /* Single mode: solve the end pose's grow-and-settle transform
         (--cb-ss/--cb-tx/--cb-ty on the root, consumed by the
         .cb-single opening/openpose rules). Scale is corrected
         first and alone — translation is only exact once the size
         is right — then translation; a third pass mops up. The top
         page and the real page share the page's aspect, so one
         uniform scale serves both axes. */
      for (var pass1 = 0; pass1 < 3; pass1++) {
        root.classList.add("cb-openpose");
        /* The truth inside the block's face is the page itself: it
           is laid out at the real page's size (toppageHtml) and
           can overflow the face, so measure it, not the face. */
        var tp1 = root.querySelector(".cb-toppage .book-page") || root.querySelector(".cb-toppage");
        if (!tp1) { root.classList.remove("cb-openpose"); return; }
        var br1 = body.getBoundingClientRect(), tr1 = tp1.getBoundingClientRect();
        root.classList.remove("cb-openpose");
        var dx1 = target.left - (tr1.left - br1.left);
        var dy1 = target.top - (tr1.top - br1.top);
        var dw1 = target.width - tr1.width;
        var dh1 = target.height - tr1.height;
        if (Math.abs(dx1) < 0.75 && Math.abs(dy1) < 0.75 && Math.abs(dw1) < 0.75 && Math.abs(dh1) < 0.75) return;
        if (pass1 === 0 && Math.abs(dw1) > 0.75 && tr1.width) cbAlign.scale = (cbAlign.scale || 1) * (target.width / tr1.width);
        else { cbAlign.tx = (cbAlign.tx || 0) + dx1; cbAlign.ty = (cbAlign.ty || 0) + dy1; }
        var freshLid1 = elFromHtml(closedHtml());
        root.replaceWith(freshLid1);
        root = q(".cbook");
        if (!root) return;
      }
      return;
    }
    for (var pass = 0; pass < 2; pass++) {
      root.classList.add("cb-openpose");
      var tp = root.querySelector(".cb-toppage");
      if (!tp) { root.classList.remove("cb-openpose"); return; }
      var br = body.getBoundingClientRect(), tr = tp.getBoundingClientRect();
      root.classList.remove("cb-openpose");
      var dx = target.left - (tr.left - br.left);
      var dy = target.top - (tr.top - br.top);
      var dw = target.width - tr.width;
      var dh = target.height - tr.height;
      if (Math.abs(dx) < 0.75 && Math.abs(dy) < 0.75 && Math.abs(dw) < 0.75 && Math.abs(dh) < 0.75) return;
      var S = cbAlign.stageW + dw / 0.988;
      var bookH = cbAlign.stageW / cbAlign.ratio + dh / 0.988;
      cbAlign = {
        stageW: S,
        ratio: S / bookH,
        endx: cbAlign.endx + dx,
        mtop: cbAlign.mtop,
        pady: (cbAlign.pady || 0) + dy
      };
      /* Rebuild ONLY the lid: the open book beneath is the reader's
         book and is never rewritten by alignment. */
      var freshLid = elFromHtml(closedHtml());
      root.replaceWith(freshLid);
      root = q(".cbook");
      if (!root) return;
    }
  }
  /* The block's top page: the title page in its settled layout
     context. In spread terms it is the right half of view 0's spread
     (the blank left slot rides along inside the 200%-wide wrapper
     and is clipped away, exactly as a flip face slices a spread).
     In single mode the top page is the page the book was closed
     from: the title page normally, but the endpaper when the book
     was shut from the endpaper (a phone's page -1) — it is the
     block's first leaf, and the book beneath the lid rests on that
     same page, so the lid's removal cannot change what shows. */
  /* Single mode's top page rides in a context sized to the real
     page (cbTargetSize, measured off the book beneath): the page
     inside lays out exactly as the reader's page does — same
     wraps, same photo height — and the block's face clips the
     overflow until the end pose lands it. Without a measurement
     the context simply fills the face, as before. */
  function topCtxSize() {
    if (!cbTargetSize) return "";
    return ' style="width:' + cbTargetSize.w.toFixed(1) + 'px;height:' + cbTargetSize.h.toFixed(1) + 'px;right:auto;bottom:auto"';
  }
  function toppageHtml() {
    if (bookSpread()) {
      return '<div class="book-spread cb-topctx">' + pageSlot(null, "left") + pageSlot(0, "right") + '</div>';
    }
    if (state.page === -1) {
      return '<div class="book-single cb-topctx"' + topCtxSize() + '>' + endpaperSlot("single") + '</div>';
    }
    return '<div class="book-single cb-topctx"' + topCtxSize() + '>' + pageSlot(0, "single") + '</div>';
  }

  /* The portrait-phone centring lift, in px. It used to be a
     margin-top on .cb-book — a LAYOUT property animated on the
     swing's clock, so every frame of every phone opening forced a
     reflow of the stage (and on iOS, a repaint to go with it). The
     lift is now a translateY on the .cb-lift wrapper (styles.css),
     computed here with the formula the CSS used: half the slack
     between the viewport height left under the top bar (100dvh −
     166px), the book's own height (stage width over the page
     ratio) and the stage margin + Open row under the book, clamped
     to [0, 30dvh]. The condition is the one the CSS media query
     used — the WINDOW at most 640px wide — so the admin preview's
     phone frame (a narrow box in a wide window) does not take the
     lift, exactly as before. */
  function closedLiftPx() {
    try { if (!window.matchMedia || !window.matchMedia("(max-width: 640px)").matches) return 0; } catch (e) { return 0; }
    var body = q("#album-body");
    var bodyW = 0;
    try { bodyW = (body && body.clientWidth) || container.clientWidth || 0; } catch (e) {}
    if (!bodyW) return 0;
    var stageW = Math.min(526, 0.88 * Math.min(bodyW, 1080));
    /* The visible height, from the visual viewport when there is
       one: window.innerHeight is not a stable witness mid-build —
       it shifts with a phone's URL bar, and some engines inflate
       it transiently during the alignment refine's forced reflows
       (measured in testing: 844 at rest, 1249 mid-refine, which
       tripled the lift and pushed the Open button under the tab
       bar). visualViewport.height stayed true throughout. */
    var vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight || 0;
    if (!stageW || !vh) return 0;
    /* The phone top bar now keeps its seat while invisible on the
       cover screen (visibility, not display:none — see styles.css),
       so the book's flow position starts one bar lower than when
       the lift was tuned; the bar's measured height comes back out
       of the lift so the closed book rests exactly where it did. */
    var barH = 0;
    try { var bar = q(".album-topbar"); if (bar) barH = bar.offsetHeight || 0; } catch (e) {}
    var lift = (vh - 166 - barH - stageW / bookPageRatio(album)) / 2;
    return Math.max(0, Math.min(lift, vh * 0.30));
  }

  /* The closed book as a 3D object — and, structurally, a LID: its
     root is an opaque, paper-backed layer laid over the real open
     book (see renderClosed), and opening it only ever animates
     this layer. Faces (see styles.css .cb-*): back board at z=0,
     spine down the left, the page block (fore-edge and head faces
     plus the title page on top) sunk between the boards by the
     squares, and the front board on a hinge at z=thickness.
     --tn (page count) and --r (page ratio) feed the CSS thickness
     formula; lengths resolve in container units against .cb-stage. */
  function closedHtml() {
    var r = bookPageRatio(album);
    var single = !bookSpread();
    var aligned = !!(cbAlign && !single);
    var decls = boardVarDecls();
    var rootStyle = decls;
    if (aligned && cbAlign.endx) rootStyle += (rootStyle ? ";" : "") + "--cb-endx:" + cbAlign.endx.toFixed(1) + "px";
    if (aligned && cbAlign.pady) rootStyle += (rootStyle ? ";" : "") + "padding-top:" + cbAlign.pady.toFixed(1) + "px";
    /* Single mode's end-pose grow (see measureBookTarget): the vars
       ride the root; identity values are emitted too, so a rebuilt
       lid never inherits a stale solve from a previous build. */
    if (single && cbAlign && cbAlign.single) rootStyle += (rootStyle ? ";" : "") + "--cb-ss:" + (cbAlign.scale || 1).toFixed(4) + ";--cb-tx:" + (cbAlign.tx || 0).toFixed(1) + "px;--cb-ty:" + (cbAlign.ty || 0).toFixed(1) + "px";
    var lift = cbLift != null ? cbLift : closedLiftPx();
    if (lift > 0) rootStyle += (rootStyle ? ";" : "") + "--cb-lifty:" + lift.toFixed(1) + "px";
    var stageStyle = aligned ? ' style="width:' + cbAlign.stageW.toFixed(1) + "px;margin-top:" + cbAlign.mtop.toFixed(1) + 'px"' : "";
    var bookRatio = aligned ? cbAlign.ratio : r;
    /* --cbr (the page ratio) rides on the root so the landscape-phone
       rules can fit the closed stage's width to the short viewport. */
    rootStyle += (rootStyle ? ";" : "") + "--cbr:" + fmtRatio(r);
    /* On a phone the way in is one solid button — board green, the
       album's name for the act, an arrow — where the desktop keeps
       its quiet text action. The book itself stays a tap target
       either way (wireClosedBook). */
    var phone = phoneLayout();
    var openBtn = phone
      ? '<button type="button" class="cb-openbtn" id="open-book-btn">Open Album <span class="cb-arr" aria-hidden="true">→</span></button>'
      : '<button type="button" class="text-action" id="open-book-btn">Open the book</button>';
    return '<div class="book cbook' + (single ? " cb-single" : "") + '"' + (rootStyle ? ' style="' + rootStyle + '"' : "") + '>' +
      /* The lift wrapper carries the stage AND the Open row (and,
         through the stage, the floor shadow): the portrait-phone
         centring lift is a transform on this one wrapper, so book,
         shadow and button rise and settle together on the swing's
         clock and no layout property ever animates. */
      '<div class="cb-lift' + (lift > 0 ? " cb-lifted" : "") + '">' +
      '<div class="cb-stage"' + stageStyle + '>' +
        '<div class="cb-shadow"><div class="cb-shadow-fx"></div></div>' +
        '<div class="cb-book" style="aspect-ratio:' + fmtRatio(bookRatio) + ";--tn:" + pages.length + ";--r:" + fmtRatio(r) + '">' +
          '<div class="cb-back"></div>' +
          '<div class="cb-spine"><span class="cb-spine-title">' + esc(album.title) + '</span></div>' +
          '<div class="cb-blockfore"></div>' +
          '<div class="cb-blockhead"></div>' +
          '<div class="cb-toppage">' + toppageHtml() + '</div>' +
          '<div class="cb-hinge">' +
            '<div class="cb-inside"><div class="cb-pastedown"></div></div>' +
            '<div class="cb-front">' + coverBoardHtml() + '<div class="cb-boardfx"></div></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="cb-openrow">' + openBtn + '</div>' +
      '</div>' +
    '</div>';
  }
  /* A spine only carries the title when it is thick enough to read. */
  function applySpineTitle(root) {
    if (!root) return;
    var bookEl = root.querySelector(".cb-book");
    if (bookEl && bookEl.clientWidth && bookThickPx(bookEl.clientWidth) >= 22) root.classList.add("cb-spinetitle");
  }
  function renderClosed() {
    state.overview = false;
    lastSpreadState = spreadActive();
    syncUiClasses();
    /* The open book goes down FIRST: the real book, at the current
       view, fully rendered and wired exactly as renderPage leaves
       it. The closed stage is then laid over it as an opaque lid
       (styles.css .cbook). The book beneath is the book the reader
       will read — opening removes the lid and changes nothing
       about it, so there is no hand-over left to get wrong.
       Measure its title page (synchronously, before any paint) so
       the lid can be built to land on it, then refine the built
       lid against that measurement. */
    var body = q("#album-body");
    body.innerHTML = bookHtml();
    wirePhotoActions();
    wirePageExtras();
    var alignTarget = measureBookTarget();
    cbLift = closedLiftPx();
    body.insertAdjacentHTML("beforeend", closedHtml());
    if (alignTarget) refineClosedAlign(alignTarget);
    q("#page-count").textContent = pages.length + " pages";
    var ovBtn = q("#overview-btn");
    if (ovBtn) ovBtn.style.display = "none";
    /* The page chrome (Previous / count / Next) belongs to the open
       book only: while the book is closed it is not on the page. */
    var navC = q("#book-nav");
    if (navC) navC.style.display = "none";
    applySpineTitle(q(".cbook"));
    wireClosedBook();
    warmAround();
  }
  /* The closed book's two ways in: tapping the book itself, or the
     quiet action under it. Factored out of renderClosed because the
     close-back path now KEEPS the DOM that swung shut (see
     finishCloseNow) and wires that same DOM up here. */
  function wireClosedBook() {
    var stage = q(".cb-stage");
    if (stage) stage.addEventListener("click", function (e) { e.stopPropagation(); openBook(); });
    var ob = q("#open-book-btn");
    if (ob) ob.addEventListener("click", function (e) { e.stopPropagation(); openBook(); });
  }
  function renderBookSurface() {
    if (state.opened) renderPage(); else showClosed();
  }
  /* The swing is two transitions on two clocks: the hinge (850ms)
     and the book's own un-yaw (850ms after a 70ms delay). Finishing
     on the hinge alone swapped the DOM while the book was still a
     few degrees yawed — a small snap riding on top of the swap.
     The hand-over now waits for BOTH transforms to end (the safety
     timer still guarantees it if a transitionend never fires). */
  function whenSwingEnds(hinge, bookEl, done, timerRef) {
    var hDone = false, bDone = false, fired = false;
    function maybe() { if (!fired && hDone && bDone) { fired = true; done(); } }
    function arm(el, set) {
      if (!el) { set(); return; }
      el.addEventListener("transitionend", function h(e) {
        if (e.propertyName !== "transform") return;
        el.removeEventListener("transitionend", h);
        set(); maybe();
      });
    }
    arm(hinge, function () { hDone = true; });
    arm(bookEl, function () { bDone = true; });
    maybe();
    return setTimeout(function () { if (!fired) { fired = true; done(); } }, 1200);
  }
  function openBook() {
    if (state.opened || openingBook || closingBook || state.mode !== "book") return;
    openingBook = true;
    /* The swing's first frames are the board itself and the title
       page it reveals: gate on both. decodeView(0) covers the title
       page (the real one, already rendered beneath the lid); the
       board's own photo URL is probed by name so the face the eye
       is watching is decoded even if the two ever diverge; and the
       swing bitmap (below) is decoded before the board may carry
       it into the turn. */
    Promise.all([decodeView(0), freshDecode(coverBoardSrc()), freshDecode(swingCoverSrc())]).then(function () {
      if (!openingBook) return; /* finished instantly meanwhile */
      var root = q(".cbook");
      if (!root || reducedMotionNow()) { finishOpenNow(); return; }
      /* The board turns on the display-sized bitmap, not the
         resting master: the swap and the swing start in the same
         task, so no resting frame ever shows the smaller variant. */
      applySwingBitmap(root);
      root.classList.add("opening");
      openTimer = whenSwingEnds(q(".cb-hinge"), q(".cb-book"), finishOpenNow);
    });
  }
  function finishOpenNow() {
    if (openTimer) { clearTimeout(openTimer); openTimer = null; }
    if (!openingBook && state.opened) return;
    openingBook = false;
    state.opened = true;
    state.overview = false;
    var root = q(".cbook");
    var under = q(".book:not(.cbook) .book-board");
    if (root && under) {
      /* Lift the lid off. The open book beneath was rendered before
         the swing and has not moved, reflowed or repainted since:
         there is nothing to hand over, only chrome to restore —
         the work renderPage would do around a render, without the
         render. */
      root.remove();
      lastSpreadState = spreadActive();
      syncUiClasses();
      q("#page-count").textContent = countText();
      var ovBtn = q("#overview-btn");
      if (ovBtn && state.mode === "book") ovBtn.style.display = "";
      var navP = q("#book-nav");
      if (navP) navP.style.display = "";
      warmAround();
    } else {
      /* No layered stage to lift (a path that never built one):
         fall back to the plain render. */
      renderBookSurface();
    }
  }
  /* Closing back holds the painted open book until the closed
     book's images are proven in hand (gateClosedBookPaint), then
     lays the lid over it and swings it shut. closeSwapped records
     whether the lid was laid, so finishCloseNow knows whether a
     closed DOM exists to keep or the closed book still has to be
     shown. */
  var closeGen = 0, closeSwapped = false;
  function closeBook() {
    if (!state.opened || openingBook || closingBook || state.mode !== "book") return;
    closingBook = true;
    closeSwapped = false;
    var gen = ++closeGen;
    gateClosedBookPaint().then(function () {
      if (gen !== closeGen || !closingBook || !state.opened || state.mode !== "book") return;
      /* Never swap the DOM out from under a leaf still in flight:
         its finish() would render into the closed book. Leaf turns
         are short; poll briefly, then proceed regardless. */
      if (flipping || turnBusy) {
        var tries = 0;
        var iv = setInterval(function () {
          tries++;
          if (gen !== closeGen || !closingBook) { clearInterval(iv); return; }
          if ((!flipping && !turnBusy) || tries > 12) { clearInterval(iv); swapToClosed(); }
        }, 120);
        return;
      }
      swapToClosed();
    });
  }
  function swapToClosed() {
    if (reducedMotionNow()) {
      closingBook = false;
      state.opened = false;
      renderClosed();
      return;
    }
    /* Lay the lid OVER the open book: the book stays exactly where
       it is, painted, and becomes the under-book the closed state
       rests on. (If the body is showing something else — the
       overview can be on screen when Previous is pressed — put the
       book back first, so what the lid covers is the book.) Then
       measure the book before covering it, so the closed book's
       open pose starts exactly where the book sits (the same
       alignment the opening lands on, run in reverse). The
       measurement happens now, after the paint gate, so it reads
       the layout the reader is actually looking at. */
    var body1 = q("#album-body");
    if (!body1.querySelector(".book:not(.cbook) .book-board")) {
      body1.innerHTML = bookHtml();
      wirePhotoActions();
      wirePageExtras();
    }
    var liveTarget = measureBookTarget();
    cbLift = closedLiftPx();
    body1.insertAdjacentHTML("beforeend", closedHtml());
    closeSwapped = true;
    if (liveTarget) refineClosedAlign(liveTarget);
    q("#page-count").textContent = pages.length + " pages";
    var ovBtn = q("#overview-btn");
    if (ovBtn) ovBtn.style.display = "none";
    var navB = q("#book-nav");
    if (navB) navB.style.display = "none";
    var root = q(".cbook");
    root.classList.add("cb-closing");
    applySpineTitle(root);
    /* The closing swing turns the board too: it carries the
       display-sized swing bitmap (decoded by the paint gate),
       swapped in now, while the board's printed face is still
       turned away in the open pose. finishCloseNow restores the
       full-quality variant once the book is at rest. */
    applySwingBitmap(root);
    /* Start from the open pose with transitions off, then release:
       the same choreography as opening, run backwards. */
    root.classList.add("cb-openpose");
    void root.offsetWidth;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (!closingBook) return;
        root.classList.remove("cb-openpose");
        closeTimer = whenSwingEnds(q(".cb-hinge"), q(".cb-book"), finishCloseNow);
      });
    });
  }
  function finishCloseNow() {
    if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
    if (!closingBook) return;
    closeGen++; /* a paint gate still in flight must not land */
    closingBook = false;
    state.opened = false;
    state.overview = false;
    syncUiClasses();
    lastSpreadState = spreadActive();
    var root = q(".cbook");
    if (root) {
      root.classList.remove("cb-closing");
      /* If the settle caught the book still frozen in its open pose
         (a mode switch inside the release frames), releasing the
         pose lets the swing play out to rest on its own clock. */
      root.classList.remove("cb-openpose");
    }
    if (closeSwapped) {
      /* The DOM that swung shut IS the resting closed book, and its
         images were probe-decoded before the lid was laid, so it is
         fully painted. Keep the DOM; just wire it up and re-hide
         the open book's chrome (a mode switch may have re-shown it
         meanwhile). The board's photo goes back to its full-quality
         variant now the swing is over — that URL was probe-decoded
         by the same gate, so the swap paints instantly. */
      closeSwapped = false;
      var ovBtn = q("#overview-btn");
      if (ovBtn) ovBtn.style.display = "none";
      var navB = q("#book-nav");
      if (navB) navB.style.display = "none";
      q("#page-count").textContent = pages.length + " pages";
      restoreCoverBitmap(root);
      wireClosedBook();
      warmAround();
    } else {
      /* Settled before the swap (a mode switch during the paint
         gate's hold): no closed DOM exists yet — show it through
         the gate like any other arrival. */
      showClosed();
    }
  }
  /* Previous, from anywhere it is invoked: at the very start of the
     book (the first spread, or the endpaper on a phone) it closes
     the book instead of turning. */
  function prevAction() {
    if (state.mode !== "book" || !state.opened) return;
    var t = prevTarget();
    if (t === null) { closeBook(); return; }
    turnTo(t, "prev");
  }

  function pageHtml(i) {
    var pg = pages[i];
    var html = "";
    if (pg.type === "cover") {
      var coverSrc = cover ? imgUrl(cover.external_url || "", isNarrowScreen() ? 900 : 1600) : "";
      var metaParts = [];
      if (project.event_type) metaParts.push(esc(project.event_type));
      if (project.event_date) metaParts.push(esc(fmtDate(project.event_date)));
      if (project.location) metaParts.push(esc(project.location));
      var waysHtml = '<div class="cover-ways">Three ways to enjoy this album — ' +
        '<button type="button" data-way="book">Book</button> · ' +
        '<button type="button" data-way="grid">Grid</button> · ' +
        '<button type="button" data-way="story">Story</button></div>';
      if (coverStyle === "bleed" && cover) {
        /* Full-bleed cover: the photo fills the cover page (the page
           itself carries the .bleed class, so no padding), and the
           title block sits over a soft scrim at the foot. */
        html = '<div class="cover cover-bleed"><img class="cover-bleed-img" src="' + esc(coverSrc) + '" alt="" fetchpriority="high" decoding="async">' +
          '<div class="cover-bleed-shade"></div>' +
          '<div class="cover-bleed-text"><div class="cover-kicker">Evergreen Photography</div>' +
          '<h1>' + esc(album.title) + '</h1>' +
          (metaParts.length ? '<div class="cover-meta">' + metaParts.join(' &nbsp;·&nbsp; ') + '</div>' : '') +
          '<div class="gold-rule"></div>' +
          waysHtml +
          '<div class="cover-foot">Photography by Mr. William</div></div></div>';
      } else {
        html = '<div class="cover' + (coverStyle === "classic" ? " cover-classic" : "") + '"><div class="cover-kicker">Evergreen Photography</div>' +
          (cover ? '<div class="print-frame cover-frame"><img class="cover-img" src="' + esc(coverSrc) + '" alt="" fetchpriority="high" decoding="async"></div>' : '') +
          '<h1>' + esc(album.title) + '</h1>' +
          (metaParts.length ? '<div class="cover-meta">' + metaParts.join(' &nbsp;·&nbsp; ') + '</div>' : '') +
          '<div class="gold-rule"></div>' +
          waysHtml +
          '<div class="cover-foot">Photography by Mr. William</div></div>';
      }
    } else if (pg.type === "writeup") {
      /* The drop cap is a letterform ornament: it is set only when
         the write-up opens with a letter. A write-up that opens with
         a digit ("60th birthday…") renders its first paragraph
         plainly — a giant numeral reads as a defect, not a design. */
      html = '<div class="page-inner writeup-page"><div class="kicker">The Story</div><h2>' + esc(album.title) + '</h2><div class="writeup-body">' +
        album.write_up.split(/\n+/).filter(Boolean).map(function (para, idx) {
          var dc = idx === 0 && /^\s*\p{L}/u.test(para) ? ' class="dropcap"' : "";
          return '<p' + dc + '>' + esc(para) + '</p>';
        }).join("") + '</div>' +
        (cover ? '<div class="print-frame writeup-frame"><img src="' + esc(imgUrl(cover.external_url || "", 900)) + '" alt="" loading="lazy" decoding="async"></div>' : '') + '</div>';
    } else if (pg.type === "thanks") {
      html = '<div class="page-inner thankyou-page"><div class="kicker" style="letter-spacing:.3em;text-transform:uppercase;font-size:.72rem;color:var(--gold)">With thanks</div>' +
        '<h2>Thank You</h2><p class="note-text">' + esc(album.thank_you_note || "Thank you for trusting Evergreen Photography with your memories. It was a pleasure to photograph your day.") + '</p>' +
        '<p style="color:var(--muted)">Photography by Mr. William · Evergreen Photography</p>' +
        '<p class="note-text" style="font-size:1rem">To download the photos, open the Grid view — the book itself is for reading.</p>' +
        '<form id="note-form" class="note-form"><h3>Leave a note for Mr. William</h3>' +
        '<div class="field"><label for="note-name">Your name</label><input id="note-name" type="text"></div>' +
        '<div class="field"><label for="note-text">Your note</label><textarea id="note-text" rows="3" required></textarea></div>' +
        '<button class="text-action" type="submit">Send note</button><div id="note-result"></div></form></div>';
    } else if (pg.type === "layout") {
      var lw = layoutImgWidth(pg);
      if (pg.layout === "full-bleed") {
        /* Edge to edge: no print frame, no caption, no chapter head —
           the photo IS the page. No lightbox either: a tap anywhere
           turns the page, like paper. Favourites and downloads for
           this photo live in the Grid, as with every book page. */
        var bp = pg.photos[0];
        html = '<div class="page-inner bleed-inner"><figure class="photo bleed-fig"><img src="' + esc(imgUrl(bp.external_url || "", lw)) + '" alt="' + esc(bp.caption || "") + '" decoding="async"></figure></div>';
      } else if (pg.layout === "text-photo") {
        var thead = pg.chapterFirst ? '<div class="chapter-head"><div class="rule"></div><h2>' + esc(pg.chapter) + '</h2><p>Chapter</p></div>' : "";
        var tp = pg.photos[0];
        var ttxt = pg.text ? pg.text.split(/\n+/).filter(Boolean).map(function (para) { return "<p>" + esc(para) + "</p>"; }).join("") : "";
        html = '<div class="page-inner">' + thead + '<div class="bl bl-text-photo">' +
          (ttxt ? '<div class="btp-text">' + ttxt + "</div>" : "") +
          photoFigure(tp, "slot slot-0", lw, { noDl: true, adjust: pg.adjust ? pg.adjust[tp.id] : null }) +
          "</div></div>";
      } else {
        var lhead = pg.chapterFirst ? '<div class="chapter-head"><div class="rule"></div><h2>' + esc(pg.chapter) + '</h2><p>Chapter</p></div>' : "";
        html = '<div class="page-inner">' + lhead + '<div class="bl bl-' + pg.layout + '">' +
          pg.photos.map(function (p, i) { return photoFigure(p, "slot slot-" + i, lw, { noDl: true, adjust: pg.adjust ? pg.adjust[p.id] : null }); }).join("") + '</div></div>';
      }
    } else {
      var head = pg.chapterFirst ? '<div class="chapter-head"><div class="rule"></div><h2>' + esc(pg.chapter) + '</h2><p>Chapter</p></div>' : "";
      var cls = pg.type === "hero" ? "layout-hero" : (pg.type === "pair" ? "layout-pair" : "layout-collage");
      var pageW = pg.type === "hero" ? (isNarrowScreen() ? 900 : 1200) : 900;
      html = '<div class="page-inner">' + head + '<div class="' + cls + '">' +
        pg.photos.map(function (p) { return photoFigure(p, "tile", pageW, { noDl: true }); }).join("") + '</div></div>';
    }
    return html;
  }

  /* The designed endpaper: the page that faces the title page when
     the book opens. A real album's endpaper is a deliberate surface,
     not a blank — a deep tone of the book's own cloth colour, a fine
     diamond lattice over the linen, and one small centred mark: the
     studio name over a gold rule, the album title and its date. It
     carries no page number. In a spread it fills view 0's left slot;
     on a phone it is a page of its own at index -1. (The pastedown
     inside the swinging cover is a different surface and keeps its
     own paper-inset treatment.) */
  function endpaperSlot(side) {
    var dateLine = project.event_date ? fmtDate(project.event_date) : "";
    return '<div class="book-page ' + side + ' endpaper"><div class="page-inner endpaper-page">' +
      '<div class="endpaper-mark">' +
      '<div class="endpaper-kicker">Evergreen Photography</div>' +
      '<div class="endpaper-rule"></div>' +
      '<div class="endpaper-title">' + esc(album.title) + '</div>' +
      (dateLine ? '<div class="endpaper-date">' + esc(dateLine) + '</div>' : '') +
      '</div></div></div>';
  }

  function pageSlot(i, side) {
    if (i == null) return '<div class="book-page ' + side + ' blank" aria-hidden="true"></div>';
    /* A full-bleed page drops the page padding so its photo truly
       reaches the edges (the .bleed CSS does the rest). A full-bleed
       cover treatment does the same for the title page. */
    var pg = pages[i];
    var bleedCls = pg && ((pg.type === "layout" && pg.layout === "full-bleed") || (pg.type === "cover" && coverStyle === "bleed")) ? " bleed" : "";
    return '<div class="book-page ' + side + bleedCls + '">' + pageHtml(i) + '<span class="page-num">' + (i + 1) + "</span></div>";
  }

  /* One-time hint: the first visit to Book mode explains how to turn a
     page. It disappears on the first page turn and the flag means it
     never comes back for this album on this device. */
  function hintKey() { return "evergreen_book_hint_" + album.album_code; }
  function hintSeen() {
    try { return localStorage.getItem(hintKey()) === "1"; } catch (e) { return true; }
  }
  function hintHtml() {
    if (isPreview || state.mode !== "book" || hintSeen()) return "";
    return '<div class="book-hint" id="book-hint">Tap the edge of the page, or swipe, to turn it</div>';
  }
  function dismissHint() {
    if (isPreview) return;
    try { localStorage.setItem(hintKey(), "1"); } catch (e) {}
    var h = q("#book-hint");
    if (h) h.remove();
  }

  /* The frame's aspect is fixed by the album's chosen book size: a
     single page is the page ratio, a spread is two pages side by side.
     Every page fills that same box, so turning a page never resizes
     the book. */
  function spreadDivHtml(sp) {
    var r = bookPageRatio(album);
    /* View 0's left slot is the endpaper, not a blank page. */
    var left = (sp.left == null && sp.right === 0) ? endpaperSlot("left") : pageSlot(sp.left, "left");
    return '<div class="book-spread" style="aspect-ratio:' + fmtRatio(2 * r) + '">' + left + pageSlot(sp.right, "right") + "</div>";
  }
  function singleDivHtml(i) {
    var r = bookPageRatio(album);
    var inner = i === -1 ? endpaperSlot("single") : pageSlot(i, "single");
    return '<div class="book-single" style="aspect-ratio:' + fmtRatio(r) + '">' + inner + "</div>";
  }
  /* Fore-edge stacks for the open book, from the same page-count
     thickness as the closed book: the left stack is the pages already
     turned, the right stack the pages remaining, and the bottom strip
     the whole block. Returned as CSS vars on the .book root. */
  function stackVars() {
    var n = pages.length;
    var bw = 0;
    try { bw = container.clientWidth || 0; } catch (e) {}
    if (!bw) bw = 1000;
    bw = Math.min(bw, 1080);
    var pw = spreadActive() ? (bw - 40) / 2 : (bw - 40);
    var ph = pw / bookPageRatio(album);
    var t = ph * bookThickFrac();
    t = Math.max(10, Math.min(t, ph * 0.15));
    var edge = Math.max(4, Math.min(14, t * 0.4));
    var start = spreadActive() ? spreadStartFor(state.page) : state.page;
    var sp = spreadActive() ? spreadOf(start) : null;
    var endIdx = sp ? (sp.right != null ? sp.right : start) : state.page;
    var denom = Math.max(1, n - 1);
    /* The endpaper (index -1 in single mode) sits before page 0:
       clamp so its stacks read as "nothing turned, everything left". */
    var l = Math.max(0, Math.min(edge, edge * (start / denom))), r = Math.max(0, Math.min(edge, edge * ((n - 1 - endIdx) / denom)));
    return "--etl:" + l.toFixed(1) + "px;--etr:" + r.toFixed(1) + "px;--etb:" + edge.toFixed(1) + "px";
  }
  function bookHtml() {
    var inner;
    var spread = spreadActive();
    if (spread) {
      inner = spreadDivHtml(spreadOf(spreadStartFor(state.page)));
    } else {
      inner = singleDivHtml(state.page);
    }
    var decls = boardVarDecls();
    /* --sar (the spread's aspect) lets the landscape-phone rules fit
       the book's width to the short viewport's height. */
    return '<div class="book' + (spread ? " is-spread" : "") + '" style="' + stackVars() + (decls ? ";" + decls : "") + ";--sar:" + fmtRatio(2 * bookPageRatio(album)) + '"><div class="book-board"><div class="book-pages"><div class="stack-l"></div>' + inner + "</div></div>" + hintHtml() + "</div>";
  }

  function renderPage() {
    state.overview = false;
    lastSpreadState = spreadActive();
    syncUiClasses();
    q("#album-body").innerHTML = bookHtml();
    q("#page-count").textContent = countText();
    var ovBtn = q("#overview-btn");
    if (ovBtn && state.mode === "book") ovBtn.style.display = "";
    /* The book is open: its page chrome returns. */
    var navP = q("#book-nav");
    if (navP) navP.style.display = "";
    wirePhotoActions();
    wirePageExtras();
    warmAround();
  }

  function wirePageExtras() {
    /* There is no Open Album action to wire: it was a leftover from
       before the closed-book arrival, when the title page was the
       album's front door. The book is already open by the time this
       page is read — "Open the book" on the closed cover is the one
       opening action, and the three-ways line below remains the
       title page's way onward. */
    var dlAll = q("#download-all-btn");
    if (dlAll) dlAll.addEventListener("click", function () { downloadAll(photos, isPreview ? null : album.id); });
    var noteForm = q("#note-form");
    if (noteForm) noteForm.addEventListener("submit", submitNote);
    Array.prototype.forEach.call(qa("[data-way]"), function (b) {
      b.addEventListener("click", function () {
        var way = b.getAttribute("data-way");
        if (way === "book") {
          setMode("book");
          if (state.page === 0) turnTo(nextTarget(), "next");
        } else { setMode(way); }
      });
    });
  }

  /* Build a detached element from an HTML string (first element). */
  function elFromHtml(html) {
    var t = document.createElement("div");
    t.innerHTML = html;
    return t.firstElementChild;
  }
  /* Leaf faces are decorative copies: strip ids so a face never
     duplicates a live control's id while it is in the document. */
  function stripFaceIds(node) {
    if (node.removeAttribute) node.removeAttribute("id");
    Array.prototype.forEach.call(node.querySelectorAll("[id]"), function (n) { n.removeAttribute("id"); });
    return node;
  }
  /* A flip face for one half of a spread: a complete spread render
     (same markup, same .book-spread context, full book width) sliced
     to the half the turning page occupies — see the .flip-face
     .book-spread CSS for why a bare page is not faithful enough. */
  function faceSpread(sp, half) {
    var el = elFromHtml(spreadDivHtml(sp));
    el.classList.add(half === "right" ? "slice-right" : "slice-left");
    return stripFaceIds(el);
  }

  /* Animate a leaf turning between the spread/page being left and the one
     being opened. The layer underneath is swapped to the in-between state
     a real book shows mid-turn; when the animation ends (or the safety
     timeout fires) the destination is rendered for real, fully wired.
     The face that starts the turn is a CLONE of the live spread/page,
     captured before the beneath swap replaces it, so the leaf's first
     face is the page exactly as painted. The face it reveals is a fresh
     render of the destination spread/page in the same container context,
     sliced to the same half, so mid-flip frames are pixel-faithful to
     the settled pages in spread and single mode, forward and back. */
  function flipTurn(from, to, dir) {
    var pagesEl = q(".book-pages");
    if (!pagesEl) return false;
    var spread = spreadActive();
    var frontNode, backNode;
    if (spread) {
      var oldSp = spreadOf(spreadStartFor(from));
      var newSp = spreadOf(spreadStartFor(to));
      var spreadEl = pagesEl.querySelector(".book-spread");
      if (!spreadEl) return false;
      var liveClone = stripFaceIds(spreadEl.cloneNode(true));
      if (dir === "next") {
        liveClone.classList.add("slice-right");
        frontNode = liveClone;
        backNode = faceSpread(newSp, "left");
        spreadEl.innerHTML = pageSlot(oldSp.left, "left") + pageSlot(newSp.right, "right");
      } else {
        liveClone.classList.add("slice-left");
        backNode = liveClone;
        frontNode = faceSpread(newSp, "right");
        spreadEl.innerHTML = pageSlot(newSp.left, "left") + pageSlot(oldSp.right, "right");
      }
    } else {
      var singleEl = pagesEl.querySelector(".book-single");
      if (!singleEl) return false;
      if (dir === "next") {
        frontNode = stripFaceIds(singleEl.cloneNode(true));
        singleEl.innerHTML = pageSlot(to, "single");
      } else {
        frontNode = stripFaceIds(elFromHtml(singleDivHtml(to)));
        singleEl.innerHTML = pageSlot(from, "single");
      }
      backNode = elFromHtml('<div class="book-page single blank-back" aria-hidden="true"></div>');
    }
    var leaf = document.createElement("div");
    leaf.className = "flip-leaf " + (spread ? "half" : "full");
    leaf.setAttribute("aria-hidden", "true");
    var frontFace = document.createElement("div");
    frontFace.className = "flip-face flip-front";
    frontFace.appendChild(frontNode);
    var backFace = document.createElement("div");
    backFace.className = "flip-face flip-back";
    backFace.appendChild(backNode);
    leaf.appendChild(frontFace);
    leaf.appendChild(backFace);
    leaf.style.transform = dir === "next" ? "rotateY(0deg)" : "rotateY(-180deg)";
    pagesEl.appendChild(leaf);
    flipping = true;
    setTimeout(function () {
      leaf.style.transform = dir === "next" ? "rotateY(-180deg)" : "rotateY(0deg)";
    }, 30);
    var done = false;
    function finish() {
      if (done) return;
      done = true;
      flipping = false;
      renderPage();
      drainPendingTurn();
    }
    leaf.addEventListener("transitionend", function (e) { if (e.propertyName === "transform") finish(); });
    setTimeout(finish, 700);
    return true;
  }

  /* Turn requests are gated on decode (see decodeView above) and
     serialised: while a decode or a leaf animation is in flight, a new
     request replaces the pending one instead of queueing — rapid taps
     land on the latest destination with no intermediate flashes, and a
     request back to the current page cancels the pending turn. */
  var turnBusy = false;
  var turnSeq = 0;
  var pendingTurn = null;
  function turnTo(target, dir) {
    if (target == null) return;
    /* A closed (or mid-swing) book does not turn pages. */
    if (state.mode === "book" && (!state.opened || openingBook || closingBook)) return;
    dismissHint();
    if (target === state.page) {
      pendingTurn = null;
      turnSeq++;
      return;
    }
    if (flipping || turnBusy) {
      pendingTurn = { target: target, dir: dir };
      turnSeq++;
      return;
    }
    startTurn(target, dir);
  }
  function startTurn(target, dir) {
    var seq = ++turnSeq;
    turnBusy = true;
    decodeView(target).then(function () {
      if (seq !== turnSeq) { turnBusy = false; drainPendingTurn(); return; }
      turnBusy = false;
      if (target === state.page) { drainPendingTurn(); return; }
      var from = state.page;
      state.page = target;
      q("#page-count").textContent = countText();
      scrollTop();
      if (state.mode !== "book" || !flipTurn(from, target, dir)) {
        renderPage();
        drainPendingTurn();
      }
      /* When flipTurn runs, its finish() drains the pending turn. */
    });
  }
  function drainPendingTurn() {
    if (!pendingTurn) return;
    var p = pendingTurn;
    pendingTurn = null;
    if (p.target != null && p.target !== state.page && !flipping && !turnBusy) startTurn(p.target, p.dir);
    else if (p.target != null && p.target !== state.page) pendingTurn = p;
  }

  function submitNote(e) {
    e.preventDefault();
    var name = q("#note-name").value.trim();
    var note = q("#note-text").value.trim();
    if (!note) return;
    if (isPreview) { q("#note-result").innerHTML = '<p class="success-text">This is the admin preview, so the note was not sent. Clients can send real notes from the shared link.</p>'; return; }
    rest("client_notes", { method: "POST", prefer: "return=minimal", body: { album_id: album.id, client_name: name || null, note: note } })
      .then(function () {
        logEvent(album.id, "note");
        q("#note-result").innerHTML = '<p class="success-text">Thank you. Your note has been sent to Mr. William.</p>';
        q("#note-text").value = "";
      })
      .catch(function (err) { q("#note-result").innerHTML = '<p class="error-text">Your note could not be sent: ' + esc(err.message) + '</p>'; });
  }

  function renderGrid() {
    syncUiClasses();
    var gridHtml = groups.map(function (g) {
      return '<div class="grid-chapter"><h3>' + esc(g.title) + '</h3><div class="grid-photos">' +
        g.photos.map(function (p) { return photoFigure(p, "", 600); }).join("") + '</div></div>';
    }).join("");
    /* Downloads live in the Grid (and Story): the toolbar carries the
       one solid Download All button for this view. */
    var toolbar = photos.length ? '<div class="grid-toolbar"><button class="btn" id="download-all-btn" type="button">Download All Photos</button></div>' : "";
    q("#album-body").innerHTML = toolbar + (gridHtml || '<div class="empty">No photos in this album yet.</div>');
    q("#page-count").textContent = photos.length + " photos";
    wirePhotoActions();
    var dlAll = q("#download-all-btn");
    if (dlAll) dlAll.addEventListener("click", function () { downloadAll(photos, isPreview ? null : album.id); });
  }

  /* ----- the Favourites view -----
     The guest's own kept photos, gathered in one place: the framed
     prints of the Grid, a count, one button that downloads the set,
     and a way back to browsing when the set is still empty. Tapping
     a photo opens the viewer on the favourites list itself, so
     swiping moves among the kept photos. Un-hearting a photo here
     removes it at once (toggleFav re-renders this view). */
  function renderFavs() {
    syncUiClasses();
    var favs = favPhotos();
    var head = '<div class="favs-head"><h2>Your favourites</h2><span class="favs-count">' +
      favs.length + (favs.length === 1 ? " photo" : " photos") + '</span></div>';
    var html;
    if (!favs.length) {
      html = head + '<div class="favs-empty"><p>Nothing here yet. Tap the heart on any photo, and it will be kept here for you.</p>' +
        '<button class="btn" id="favs-browse" type="button">Browse the gallery</button></div>';
    } else {
      html = head + '<div class="grid-toolbar"><button class="btn" id="download-favs-btn" type="button">Download favourites</button></div>' +
        '<div class="grid-photos">' + favs.map(function (p) { return photoFigure(p, "", 600); }).join("") + '</div>';
    }
    q("#album-body").innerHTML = html;
    q("#page-count").textContent = favs.length + (favs.length === 1 ? " favourite" : " favourites");
    wirePhotoActions(favs);
    var dlFavs = q("#download-favs-btn");
    if (dlFavs) dlFavs.addEventListener("click", function () { downloadAll(favs, isPreview ? null : album.id); });
    var browse = q("#favs-browse");
    if (browse) browse.addEventListener("click", function () { setMode("grid"); });
  }

  /* ----- all-pages overview -----
     A proof-style table of contents for the book: one quiet thumbnail
     per page, tap to jump straight there. It renders into the album
     body like any other view, so it works identically in the client
     album and the admin preview — and, like the preview itself, it
     records nothing (page views were never per-page events). */
  function overviewThumb(i) {
    var pg = pages[i];
    var inner;
    if (pg.type === "cover") {
      inner = cover && cover.external_url
        ? '<span class="ov-photos n1"><img src="' + esc(imgUrl(cover.external_url, 400)) + '" alt="" loading="lazy"></span>'
        : '<span class="ov-text"><span class="ov-label">Cover</span></span>';
    } else if (pg.type === "writeup") {
      inner = '<span class="ov-text"><span class="ov-label">The Story</span><span class="ov-title">' + esc(album.title) + "</span></span>";
    } else if (pg.type === "thanks") {
      inner = '<span class="ov-text"><span class="ov-label">Thank You</span></span>';
    } else if (pg.type === "layout" && pg.layout === "text-photo") {
      inner = '<span class="ov-photos n1">' + pg.photos.map(function (p) { return '<img src="' + esc(imgUrl(p.external_url || "", 400)) + '" alt="" loading="lazy">'; }).join("") + '</span><span class="ov-label">Text + Photo</span>';
    } else {
      inner = '<span class="ov-photos n' + Math.min(pg.photos.length, 4) + '">' + pg.photos.map(function (p) { return '<img src="' + esc(imgUrl(p.external_url || "", 400)) + '" alt="" loading="lazy">'; }).join("") + "</span>";
    }
    return '<button type="button" class="ov-thumb" data-ov-page="' + i + '">' + inner + '<span class="ov-num">Page ' + (i + 1) + "</span></button>";
  }
  function renderOverview() {
    state.overview = true;
    q("#album-body").innerHTML = '<div class="overview"><div class="overview-head"><h2>All pages</h2>' +
      '<button type="button" class="text-action" id="overview-close">Back to the book</button></div>' +
      '<div class="overview-grid">' + pages.map(function (pg, i) { return overviewThumb(i); }).join("") + "</div></div>";
    q("#page-count").textContent = pages.length + " pages";
    scrollTop();
    var close = q("#overview-close");
    if (close) close.addEventListener("click", function () { state.overview = false; renderPage(); });
    Array.prototype.forEach.call(qa("[data-ov-page]"), function (b) {
      b.addEventListener("click", function () { jumpToPage(+b.getAttribute("data-ov-page")); });
    });
  }
  function jumpToPage(target) {
    if (!state.opened) return;
    if (target == null || target < 0 || target >= pages.length) return;
    state.overview = false;
    if (target === state.page) { renderPage(); return; }
    if (viewIndices(state.page).indexOf(target) !== -1) { state.page = target; renderPage(); return; }
    /* Route through the same decode-gated turn as Next/Previous: the
       flip helper finds no .book-pages under the overview and falls
       back to a plain render of the destination. */
    turnTo(target, target > state.page ? "next" : "prev");
  }

  /* Wires the photos in the current view. The optional list is the
     viewer's travelling set: the Grid and the book hand it the whole
     album, the Favourites view hands it the kept photos, so a tap
     opens the viewer on the set the guest is actually looking at.
     Hearts all run through the one toggleFav. */
  function wirePhotoActions(list) {
    var viewList = list || photos;
    Array.prototype.forEach.call(qa("[data-lightbox]"), function (img) {
      img.addEventListener("click", function () { openLightbox(viewList, img.getAttribute("data-lightbox"), viewerCtx()); });
    });
    Array.prototype.forEach.call(qa("[data-fav]"), function (btn) {
      var id = btn.getAttribute("data-fav");
      if (state.faved[id]) btn.classList.add("faved");
      btn.addEventListener("click", function () { toggleFav(id); });
    });
    Array.prototype.forEach.call(qa("[data-dl]"), function (btn) {
      btn.addEventListener("click", function () {
        var p = photos.filter(function (x) { return x.id === btn.getAttribute("data-dl"); })[0];
        if (p && p.external_url) { downloadOne(p.external_url); if (!isPreview) logEvent(album.id, "download", p.id); }
      });
    });
  }

  function setMode(mode) {
    /* A mode switch mid-swing settles the swing instantly first. */
    if (openingBook) finishOpenNow();
    if (closingBook) finishCloseNow();
    state.mode = mode;
    state.overview = false;
    Array.prototype.forEach.call(qa(".mode-switch button"), function (b) {
      b.classList.toggle("active", b.getAttribute("data-mode") === mode);
    });
    var ovBtn = q("#overview-btn");
    if (ovBtn) ovBtn.style.display = mode === "book" ? "" : "none";
    syncTabbar();
    syncUiClasses();
    var nav = q("#book-nav");
    if (mode === "book") { nav.style.display = ""; renderBookSurface(); }
    else if (mode === "grid") { nav.style.display = "none"; renderGrid(); }
    else if (mode === "favs") { nav.style.display = "none"; renderFavs(); }
    else if (mode === "story") { nav.style.display = ""; renderBookSurface(); openStory(photos, viewerCtx()); }
  }

  container.innerHTML =
    '<div class="album-topbar"><span class="album-name">' + esc(album.title) + '</span>' +
    '<div class="album-controls"><div class="mode-switch album-modes"><button type="button" data-mode="book" class="active">Book</button>' +
    '<button type="button" data-mode="grid">Grid</button><button type="button" data-mode="story">Story</button></div>' +
    '<button class="share-btn" id="overview-btn" type="button">All pages</button>' +
    '<button class="share-btn" id="copy-link-btn" type="button">Share</button></div></div>' +
    '<div id="album-body"></div>' +
    '<div class="book-nav" id="book-nav"><button class="page-btn" id="prev-btn" type="button">Previous</button>' +
    '<span class="page-count" id="page-count"></span><button class="page-btn" id="next-btn" type="button">Next</button>' +
    '<button class="page-btn pages-btn" id="pages-btn" type="button">Pages</button></div>' +
    /* The phone bottom bar: the album's five stops in thumb reach.
       It is in the DOM at every width and shown only under .phone-ui
       (styles.css); the desktop top bar keeps its own controls. */
    '<nav class="album-tabbar" aria-label="Album">' +
    '<button type="button" class="tab-btn" data-tab="book">' + bookTabSvg() + '<span>Book</span></button>' +
    '<button type="button" class="tab-btn" data-tab="grid">' + galleryTabSvg() + '<span>Gallery</span></button>' +
    '<button type="button" class="tab-btn" data-tab="story">' + storyTabSvg() + '<span>Story</span></button>' +
    '<button type="button" class="tab-btn" data-tab="favs">' + heartSvg() + '<span>Favourites</span></button>' +
    '<button type="button" class="tab-btn" data-tab="share">' + shareSvg() + '<span>Share</span></button>' +
    '</nav>';

  q("#copy-link-btn").addEventListener("click", function () { shareOrCopy(albumLink(album.album_code), this); });
  q("#overview-btn").addEventListener("click", function () { if (state.mode === "book" && state.opened) renderOverview(); });
  /* On phones the All-pages control moves into the page row (the
     top bar there carries the title alone). */
  q("#pages-btn").addEventListener("click", function () { if (state.mode === "book" && state.opened) renderOverview(); });
  Array.prototype.forEach.call(qa(".album-tabbar [data-tab]"), function (b) {
    b.addEventListener("click", function () {
      var t = b.getAttribute("data-tab");
      if (t === "share") { shareOrCopy(albumLink(album.album_code), null); return; }
      setMode(t);
    });
  });
  syncTabbar();
  syncUiClasses();
  /* The album's name has first claim on the top bar. In a narrow
     frame (a phone, or the admin phone preview) the overview control
     shortens to "Pages" and the bar's gaps tighten (see the ≤560px
     rules in styles.css) so a readable stretch of the title always
     survives instead of collapsing to an ellipsis stub. The frame
     measured is this view's own container, so the preview's phone
     width behaves exactly like a real phone. */
  var ovLabelBtn = q("#overview-btn");
  function fitOvLabel() {
    if (!ovLabelBtn || !document.contains(container)) return;
    ovLabelBtn.textContent = container.clientWidth > 0 && container.clientWidth <= 560 ? "Pages" : "All pages";
  }
  fitOvLabel();
  window.addEventListener("resize", fitOvLabel);
  q("#prev-btn").addEventListener("click", function () { prevAction(); });
  q("#next-btn").addEventListener("click", function () {
    if (state.mode === "book" && !state.opened) { openBook(); return; }
    turnTo(nextTarget(), "next");
  });
  // Tapping the right half of the book turns forward, the left half back.
  // Interactive elements (photos, buttons, the note form) keep their own job.
  q("#album-body").addEventListener("click", function (e) {
    if (state.mode !== "book") return;
    if (e.target.closest("button, a, input, textarea, select, label, form, [data-lightbox], figcaption")) return;
    var book = e.target.closest(".book");
    if (!book) return;
    var r = book.getBoundingClientRect();
    if (!r.width) return;
    if ((e.clientX - r.left) / r.width > 0.5) turnTo(nextTarget(), "next");
    else prevAction();
  });
  // If the screen crosses the spread breakpoint (rotation, preview width
  // switch), re-render so the book shows the right number of pages. A
  // crossing of the phone boundary (rotation into landscape, a window
  // narrowed past 640px, the preview width switch) re-renders whatever
  // surface is showing, so the phone-only pieces — the solid Open
  // Album button, the date-only cover, the bottom bar's presence —
  // always match the frame the guest is holding.
  var resizeTimer = null;
  var lastPhoneUi = phoneLayout();
  window.addEventListener("resize", function () {
    if (!document.contains(container)) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      /* The closed book's centring lift is a JS-computed transform
         now (it was a CSS margin the engine recomputed for free):
         refresh it on any resize that leaves the lid resting, so a
         plain viewport change (a phone's URL bar settling, a
         window dragged taller) cannot strand the book off-centre. */
      var lidRoot = q(".cbook");
      if (lidRoot && !openingBook && !closingBook) {
        var liftEl = lidRoot.querySelector(".cb-lift");
        if (liftEl) {
          var nl = closedLiftPx();
          cbLift = nl;
          if (nl > 0) { lidRoot.style.setProperty("--cb-lifty", nl.toFixed(1) + "px"); liftEl.classList.add("cb-lifted"); }
          else { lidRoot.style.removeProperty("--cb-lifty"); liftEl.classList.remove("cb-lifted"); }
        }
      }
      var phone = phoneLayout();
      if (phone !== lastPhoneUi) {
        lastPhoneUi = phone;
        syncUiClasses();
        if (state.mode === "book") renderBookSurface();
        else if (state.mode === "grid") renderGrid();
        else if (state.mode === "favs") renderFavs();
        return;
      }
      if (state.mode === "book" && spreadActive() !== lastSpreadState) renderBookSurface();
    }, 180);
  });
  // Swipe left/right turns book pages (buttons still work; grid mode has no paging).
  (function () {
    var body = q("#album-body"); if (!body) return;
    var sx = 0, sy = 0, tracking = false;
    body.addEventListener("touchstart", function (e) {
      if (state.mode !== "book" || !e.touches.length) return;
      sx = e.touches[0].clientX; sy = e.touches[0].clientY; tracking = true;
    }, { passive: true });
    body.addEventListener("touchend", function (e) {
      if (!tracking || state.mode !== "book") { tracking = false; return; }
      tracking = false;
      var t = e.changedTouches && e.changedTouches[0]; if (!t) return;
      var dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      if (!state.opened) { if (dx < 0) openBook(); return; }
      if (dx < 0) turnTo(nextTarget(), "next");
      else if (dx > 0) prevAction();
    }, { passive: true });
  })();
  Array.prototype.forEach.call(qa(".mode-switch button"), function (b) {
    b.addEventListener("click", function () { setMode(b.getAttribute("data-mode")); });
  });
  renderBookSurface();
}

function downloadAll(photos, albumId) {
  var withUrl = photos.filter(function (p) { return p.external_url; });
  withUrl.forEach(function (p, i) { setTimeout(function () { downloadOne(p.external_url); }, i * 700); });
  if (albumId) logEvent(albumId, "download");
}

/* ---------- overlays: the photo viewer (lightbox + story) ----------
   One surface, two entries. Opened on a single photo (from the book,
   the Gallery or the Favourites view) it starts paused on that
   photo; entered as Story it autoplays with its pause control, as
   before. The chrome is a top row (Close, the counter, the caption —
   and Pause in Story) and a bottom row (Favourite, Download, Share)
   over a gradient scrim. On touch, the photo itself is the gesture
   surface: pinch or double-tap zooms (with pan while zoomed), a
   horizontal swipe changes photo only when not zoomed, a swipe down
   dismisses back to the view underneath, and a single tap on the
   photo — never on a control — hides or returns the chrome. The
   chrome always returns when the photo changes. */
function overlayShell(caption) {
  overlayRoot.innerHTML =
    '<div class="overlay viewer">' +
    '<div class="stage-wrap"><img class="stage" src="" alt=""></div>' +
    '<div class="overlay-bar"><button class="overlay-btn v-close" data-ov="close" aria-label="Close">&times;</button>' +
    '<span class="viewer-head"><span class="viewer-count"></span><span class="caption">' + esc(caption || "") + '</span></span>' +
    '<span class="viewer-top-actions"><button class="overlay-btn" data-ov="pause" style="display:none">Pause</button></span></div>' +
    '<div class="viewer-bottom">' +
    '<button class="v-action" data-ov="fav" type="button">' + heartSvg() + '<span>Favourite</span></button>' +
    '<button class="v-action" data-ov="dl" type="button">' + downloadSvg() + '<span>Download</span></button>' +
    '<button class="v-action" data-ov="share" type="button">' + shareSvg() + '<span>Share</span></button>' +
    '</div>' +
    '<button class="overlay-nav prev" data-ov="prev" aria-label="Previous photo">&#8249;</button>' +
    '<button class="overlay-nav next" data-ov="next" aria-label="Next photo">&#8250;</button>' +
    '<div class="story-progress"></div></div>';
  return overlayRoot.firstElementChild;
}
function closeOverlay() { stopStory(); overlayRoot.innerHTML = ""; }

function openViewer(list, startIdx, opts) {
  opts = opts || {};
  var story = !!opts.story;
  var ctx = opts.ctx || null;
  if (!list.length) return;
  stopStory(); /* a previous Story's timer must not outlive its surface */
  var idx = Math.min(Math.max(0, startIdx || 0), list.length - 1);
  var el = overlayShell("");
  var img = el.querySelector("img.stage");
  var paused = false;
  var scale = 1, tx = 0, ty = 0, chromeOn = true;

  function applyTf(anim) {
    img.style.transition = anim ? "transform .28s ease" : "none";
    img.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + scale + ")";
  }
  function resetZoom() { scale = 1; tx = 0; ty = 0; img.style.transformOrigin = "50% 50%"; applyTf(false); }
  function setChrome(v) {
    chromeOn = v;
    el.classList.toggle("chrome-off", !v);
  }
  function favState() {
    var p = list[idx];
    el.querySelector('[data-ov="fav"]').classList.toggle("faved", !!(ctx && p && ctx.isFaved(p.id)));
  }
  function progressText() {
    el.querySelector(".story-progress").textContent = story ? ("Story · " + (idx + 1) + " / " + list.length + (paused ? " · Paused" : "")) : "";
  }
  function show() {
    var p = list[idx]; if (!p) return;
    resetZoom();
    img.src = story ? imgUrl(p.external_url, isNarrowScreen() ? 900 : 1200) : p.external_url;
    el.querySelector(".caption").textContent = p.caption || "";
    el.querySelector(".viewer-count").textContent = (idx + 1) + " / " + list.length;
    progressText();
    favState();
    setChrome(true);
  }
  function go(d) { idx = (idx + d + list.length) % list.length; show(); }

  el.querySelector('[data-ov="close"]').onclick = closeOverlay;
  el.querySelector('[data-ov="prev"]').onclick = function () { go(-1); };
  el.querySelector('[data-ov="next"]').onclick = function () { go(1); };
  el.querySelector('[data-ov="dl"]').onclick = function () { var p = list[idx]; if (p) downloadOne(p.external_url); };
  el.querySelector('[data-ov="fav"]').onclick = function () {
    var p = list[idx];
    if (ctx && p) { ctx.toggleFav(p.id); favState(); }
  };
  el.querySelector('[data-ov="share"]').onclick = function () {
    if (ctx && ctx.code) shareOrCopy(albumLink(ctx.code), null);
  };
  var pauseBtn = el.querySelector('[data-ov="pause"]');
  if (story) {
    pauseBtn.style.display = "";
    pauseBtn.onclick = function () {
      paused = !paused;
      pauseBtn.textContent = paused ? "Play" : "Pause";
      progressText();
    };
    // Tap zones: left third = previous, right third = next. The centre
    // stays clear so the photo itself is never a surprise button.
    var zonePrev = document.createElement("button");
    zonePrev.type = "button"; zonePrev.className = "story-zone prev"; zonePrev.setAttribute("aria-label", "Previous photo");
    var zoneNext = document.createElement("button");
    zoneNext.type = "button"; zoneNext.className = "story-zone next"; zoneNext.setAttribute("aria-label", "Next photo");
    el.appendChild(zonePrev); el.appendChild(zoneNext);
    zonePrev.onclick = function () { go(-1); };
    zoneNext.onclick = function () { go(1); };
    stopStory();
    storyTimer = setInterval(function () { if (!paused && scale <= 1.02) go(1); }, 4000);
  }

  /* ----- gestures ----- */
  function tdist(t) {
    var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY;
    return Math.sqrt(dx * dx + dy * dy) || 1;
  }
  function clampPan(v, horiz) {
    var lim = ((scale - 1) * (horiz ? (img.clientWidth || 300) : (img.clientHeight || 300))) / 2 + 60;
    return Math.max(-lim, Math.min(lim, v));
  }
  function zoomAt(cx, cy) {
    if (scale > 1) { scale = 1; tx = 0; ty = 0; img.style.transformOrigin = "50% 50%"; applyTf(true); return; }
    var r = img.getBoundingClientRect();
    if (r.width && r.height) {
      var ox = Math.max(0, Math.min(100, ((cx - r.left) / r.width) * 100));
      var oy = Math.max(0, Math.min(100, ((cy - r.top) / r.height) * 100));
      img.style.transformOrigin = ox + "% " + oy + "%";
    }
    scale = 2.2; tx = 0; ty = 0;
    applyTf(true);
  }
  var g = null, lastTap = null, tapTimer = null, lastTouchEnd = 0;
  el.addEventListener("touchstart", function (e) {
    if (e.target.closest(".overlay-bar, .viewer-bottom")) { g = null; return; }
    if (e.touches.length === 2) {
      g = { pinch: true, d0: tdist(e.touches), s0: scale };
      if (tapTimer) { clearTimeout(tapTimer); tapTimer = null; }
    } else if (e.touches.length === 1) {
      var t = e.touches[0];
      g = { pinch: false, x0: t.clientX, y0: t.clientY, tx0: tx, ty0: ty, t0: Date.now(), moved: false };
    }
  }, { passive: true });
  el.addEventListener("touchmove", function (e) {
    if (!g) return;
    if (g.pinch && e.touches.length === 2) {
      e.preventDefault();
      scale = Math.max(1, Math.min(4, g.s0 * tdist(e.touches) / g.d0));
      if (scale <= 1.01) { scale = 1; tx = 0; ty = 0; }
      applyTf(false);
    } else if (!g.pinch && e.touches.length === 1) {
      var t = e.touches[0];
      var dx = t.clientX - g.x0, dy = t.clientY - g.y0;
      if (Math.abs(dx) > 10 || Math.abs(dy) > 10) g.moved = true;
      if (scale > 1 && g.moved) {
        e.preventDefault();
        tx = clampPan(g.tx0 + dx, true);
        ty = clampPan(g.ty0 + dy, false);
        applyTf(false);
      }
    }
  }, { passive: false });
  el.addEventListener("touchend", function (e) {
    lastTouchEnd = Date.now();
    if (!g) return;
    if (g.pinch) {
      if (e.touches.length === 0) {
        if (scale < 1.05 && scale !== 1) { scale = 1; tx = 0; ty = 0; applyTf(true); }
        g = null;
      }
      return;
    }
    if (e.touches.length > 0) return;
    var gg = g; g = null;
    var t = e.changedTouches && e.changedTouches[0];
    if (!t) return;
    var dx = t.clientX - gg.x0, dy = t.clientY - gg.y0;
    /* While zoomed, a moved touch was a pan and changes nothing —
       but an unmoved touch is still a tap: it counts toward the
       double-tap that zooms back out, and toward the chrome
       toggle. Swipes (photo changes, the dismiss) belong to the
       unzoomed photo only. */
    if (scale > 1) {
      if (gg.moved) return;
    } else {
      if (dy > 70 && Math.abs(dy) > Math.abs(dx)) { closeOverlay(); return; }
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) { go(dx < 0 ? 1 : -1); return; }
    }
    if (!gg.moved && Date.now() - gg.t0 < 350 && !e.target.closest("button")) {
      var now = Date.now();
      if (lastTap && now - lastTap.t < 320 && Math.abs(t.clientX - lastTap.x) < 44 && Math.abs(t.clientY - lastTap.y) < 44) {
        lastTap = null;
        if (tapTimer) { clearTimeout(tapTimer); tapTimer = null; }
        zoomAt(t.clientX, t.clientY);
      } else {
        lastTap = { t: now, x: t.clientX, y: t.clientY };
        /* The chrome toggle waits out the double-tap window, so a
           zoom never flashes the chrome off and on first. */
        if (tapTimer) clearTimeout(tapTimer);
        tapTimer = setTimeout(function () { tapTimer = null; setChrome(!chromeOn); }, 270);
      }
    }
  }, { passive: true });
  /* Desktop: double-click zooms, as the double-tap does. (A synthetic
     dblclick trailing a touch double-tap is ignored.) */
  el.addEventListener("dblclick", function (e) {
    if (Date.now() - lastTouchEnd < 600) return;
    if (e.target.closest("button, .overlay-bar, .viewer-bottom")) return;
    zoomAt(e.clientX, e.clientY);
  });
  show();
}

function openLightbox(list, startId, ctx) {
  var useList = (list || []).filter(function (p) { return p.external_url; });
  if (!useList.length) return;
  var idx = Math.max(0, useList.findIndex(function (p) { return p.id === startId; }));
  openViewer(useList, idx, { story: false, ctx: ctx || null });
}

function openStory(list, ctx) {
  var useList = (list || []).filter(function (p) { return p.external_url; });
  if (!useList.length) return;
  openViewer(useList, 0, { story: true, ctx: ctx || null });
}

/* ---------- admin: app shell with sidebar ---------- */
var adminData = { projects: [], albums: [], sharing: {}, photoTotal: 0 };
var adminUI = { view: "dashboard", projectId: null, albumId: null, section: "photos", previewWidth: "desktop" };
var adminPhotos = [];
var photoMetrics = {}; // photoId -> {sharp, hash}

function adminToken() { var s = adminSession(); return s ? s.access_token : null; }
function patch(path, body) {
  return rest(path, { method: "PATCH", token: adminToken(), prefer: "return=minimal", body: body });
}
function adminProject() { return adminData.projects.filter(function (p) { return p.id === adminUI.projectId; })[0] || null; }
function adminAlbum() { return adminData.albums.filter(function (a) { return a.id === adminUI.albumId; })[0] || null; }
function waLink(album) {
  return "https://wa.me/?text=" + encodeURIComponent("Hello, your photos are ready. Here is your album: " + albumLink(album.album_code));
}

function renderAdmin() {
  var s = adminSession();
  if (!s) { renderAdminLogin(); return; }
  ensureAdminSession().then(function (ok) {
    if (!ok) return; // expired: expireAdminSession() already showed the login screen
    renderAdminShell();
    loadAdminData().then(function () { renderAdminMain(); }).catch(function (err) {
      if (err && err.status === 401) return; // loadAdminData already routed to login-with-notice
      var m = document.getElementById("admin-main");
      if (m) m.innerHTML = '<div class="notice">Dashboard could not be loaded: ' + esc(err.message) + '</div>';
    });
  });
}

function loadAdminData() {
  var t = adminToken();
  var authFailed = false;
  return Promise.all([
    rest("projects?select=*&order=created_at.desc", { token: t }).catch(function (err) {
      if (err && err.status === 401) authFailed = true;
      return [];
    }),
    rest("albums?select=*&order=created_at.desc", { token: t }).catch(function () { return []; }),
    rest("sharing_settings?select=*", { token: t }).catch(function () { return []; }),
    rest("photos?select=id", { token: t, count: true, prefer: "count=exact" }).catch(function () { return { total: 0 }; })
  ]).then(function (res) {
    if (authFailed) {
      /* A 401 here means the token died mid-session. Never render the
         tolerant empty lists — that reads as "all my work is gone". */
      expireAdminSession();
      var err = new Error("Session expired"); err.status = 401; throw err;
    }
    adminData.projects = res[0] || [];
    adminData.albums = res[1] || [];
    adminData.sharing = {};
    (res[2] || []).forEach(function (sh) { adminData.sharing[sh.album_id] = sh; });
    adminData.photoTotal = (res[3] && res[3].total) || 0;
    if (adminUI.projectId && !adminProject()) adminUI.projectId = null;
    if (adminUI.projectId) {
      var mine = adminData.albums.filter(function (a) { return a.project_id === adminUI.projectId; });
      if (!adminAlbum() || adminAlbum().project_id !== adminUI.projectId) adminUI.albumId = mine.length ? mine[0].id : null;
    }
  });
}

function renderAdminShell() {
  var s = adminSession();
  var proj = adminProject();
  function navBtn(view, label) {
    return '<button type="button" class="side-nav-btn' + (adminUI.view === view ? " active" : "") + '" data-nav="' + view + '">' + label + '</button>';
  }
  function secBtn(sec, label) {
    return '<button type="button" class="side-nav-btn sub' + (adminUI.view === "project" && adminUI.section === sec ? " active" : "") + '" data-sec="' + sec + '">' + label + '</button>';
  }
  app.innerHTML =
    '<div class="admin-shell">' +
    '<aside class="admin-side">' +
      '<div class="side-brand">Evergreen <em>Photography</em></div>' +
      '<div class="side-user">' + esc(s.email || "") + '<span>Admin · Mr. William</span></div>' +
      '<nav class="side-nav">' +
        navBtn("dashboard", "Dashboard") + navBtn("projects", "Projects") + navBtn("albums", "Albums") +
        (proj ? '<div class="side-proj"><div class="side-proj-name">' + esc(proj.client_name) + '</div>' +
          secBtn("photos", "Photos") + secBtn("book", "Book") + secBtn("preview", "Preview") + secBtn("share", "Share") + '</div>' : "") +
      '</nav>' +
      '<div class="side-foot">' +
        '<button type="button" class="side-nav-btn" id="side-theme">Theme: ' + (document.documentElement.getAttribute("data-theme") === "dark" ? "Dark" : "Light") + '</button>' +
        '<button type="button" class="side-nav-btn" id="side-logout">Sign out</button>' +
      '</div>' +
    '</aside>' +
    '<section class="admin-main" id="admin-main"><div class="loading">Loading…</div></section>' +
    '</div>';

  Array.prototype.forEach.call(app.querySelectorAll("[data-nav]"), function (b) {
    b.addEventListener("click", function () { adminUI.view = b.getAttribute("data-nav"); renderAdminShell(); renderAdminMain(); });
  });
  Array.prototype.forEach.call(app.querySelectorAll("[data-sec]"), function (b) {
    b.addEventListener("click", function () { adminUI.view = "project"; adminUI.section = b.getAttribute("data-sec"); renderAdminShell(); renderAdminMain(); });
  });
  document.getElementById("side-theme").addEventListener("click", function () {
    document.getElementById("theme-toggle").click();
    this.textContent = "Theme: " + (document.documentElement.getAttribute("data-theme") === "dark" ? "Dark" : "Light");
  });
  document.getElementById("side-logout").addEventListener("click", function () {
    try { localStorage.removeItem("evergreen_admin_session"); } catch (e) {}
    renderAdmin();
  });
}

function openProject(projectId, albumId, section) {
  adminUI.projectId = projectId;
  var mine = adminData.albums.filter(function (a) { return a.project_id === projectId; });
  adminUI.albumId = albumId || (mine.length ? mine[0].id : null);
  adminUI.view = "project";
  adminUI.section = section || "photos";
  renderAdminShell();
  renderAdminMain();
}

function renderAdminMain() {
  var main = document.getElementById("admin-main");
  if (!main) return;
  if (adminUI.view === "dashboard") renderDashboard(main);
  else if (adminUI.view === "projects") renderProjectsView(main);
  else if (adminUI.view === "albums") renderAlbumsView(main);
  else if (adminUI.view === "project") renderProjectView(main);
  else renderDashboard(main);
}

function statRow() {
  return '<div class="stat-row"><div class="stat"><div class="num">' + adminData.projects.length + '</div><div class="lbl">Projects</div></div>' +
    '<div class="stat"><div class="num">' + adminData.albums.length + '</div><div class="lbl">Albums</div></div>' +
    '<div class="stat"><div class="num">' + adminData.albums.filter(function (a) { return a.published; }).length + '</div><div class="lbl">Published</div></div>' +
    '<div class="stat"><div class="num">' + adminData.photoTotal + '</div><div class="lbl">Photos</div></div></div>';
}

function renderDashboard(main) {
  var projName = {}; adminData.projects.forEach(function (p) { projName[p.id] = p.client_name; });
  main.innerHTML = '<h1 class="admin-h1">Dashboard</h1>' + statRow() +
    '<div class="admin-card"><h2>Recent projects</h2><p class="sub">Open a project to add photos, arrange the album, preview it and share it.</p>' +
    (adminData.projects.length ? adminData.projects.slice(0, 6).map(function (p) {
      return '<div class="list-row"><div><strong>' + esc(p.client_name) + '</strong><span>' + esc(p.event_type || "") + (p.event_date ? " · " + fmtDate(p.event_date) : "") + '</span></div>' +
        '<button type="button" class="btn ghost small" data-open-project="' + esc(p.id) + '">Open</button></div>';
    }).join("") : '<p class="sub">No projects yet. Create the first one under Projects.</p>') + '</div>' +
    '<div class="admin-card"><h2>Recent albums</h2>' +
    (adminData.albums.length ? adminData.albums.slice(0, 6).map(function (a) {
      return '<div class="list-row"><div><strong>' + esc(a.title) + '</strong><span>' + esc(projName[a.project_id] || "") + " · " + esc(a.album_code) + '</span></div>' +
        '<span class="pill' + (a.published ? "" : " off") + '">' + (a.published ? "Published" : "Draft") + '</span></div>';
    }).join("") : '<p class="sub">No albums yet.</p>') + '</div>';
  wireOpenProject(main);
}
function wireOpenProject(scope) {
  Array.prototype.forEach.call(scope.querySelectorAll("[data-open-project]"), function (b) {
    b.addEventListener("click", function () { openProject(b.getAttribute("data-open-project"), null, "photos"); });
  });
}

function renderProjectsView(main) {
  main.innerHTML = '<h1 class="admin-h1">Projects</h1>' +
    '<div class="admin-card"><h2>All projects</h2><p class="sub">One project per client or event.</p>' +
    (adminData.projects.length ? '<table class="admin-table"><tr><th>Client</th><th>Event</th><th>Date</th><th>Status</th><th></th></tr>' +
      adminData.projects.map(function (p) {
        return '<tr><td>' + esc(p.client_name) + '</td><td>' + esc(p.event_type || "") + '</td><td>' + fmtDate(p.event_date) + '</td>' +
          '<td><span class="pill">' + esc(p.status || "draft") + '</span></td>' +
          '<td><button type="button" class="btn ghost small" data-open-project="' + esc(p.id) + '">Open</button></td></tr>';
      }).join("") + '</table>' : '<p class="sub">No projects yet.</p>') + '</div>' +
    '<div class="admin-card"><h2>New project</h2><p class="sub">For a new client or event.</p>' +
    '<form id="project-form"><div class="grid-2">' +
    '<div class="field"><label>Client name</label><input id="np-client" required></div>' +
    '<div class="field"><label>Event type</label><input id="np-type" placeholder="Wedding, Portrait, Birthday…"></div>' +
    '<div class="field"><label>Event date</label><input id="np-date" type="date"></div>' +
    '<div class="field"><label>Location</label><input id="np-location"></div></div>' +
    '<button class="btn small" type="submit">Create project</button><div id="project-result"></div></form></div>';
  wireOpenProject(main);
  document.getElementById("project-form").addEventListener("submit", function (e) {
    e.preventDefault();
    rest("projects", { method: "POST", token: adminToken(), prefer: "return=minimal", body: {
      client_name: document.getElementById("np-client").value.trim(),
      event_type: document.getElementById("np-type").value.trim() || null,
      event_date: document.getElementById("np-date").value || null,
      location: document.getElementById("np-location").value.trim() || null
    }}).then(function () { loadAdminData().then(function () { renderAdminShell(); renderAdminMain(); }); })
      .catch(function (err) { document.getElementById("project-result").innerHTML = '<p class="error-text">Could not create the project: ' + esc(err.message) + '</p>'; });
  });
}

function renderAlbumsView(main) {
  var projName = {}; adminData.projects.forEach(function (p) { projName[p.id] = p.client_name; });
  main.innerHTML = '<h1 class="admin-h1">Albums</h1>' +
    '<div class="admin-card"><h2>All albums</h2><p class="sub">Set up an album to add photos, preview it as the client will see it, and share the link.</p>' +
    (adminData.albums.length ? '<table class="admin-table"><tr><th>Album</th><th>Client</th><th>Status</th><th></th></tr>' +
      adminData.albums.map(function (a) {
        var link = albumLink(a.album_code);
        return '<tr><td><strong>' + esc(a.title) + '</strong><br><span style="color:var(--muted)">' + esc(a.album_code) + '</span>' +
          '<div class="row-actions"><button type="button" data-copy="' + esc(link) + '">Copy link</button>' +
          '<a href="' + waLink(a) + '" target="_blank" rel="noopener">WhatsApp</a></div></td>' +
          '<td>' + esc(projName[a.project_id] || "") + '</td>' +
          '<td><span class="pill' + (a.published ? "" : " off") + '">' + (a.published ? "Published" : "Draft") + '</span></td>' +
          '<td><button type="button" class="btn ghost small" data-setup-album="' + esc(a.id) + '" data-setup-project="' + esc(a.project_id) + '">Set up</button></td></tr>';
      }).join("") + '</table>' : '<p class="sub">No albums yet.</p>') + '</div>' +
    '<div class="admin-card"><h2>New album</h2><p class="sub">Under one of the projects. The album code is the last part of the client link.</p>' +
    '<form id="album-form"><div class="grid-2">' +
    '<div class="field"><label>Project</label><select id="na-project" required>' +
      adminData.projects.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.client_name) + '</option>'; }).join("") + '</select></div>' +
    '<div class="field"><label>Album title</label><input id="na-title" required placeholder="Amara and Daniel"></div>' +
    '<div class="field"><label>Album code</label><input id="na-code" required placeholder="amara-daniel"></div>' +
    '<div class="field"><label>&nbsp;</label><label class="check-field"><input type="checkbox" id="na-published"> Published (clients can open it)</label></div></div>' +
    '<button class="btn small" type="submit">Create album</button><div id="album-result"></div></form></div>';
  Array.prototype.forEach.call(main.querySelectorAll("[data-copy]"), function (b) {
    b.addEventListener("click", function () { copyText(b.getAttribute("data-copy"), b); });
  });
  Array.prototype.forEach.call(main.querySelectorAll("[data-setup-album]"), function (b) {
    b.addEventListener("click", function () { openProject(b.getAttribute("data-setup-project"), b.getAttribute("data-setup-album"), "photos"); });
  });
  document.getElementById("album-form").addEventListener("submit", function (e) {
    e.preventDefault();
    rest("albums", { method: "POST", token: adminToken(), prefer: "return=minimal", body: {
      project_id: document.getElementById("na-project").value,
      title: document.getElementById("na-title").value.trim(),
      album_code: document.getElementById("na-code").value.trim().toLowerCase(),
      published: document.getElementById("na-published").checked
    }}).then(function () { loadAdminData().then(function () { renderAdminShell(); renderAdminMain(); }); })
      .catch(function (err) { document.getElementById("album-result").innerHTML = '<p class="error-text">Could not create the album: ' + esc(err.message) + '</p>'; });
  });
}

/* ---------- admin: project view (Photos / Preview / Share) ---------- */
function renderProjectView(main) {
  var proj = adminProject();
  if (!proj) { main.innerHTML = '<div class="notice">That project could not be found.</div>'; return; }
  var mine = adminData.albums.filter(function (a) { return a.project_id === proj.id; });
  if (!adminAlbum() || adminAlbum().project_id !== proj.id) adminUI.albumId = mine.length ? mine[0].id : null;
  var album = adminAlbum();

  var tabs = ["photos", "book", "preview", "share"].map(function (sec) {
    return '<button type="button" class="' + (adminUI.section === sec ? "active" : "") + '" data-tab="' + sec + '">' +
      (sec === "photos" ? "Photos" : sec === "book" ? "Book" : sec === "preview" ? "Preview" : "Share") + '</button>';
  }).join("");

  main.innerHTML =
    '<div class="proj-head"><div><h1 class="admin-h1">' + esc(proj.client_name) + '</h1>' +
    '<p class="sub">' + esc(proj.event_type || "") + (proj.event_date ? " · " + fmtDate(proj.event_date) : "") + (proj.location ? " · " + esc(proj.location) : "") + '</p></div>' +
    '<span class="pill">' + esc(proj.status || "draft") + '</span></div>' +
    (mine.length > 1 ? '<div class="field" style="max-width:340px"><label>Album</label><select id="album-picker">' +
      mine.map(function (a) { return '<option value="' + esc(a.id) + '"' + (album && a.id === album.id ? " selected" : "") + '>' + esc(a.title) + ' (' + esc(a.album_code) + ')</option>'; }).join("") + '</select></div>' : "") +
    (album ? '<div class="mode-switch admin-tabs">' + tabs + '</div><div id="project-section"></div>'
      : '<div class="admin-card"><h2>No album yet for this project</h2><p class="sub">Create the album, then add photos to it here.</p>' +
        '<form id="first-album-form"><div class="grid-2"><div class="field"><label>Album title</label><input id="fa-title" required value="' + esc(proj.client_name) + '"></div>' +
        '<div class="field"><label>Album code</label><input id="fa-code" required placeholder="e.g. ' + esc(proj.client_name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")) + '"></div></div>' +
        '<button class="btn small" type="submit">Create album</button><div id="fa-result"></div></form></div>');

  var picker = document.getElementById("album-picker");
  if (picker) picker.addEventListener("change", function () { adminUI.albumId = picker.value; adminPhotos = []; renderAdminShell(); renderAdminMain(); });
  var fa = document.getElementById("first-album-form");
  if (fa) fa.addEventListener("submit", function (e) {
    e.preventDefault();
    rest("albums", { method: "POST", token: adminToken(), prefer: "return=representation", body: {
      project_id: proj.id, title: document.getElementById("fa-title").value.trim(),
      album_code: document.getElementById("fa-code").value.trim().toLowerCase(), published: false
    }}).then(function (rows) {
      adminUI.albumId = rows && rows[0] ? rows[0].id : null;
      return loadAdminData();
    }).then(function () { renderAdminShell(); renderAdminMain(); })
      .catch(function (err) { document.getElementById("fa-result").innerHTML = '<p class="error-text">Could not create the album: ' + esc(err.message) + '</p>'; });
  });
  if (!album) return;

  Array.prototype.forEach.call(main.querySelectorAll("[data-tab]"), function (b) {
    b.addEventListener("click", function () { adminUI.section = b.getAttribute("data-tab"); renderAdminShell(); renderAdminMain(); });
  });

  var section = document.getElementById("project-section");
  if (adminUI.section === "preview") renderPreviewSection(section, proj, album);
  else if (adminUI.section === "share") renderShareSection(section, proj, album);
  else if (adminUI.section === "book") renderBookSection(section, proj, album);
  else renderPhotosSection(section, proj, album);
}

/* ----- Book Designer -----
   The system auto-designs the book (autoDesignBook); here the admin edits
   it page by page. The working copy lives in bookWork; nothing reaches
   clients until "Save design" writes albums.book_layout. Entering the
   section always restarts from the saved design (or the auto design). */
var bookWork = null, bookSaved = null, bookDirty = false, bookPicker = null, bookChapters = [], bookAlbumId = null;
var bookSelected = null, bookCurrentAlbum = null, bookCoverStyleWork = "framed", bookColorWork = "evergreen";

function bookVisiblePhotos() { return adminPhotos.filter(function (p) { return !p.is_hidden; }); }
function bookPhotoById(id) { return adminPhotos.filter(function (p) { return p.id === id; })[0] || null; }
function bookPlacedMap() {
  var map = {};
  (bookWork || []).forEach(function (pg, i) { pg.photos.forEach(function (id) { map[id] = i + 1; }); });
  return map;
}
function sanitizeBookLayout(raw, byId) {
  raw = layoutPagesOf(raw);
  if (!Array.isArray(raw) || !raw.length) return null;
  var seen = {}, out = [];
  raw.forEach(function (entry) {
    if (!entry || !BOOK_LAYOUTS[entry.layout] || !Array.isArray(entry.photos)) return;
    var ids = [];
    entry.photos.forEach(function (id) {
      if (byId[id] && !seen[id]) { seen[id] = 1; ids.push(id); }
    });
    ids = ids.slice(0, BOOK_LAYOUTS[entry.layout].slots);
    var page = { layout: entry.layout, photos: ids };
    var adj = cleanAdjustMap(entry.adjust, ids);
    if (adj) page.adjust = adj;
    var txt = cleanPageText(entry.text);
    if (txt) page.text = txt;
    out.push(page);
  });
  return out.length ? out : null;
}
function bookStatusText() {
  var sizePart = bookCurrentAlbum ? "Book size: " + BOOK_SIZES[bookSizeOf(bookCurrentAlbum)].name + " · " : "";
  if (bookSaved) return sizePart + (bookDirty ? "Unsaved changes · clients still see the saved design" : "Saved design · clients see exactly these pages");
  return sizePart + (bookDirty ? "Auto-designed · not saved yet" : "Automatic · the book designs itself until you save a design");
}
/* The working copy's crop adjustment for one photo on one page. */
function getAdjust(pg, photoId) {
  var a = pg && pg.adjust && pg.adjust[photoId];
  if (a) {
    var x = clampNum(a.x, -50, 50), y = clampNum(a.y, -50, 50), s = clampNum(a.s, 1, 3);
    if (x !== null && y !== null && s !== null) return { x: x, y: y, s: s };
  }
  return { x: 0, y: 0, s: 1 };
}
function setAdjust(pg, photoId, x, y, s) {
  x = round2(clampNum(x, -50, 50)); y = round2(clampNum(y, -50, 50)); s = round2(clampNum(s, 1, 3));
  if (!pg.adjust) pg.adjust = {};
  if (x === 0 && y === 0 && s === 1) delete pg.adjust[photoId];
  else pg.adjust[photoId] = { x: x, y: y, s: s };
  if (!Object.keys(pg.adjust).length) delete pg.adjust;
}
function layoutDiagram(layout) {
  switch (layout) {
    case "full-bleed": return '<span class="dg dg-full-bleed"><i class="w"></i></span>';
    case "text-photo": return '<span class="dg dg-text-photo"><span class="dg-lines"><i></i><i></i><i></i></span><i class="p"></i></span>';
    case "full-landscape": return '<span class="dg dg-full-landscape"><i class="w"></i></span>';
    case "full-portrait": return '<span class="dg dg-full-portrait"><i class="t"></i></span>';
    case "pair-portrait": return '<span class="dg dg-pair-portrait"><i class="t"></i><i class="t"></i></span>';
    case "pair-landscape": return '<span class="dg dg-pair-landscape"><i class="w"></i><i class="w"></i></span>';
    case "hero-mix": return '<span class="dg dg-hero-mix"><i class="w"></i><span class="dg-row"><i></i><i></i></span></span>';
    case "trio": return '<span class="dg dg-trio"><i class="t"></i><span class="dg-col"><i></i><i></i></span></span>';
  }
  return "";
}

function renderBookSection(section, proj, album) {
  section.innerHTML = '<div class="admin-card"><h2>Book Designer</h2><p class="sub">Loading the book…</p></div>';
  bookPicker = null;
  bookSelected = null;
  bookCurrentAlbum = album;
  Promise.all([
    rest("photos?album_id=eq." + album.id + "&select=*&order=sort_order.asc", { token: adminToken() }),
    rest("chapters?album_id=eq." + album.id + "&select=*&order=sort_order.asc", { token: adminToken() }).catch(function () { return []; })
  ]).then(function (res) {
    adminPhotos = res[0] || [];
    bookChapters = res[1] || [];
    var byId = {};
    bookVisiblePhotos().forEach(function (p) { byId[p.id] = p; });
    bookSaved = sanitizeBookLayout(album.book_layout, byId);
    bookCoverStyleWork = bookCoverStyle(album);
    bookColorWork = bookCoverColor(album);
    bookWork = bookSaved ? JSON.parse(JSON.stringify(bookSaved)) : autoDesignBook(bookVisiblePhotos(), bookChapters);
    bookDirty = false;
    bookAlbumId = album.id;
    section.innerHTML = '<div id="book-designer"></div>';
    wireBookDesigner(section, proj, album);
    renderBookDesigner();
  }).catch(function (err) {
    section.innerHTML = '<div class="admin-card"><h2>Book Designer</h2><p class="error-text">The book could not be loaded: ' + esc(err.message) + '</p></div>';
  });
}

function renderBookDesigner() {
  var host = document.getElementById("book-designer");
  if (!host || !bookWork) return;
  var placed = bookPlacedMap();
  var unplaced = bookVisiblePhotos().filter(function (p) { return !placed[p.id]; });
  var curSize = bookSizeOf(bookCurrentAlbum);
  var sizePicker =
    '<div class="bd-size-row"><span class="bd-size-label">Book size</span><div class="bd-sizes">' +
    BOOK_SIZE_ORDER.map(function (k) {
      var s = BOOK_SIZES[k];
      var box = s.ratio < 1 ? 'height:26px;aspect-ratio:' + s.ar : (s.ratio === 1 ? 'width:24px;aspect-ratio:' + s.ar : 'width:32px;aspect-ratio:' + s.ar);
      return '<button type="button" class="bd-size-btn' + (k === curSize ? " active" : "") + '" data-bd-size="' + k + '"><span class="bd-size-box"><i style="' + box + '"></i></span>' + esc(s.name) + '</button>';
    }).join("") + '</div>' +
    '<p class="sub">The size saves on its own and fixes the shape of every page in the client book.</p></div>';
  var coverPicker =
    '<div class="bd-size-row"><span class="bd-size-label">Cover style</span><div class="bd-sizes">' +
    COVER_STYLE_ORDER.map(function (k) {
      return '<button type="button" class="bd-size-btn' + (k === bookCoverStyleWork ? " active" : "") + '" data-bd-cover="' + k + '">' + COVER_STYLES[k].name + '</button>';
    }).join("") + '</div>' +
    '<p class="sub">Framed is the classic title page. Full-bleed lets the cover photo fill the page with the title over it. Classic pairs a smaller print with a larger title. The cover style saves together with the design.</p></div>';
  var colorPicker =
    '<div class="bd-size-row"><span class="bd-size-label">Cover colour</span><div class="bd-sizes bd-colors">' +
    COVER_COLOR_ORDER.map(function (k) {
      var c = COVER_COLORS[k];
      return '<button type="button" class="bd-size-btn bd-color-btn' + (k === bookColorWork ? " active" : "") + '" data-bd-color="' + k + '"><span class="bd-color-chip" style="background:' + c.board + '"></span>' + esc(c.name) + '</button>';
    }).join("") + '</div>' +
    '<p class="sub">The cloth colour of the whole book: the closed cover, spine and boards, and the endpaper inside. It saves together with the design, and it stays yours even if you go back to an automatic design.</p></div>';
  host.innerHTML =
    '<div class="admin-card bd-head"><h2>Book Designer</h2>' +
    '<p class="sub" id="bd-status">' + esc(bookStatusText()) + '</p>' +
    '<p class="sub">Design the photo pages of this album. The cover, write-up and thank-you pages are added automatically, and Grid and Story always show every photo. Until you save a design, the book designs itself from the photo order.</p>' +
    sizePicker +
    coverPicker +
    colorPicker +
    '<div class="bd-actions">' +
      '<button type="button" class="btn ghost small" data-bd-autodesign>Auto-design</button>' +
      '<button type="button" class="btn small" data-bd-save>Save design</button>' +
      '<button type="button" class="btn ghost small" data-bd-useauto>Use automatic</button>' +
    '</div><div id="bd-result"></div></div>' +
    bookWork.map(function (pg, i) { return bookPageCard(pg, i); }).join("") +
    '<div class="admin-card bd-unplaced"><h2>Not in the book</h2>' +
    (unplaced.length
      ? '<p class="sub">' + unplaced.length + (unplaced.length === 1 ? " photo is" : " photos are") + ' not placed on any page yet. Unplaced photos still appear to clients in the Grid and Story views.</p>' +
        '<div class="bd-unplaced-grid">' + unplaced.map(function (p) {
          return '<div class="bd-thumb">' + (p.external_url ? '<img src="' + esc(imgUrl(p.external_url, 300)) + '" alt="" loading="lazy">' : '<span class="bd-noimg">No image</span>') +
            '<span class="bd-pick-badge">' + (photoOrientation(p) === "portrait" ? "Portrait" : "Landscape") + '</span></div>';
        }).join("") + '</div>'
      : '<p class="sub">Every photo is placed in the book.</p>') +
    '</div>' +
    '<div class="bd-addpage"><button type="button" class="btn ghost" data-bd-addpage>Add page</button></div>';
  wireBookAdjust();
}

function bookPageCard(pg, idx) {
  var total = bookWork.length, slots = BOOK_LAYOUTS[pg.layout].slots, slotHtml = "";
  for (var s = 0; s < slots; s++) {
    var p = pg.photos[s] ? bookPhotoById(pg.photos[s]) : null;
    var picking = bookPicker && bookPicker.page === idx && bookPicker.slot === s;
    var selected = bookSelected && bookSelected.page === idx && bookSelected.slot === s;
    if (p) {
      var adj = pg.adjust && pg.adjust[p.id] ? pg.adjust[p.id] : null;
      var tf = adj ? ' style="transform:' + adjustTransform(adj) + '"' : "";
      slotHtml += '<div class="bd-slot slot-' + s + ' filled' + (picking ? " picking" : "") + (selected ? " selected" : "") + '" data-bd-slot data-page="' + idx + '" data-slot="' + s + '">' +
        '<div class="print-frame"><img src="' + esc(imgUrl(p.external_url || "", 400)) + '" alt="" loading="lazy"' + tf + '></div>' +
        '<button type="button" class="bd-x" data-bd-remove data-page="' + idx + '" data-slot="' + s + '" aria-label="Remove this photo from the slot">&times;</button>' +
        (selected ? '<button type="button" class="bd-change" data-bd-change data-page="' + idx + '" data-slot="' + s + '">Change photo</button>' : "") +
        (slotMismatch(pg.layout, s, p) ? '<div class="bd-note">shape mismatch — it will crop</div>' : "") +
        '</div>';
    } else {
      slotHtml += '<div class="bd-slot slot-' + s + ' empty' + (picking ? " picking" : "") + '" data-bd-slot data-page="' + idx + '" data-slot="' + s + '"><span class="bd-add">Add photo</span></div>';
    }
  }
  var diagrams = BOOK_LAYOUT_ORDER.map(function (l) {
    return '<button type="button" class="bd-diagram' + (l === pg.layout ? " active" : "") + '" data-bd-diagram data-page="' + idx + '" data-layout="' + l + '" title="' + BOOK_LAYOUTS[l].name + '" aria-label="Layout: ' + BOOK_LAYOUTS[l].name + '">' + layoutDiagram(l) + '</button>';
  }).join("");
  return '<div class="admin-card bd-page">' +
    '<div class="bd-page-head"><span class="bd-page-num">Page ' + (idx + 1) + '</span>' +
    '<span class="bd-layout-name">' + BOOK_LAYOUTS[pg.layout].name + '</span>' +
    '<span class="bd-page-actions row-actions">' +
      '<button type="button" data-bd-shuffle="' + idx + '"' + (pg.photos.length ? "" : " disabled") + '>Shuffle</button>' +
      '<button type="button" data-bd-up="' + idx + '"' + (idx === 0 ? " disabled" : "") + '>Move up</button>' +
      '<button type="button" data-bd-down="' + idx + '"' + (idx === total - 1 ? " disabled" : "") + '>Move down</button>' +
      '<button type="button" data-bd-delpage="' + idx + '">Delete page</button>' +
    '</span></div>' +
    '<div class="bd-diagrams">' + diagrams + '</div>' +
    '<div class="bl bl-' + pg.layout + ' bd-preview">' + slotHtml + '</div>' +
    (pg.layout === "text-photo"
      ? '<div class="bd-text-row"><label class="bd-size-label" for="bd-text-' + idx + '">Page text</label>' +
        '<textarea id="bd-text-' + idx + '" class="bd-text" data-bd-text="' + idx + '" rows="3" maxlength="600" placeholder="Write the words for this page — a memory, a quote, a toast…">' + esc(pg.text || "") + '</textarea></div>'
      : "") +
    bookAdjustBarHtml(pg, idx) +
    (bookPicker && bookPicker.page === idx ? bookPickerHtml(idx) : "") +
    '</div>';
}

/* The adjust bar for the page whose filled slot is selected: drag the
   photo inside its frame to reposition it, zoom with the slider, or
   reset back to the plain cover-crop. */
function bookAdjustBarHtml(pg, idx) {
  if (!bookSelected || bookSelected.page !== idx) return "";
  var photoId = pg.photos[bookSelected.slot];
  if (!photoId) return "";
  var cur = getAdjust(pg, photoId);
  return '<div class="bd-adjust"><span class="bd-adjust-label">Adjust this photo: drag it inside its frame to reposition it.</span>' +
    '<label class="bd-zoom-label">Zoom <input type="range" min="1" max="3" step="0.01" value="' + cur.s + '" data-bd-zoom aria-label="Zoom"></label>' +
    '<button type="button" class="btn ghost small" data-bd-reset>Reset</button></div>';
}

function bookPickerHtml(pageIdx) {
  var placed = bookPlacedMap();
  var target = bookWork[pageIdx];
  var currentId = target && bookPicker.slot < target.photos.length ? target.photos[bookPicker.slot] : null;
  return '<div class="bd-picker"><div class="bd-picker-head"><span>Choose a photo for page ' + (pageIdx + 1) + ', slot ' + (bookPicker.slot + 1) + '. Picking a photo that is already in the book moves it here.</span>' +
    '<button type="button" class="bd-picker-close" data-bd-picker-close>Close</button></div>' +
    '<div class="bd-picker-grid">' + bookVisiblePhotos().map(function (p) {
      var where = placed[p.id];
      var tag = p.id === currentId ? '<span class="bd-pick-used here">In this slot</span>'
        : where ? '<span class="bd-pick-used">Page ' + where + '</span>' : "";
      return '<button type="button" class="bd-pick" data-bd-pick="' + esc(p.id) + '">' +
        (p.external_url ? '<img src="' + esc(imgUrl(p.external_url, 300)) + '" alt="" loading="lazy">' : '<span class="bd-noimg">No image</span>') +
        '<span class="bd-pick-badge">' + (photoOrientation(p) === "portrait" ? "Portrait" : "Landscape") + '</span>' + tag + '</button>';
    }).join("") + '</div></div>';
}

function bookAssign(pageIdx, slotIdx, photoId) {
  bookWork.forEach(function (pg) {
    var k = pg.photos.indexOf(photoId);
    if (k !== -1) pg.photos.splice(k, 1);
  });
  var page = bookWork[pageIdx];
  if (!page) return;
  if (slotIdx < page.photos.length) page.photos[slotIdx] = photoId;
  else page.photos.push(photoId);
  bookDirty = true;
}
function bookRemoveSlot(pageIdx, slotIdx) {
  var page = bookWork[pageIdx];
  if (page && slotIdx < page.photos.length) { page.photos.splice(slotIdx, 1); bookDirty = true; }
}
/* Shuffle: cycle this page to the next layout that fits its photos.
   "Fits" means the same slot count and no shape mismatch in any filled
   slot; if no layout fits strictly, the same-slot-count layouts are
   used anyway (the card then shows the usual crop warning). The photos
   never change — bookSetLayout prunes any crop adjustments that no
   longer belong. */
function bookShufflePage(pageIdx) {
  var page = bookWork[pageIdx];
  if (!page || !page.photos.length) return;
  var n = page.photos.length;
  function fits(l, strict) {
    if (BOOK_LAYOUTS[l].slots !== n) return false;
    if (!strict) return true;
    for (var s = 0; s < n; s++) {
      if (slotMismatch(l, s, bookPhotoById(page.photos[s]))) return false;
    }
    return true;
  }
  var pool = BOOK_LAYOUT_ORDER.filter(function (l) { return fits(l, true); });
  if (pool.length < 2) pool = BOOK_LAYOUT_ORDER.filter(function (l) { return fits(l, false); });
  if (pool.length < 2) return;
  var next = pool[(pool.indexOf(page.layout) + 1) % pool.length];
  if (next === page.layout) return;
  bookSetLayout(pageIdx, next);
}
function bookSetLayout(pageIdx, layout) {
  var page = bookWork[pageIdx];
  if (!page || !BOOK_LAYOUTS[layout] || page.layout === layout) return;
  page.layout = layout;
  page.photos = page.photos.slice(0, BOOK_LAYOUTS[layout].slots);
  var adj = cleanAdjustMap(page.adjust, page.photos);
  if (adj) page.adjust = adj; else delete page.adjust;
  bookDirty = true;
  if (bookPicker && bookPicker.page === pageIdx) bookPicker = null;
  if (bookSelected && bookSelected.page === pageIdx) bookSelected = null;
}
function bookMovePage(idx, dir) {
  var j = idx + dir;
  if (j < 0 || j >= bookWork.length) return;
  var tmp = bookWork[idx]; bookWork[idx] = bookWork[j]; bookWork[j] = tmp;
  bookDirty = true;
  bookPicker = null;
  bookSelected = null;
}
function bookSaveDesign(album) {
  var cleaned = bookWork.filter(function (pg) { return pg.photos.length; })
    .map(function (pg) {
      var out = { layout: pg.layout, photos: pg.photos.slice() };
      var adj = cleanAdjustMap(pg.adjust, out.photos);
      if (adj) out.adjust = adj;
      var txt = cleanPageText(pg.text);
      if (txt) out.text = txt;
      return out;
    });
  var pagesVal = cleaned.length ? cleaned : null;
  /* Storage shape: while the cover style is the default Framed AND
     the colour is the default Evergreen, the value stays the plain
     array it has always been. Anything non-default wraps the pages
     in an envelope {pages, cover, color} — every reader unwraps it,
     an envelope with pages:null still carries style and colour over
     an automatic design, and a missing colour key means Evergreen.
     Saving therefore never clobbers the pages: they are written from
     the working copy, which entered as the saved design itself. */
  var cs = COVER_STYLES[bookCoverStyleWork] ? bookCoverStyleWork : "framed";
  var col = COVER_COLORS[bookColorWork] ? bookColorWork : "evergreen";
  var value;
  if (pagesVal && cs === "framed" && col === "evergreen") value = pagesVal;
  else if (pagesVal || cs !== "framed" || col !== "evergreen") {
    value = { pages: pagesVal, cover: cs };
    if (col !== "evergreen") value.color = col;
  }
  else value = null;
  patch("albums?id=eq." + album.id, { book_layout: value }).then(function () {
    album.book_layout = value;
    bookSaved = pagesVal ? JSON.parse(JSON.stringify(pagesVal)) : null;
    bookWork = pagesVal ? JSON.parse(JSON.stringify(pagesVal)) : autoDesignBook(bookVisiblePhotos(), bookChapters);
    bookDirty = false;
    bookPicker = null;
    renderBookDesigner();
    var out = document.getElementById("bd-result");
    if (out) out.innerHTML = '<p class="success-text">' + (value ? "Design saved. Clients now see exactly these pages." : "Design saved as automatic — the book designs itself.") + '</p>';
  }).catch(function (err) {
    renderBookDesigner();
    var out = document.getElementById("bd-result");
    if (out) out.innerHTML = '<p class="error-text">The design could not be saved: ' + esc(err.message) + '</p>';
  });
}
/* The book size saves on its own PATCH, independent of the design:
   picking a size immediately fixes the client book's page shape. */
function bookSetSize(album, size) {
  if (!BOOK_SIZES[size]) return;
  if (bookSizeOf(album) === size) { renderBookDesigner(); return; }
  patch("albums?id=eq." + album.id, { book_size: size }).then(function () {
    album.book_size = size;
    renderBookDesigner();
    var out = document.getElementById("bd-result");
    if (out) out.innerHTML = '<p class="success-text">Book size saved: ' + BOOK_SIZES[size].name + '. Every page of the client book now presents at this fixed size.</p>';
  }).catch(function (err) {
    renderBookDesigner();
    var out = document.getElementById("bd-result");
    if (out) out.innerHTML = '<p class="error-text">The book size could not be saved: ' + esc(err.message) + '</p>';
  });
}
function bookUseAutomatic(album) {
  /* "Use automatic" clears the PAGES, not the design identity: a
     chosen cover colour stays, carried by an envelope with
     pages:null over the automatic design (the same way a cover style
     rides in an envelope). The cover style returns to Framed, as it
     always has. With the default Evergreen colour there is nothing
     to carry, and the value is the plain null it has always been. */
  var col = COVER_COLORS[bookColorWork] ? bookColorWork : "evergreen";
  var value = col !== "evergreen" ? { pages: null, color: col } : null;
  patch("albums?id=eq." + album.id, { book_layout: value }).then(function () {
    album.book_layout = value;
    bookSaved = null;
    bookCoverStyleWork = "framed";
    bookWork = autoDesignBook(bookVisiblePhotos(), bookChapters);
    bookDirty = false;
    bookPicker = null;
    bookSelected = null;
    renderBookDesigner();
    var out = document.getElementById("bd-result");
    if (out) out.innerHTML = '<p class="success-text">Back to automatic. The book designs itself until you save a design.</p>';
  }).catch(function (err) {
    var out = document.getElementById("bd-result");
    if (out) out.innerHTML = '<p class="error-text">That could not be saved: ' + esc(err.message) + '</p>';
  });
}

function wireBookDesigner(section, proj, album) {
  /* Typing in a Text + Photo page's textarea updates the working copy
     in place (no re-render, so the caret never jumps); it reaches
     clients on Save design, cleaned like everything else. */
  section.addEventListener("input", function (e) {
    if (!e.target.closest) return;
    var t = e.target.closest("[data-bd-text]");
    if (!t || !bookWork) return;
    var pg = bookWork[+t.getAttribute("data-bd-text")];
    if (!pg) return;
    if (t.value.trim()) pg.text = t.value; else delete pg.text;
    bookDirty = true;
    var st = document.getElementById("bd-status");
    if (st) st.textContent = bookStatusText();
  });
  section.addEventListener("click", function (e) {
    if (!e.target.closest) return;
    var t;
    if ((t = e.target.closest("[data-bd-cover]"))) { bookCoverStyleWork = t.getAttribute("data-bd-cover"); bookDirty = true; renderBookDesigner(); return; }
    if ((t = e.target.closest("[data-bd-color]"))) { bookColorWork = t.getAttribute("data-bd-color"); bookDirty = true; renderBookDesigner(); return; }
    if ((t = e.target.closest("[data-bd-size]"))) { bookSetSize(album, t.getAttribute("data-bd-size")); return; }
    if ((t = e.target.closest("[data-bd-remove]"))) {
      var rp = +t.getAttribute("data-page");
      bookRemoveSlot(rp, +t.getAttribute("data-slot")); bookPicker = null;
      if (bookSelected && bookSelected.page === rp) bookSelected = null;
      renderBookDesigner(); return;
    }
    if ((t = e.target.closest("[data-bd-change]"))) { bookPicker = { page: +t.getAttribute("data-page"), slot: +t.getAttribute("data-slot") }; renderBookDesigner(); return; }
    if ((t = e.target.closest("[data-bd-reset]"))) {
      if (bookSelected) {
        var rpg = bookWork[bookSelected.page];
        var rpid = rpg && rpg.photos[bookSelected.slot];
        if (rpg && rpid && rpg.adjust) {
          delete rpg.adjust[rpid];
          if (!Object.keys(rpg.adjust).length) delete rpg.adjust;
          bookDirty = true;
        }
      }
      renderBookDesigner(); return;
    }
    if ((t = e.target.closest("[data-bd-pick]"))) { if (bookPicker) { bookAssign(bookPicker.page, bookPicker.slot, t.getAttribute("data-bd-pick")); bookPicker = null; renderBookDesigner(); } return; }
    if ((t = e.target.closest("[data-bd-picker-close]"))) { bookPicker = null; renderBookDesigner(); return; }
    if ((t = e.target.closest("[data-bd-slot]"))) {
      var pg = +t.getAttribute("data-page"), sl = +t.getAttribute("data-slot");
      /* A filled slot is selected and panned by the pointer wiring in
         wireBookAdjust; only an empty slot opens the picker directly. */
      if (bookWork[pg] && bookWork[pg].photos[sl]) return;
      if (bookPicker && bookPicker.page === pg && bookPicker.slot === sl) bookPicker = null;
      else bookPicker = { page: pg, slot: sl };
      renderBookDesigner(); return;
    }
    if ((t = e.target.closest("[data-bd-shuffle]"))) { bookShufflePage(+t.getAttribute("data-bd-shuffle")); renderBookDesigner(); return; }
    if ((t = e.target.closest("[data-bd-diagram]"))) { bookSetLayout(+t.getAttribute("data-page"), t.getAttribute("data-layout")); renderBookDesigner(); return; }
    if ((t = e.target.closest("[data-bd-up]"))) { bookMovePage(+t.getAttribute("data-bd-up"), -1); renderBookDesigner(); return; }
    if ((t = e.target.closest("[data-bd-down]"))) { bookMovePage(+t.getAttribute("data-bd-down"), 1); renderBookDesigner(); return; }
    if ((t = e.target.closest("[data-bd-delpage]"))) { bookWork.splice(+t.getAttribute("data-bd-delpage"), 1); bookDirty = true; bookPicker = null; bookSelected = null; renderBookDesigner(); return; }
    if ((t = e.target.closest("[data-bd-addpage]"))) { bookWork.push({ layout: "full-landscape", photos: [] }); bookDirty = true; renderBookDesigner(); return; }
    if ((t = e.target.closest("[data-bd-autodesign]"))) { bookWork = autoDesignBook(bookVisiblePhotos(), bookChapters); bookDirty = true; bookPicker = null; bookSelected = null; renderBookDesigner(); return; }
    if ((t = e.target.closest("[data-bd-save]"))) { bookSaveDesign(album); return; }
    if ((t = e.target.closest("[data-bd-useauto]"))) { bookUseAutomatic(album); return; }
  });
}

/* Pointer wiring for the designer's crop adjustment, (re)attached after
   every designer render: dragging a filled slot pans its photo under
   the fixed frame (percent offsets, clamped), a plain click selects the
   slot, and the zoom slider scales the selected photo. Live updates
   touch only the preview image; the working copy is updated in step
   and marked dirty, and the full re-render happens once, at drag end. */
function wireBookAdjust() {
  var host = document.getElementById("book-designer");
  if (!host || !bookWork) return;
  Array.prototype.forEach.call(host.querySelectorAll(".bd-slot.filled"), function (el) {
    el.addEventListener("pointerdown", function (e) {
      if (e.target.closest && e.target.closest("button")) return;
      var page = +el.getAttribute("data-page"), slot = +el.getAttribute("data-slot");
      var pg = bookWork[page];
      var photoId = pg && pg.photos[slot];
      var img = el.querySelector("img");
      if (!pg || !photoId || !img) return;
      var rect = el.getBoundingClientRect();
      var w = rect.width || 1, hgt = rect.height || 1;
      var startX = e.clientX, startY = e.clientY;
      var cur = getAdjust(pg, photoId);
      var moved = false;
      function onMove(ev) {
        var dx = ev.clientX - startX, dy = ev.clientY - startY;
        if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return;
        moved = true;
        var nx = clampNum(cur.x + dx / w * 100, -50, 50);
        var ny = clampNum(cur.y + dy / hgt * 100, -50, 50);
        setAdjust(pg, photoId, nx, ny, cur.s);
        img.style.transform = adjustTransform(getAdjust(pg, photoId));
      }
      function onUp() {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        var changed = moved || !bookSelected || bookSelected.page !== page || bookSelected.slot !== slot;
        if (moved) bookDirty = true;
        if (changed) { bookSelected = { page: page, slot: slot }; renderBookDesigner(); }
      }
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });
  });
  var zoom = host.querySelector("[data-bd-zoom]");
  if (zoom) {
    zoom.addEventListener("input", function () {
      if (!bookSelected) return;
      var pg = bookWork[bookSelected.page];
      var photoId = pg && pg.photos[bookSelected.slot];
      if (!pg || !photoId) return;
      var cur = getAdjust(pg, photoId);
      var s = clampNum(parseFloat(zoom.value), 1, 3);
      if (s === null) return;
      setAdjust(pg, photoId, cur.x, cur.y, s);
      var card = zoom.closest(".bd-page");
      var slotEl = card && card.querySelector('[data-bd-slot][data-slot="' + bookSelected.slot + '"]');
      var img = slotEl && slotEl.querySelector("img");
      if (img) img.style.transform = adjustTransform(getAdjust(pg, photoId));
      bookDirty = true;
      var st = document.getElementById("bd-status");
      if (st) st.textContent = bookStatusText();
    });
  }
}

/* ----- Preview (inside the admin shell) ----- */
function renderPreviewSection(section, proj, album) {
  section.innerHTML =
    '<div class="preview-bar"><div><span class="preview-label">Client preview</span>' +
    '<span class="preview-note">This is exactly what the client sees. No password is asked here.</span></div>' +
    '<div class="preview-actions"><div class="mode-switch">' +
    '<button type="button" data-pw="desktop" class="' + (adminUI.previewWidth === "desktop" ? "active" : "") + '">Desktop</button>' +
    '<button type="button" data-pw="phone" class="' + (adminUI.previewWidth === "phone" ? "active" : "") + '">Phone</button></div>' +
    '<button type="button" class="btn ghost small" id="pv-copy">Copy link</button>' +
    '<a class="btn ghost small" href="' + esc(albumLink(album.album_code)) + '" target="_blank" rel="noopener">Open client link</a></div></div>' +
    '<div class="preview-frame ' + adminUI.previewWidth + '"><div id="preview-host"></div></div>';
  Array.prototype.forEach.call(section.querySelectorAll("[data-pw]"), function (b) {
    b.addEventListener("click", function () { adminUI.previewWidth = b.getAttribute("data-pw"); renderProjectView(document.getElementById("admin-main")); });
  });
  document.getElementById("pv-copy").addEventListener("click", function () { copyText(albumLink(album.album_code), this); });
  loadAlbumData(album, document.getElementById("preview-host"), { preview: true, token: adminToken() });
}

/* ----- Share ----- */
function renderShareSection(section, proj, album) {
  var sh = adminData.sharing[album.id] || null;
  var link = albumLink(album.album_code);
  section.innerHTML =
    '<div class="admin-card"><h2>Share this album</h2>' +
    '<p class="sub">Client link</p><div class="share-link-row"><input readonly value="' + esc(link) + '" id="share-link-input">' +
    '<button type="button" class="btn small" id="sh-copy">Copy link</button>' +
    '<a class="btn ghost small" href="' + esc(link) + '" target="_blank" rel="noopener">Open client link</a>' +
    '<a class="btn ghost small" href="' + waLink(album) + '" target="_blank" rel="noopener">WhatsApp</a></div>' +
    '<div class="field" style="margin-top:22px"><label>Published</label>' +
    '<label class="check-field"><input type="checkbox" id="sh-published"' + (album.published ? " checked" : "") + '> Clients can open this album</label></div>' +
    '<div class="field"><label>Who can open it</label>' +
    (sh ? '<p style="margin:4px 0 12px">Current setting: <strong>' + (sh.mode === "open" ? "Open link: anyone with the link can view and share it onward" : "Password protected: the client needs the album password") + '</strong></p>' +
      '<div class="row-actions"><button type="button" id="sh-mode-open"' + (sh.mode === "open" ? " disabled" : "") + '>Make it an open link</button>' +
      '<button type="button" id="sh-mode-pw"' + (sh.mode === "password" ? " disabled" : "") + '>Make it password protected</button></div>'
      : '<p class="sub">No sharing settings yet for this album.</p><button type="button" class="btn small" id="sh-create">Create sharing settings (open link)</button>') +
    '<div id="sh-result"></div>' +
    '<div class="field" style="margin-top:22px"><label>Album password</label>' +
    '<div class="share-link-row"><input type="text" id="sh-password" placeholder="Set or change the album password" autocomplete="off">' +
    '<button type="button" class="btn small" id="sh-setpw">Set password</button></div>' +
    '<p class="sub">Setting a password also switches this album to password protected. The password is hashed securely in the database, it is never stored in plain text.</p></div>' +
    '</div>';
  document.getElementById("sh-copy").addEventListener("click", function () { copyText(link, this); });
  document.getElementById("sh-published").addEventListener("change", function () {
    patch("albums?id=eq." + album.id, { published: this.checked }).then(function () {
      album.published = document.getElementById("sh-published").checked;
      document.getElementById("sh-result").innerHTML = '<p class="success-text">Saved.</p>';
    }).catch(function (err) { document.getElementById("sh-result").innerHTML = '<p class="error-text">Could not save: ' + esc(err.message) + '</p>'; });
  });
  var create = document.getElementById("sh-create");
  if (create) create.addEventListener("click", function () {
    rest("sharing_settings", { method: "POST", token: adminToken(), prefer: "return=representation", body: { album_id: album.id, mode: "open", allow_downloads: true, allow_sharing: true } })
      .then(function (rows) { if (rows && rows[0]) adminData.sharing[album.id] = rows[0]; renderProjectView(document.getElementById("admin-main")); })
      .catch(function (err) { document.getElementById("sh-result").innerHTML = '<p class="error-text">Could not create sharing settings: ' + esc(err.message) + '</p>'; });
  });
  function setMode(mode) {
    if (mode === "password" && !(sh && sh.access_password_hash)) {
      document.getElementById("sh-result").innerHTML = '<p class="error-text">This album has no password yet. Set one in the Album password box below, that also turns password protection on.</p>';
      return;
    }
    patch("sharing_settings?album_id=eq." + album.id, { mode: mode }).then(function () {
      if (adminData.sharing[album.id]) adminData.sharing[album.id].mode = mode;
      renderProjectView(document.getElementById("admin-main"));
    }).catch(function (err) { document.getElementById("sh-result").innerHTML = '<p class="error-text">Could not change the setting: ' + esc(err.message) + '</p>'; });
  }
  var mo = document.getElementById("sh-mode-open"), mp = document.getElementById("sh-mode-pw");
  if (mo) mo.addEventListener("click", function () { setMode("open"); });
  if (mp) mp.addEventListener("click", function () { setMode("password"); });
  var setpw = document.getElementById("sh-setpw");
  if (setpw) setpw.addEventListener("click", function () {
    var pw = (document.getElementById("sh-password").value || "").trim();
    if (pw.length < 4) { document.getElementById("sh-result").innerHTML = '<p class="error-text">Use at least 4 characters for the album password.</p>'; return; }
    rest("rpc/set_album_password", { method: "POST", token: adminToken(), body: { p_album_id: album.id, p_password: pw } })
      .then(function () {
        if (!adminData.sharing[album.id]) adminData.sharing[album.id] = { album_id: album.id };
        adminData.sharing[album.id].mode = "password";
        adminData.sharing[album.id].access_password_hash = "set";
        document.getElementById("sh-result").innerHTML = '<p class="success-text">Password set. This album is now password protected.</p>';
        setTimeout(function () { renderProjectView(document.getElementById("admin-main")); }, 900);
      })
      .catch(function (err) { document.getElementById("sh-result").innerHTML = '<p class="error-text">Could not set the password: ' + esc(err.message) + '</p>'; });
  });
}

/* ----- Photos: upload, enhance, arrange, manage ----- */
function renderPhotosSection(section, proj, album) {
  section.innerHTML =
    '<div class="admin-card"><h2>Add photos</h2><p class="sub">Drop the photos from the shoot here. Each one is enhanced automatically (levels, contrast and colour) and the untouched original is kept safe and private.</p>' +
    '<div class="drop-zone" id="drop-zone"><div class="dz-title">Drag and drop photos here</div><div class="dz-sub">or click to browse · you can choose many at once</div>' +
    '<input type="file" id="file-input" accept="image/*" multiple hidden></div>' +
    '<div id="upload-list" class="upload-list"></div>' +
    '<div class="url-row"><input id="url-input" type="url" placeholder="Or paste an image URL"><button type="button" class="btn ghost small" id="url-add">Add by image URL</button></div>' +
    '<div id="url-result"></div></div>' +

    '<div class="admin-card"><h2>Album text</h2><p class="sub">The write-up appears after the cover. The thank-you note is the last page of the album.</p>' +
    '<div class="field"><label>Write-up</label><textarea id="wu-text" rows="4">' + esc(album.write_up || "") + '</textarea></div>' +
    '<div class="field"><label>Thank-you note</label><textarea id="ty-text" rows="3">' + esc(album.thank_you_note || "") + '</textarea></div>' +
    '<button type="button" class="btn small" id="text-save">Save text</button> ' +
    '<button type="button" class="btn ghost small" id="arrange-btn">Arrange album</button>' +
    '<div id="text-result"></div><p class="sub" style="margin-top:10px">Arrange puts the sharpest photo on the cover, orders photos by sharpness, moves flagged photos to the end, and drafts the write-up if it is empty.</p></div>' +

    '<div class="admin-card"><h2>Photos in this album</h2><p class="sub">Drag a photo to reorder it, or use the arrows. Flagged photos are marked; you can keep or hide them.</p>' +
    '<div id="photo-grid" class="admin-photo-grid"><div class="loading">Loading photos…</div></div></div>';

  var dz = document.getElementById("drop-zone"), fi = document.getElementById("file-input");
  dz.addEventListener("click", function () { fi.click(); });
  fi.addEventListener("change", function () { if (fi.files.length) handleFiles(fi.files, proj, album); fi.value = ""; });
  ["dragenter", "dragover"].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add("over"); }); });
  ["dragleave", "drop"].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove("over"); }); });
  dz.addEventListener("drop", function (e) { var files = e.dataTransfer && e.dataTransfer.files; if (files && files.length) handleFiles(files, proj, album); });

  document.getElementById("url-add").addEventListener("click", function () {
    var url = document.getElementById("url-input").value.trim();
    var out = document.getElementById("url-result");
    if (!url) return;
    nextSortOrder().then(function (ord) {
      return rest("photos", { method: "POST", token: adminToken(), prefer: "return=representation", body: {
        project_id: proj.id, album_id: album.id, external_url: url, sort_order: ord, enhancement_status: "original"
      }});
    }).then(function (rows) {
      if (rows && rows[0]) adminPhotos.push(rows[0]);
      document.getElementById("url-input").value = "";
      out.innerHTML = '<p class="success-text">Photo added.</p>';
      renderPhotoGrid(album);
    }).catch(function (err) { out.innerHTML = '<p class="error-text">Could not add that photo: ' + esc(err.message) + '</p>'; });
  });

  document.getElementById("text-save").addEventListener("click", function () {
    var wu = document.getElementById("wu-text").value, ty = document.getElementById("ty-text").value;
    patch("albums?id=eq." + album.id, { write_up: wu || null, thank_you_note: ty || null }).then(function () {
      album.write_up = wu; album.thank_you_note = ty;
      document.getElementById("text-result").innerHTML = '<p class="success-text">Saved.</p>';
    }).catch(function (err) { document.getElementById("text-result").innerHTML = '<p class="error-text">Could not save: ' + esc(err.message) + '</p>'; });
  });
  document.getElementById("arrange-btn").addEventListener("click", function () { arrangeAlbum(proj, album); });

  rest("photos?album_id=eq." + album.id + "&select=*&order=sort_order.asc", { token: adminToken() })
    .then(function (rows) { adminPhotos = rows || []; renderPhotoGrid(album); })
    .catch(function (err) {
      var g = document.getElementById("photo-grid");
      if (g) g.innerHTML = '<p class="error-text">Photos could not be loaded: ' + esc(err.message) + '</p>';
    });
}

function nextSortOrder() {
  if (!adminPhotos.length) return Promise.resolve(0);
  return Promise.resolve(Math.max.apply(null, adminPhotos.map(function (p) { return p.sort_order || 0; })) + 1);
}

function renderPhotoGrid(album) {
  var grid = document.getElementById("photo-grid");
  if (!grid) return;
  if (!adminPhotos.length) { grid.innerHTML = '<p class="sub">No photos yet. Add the first ones above.</p>'; return; }
  grid.innerHTML = adminPhotos.map(function (p, i) {
    return '<div class="ap-card' + (p.is_hidden ? " is-hidden" : "") + '" draggable="true" data-drag="' + esc(p.id) + '">' +
      '<div class="ap-img">' + (p.external_url ? '<img src="' + esc(imgUrl(p.external_url, 400)) + '" alt="" loading="lazy">' : '<div class="ap-noimg">No image</div>') +
      (p.is_cover ? '<span class="ap-badge cover-badge">Cover</span>' : "") +
      (p.is_hidden ? '<span class="ap-badge hidden-badge">Hidden</span>' : "") + '</div>' +
      (p.flag_reason ? '<div class="ap-flag">' + esc(p.flag_reason) + '</div>' : "") +
      '<div class="ap-status">' + esc(p.enhancement_status || "original") + ' · position ' + (i + 1) + '</div>' +
      '<input class="ap-caption" data-caption="' + esc(p.id) + '" value="' + esc(p.caption || "") + '" placeholder="Caption">' +
      '<div class="row-actions">' +
        '<button type="button" data-act="caption" data-id="' + esc(p.id) + '">Save caption</button>' +
        '<button type="button" data-act="cover" data-id="' + esc(p.id) + '">Set as cover</button>' +
        '<button type="button" data-act="hide" data-id="' + esc(p.id) + '">' + (p.is_hidden ? "Restore" : "Hide") + '</button>' +
        '<button type="button" data-act="up" data-id="' + esc(p.id) + '">Up</button>' +
        '<button type="button" data-act="down" data-id="' + esc(p.id) + '">Down</button>' +
        '<button type="button" data-act="delete" data-id="' + esc(p.id) + '">Delete</button>' +
      '</div></div>';
  }).join("");

  Array.prototype.forEach.call(grid.querySelectorAll("[data-act]"), function (b) {
    b.addEventListener("click", function () { photoAction(b.getAttribute("data-act"), b.getAttribute("data-id"), album); });
  });
  // Drag to reorder
  var dragId = null;
  Array.prototype.forEach.call(grid.querySelectorAll("[data-drag]"), function (card) {
    card.addEventListener("dragstart", function () { dragId = card.getAttribute("data-drag"); card.classList.add("dragging"); });
    card.addEventListener("dragend", function () { card.classList.remove("dragging"); });
    card.addEventListener("dragover", function (e) { e.preventDefault(); });
    card.addEventListener("drop", function (e) {
      e.preventDefault();
      var targetId = card.getAttribute("data-drag");
      if (!dragId || dragId === targetId) return;
      var from = adminPhotos.findIndex(function (p) { return p.id === dragId; });
      var to = adminPhotos.findIndex(function (p) { return p.id === targetId; });
      var moved = adminPhotos.splice(from, 1)[0];
      adminPhotos.splice(to, 0, moved);
      persistOrder(album).then(function () { renderPhotoGrid(album); });
    });
  });
}

function persistOrder(album) {
  return Promise.all(adminPhotos.map(function (p, i) {
    p.sort_order = i;
    return patch("photos?id=eq." + p.id, { sort_order: i });
  }));
}

function photoAction(act, id, album) {
  var idx = adminPhotos.findIndex(function (p) { return p.id === id; });
  var p = adminPhotos[idx];
  if (!p) return;
  var grid = document.getElementById("photo-grid");
  function fail(err) { if (grid) grid.insertAdjacentHTML("afterbegin", '<p class="error-text">That did not save: ' + esc(err.message) + '</p>'); }

  if (act === "caption") {
    var input = document.querySelector('[data-caption="' + id + '"]');
    var val = input ? input.value.trim() : "";
    patch("photos?id=eq." + id, { caption: val || null }).then(function () { p.caption = val; }).catch(fail);
  } else if (act === "cover") {
    Promise.all([
      patch("photos?album_id=eq." + album.id + "&is_cover=eq.true", { is_cover: false }),
      patch("photos?id=eq." + id, { is_cover: true }),
      patch("albums?id=eq." + album.id, { cover_photo_id: id })
    ]).then(function () {
      adminPhotos.forEach(function (x) { x.is_cover = x.id === id; });
      album.cover_photo_id = id;
      renderPhotoGrid(album);
    }).catch(fail);
  } else if (act === "hide") {
    patch("photos?id=eq." + id, { is_hidden: !p.is_hidden }).then(function () { p.is_hidden = !p.is_hidden; renderPhotoGrid(album); }).catch(fail);
  } else if (act === "up" || act === "down") {
    var j = act === "up" ? idx - 1 : idx + 1;
    if (j < 0 || j >= adminPhotos.length) return;
    var tmp = adminPhotos[idx]; adminPhotos[idx] = adminPhotos[j]; adminPhotos[j] = tmp;
    persistOrder(album).then(function () { renderPhotoGrid(album); }).catch(fail);
  } else if (act === "delete") {
    if (!window.confirm("Delete this photo from the album?")) return;
    rest("photos?id=eq." + id, { method: "DELETE", token: adminToken(), prefer: "return=minimal" }).then(function () {
      adminPhotos.splice(idx, 1);
      if (p.original_storage_path) storageDeletePath("evergreen-photos", p.original_storage_path);
      if (p.cleaned_storage_path) storageDeletePath("evergreen-public", p.cleaned_storage_path);
      renderPhotoGrid(album);
    }).catch(fail);
  }
}

function storageDeletePath(bucket, path) {
  return fetch(SUPABASE_URL + "/storage/v1/object/" + bucket, {
    method: "DELETE",
    headers: { "apikey": ANON_KEY, "Authorization": "Bearer " + adminToken(), "Content-Type": "application/json" },
    body: JSON.stringify({ prefixes: [path] })
  }).catch(function () {});
}

/* ----- image processing: enhance, sharpness, average hash ----- */
function loadImageFrom(src, cors) {
  return new Promise(function (resolve, reject) {
    var img = new Image();
    if (cors) img.crossOrigin = "anonymous";
    img.onload = function () { resolve(img); };
    img.onerror = function () { reject(new Error("Image could not be loaded")); };
    img.src = src;
  });
}
function imageMetrics(img) {
  var w = 256, h = Math.max(2, Math.round(256 * img.naturalHeight / img.naturalWidth));
  var c = document.createElement("canvas"); c.width = w; c.height = h;
  var ctx = c.getContext("2d"); ctx.drawImage(img, 0, 0, w, h);
  var d = ctx.getImageData(0, 0, w, h).data;
  var gray = new Float32Array(w * h);
  for (var i = 0; i < w * h; i++) gray[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  var sum = 0, n = 0, vals = [];
  for (var y = 1; y < h - 1; y++) for (var x = 1; x < w - 1; x++) {
    var idx = y * w + x;
    var lap = 4 * gray[idx] - gray[idx - 1] - gray[idx + 1] - gray[idx - w] - gray[idx + w];
    vals.push(lap); sum += lap; n++;
  }
  var mean = sum / Math.max(1, n), varSum = 0;
  vals.forEach(function (v) { varSum += (v - mean) * (v - mean); });
  var sharp = varSum / Math.max(1, n);
  // average hash 8x8
  var hc = document.createElement("canvas"); hc.width = 8; hc.height = 8;
  var hctx = hc.getContext("2d"); hctx.drawImage(img, 0, 0, 8, 8);
  var hd = hctx.getImageData(0, 0, 8, 8).data, hg = [], avg = 0;
  for (var j = 0; j < 64; j++) { var g = 0.299 * hd[j * 4] + 0.587 * hd[j * 4 + 1] + 0.114 * hd[j * 4 + 2]; hg.push(g); avg += g; }
  avg /= 64;
  var bits = hg.map(function (g) { return g >= avg ? "1" : "0"; }).join("");
  var hash = "";
  for (var k = 0; k < 64; k += 4) hash += parseInt(bits.substr(k, 4), 2).toString(16);
  return { sharp: sharp, hash: hash };
}
function hamming(a, b) {
  if (!a || !b || a.length !== b.length) return 999;
  var dist = 0;
  for (var i = 0; i < a.length; i++) {
    var x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) { dist += x & 1; x >>= 1; }
  }
  return dist;
}
function metricsForPhoto(p) {
  if (photoMetrics[p.id]) return Promise.resolve(photoMetrics[p.id]);
  if (!p.external_url) { photoMetrics[p.id] = { sharp: 0, hash: null }; return Promise.resolve(photoMetrics[p.id]); }
  return loadImageFrom(p.external_url, true).then(function (img) {
    photoMetrics[p.id] = imageMetrics(img);
    return photoMetrics[p.id];
  }).catch(function () { photoMetrics[p.id] = { sharp: 0, hash: null }; return photoMetrics[p.id]; });
}

function enhanceImage(img) {
  var maxEdge = 2400;
  var scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
  var w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
  var c = document.createElement("canvas"); c.width = w; c.height = h;
  var ctx = c.getContext("2d"); ctx.drawImage(img, 0, 0, w, h);
  var imageData = ctx.getImageData(0, 0, w, h), d = imageData.data;
  // histogram stretch per channel, 1% / 99%
  var lo = [255, 255, 255], hi = [0, 0, 0];
  [0, 1, 2].forEach(function (ch) {
    var hist = new Array(256).fill(0), total = w * h;
    for (var i = ch; i < d.length; i += 4) hist[d[i]]++;
    var acc = 0, loT = total * 0.01, hiT = total * 0.99;
    for (var v = 0; v < 256; v++) { acc += hist[v]; if (acc >= loT) { lo[ch] = v; break; } }
    acc = 0;
    for (var v2 = 0; v2 < 256; v2++) { acc += hist[v2]; if (acc >= hiT) { hi[ch] = v2; break; } }
    if (hi[ch] <= lo[ch]) { lo[ch] = 0; hi[ch] = 255; }
  });
  var contrast = 1.06, saturation = 1.12;
  for (var p = 0; p < d.length; p += 4) {
    var rgb = [0, 1, 2].map(function (ch) {
      var v = (d[p + ch] - lo[ch]) * 255 / (hi[ch] - lo[ch]);
      v = ((v / 255 - 0.5) * contrast + 0.5) * 255;
      return v;
    });
    var gray = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
    for (var ch2 = 0; ch2 < 3; ch2++) {
      var out = gray + (rgb[ch2] - gray) * saturation;
      d[p + ch2] = Math.max(0, Math.min(255, out));
    }
  }
  ctx.putImageData(imageData, 0, 0);
  return new Promise(function (resolve) {
    c.toBlob(function (blob) { resolve({ blob: blob, width: w, height: h }); }, "image/jpeg", 0.9);
  });
}

function storageUpload(bucket, path, blob, contentType) {
  var encoded = path.split("/").map(encodeURIComponent).join("/");
  return fetch(SUPABASE_URL + "/storage/v1/object/" + bucket + "/" + encoded, {
    method: "POST",
    headers: { "apikey": ANON_KEY, "Authorization": "Bearer " + adminToken(), "Content-Type": contentType || "application/octet-stream", "x-upsert": "true" },
    body: blob
  }).then(function (r) {
    return r.text().then(function (txt) {
      if (!r.ok) { var msg = txt; try { msg = JSON.parse(txt).message || txt; } catch (e) {} throw new Error("Storage upload failed (" + r.status + "): " + msg); }
      return true;
    });
  });
}
function publicStorageUrl(bucket, path) {
  return SUPABASE_URL + "/storage/v1/object/public/" + bucket + "/" + path.split("/").map(encodeURIComponent).join("/");
}
function safeName(name) { return name.toLowerCase().replace(/[^a-z0-9.\-_]+/g, "-").replace(/-+/g, "-"); }

function handleFiles(fileList, proj, album) {
  var list = document.getElementById("upload-list");
  var files = Array.prototype.slice.call(fileList).filter(function (f) { return f.type.indexOf("image/") === 0; });
  if (!files.length) { list.innerHTML = '<p class="error-text">No image files were found in that selection.</p>'; return; }
  var chain = Promise.resolve();
  files.forEach(function (file) {
    chain = chain.then(function () { return uploadOne(file, proj, album, list); });
  });
  return chain;
}

function uploadOne(file, proj, album, list) {
  var row = document.createElement("div");
  row.className = "upload-row";
  row.innerHTML = '<span class="up-name">' + esc(file.name) + '</span><span class="up-state">Reading photo…</span>';
  list.appendChild(row);
  var state = row.querySelector(".up-state");
  function setState(t, isErr) { state.textContent = t; row.classList.toggle("error", !!isErr); }
  var objectUrl = URL.createObjectURL(file);
  return loadImageFrom(objectUrl, false).then(function (img) {
    var metrics = imageMetrics(img);
    setState("Enhancing…");
    return enhanceImage(img).then(function (enh) { return { metrics: metrics, enh: enh }; });
  }).then(function (res) {
    var flagReason = null;
    if (res.metrics.sharp < 15) flagReason = "Looks blurry";
    var dupCheck = Promise.resolve();
    if (!flagReason) {
      dupCheck = Promise.all(adminPhotos.map(metricsForPhoto)).then(function () {
        for (var i = 0; i < adminPhotos.length; i++) {
          var m = photoMetrics[adminPhotos[i].id];
          if (m && m.hash && hamming(m.hash, res.metrics.hash) <= 6) { flagReason = "Possible duplicate"; break; }
        }
      });
    }
    return dupCheck.then(function () { return { metrics: res.metrics, enh: res.enh, flagReason: flagReason }; });
  }).then(function (res) {
    var fname = safeName(file.name);
    var stem = fname.replace(/\.[^.]+$/, "");
    var originalPath = album.album_code + "/" + fname;
    var cleanedPath = album.album_code + "/" + stem + "-enhanced.jpg";
    setState("Uploading original…");
    return storageUpload("evergreen-photos", originalPath, file, file.type).then(function () {
      setState("Uploading enhanced version…");
      return storageUpload("evergreen-public", cleanedPath, res.enh.blob, "image/jpeg");
    }).then(function () {
      return nextSortOrder().then(function (ord) {
        return rest("photos", { method: "POST", token: adminToken(), prefer: "return=representation", body: {
          project_id: proj.id, album_id: album.id,
          original_storage_path: originalPath, cleaned_storage_path: cleanedPath,
          external_url: publicStorageUrl("evergreen-public", cleanedPath),
          sort_order: ord,
          enhancement_status: res.flagReason ? "flagged" : "enhanced",
          flag_reason: res.flagReason,
          width: res.enh.width, height: res.enh.height
        }});
      });
    }).then(function (rows) {
      if (rows && rows[0]) { adminPhotos.push(rows[0]); photoMetrics[rows[0].id] = res.metrics; }
      setState(res.flagReason ? "Done · flagged: " + res.flagReason : "Done · enhanced");
      renderPhotoGrid(album);
    });
  }).catch(function (err) {
    setState("Error: " + err.message, true);
  }).then(function () { URL.revokeObjectURL(objectUrl); });
}

/* ----- Arrange ----- */
function draftWriteUp(proj) {
  var parts = [];
  parts.push((proj.event_date ? "On " + fmtDate(proj.event_date) + ", " : "") + "family and friends gathered" +
    (proj.location ? " in " + proj.location : "") + " to celebrate " + proj.client_name + ".");
  parts.push("This album tells the story of the " + (proj.event_type ? String(proj.event_type).toLowerCase() : "day") +
    " as it happened, from the first quiet moments to the celebration at the end.");
  parts.push("Every photograph was taken by Mr. William and carefully enhanced and arranged by Evergreen Photography.");
  parts.push("We hope these pages bring the day back to life, every time you open them.");
  return parts.join(" ");
}

function arrangeAlbum(proj, album) {
  var out = document.getElementById("text-result");
  out.innerHTML = '<p class="sub">Analysing photos…</p>';
  Promise.all(adminPhotos.map(metricsForPhoto)).then(function () {
    var sorted = adminPhotos.slice().sort(function (a, b) {
      var fa = a.enhancement_status === "flagged" ? 1 : 0;
      var fb = b.enhancement_status === "flagged" ? 1 : 0;
      if (fa !== fb) return fa - fb;
      var sa = photoMetrics[a.id] ? photoMetrics[a.id].sharp : 0;
      var sb = photoMetrics[b.id] ? photoMetrics[b.id].sharp : 0;
      return sb - sa;
    });
    var cover = sorted.filter(function (p) { return p.enhancement_status !== "flagged"; })[0] || sorted[0] || null;
    adminPhotos = sorted;
    var jobs = sorted.map(function (p, i) {
      return patch("photos?id=eq." + p.id, { sort_order: i, is_cover: cover && p.id === cover.id });
    });
    if (cover) jobs.push(patch("albums?id=eq." + album.id, { cover_photo_id: cover.id }));
    var wroteDraft = false;
    if (!album.write_up) {
      var draft = draftWriteUp(proj);
      wroteDraft = true;
      jobs.push(patch("albums?id=eq." + album.id, { write_up: draft }).then(function () {
        album.write_up = draft;
        var ta = document.getElementById("wu-text"); if (ta) ta.value = draft;
      }));
    }
    return Promise.all(jobs).then(function () {
      sorted.forEach(function (p, i) { p.sort_order = i; p.is_cover = cover && p.id === cover.id; });
      if (cover) album.cover_photo_id = cover.id;
      out.innerHTML = '<p class="success-text">Album arranged. The sharpest photo is on the cover and flagged photos are at the end.' + (wroteDraft ? " A write-up was drafted for you; edit it above if you like." : "") + '</p>';
      renderPhotoGrid(album);
    });
  }).catch(function (err) {
    out.innerHTML = '<p class="error-text">Arrange did not finish: ' + esc(err.message) + '</p>';
  });
}


function renderAdminLogin() {
  var expiredHtml = sessionExpiredNotice ? '<div class="notice" id="session-expired-notice">Your session expired. Please sign in again — your projects and photos are safe.</div>' : "";
  sessionExpiredNotice = false;
  app.innerHTML = '<div class="admin-wrap"><div class="admin-card login-card">' +
    '<div class="gate-kicker">Evergreen Photography</div>' +
    '<h2>Admin sign in</h2><p class="sub">For Mr. William only. Clients never need an account: they open their album link.</p>' +
    expiredHtml +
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
        saveAdminSession({ access_token: res.data.access_token, refresh_token: res.data.refresh_token || null, email: email, expires_at: Date.now() + (res.data.expires_in || 3600) * 1000 });
        renderAdmin();
      })
      .catch(function () {
        document.getElementById("login-error").innerHTML = '<p class="error-text">Sign in could not reach Supabase. Note: if no admin user has been created yet in Supabase Auth for Evergreen, no login will work until that user is created.</p>';
      });
  });
}

route();
