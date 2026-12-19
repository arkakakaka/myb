// myB — лендинг: язык без перезагрузки (EN — корень сайта, RU — /ru/), шапка и меню, платформа посетителя,
// лёгкое появление разделов, лист ожидания iPhone, события аналитики.
(function () {
  "use strict";
  var D = document, R = D.documentElement, W = window;
  R.classList.add("js");
  var REDUCED = W.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function $(s, r) { return (r || D).querySelector(s); }
  function each(s, fn, r) { Array.prototype.forEach.call((r || D).querySelectorAll(s), fn); }

  /* ---------- аналитика: только названия событий и место клика, без личных данных ----------
     Отправляется в ту систему, которая подключена на странице (Plausible, Umami, Google Analytics / GTM).
     Пока ни одна не подключена — события просто складываются в window.dataLayer и никуда не уходят. */
  function track(name, props) {
    props = props || {};
    try {
      (W.dataLayer = W.dataLayer || []).push(Object.assign({ event: name }, props));
      if (typeof W.plausible === "function") W.plausible(name, { props: props });
      if (W.umami && typeof W.umami.track === "function") W.umami.track(name, props);
      if (typeof W.gtag === "function") W.gtag("event", name, props);
    } catch (e) { /* аналитика никогда не ломает страницу */ }
  }

  /* ---------- адреса: всё делаем абсолютным, чтобы смена адреса страницы (EN ↔ RU) ничего не ломала ---------- */
  var icon = $('link[rel="icon"]');
  var ROOT = new URL(".", icon ? icon.href : location.href).href;            // корень сайта
  var URLS = { en: ROOT, ru: ROOT + "ru/" };
  function abs(v) { try { return new URL(v, D.baseURI).href; } catch (e) { return v; } }
  function absSet(v) { return v.split(",").map(function (p) { var x = p.trim().split(/\s+/); x[0] = abs(x[0]); return x.join(" "); }).join(", "); }
  each("a[href]", function (a) { var h = a.getAttribute("href"); if (h && h.charAt(0) !== "#" && !/^(mailto:|https?:)/.test(h)) a.setAttribute("href", abs(h)); });
  each("[data-loc]", function (el) {
    if (el.getAttribute("src")) el.setAttribute("src", abs(el.getAttribute("src")));
    if (el.getAttribute("srcset")) el.setAttribute("srcset", absSet(el.getAttribute("srcset")));
  });

  /* ---------- язык ---------- */
  var T = {}; try { T = JSON.parse($("#i18n").textContent); } catch (e) { /* без словаря язык просто не переключается */ }
  var lang = R.lang === "ru" ? "ru" : "en";
  function tx(k, l) {
    var v = (T[l || lang] || {})[k]; if (v == null) return null;
    return v.replace("%PRIVACY%", ROOT + "privacy.html#" + (l || lang));
  }
  function plain(s) { var t = D.createElement("template"); t.innerHTML = s; return t.content.textContent; }
  function applyText() {
    each("[data-i18n]", function (el) { var v = tx(el.getAttribute("data-i18n")); if (v != null) el.innerHTML = v; });
    each("[data-i18n-attr]", function (el) {
      el.getAttribute("data-i18n-attr").split(";").forEach(function (pair) {
        var p = pair.split(":"), v = tx(p[1]); if (v != null) el.setAttribute(p[0], plain(v));
      });
    });
    R.lang = lang; D.title = plain(tx("title") || D.title);
    var md = $('meta[name="description"]'); if (md) md.content = plain(tx("desc") || md.content);
    var cn = $('link[rel="canonical"]'); if (cn) cn.href = URLS[lang];
    each(".lang a", function (a) { a.setAttribute("aria-current", String(a.getAttribute("data-l") === lang)); });
    each('a[href*="support.html"], a[href*="privacy.html"]', function (a) { a.href = a.href.split("#")[0] + "#" + lang; });
    refreshForm();
  }
  function swapImages(from, to) {
    var a = "/images/" + from + "/", b = "/images/" + to + "/";
    each("[data-loc]", function (el) {
      if (el.getAttribute("src")) el.setAttribute("src", el.getAttribute("src").split(a).join(b));
      if (el.getAttribute("srcset")) el.setAttribute("srcset", el.getAttribute("srcset").split(a).join(b));
    });
  }
  // картинки, которые уже на экране, сначала загружаем на новом языке — потом меняем, без мигания и скачков
  function preload(from, to) {
    var jobs = [];
    each("img[data-loc]", function (img) {
      if (!img.complete || !img.currentSrc) return;
      var r = img.getBoundingClientRect(); if (r.bottom < -400 || r.top > innerHeight + 400) return;
      var n = new Image(); n.src = img.currentSrc.split("/images/" + from + "/").join("/images/" + to + "/");
      jobs.push(n.decode ? n.decode().catch(function () {}) : Promise.resolve());
    });
    return Promise.race([Promise.all(jobs), new Promise(function (r) { setTimeout(r, 900); })]);
  }
  var switching = false;
  function setLang(to) {
    if (to === lang || switching || !T[to]) return;
    switching = true; var from = lang;
    var fade = REDUCED ? Promise.resolve() : new Promise(function (r) { R.classList.add("lx"); setTimeout(r, 170); });
    Promise.all([preload(from, to), fade]).then(function () {
      // тексты на другом языке другой длины: держим на месте то, что сейчас вверху экрана
      var anchor = null, top = 0, hh = hd ? hd.offsetHeight : 0;
      each("main h2, main .lead, main .ui, main .phone, main .points, main .steps, .ft", function (el) {
        var r = el.getBoundingClientRect();
        if (!anchor && r.top >= hh && r.top < innerHeight) { anchor = el; top = r.top; }
      });
      R.style.overflowAnchor = "none";
      lang = to; swapImages(from, to); applyText();
      if (anchor && W.scrollY > 0) W.scrollTo({ top: W.scrollY + anchor.getBoundingClientRect().top - top, behavior: "instant" });
      R.style.overflowAnchor = "";
      try { history.replaceState(null, "", URLS[to] + location.hash); } catch (e) { /* локальный файл */ }
      try { localStorage.setItem("myb-lang", to); } catch (e) { /* приватный режим */ }
      requestAnimationFrame(function () { R.classList.remove("lx"); switching = false; });
      track("language_switch", { from: from, to: to });
    });
  }
  each(".lang a", function (a) {
    a.addEventListener("click", function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;   // открыть в новой вкладке — как обычная ссылка
      e.preventDefault(); setLang(a.getAttribute("data-l"));
    });
  });

  /* платформа посетителя (html[data-os]) определяется ещё в <head>: подсказка «myB пока для Mac» показывается без сдвига страницы */

  /* ---------- шапка: линия при прокрутке, меню на телефоне ---------- */
  var hd = $("#hd"), burger = $(".burger"), menu = $("#menu");
  function onScroll() { hd.classList.toggle("scrolled", W.scrollY > 4); }
  W.addEventListener("scroll", onScroll, { passive: true }); onScroll();
  function setMenu(open) {
    burger.setAttribute("aria-expanded", String(open)); menu.hidden = !open;
    D.body.style.overflow = open ? "hidden" : "";
    if (open) { var f = $("a", menu); if (f) f.focus({ preventScroll: true }); }
  }
  burger.addEventListener("click", function () { setMenu(burger.getAttribute("aria-expanded") !== "true"); });
  menu.addEventListener("click", function (e) { if (e.target.closest("a")) setMenu(false); });
  D.addEventListener("keydown", function (e) { if (e.key === "Escape" && !menu.hidden) { setMenu(false); burger.focus(); } });
  W.addEventListener("resize", function () { if (W.innerWidth > 860 && !menu.hidden) setMenu(false); });

  /* ---------- «Уведомить» и «iPhone — скоро»: к форме и сразу в поле почты ---------- */
  var email = $("#wl-email");
  each("[data-notify]", function (a) {
    a.addEventListener("click", function (e) {
      e.preventDefault();
      track("iphone_waitlist_click", { location: a.getAttribute("data-notify") });
      $("#iphone").scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "center" });
      setTimeout(function () { if (email && !email.closest("[hidden]")) email.focus({ preventScroll: true }); }, REDUCED ? 0 : 500);
      try { history.replaceState(null, "", "#iphone"); } catch (x) { /* ничего */ }
    });
  });
  each("[data-download]", function (a) { a.addEventListener("click", function () { track("download_mac_click", { location: a.getAttribute("data-download") }); }); });
  each("[data-support]", function (a) { a.addEventListener("click", function () { track("support_click", { location: a.getAttribute("data-support") }); }); });

  /* ---------- появление разделов и просмотры разделов ---------- */
  var IO = "IntersectionObserver" in W;
  if (IO && !REDUCED) {
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add("in"); io.unobserve(x.target); } });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.1 });
    each(".rv", function (el) { io.observe(el); });
  } else { each(".rv", function (el) { el.classList.add("in"); }); }
  if (IO) {
    var seen = new IntersectionObserver(function (en) {
      en.forEach(function (x) { if (x.isIntersecting) { track("feature_view", { feature: x.target.getAttribute("data-feature") }); seen.unobserve(x.target); } });
    }, { threshold: 0.35 });
    each("[data-feature]", function (el) { seen.observe(el); });
  }

  /* ---------- лист ожидания iPhone ---------- */
  var API = "https://crrqausxktmmvwcpofgn.supabase.co/functions/v1/waitlist";
  var KEY = "sb_publishable_f6P6uC80xLOLplNAwdD92A_l0HOkCZa"; // публичный ключ проекта (его же использует страница записи), не секрет
  var form = $("#wl-form"), out = $("#wl-msg"), web = $("#wl-web"), state = { k: "", mail: "" };
  var EMAIL = /^[^\s@<>()",;:\\[\]]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;
  function say(k, kind, mail) {
    state.k = k || ""; state.mail = mail || ""; state.kind = kind || "";
    out.textContent = k ? plain(tx(k) || "").replace("{email}", mail || "") : "";
    out.className = "wl-msg" + (kind ? " " + kind : "");
  }
  function refreshForm() {
    if (!out) return;
    if (state.k && !state.done) say(state.k, state.kind, state.mail);
    var t = $(".wl-done span"); if (t) t.textContent = plain(tx(state.doneKey) || "").replace("{email}", state.doneMail);
  }
  function bad(k) { email.setAttribute("aria-invalid", "true"); say(k, "err"); email.focus(); }
  if (form) {
    email.addEventListener("input", function () { if (email.getAttribute("aria-invalid")) { email.removeAttribute("aria-invalid"); say(""); } });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (form.classList.contains("busy")) return;
      var v = email.value.trim();
      if (!v) return bad("mEmpty");
      if (v.length > 254 || !EMAIL.test(v) || v.indexOf("..") >= 0) return bad("mBad");
      form.classList.add("busy"); form.setAttribute("aria-busy", "true");
      var btn = $("button", form); btn.disabled = true; say("mSending");
      var ctrl = "AbortController" in W ? new AbortController() : null, timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 15000);
      fetch(API, {
        method: "POST", headers: { "content-type": "application/json", apikey: KEY },
        body: JSON.stringify({ email: v, lang: lang, web: web ? web.value : "" }), signal: ctrl ? ctrl.signal : undefined
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, j: j }; });
      }).then(function (res) {
        if (res.status === 200 && res.j && res.j.ok) {
          // сервер подтвердил, что адрес сохранён (или уже был в списке) — только тогда показываем «готово»
          state.done = true; state.doneMail = v; state.doneKey = res.j.already ? "mAlready" : "mDone";
          var done = D.createElement("div"); done.className = "wl-done"; done.setAttribute("tabindex", "-1");
          done.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M7.8 12.3l2.8 2.8 5.6-6"/></svg><span></span>';
          $("span", done).textContent = plain(tx(state.doneKey) || "").replace("{email}", v);
          form.hidden = true; say(""); form.parentNode.insertBefore(done, form);
          done.focus({ preventScroll: true });
          track("waitlist_success", { already: !!res.j.already });
          return;
        }
        if (res.status === 400 && res.j && res.j.error === "bad_email") return bad("mBad");
        if (res.status === 429) return say("mMany", "err");
        say("mFail", "err");
      }).catch(function () {
        say("mFail", "err");
      }).then(function () {
        clearTimeout(timer);
        form.classList.remove("busy"); form.removeAttribute("aria-busy"); btn.disabled = false;
      });
    });
  }
})();
