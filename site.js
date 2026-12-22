/* Qlarity marketing site: header, mobile menu, reveal on scroll, billing toggle, contact form. ES5, no dependencies. */
(function () {
  "use strict";
  var d = document, root = d.documentElement;
  root.classList.remove("no-js");

  /* old email links (/?verify=… or /?reset=…) belong to the dashboard */
  if (/[?&](verify|reset)=/.test(location.search) && (location.pathname === "/" || location.pathname === "/index.html")) {
    location.replace("/app" + location.search);
    return;
  }

  function track(evt, extra) {
    window.dataLayer = window.dataLayer || [];
    var o = { event: evt, page: location.pathname };
    for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) o[k] = extra[k];
    window.dataLayer.push(o);
  }

  /* header shadow once the page scrolls */
  var head = d.querySelector(".site-head");
  function onScroll() { if (head) head.classList.toggle("scrolled", window.scrollY > 8); }
  window.addEventListener("scroll", onScroll, { passive: true }); onScroll();

  /* mobile menu */
  var btn = d.getElementById("menu-btn"), menu = d.getElementById("mobile-nav");
  function setMenu(open) {
    d.body.classList.toggle("nav-open", open);
    if (btn) { btn.setAttribute("aria-expanded", open ? "true" : "false"); btn.setAttribute("aria-label", open ? "Close menu" : "Open menu"); }
    if (menu) menu.setAttribute("aria-hidden", open ? "false" : "true");
  }
  if (btn && menu) {
    btn.addEventListener("click", function () { setMenu(!d.body.classList.contains("nav-open")); });
    menu.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("a")) setMenu(false); });
    d.addEventListener("keydown", function (e) { if (e.key === "Escape" && d.body.classList.contains("nav-open")) { setMenu(false); btn.focus(); } });
    window.addEventListener("resize", function () { if (window.innerWidth > 1060) setMenu(false); });
  }

  /* reveal on scroll */
  var rev = d.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && rev.length) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    Array.prototype.forEach.call(rev, function (n) { io.observe(n); });
  } else Array.prototype.forEach.call(rev, function (n) { n.classList.add("in"); });

  /* headline animation: every h1 / h2 in the page content rises in word by word (the hero's on load, the rest as they
     scroll into view); the amber highlight then draws in. The words stay real text; nothing moves with reduced motion. */
  var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!still && "IntersectionObserver" in window) {
    var heads = d.querySelectorAll("main h1, main h2");
    var split = function (node, st) {
      Array.prototype.slice.call(node.childNodes).forEach(function (c) {
        if (c.nodeType === 3) {
          var parts = c.nodeValue.split(/(\s+)/), frag = d.createDocumentFragment();
          parts.forEach(function (p) {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(d.createTextNode(" ")); return; }
            var w = d.createElement("span"), wi = d.createElement("span");
            w.className = "hw"; wi.className = "hwi"; wi.style.transitionDelay = (st.i++ * 60) + "ms"; wi.textContent = p;
            w.appendChild(wi); frag.appendChild(w);
          });
          node.replaceChild(frag, c);
        } else if (c.nodeType === 1 && c.tagName !== "BR" && c.tagName !== "SVG") split(c, st);
      });
    };
    var hio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("hl-play"); hio.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.2 });
    Array.prototype.forEach.call(heads, function (h) {
      if (h.closest(".frame, .chat, .legal h2") || (h.tagName === "H2" && h.closest(".legal"))) return;
      var st = { i: 0 }; split(h, st);
      h.classList.add("hl");
      var hi = h.querySelector(".grad-text"); if (hi) hi.style.transitionDelay = (st.i * 60 + 250) + "ms";
      hio.observe(h);
    });
  }

  /* CTA clicks for analytics */
  d.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("[data-cta]");
    if (a) track("cta_click", { cta: a.getAttribute("data-cta") });
  });

  /* pricing: monthly / yearly (prices come from the page; nothing is calculated here) */
  var toggle = d.querySelectorAll("[data-billing]");
  function setBilling(mode) {
    Array.prototype.forEach.call(toggle, function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-billing") === mode ? "true" : "false"); });
    Array.prototype.forEach.call(d.querySelectorAll("[data-monthly]"), function (n) {
      n.textContent = n.getAttribute(mode === "yearly" ? "data-yearly" : "data-monthly");
    });
  }
  Array.prototype.forEach.call(toggle, function (b) { b.addEventListener("click", function () { setBilling(b.getAttribute("data-billing")); }); });

  /* contact / book a demo */
  var form = d.getElementById("enquiry-form");
  if (form) {
    var status = d.getElementById("form-status"), submit = form.querySelector("button[type=submit]");
    var q = /[?&]topic=([^&]+)/.exec(location.search);
    if (q) { var sel = form.elements.goal, v = decodeURIComponent(q[1].replace(/\+/g, " ")); for (var i = 0; i < sel.options.length; i++) if (sel.options[i].value === v) sel.selectedIndex = i; }
    var rules = {
      name: function (v) { return v.length >= 2 ? "" : "Please enter your full name."; },
      email: function (v) { return /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v) ? "" : "Please enter a valid work email."; },
      company: function (v) { return v.length >= 2 ? "" : "Please enter your company name."; },
      role: function (v) { return v ? "" : "Please choose your role."; },
      goal: function (v) { return v ? "" : "Please choose what you'd like to achieve."; },
      message: function (v) { return v.length <= 3000 ? "" : "Please keep the message under 3,000 characters."; }
    };
    var check = function (name) {
      var el = form.elements[name], box = el.closest(".field"), err = rules[name](String(el.value || "").trim());
      box.classList.toggle("err", !!err); box.querySelector(".msg").textContent = err;
      el.setAttribute("aria-invalid", err ? "true" : "false");
      return !err;
    };
    Object.keys(rules).forEach(function (n) {
      var el = form.elements[n];
      el.addEventListener("blur", function () { if (el.value) check(n); });
      el.addEventListener("input", function () { if (el.closest(".field").classList.contains("err")) check(n); });
    });
    var show = function (kind, text) { status.className = "form-status " + kind; status.textContent = text; status.hidden = false; };
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      status.hidden = true;
      var bad = Object.keys(rules).filter(function (n) { return !check(n); });
      if (bad.length) { form.elements[bad[0]].focus(); return; }
      var data = { page: (location.pathname + location.search).slice(0, 300) };
      ["name", "email", "company", "role", "goal", "message", "website"].forEach(function (n) { data[n] = String(form.elements[n].value || "").trim(); });
      submit.disabled = true; submit.setAttribute("aria-busy", "true"); var label = submit.textContent; submit.textContent = "Sending…";
      fetch("/api/auth?op=enquiry", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, b: b }; }); })
        .then(function (r) {
          if (!r.ok) throw new Error(r.b && r.b.error ? r.b.error : "We couldn't send your enquiry. Please try again.");
          form.reset(); Array.prototype.forEach.call(form.querySelectorAll(".field.err"), function (f) { f.classList.remove("err"); });
          show("ok", "Thank you — your enquiry has reached the Qlarity team. We'll reply to " + data.email + ".");
          track("generate_lead", { lead_role: data.role, lead_goal: data.goal });
        })
        .catch(function (err) { show("bad", (err && err.message) || "We couldn't send your enquiry. Please try again."); })
        .then(function () { submit.disabled = false; submit.removeAttribute("aria-busy"); submit.textContent = label; status.focus(); });
    });
  }
})();
