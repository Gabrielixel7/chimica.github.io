/* ==========================================================================
   Appunti di Chimica — Vanilla JS Runtime
   Zero external dependencies, zero continuous rAF loops, subpath & file:// safe
   ========================================================================== */
(function () {
  "use strict";

  var THEME_KEY = "chimica-theme";
  var mapDragSuppressUntil = 0;

  /* ------------------------------------------------------------------------
     1. Utilities & Unicode / Accent Normalization
     ------------------------------------------------------------------------ */
  function getRootPrefix() {
    var root = (document.body && document.body.dataset.root) || "";
    if (root && root.charAt(root.length - 1) !== "/") {
      root += "/";
    }
    return root;
  }

  function resolveUrl(relUrl) {
    if (!relUrl) return "#";
    if (/^(?:https?:|mailto:|tel:|#)/i.test(relUrl)) return relUrl;
    return getRootPrefix() + relUrl.replace(/^\/+/, "");
  }

  function normalizeChar(ch) {
    return ch
      .normalize("NFKC")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[øØ]/g, "o")
      .replace(/[’‘`´]/g, "'")
      .replace(/[\u2010-\u2015\u2212]/g, "-")
      .toLowerCase();
  }

  function normalizeText(str) {
    if (!str) return "";
    return String(str)
      .normalize("NFKC")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[øØ]/g, "o")
      .replace(/[’‘`´]/g, "'")
      .replace(/[\u2010-\u2015\u2212]/g, "-")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  function isEditableTarget(el) {
    if (!el) return false;
    var tag = el.tagName;
    return (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      el.isContentEditable
    );
  }

  function appendHighlightedText(parent, rawText, tokens) {
    var text = String(rawText || "");
    if (!text) return;
    if (!tokens || !tokens.length) {
      parent.appendChild(document.createTextNode(text));
      return;
    }

    var chars = Array.from(text);
    var normParts = [];
    var normToCharIdx = [];

    for (var i = 0; i < chars.length; i++) {
      var nc = normalizeChar(chars[i]);
      for (var j = 0; j < nc.length; j++) {
        normParts.push(nc.charAt(j));
        normToCharIdx.push(i);
      }
    }

    var normStr = normParts.join("");
    var ranges = [];

    for (var t = 0; t < tokens.length; t++) {
      var tok = tokens[t];
      if (!tok) continue;
      var pos = 0;
      while ((pos = normStr.indexOf(tok, pos)) !== -1) {
        var origStart = normToCharIdx[pos];
        var origEnd = normToCharIdx[pos + tok.length - 1] + 1;
        ranges.push([origStart, origEnd]);
        pos += tok.length;
      }
    }

    if (!ranges.length) {
      parent.appendChild(document.createTextNode(text));
      return;
    }

    ranges.sort(function (a, b) {
      return a[0] - b[0] || a[1] - b[1];
    });

    var merged = [ranges[0]];
    for (var r = 1; r < ranges.length; r++) {
      var prev = merged[merged.length - 1];
      if (ranges[r][0] <= prev[1]) {
        if (ranges[r][1] > prev[1]) prev[1] = ranges[r][1];
      } else {
        merged.push(ranges[r]);
      }
    }

    var cursor = 0;
    for (var m = 0; m < merged.length; m++) {
      var start = merged[m][0];
      var end = merged[m][1];
      if (start > cursor) {
        parent.appendChild(
          document.createTextNode(chars.slice(cursor, start).join(""))
        );
      }
      var mark = document.createElement("mark");
      mark.textContent = chars.slice(start, end).join("");
      parent.appendChild(mark);
      cursor = end;
    }

    if (cursor < chars.length) {
      parent.appendChild(document.createTextNode(chars.slice(cursor).join("")));
    }
  }

  /* ------------------------------------------------------------------------
     2. Theme Toggle
     ------------------------------------------------------------------------ */
  function initTheme() {
    var toggle = document.getElementById("theme-toggle");
    var html = document.documentElement;

    function getTheme() {
      return html.getAttribute("data-theme") === "dark" ? "dark" : "light";
    }

    function syncButton(theme) {
      if (!toggle) return;
      var isDark = theme === "dark";
      var label = isDark ? "Passa al tema chiaro" : "Passa al tema scuro";
      toggle.setAttribute("aria-label", label);
      toggle.setAttribute("title", label);
      toggle.setAttribute("aria-pressed", isDark ? "true" : "false");
    }

    syncButton(getTheme());

    if (toggle) {
      toggle.addEventListener("click", function () {
        var next = getTheme() === "dark" ? "light" : "dark";
        html.setAttribute("data-theme", next);
        syncButton(next);
        try {
          window.localStorage.setItem(THEME_KEY, next);
        } catch (_) {
          /* Ignore storage errors in restricted environments */
        }
      });
    }
  }

  /* ------------------------------------------------------------------------
     3. Mobile Navigation Drawer & Active Sidebar Scroll
     ------------------------------------------------------------------------ */
  function initSidebar() {
    var sidebar = document.getElementById("site-sidebar");
    var toggleBtn = document.getElementById("nav-toggle");
    var closeBtn = document.getElementById("nav-close");
    var backdrop = document.getElementById("sidebar-backdrop");

    if (!sidebar) return;

    // Scroll active link into view inside sidebar without shifting window scroll
    var activeLink = sidebar.querySelector(".is-active");
    if (activeLink && sidebar.scrollHeight > sidebar.clientHeight) {
      var targetTop = activeLink.offsetTop - sidebar.clientHeight * 0.35;
      sidebar.scrollTop = Math.max(0, targetTop);
    }

    function openDrawer() {
      sidebar.classList.add("is-open");
      if (backdrop) backdrop.hidden = false;
      document.body.classList.add("nav-open");
      if (toggleBtn) toggleBtn.setAttribute("aria-expanded", "true");
      if (closeBtn) {
        closeBtn.focus();
      }
    }

    function closeDrawer(restoreFocus) {
      if (!sidebar.classList.contains("is-open")) return;
      sidebar.classList.remove("is-open");
      if (backdrop) backdrop.hidden = true;
      document.body.classList.remove("nav-open");
      if (toggleBtn) {
        toggleBtn.setAttribute("aria-expanded", "false");
        if (restoreFocus) toggleBtn.focus();
      }
    }

    if (toggleBtn) {
      toggleBtn.setAttribute("aria-expanded", "false");
      toggleBtn.addEventListener("click", function () {
        if (sidebar.classList.contains("is-open")) {
          closeDrawer(false);
        } else {
          openDrawer();
        }
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        closeDrawer(true);
      });
    }

    if (backdrop) {
      backdrop.addEventListener("click", function () {
        closeDrawer(false);
      });
    }

    sidebar.addEventListener("click", function (e) {
      if (e.target.closest("a") && sidebar.classList.contains("is-open")) {
        closeDrawer(false);
      }
    });

    document.addEventListener("keydown", function (e) {
      if (
        e.key === "Escape" &&
        sidebar.classList.contains("is-open") &&
        !document.body.classList.contains("lightbox-open") &&
        !document.body.classList.contains("modal-open") &&
        !document.body.classList.contains("map-fullscreen-open")
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeDrawer(true);
      }
    });

    var mq = window.matchMedia("(min-width: 1024px)");
    var onMqChange = function (evt) {
      if (evt.matches) closeDrawer(false);
    };
    if (mq.addEventListener) {
      mq.addEventListener("change", onMqChange);
    } else if (mq.addListener) {
      mq.addListener(onMqChange);
    }
  }

  /* ------------------------------------------------------------------------
     4. Global Search Modal
     ------------------------------------------------------------------------ */
  function initSearch() {
    var modal = document.getElementById("search-modal");
    var input = document.getElementById("search-input");
    var closeBtn = document.getElementById("search-close");
    var resultsEl = document.getElementById("search-results");
    var backdrop = modal ? modal.querySelector(".search-backdrop") : null;
    var filterBtns = modal
      ? Array.prototype.slice.call(modal.querySelectorAll(".search-filter-btn"))
      : [];

    if (!modal || !input || !resultsEl) return;

    var indexCache = null;
    var indexLoadPromise = null;
    var indexError = null;
    var activeKind = "all";
    var selectedIndex = -1;
    var currentRenderedItems = [];
    var previousFocus = null;

    var KIND_LABELS = {
      chapter: "Capitolo",
      definition: "Definizione",
      exam: "Teoria",
      exercise: "Esercizio",
      home: "Indice",
    };

    function prepareIndex(rawList) {
      if (!Array.isArray(rawList)) return [];
      return rawList.map(function (item) {
        return {
          t: item.t || "",
          u: item.u || "",
          k: item.k || "definition",
          c: item.c || "",
          b: item.b || "",
          _t: normalizeText(item.t || ""),
          _c: normalizeText(item.c || ""),
          _b: normalizeText(item.b || ""),
        };
      });
    }

    function ensureIndexLoaded() {
      if (indexCache) return Promise.resolve(indexCache);
      if (indexLoadPromise) return indexLoadPromise;

      if (Array.isArray(window.__CHIMICA_SEARCH_INDEX__)) {
        indexCache = prepareIndex(window.__CHIMICA_SEARCH_INDEX__);
        return Promise.resolve(indexCache);
      }

      var url = resolveUrl("assets/search-index.json");
      indexLoadPromise = fetch(url)
        .then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          return res.json();
        })
        .then(function (data) {
          indexCache = prepareIndex(data);
          indexError = null;
          return indexCache;
        })
        .catch(function (err) {
          indexError = err;
          indexLoadPromise = null;
          return null;
        });

      return indexLoadPromise;
    }

    function clearEl(el) {
      while (el.firstChild) {
        el.removeChild(el.firstChild);
      }
    }

    function showMessage(text) {
      clearEl(resultsEl);
      currentRenderedItems = [];
      selectedIndex = -1;
      var div = document.createElement("div");
      div.className = "search-empty";
      div.textContent = text;
      resultsEl.appendChild(div);
    }

    function buildSnippet(body, normBody, tokens) {
      if (!body) return "";
      var chars = Array.from(body);
      if (!tokens.length) {
        return chars.length > 135 ? chars.slice(0, 135).join("").trim() + "…" : body;
      }

      var firstPos = -1;
      for (var i = 0; i < tokens.length; i++) {
        var idx = normBody.indexOf(tokens[i]);
        if (idx !== -1 && (firstPos === -1 || idx < firstPos)) {
          firstPos = idx;
        }
      }

      if (firstPos === -1) {
        return chars.length > 135 ? chars.slice(0, 135).join("").trim() + "…" : body;
      }

      var ratio = normBody.length > 0 ? chars.length / normBody.length : 1;
      var approxCharPos = Math.floor(firstPos * ratio);
      var start = Math.max(0, approxCharPos - 42);
      var end = Math.min(chars.length, approxCharPos + 108);

      if (start > 0) {
        while (start < approxCharPos && chars[start] !== " ") start++;
        if (chars[start] === " ") start++;
      }

      var slice = chars.slice(start, end).join("").trim();
      return (start > 0 ? "…" : "") + slice + (end < chars.length ? "…" : "");
    }

    function scoreEntry(entry, qNorm, tokens) {
      var title = entry._t;
      var ctx = entry._c;
      var body = entry._b;

      for (var i = 0; i < tokens.length; i++) {
        var tok = tokens[i];
        if (
          title.indexOf(tok) === -1 &&
          ctx.indexOf(tok) === -1 &&
          body.indexOf(tok) === -1
        ) {
          return 0;
        }
      }

      var score = 0;

      if (title === qNorm) {
        score += 1000;
      } else if (title.indexOf(qNorm) === 0) {
        score += 550;
      } else if (title.indexOf(qNorm) !== -1) {
        score += 320;
      }

      for (var j = 0; j < tokens.length; j++) {
        var tk = tokens[j];
        var tIdx = title.indexOf(tk);
        if (tIdx !== -1) {
          var isWordStart =
            tIdx === 0 || /[\s\-'(./]/.test(title.charAt(tIdx - 1));
          score += isWordStart ? 95 : 48;
        }
        if (ctx.indexOf(tk) !== -1) {
          score += 24;
        }
        if (body.indexOf(tk) !== -1) {
          score += 14;
        }
      }

      if (body.indexOf(qNorm) !== -1) {
        score += 55;
      }

      if (entry.k === "chapter") score += 12;
      else if (entry.k === "definition") score += 6;
      else if (entry.k === "exam") score += 5;

      return score;
    }

    function setSelected(nextIdx) {
      if (!currentRenderedItems.length) {
        selectedIndex = -1;
        return;
      }
      if (nextIdx < 0) nextIdx = currentRenderedItems.length - 1;
      if (nextIdx >= currentRenderedItems.length) nextIdx = 0;

      if (selectedIndex >= 0 && currentRenderedItems[selectedIndex]) {
        currentRenderedItems[selectedIndex].classList.remove("is-selected");
        currentRenderedItems[selectedIndex].setAttribute("aria-selected", "false");
      }

      selectedIndex = nextIdx;
      var activeEl = currentRenderedItems[selectedIndex];
      if (activeEl) {
        activeEl.classList.add("is-selected");
        activeEl.setAttribute("aria-selected", "true");
        activeEl.scrollIntoView({ block: "nearest" });
      }
    }

    function renderResults() {
      if (!indexCache) {
        if (indexError) {
          var isFileProto = window.location.protocol === "file:";
          showMessage(
            isFileProto
              ? "La ricerca globale non è disponibile aprendo il sito direttamente via file://. Avvia un server locale oppure consulta il sito su GitHub Pages; puoi comunque usare l'indice laterale e il filtro del Glossario."
              : "Impossibile caricare l'indice di ricerca in questo momento."
          );
        } else {
          showMessage("Caricamento indice di ricerca…");
        }
        return;
      }

      var rawQuery = input.value;
      var qNorm = normalizeText(rawQuery);
      var tokens = qNorm ? qNorm.split(" ").filter(Boolean) : [];

      var pool = indexCache.filter(function (entry) {
        if (activeKind === "all") return true;
        return entry.k === activeKind;
      });

      var matches = [];

      if (!tokens.length) {
        if (activeKind === "all") {
          showMessage(
            "Digita un termine, una formula o un capitolo (es. entalpia, Bohr, pH, orbitali, redox) oppure scegli un filtro qui sopra."
          );
          return;
        }
        matches = pool.slice(0, 30);
      } else {
        var scored = [];
        for (var i = 0; i < pool.length; i++) {
          var s = scoreEntry(pool[i], qNorm, tokens);
          if (s > 0) {
            scored.push({ entry: pool[i], score: s });
          }
        }
        scored.sort(function (a, b) {
          return b.score - a.score || a.entry.t.localeCompare(b.entry.t, "it");
        });
        matches = scored.slice(0, 36).map(function (x) {
          return x.entry;
        });
      }

      if (!matches.length) {
        showMessage('Nessun risultato per "' + rawQuery.trim() + '".');
        return;
      }

      clearEl(resultsEl);
      currentRenderedItems = [];
      selectedIndex = -1;

      var frag = document.createDocumentFragment();

      for (var m = 0; m < matches.length; m++) {
        var entry = matches[m];
        var link = document.createElement("a");
        link.className = "search-result-item";
        link.href = resolveUrl(entry.u);
        link.setAttribute("role", "option");
        link.setAttribute("aria-selected", "false");
        if (entry.k === "exercise") {
          link.target = "_blank";
          link.rel = "noopener";
        }

        var top = document.createElement("div");
        top.className = "search-result-top";

        var titleSpan = document.createElement("span");
        titleSpan.className = "search-result-title";
        appendHighlightedText(titleSpan, entry.t, tokens);

        var badgeSpan = document.createElement("span");
        badgeSpan.className = "search-result-badge";
        badgeSpan.textContent = KIND_LABELS[entry.k] || entry.k;

        top.appendChild(titleSpan);
        top.appendChild(badgeSpan);
        link.appendChild(top);

        if (entry.c) {
          var ctxEl = document.createElement("span");
          ctxEl.className = "search-result-context";
          appendHighlightedText(ctxEl, entry.c, tokens);
          link.appendChild(ctxEl);
        }

        if (entry.b) {
          var snippetText = buildSnippet(entry.b, entry._b, tokens);
          if (snippetText) {
            var snipEl = document.createElement("span");
            snipEl.className = "search-result-snippet";
            appendHighlightedText(snipEl, snippetText, tokens);
            link.appendChild(snipEl);
          }
        }

        (function (itemIdx) {
          link.addEventListener("mouseenter", function () {
            setSelected(itemIdx);
          });
        })(m);

        frag.appendChild(link);
        currentRenderedItems.push(link);
      }

      resultsEl.appendChild(frag);
      setSelected(0);
    }

    function openModal() {
      if (!modal.hidden) return;
      previousFocus = document.activeElement;
      modal.hidden = false;
      document.body.classList.add("modal-open");
      input.focus();
      input.select();

      renderResults();
      ensureIndexLoaded().then(function () {
        if (!modal.hidden) renderResults();
      });
    }

    function closeModal() {
      if (modal.hidden) return;
      modal.hidden = true;
      document.body.classList.remove("modal-open");
      if (previousFocus && typeof previousFocus.focus === "function") {
        previousFocus.focus();
      }
    }

    var triggers = document.querySelectorAll(
      "#search-trigger, .home-search-bar, .home-search-btn, [data-search-open]"
    );
    for (var i = 0; i < triggers.length; i++) {
      triggers[i].addEventListener("click", openModal);
    }

    if (closeBtn) closeBtn.addEventListener("click", closeModal);
    if (backdrop) backdrop.addEventListener("click", closeModal);

    filterBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        activeKind = btn.dataset.kind || "all";
        filterBtns.forEach(function (b) {
          var active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-pressed", active ? "true" : "false");
        });
        renderResults();
        input.focus();
      });
    });

    input.addEventListener("input", renderResults);

    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelected(selectedIndex + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelected(selectedIndex - 1);
      } else if (e.key === "Enter") {
        if (selectedIndex >= 0 && currentRenderedItems[selectedIndex]) {
          e.preventDefault();
          var targetLink = currentRenderedItems[selectedIndex];
          if (targetLink.target === "_blank") {
            window.open(targetLink.href, "_blank", "noopener");
            closeModal();
          } else {
            window.location.href = targetLink.href;
          }
        }
      } else if (e.key === "Escape") {
        if (document.body.classList.contains("lightbox-open")) return;
        e.preventDefault();
        e.stopPropagation();
        closeModal();
      }
    });

    document.addEventListener("keydown", function (e) {
      if (document.body.classList.contains("lightbox-open")) return;

      if (
        (e.key === "k" || e.key === "K") &&
        (e.ctrlKey || e.metaKey) &&
        !e.altKey
      ) {
        e.preventDefault();
        if (modal.hidden) openModal();
        else closeModal();
        return;
      }

      if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        modal.hidden &&
        !isEditableTarget(e.target)
      ) {
        e.preventDefault();
        openModal();
        return;
      }

      if (e.key === "Escape" && !modal.hidden) {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeModal();
      }
    });
  }

  /* ------------------------------------------------------------------------
     5. Chapter Dual-View Switcher & Interactive Concept Map
     ------------------------------------------------------------------------ */
  function createConceptMap(mapView) {
    var frame = mapView.querySelector(".map-frame");
    var viewport = mapView.querySelector(".map-viewport");
    var stage = mapView.querySelector(".map-stage");
    var canvas = mapView.querySelector(".map-canvas");
    var zoomLabel = mapView.querySelector(".map-zoom-label");

    if (!frame || !viewport || !stage || !canvas) return null;

    var MIN_SCALE = 0.16;
    var MAX_SCALE = 2.6;
    var DRAG_THRESHOLD = 6;

    var scale = 1;
    var tx = 0;
    var ty = 0;
    var isFullscreen = false;

    var activePointers = new Map();
    var dragState = null;
    var pinchState = null;

    function getBBox() {
      var w = parseFloat(stage.dataset.bboxW) || canvas.offsetWidth || 1200;
      var h = parseFloat(stage.dataset.bboxH) || canvas.offsetHeight || 800;
      return { w: w, h: h };
    }

    function clampScale(s) {
      return Math.max(MIN_SCALE, Math.min(MAX_SCALE, s));
    }

    function applyTransform() {
      stage.style.transform =
        "translate3d(" +
        tx.toFixed(1) +
        "px, " +
        ty.toFixed(1) +
        "px, 0) scale(" +
        scale.toFixed(4) +
        ")";
      if (zoomLabel) {
        zoomLabel.textContent = Math.round(scale * 100) + "%";
      }
    }

    function fit() {
      var vw = viewport.clientWidth;
      var vh = viewport.clientHeight;
      if (!vw || !vh) return;

      var bbox = getBBox();
      var pad = vw < 600 ? 18 : 32;
      var availW = Math.max(80, vw - pad * 2);
      var availH = Math.max(80, vh - pad * 2);

      scale = clampScale(Math.min(availW / bbox.w, availH / bbox.h, 1.05));
      tx = (vw - bbox.w * scale) / 2;
      ty = (vh - bbox.h * scale) / 2;
      applyTransform();
    }

    function resetOneToOne() {
      var vw = viewport.clientWidth;
      var vh = viewport.clientHeight;
      var bbox = getBBox();
      scale = 1;
      tx = (vw - bbox.w) / 2;
      ty = Math.min(28, (vh - bbox.h) / 2);
      if (bbox.h < vh) ty = (vh - bbox.h) / 2;
      applyTransform();
    }

    function zoomAt(nextScale, clientX, clientY) {
      var clamped = clampScale(nextScale);
      if (Math.abs(clamped - scale) < 0.0005) return;

      var rect = viewport.getBoundingClientRect();
      var px = clientX - rect.left;
      var py = clientY - rect.top;

      var worldX = (px - tx) / scale;
      var worldY = (py - ty) / scale;

      scale = clamped;
      tx = px - worldX * scale;
      ty = py - worldY * scale;
      applyTransform();
    }

    function zoomCenter(factor) {
      var rect = viewport.getBoundingClientRect();
      zoomAt(scale * factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
    }

    function setFullscreen(next) {
      if (isFullscreen === next) return;
      isFullscreen = next;
      frame.classList.toggle("is-fullscreen", isFullscreen);
      document.body.classList.toggle("map-fullscreen-open", isFullscreen);

      var fsBtn = mapView.querySelector('[data-map-action="fullscreen"]');
      if (fsBtn) {
        fsBtn.setAttribute("aria-pressed", isFullscreen ? "true" : "false");
        fsBtn.setAttribute(
          "title",
          isFullscreen ? "Esci da schermo intero" : "Schermo intero"
        );
      }

      window.requestAnimationFrame(function () {
        fit();
      });
    }

    // Wheel zoom around pointer
    viewport.addEventListener(
      "wheel",
      function (e) {
        e.preventDefault();
        var delta = e.deltaY;
        var factor = Math.exp(-delta * (e.ctrlKey ? 0.009 : 0.0018));
        zoomAt(scale * factor, e.clientX, e.clientY);
      },
      { passive: false }
    );

    // Suppress click only if the pointer actually dragged
    viewport.addEventListener(
      "click",
      function (e) {
        if (performance.now() < mapDragSuppressUntil) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true
    );

    // Prevent native HTML5 link/image dragging from aborting mouse panning
    viewport.addEventListener("dragstart", function (e) {
      e.preventDefault();
    });

    function startPinch() {
      var pts = Array.from(activePointers.values());
      if (pts.length < 2) return;
      var dx = pts[1].x - pts[0].x;
      var dy = pts[1].y - pts[0].y;
      var dist = Math.hypot(dx, dy) || 1;
      var midX = (pts[0].x + pts[1].x) / 2;
      var midY = (pts[0].y + pts[1].y) / 2;
      var rect = viewport.getBoundingClientRect();
      var worldMidX = (midX - rect.left - tx) / scale;
      var worldMidY = (midY - rect.top - ty) / scale;

      pinchState = {
        startDist: dist,
        startScale: scale,
        worldMidX: worldMidX,
        worldMidY: worldMidY,
      };
      dragState = null;
      viewport.classList.add("is-dragging");
    }

    viewport.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size === 1) {
        dragState = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          originTx: tx,
          originTy: ty,
          moved: false,
        };
        pinchState = null;
      } else if (activePointers.size === 2) {
        startPinch();
      }
    });

    viewport.addEventListener("pointermove", function (e) {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size === 2 && pinchState) {
        var pts = Array.from(activePointers.values());
        var dx = pts[1].x - pts[0].x;
        var dy = pts[1].y - pts[0].y;
        var dist = Math.hypot(dx, dy) || 1;
        var midX = (pts[0].x + pts[1].x) / 2;
        var midY = (pts[0].y + pts[1].y) / 2;
        var rect = viewport.getBoundingClientRect();

        scale = clampScale(pinchState.startScale * (dist / pinchState.startDist));
        tx = midX - rect.left - pinchState.worldMidX * scale;
        ty = midY - rect.top - pinchState.worldMidY * scale;
        mapDragSuppressUntil = performance.now() + 140;
        applyTransform();
        return;
      }

      if (dragState && dragState.pointerId === e.pointerId) {
        var moveX = e.clientX - dragState.startX;
        var moveY = e.clientY - dragState.startY;

        if (!dragState.moved) {
          if (Math.hypot(moveX, moveY) < DRAG_THRESHOLD) return;
          dragState.moved = true;
          viewport.classList.add("is-dragging");
          if (viewport.setPointerCapture) {
            try {
              viewport.setPointerCapture(e.pointerId);
            } catch (_) {
              /* Ignore capture errors */
            }
          }
        }

        tx = dragState.originTx + moveX;
        ty = dragState.originTy + moveY;
        applyTransform();
      }
    });

    function endPointer(e) {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.delete(e.pointerId);

      if (dragState && dragState.pointerId === e.pointerId) {
        if (dragState.moved) {
          mapDragSuppressUntil = performance.now() + 120;
        }
        dragState = null;
      }

      if (activePointers.size < 2) {
        pinchState = null;
      }

      if (activePointers.size === 1) {
        var rem = Array.from(activePointers.entries())[0];
        dragState = {
          pointerId: rem[0],
          startX: rem[1].x,
          startY: rem[1].y,
          originTx: tx,
          originTy: ty,
          moved: true,
        };
      }

      if (activePointers.size === 0) {
        viewport.classList.remove("is-dragging");
      }
    }

    viewport.addEventListener("pointerup", endPointer);
    viewport.addEventListener("pointercancel", endPointer);

    // Toolbar controls
    var actionBtns = mapView.querySelectorAll("[data-map-action]");
    for (var i = 0; i < actionBtns.length; i++) {
      actionBtns[i].addEventListener("click", function () {
        var action = this.dataset.mapAction;
        if (action === "zoom-in") zoomCenter(1.25);
        else if (action === "zoom-out") zoomCenter(0.8);
        else if (action === "fit") fit();
        else if (action === "reset") resetOneToOne();
        else if (action === "fullscreen") setFullscreen(!isFullscreen);
      });
    }

    document.addEventListener("keydown", function (e) {
      if (
        e.key === "Escape" &&
        isFullscreen &&
        !document.body.classList.contains("lightbox-open") &&
        !document.body.classList.contains("modal-open")
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setFullscreen(false);
      }
    });

    return {
      fit: fit,
      exitFullscreen: function () {
        setFullscreen(false);
      },
    };
  }

  function initChapterViews() {
    var readingView = document.getElementById("chapter-reading-view");
    var mapView = document.getElementById("chapter-map-view");
    var appShell = document.querySelector(".app-shell");
    var tabs = Array.prototype.slice.call(
      document.querySelectorAll(".view-tab[data-view]")
    );

    if (!readingView || !mapView || !tabs.length) return;

    var mapController = null;
    var mapHasBeenFitted = false;

    function selectView(viewName, focusTab) {
      var showMap = viewName === "map";
      readingView.hidden = showMap;
      mapView.hidden = !showMap;
      if (appShell) {
        appShell.classList.toggle("is-map-view", showMap);
      }

      tabs.forEach(function (tab) {
        var isCurrent = tab.dataset.view === viewName;
        tab.setAttribute("aria-selected", isCurrent ? "true" : "false");
        tab.setAttribute("tabindex", isCurrent ? "0" : "-1");
        if (focusTab && isCurrent) tab.focus();
      });

      if (showMap) {
        if (!mapController) {
          mapController = createConceptMap(mapView);
        }
        if (mapController && !mapHasBeenFitted) {
          mapHasBeenFitted = true;
          window.requestAnimationFrame(function () {
            mapController.fit();
          });
        }
      } else if (mapController) {
        mapController.exitFullscreen();
      }
    }

    tabs.forEach(function (tab, idx) {
      tab.addEventListener("click", function () {
        selectView(tab.dataset.view, false);
      });

      tab.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          var nextIdx =
            e.key === "ArrowRight"
              ? (idx + 1) % tabs.length
              : (idx - 1 + tabs.length) % tabs.length;
          selectView(tabs[nextIdx].dataset.view, true);
        }
      });
    });

    if (window.location.hash === "#mappa") {
      selectView("map", false);
    }
  }

  /* ------------------------------------------------------------------------
     6. Glossary Live Filter (definizioni.html)
     ------------------------------------------------------------------------ */
  function initGlossary() {
    var listEl = document.querySelector(".glossary-list");
    if (!listEl) return;

    var searchInput = document.getElementById("glossary-filter");
    var chapterSelect = document.getElementById("glossary-chapter-filter");
    var alphaBtns = Array.prototype.slice.call(
      document.querySelectorAll(".alpha-btn[data-letter]")
    );
    var countEl = document.getElementById("glossary-count");
    var emptyEl = document.getElementById("glossary-empty");

    var items = Array.prototype.slice
      .call(listEl.querySelectorAll(".glossary-item"))
      .map(function (el) {
        var titleText = el.dataset.title || el.textContent || "";
        var letter = (el.dataset.letter || "").toUpperCase();
        var chapters = (el.dataset.chapters || "")
          .split(/[,\s]+/)
          .map(function (s) {
            return s.trim();
          })
          .filter(Boolean);
        return {
          el: el,
          normTitle: normalizeText(titleText),
          letter: letter,
          chapters: chapters,
        };
      });

    var totalCount = items.length;
    var activeLetter = "all";

    // Mark letters with zero items across the full glossary as disabled
    var letterPresence = {};
    for (var i = 0; i < items.length; i++) {
      letterPresence[items[i].letter] = true;
    }

    alphaBtns.forEach(function (btn) {
      var l = (btn.dataset.letter || "all").toUpperCase();
      if (l !== "ALL" && l !== "" && !letterPresence[l]) {
        btn.disabled = true;
      }
    });

    function applyFilter() {
      var qNorm = searchInput ? normalizeText(searchInput.value) : "";
      var tokens = qNorm ? qNorm.split(" ").filter(Boolean) : [];
      var selectedChap = chapterSelect ? chapterSelect.value.trim() : "";

      var visible = 0;

      for (var k = 0; k < items.length; k++) {
        var item = items[k];
        var match = true;

        if (activeLetter !== "all" && activeLetter !== "") {
          if (item.letter !== activeLetter) match = false;
        }

        if (match && selectedChap) {
          if (item.chapters.indexOf(selectedChap) === -1) match = false;
        }

        if (match && tokens.length) {
          for (var t = 0; t < tokens.length; t++) {
            if (item.normTitle.indexOf(tokens[t]) === -1) {
              match = false;
              break;
            }
          }
        }

        item.el.hidden = !match;
        if (match) visible++;
      }

      if (countEl) {
        var isFiltered =
          Boolean(qNorm) ||
          Boolean(selectedChap) ||
          (activeLetter !== "all" && activeLetter !== "");
        if (!isFiltered) {
          countEl.textContent =
            totalCount === 1
              ? "1 definizione"
              : totalCount + " definizioni";
        } else {
          countEl.textContent =
            visible === 1
              ? "1 definizione di " + totalCount
              : visible + " di " + totalCount + " definizioni";
        }
      }

      if (emptyEl) {
        emptyEl.hidden = visible > 0;
      }
    }

    if (searchInput) {
      searchInput.addEventListener("input", applyFilter);
    }

    if (chapterSelect) {
      chapterSelect.addEventListener("change", applyFilter);
    }

    alphaBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (btn.disabled) return;
        var val = btn.dataset.letter || "all";
        activeLetter = val.toLowerCase() === "all" ? "all" : val.toUpperCase();

        alphaBtns.forEach(function (b) {
          var isAct = b === btn;
          b.classList.toggle("is-active", isAct);
          b.setAttribute("aria-pressed", isAct ? "true" : "false");
        });
        applyFilter();
      });
    });

    applyFilter();
  }

  /* ------------------------------------------------------------------------
     7. Image Lightbox (.zoomable-img)
     ------------------------------------------------------------------------ */
  function initLightbox() {
    var overlay = null;
    var stage = null;
    var imgEl = null;
    var captionEl = null;
    var zoomBtn = null;
    var closeBtn = null;
    var previousFocus = null;
    var isZoomed = false;

    function buildLightbox() {
      overlay = document.createElement("div");
      overlay.className = "lightbox-overlay";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.setAttribute("aria-label", "Visualizzatore immagine");
      overlay.hidden = true;

      var toolbar = document.createElement("div");
      toolbar.className = "lightbox-toolbar";

      captionEl = document.createElement("span");
      captionEl.className = "lightbox-caption";

      var actions = document.createElement("div");
      actions.className = "lightbox-actions";

      zoomBtn = document.createElement("button");
      zoomBtn.type = "button";
      zoomBtn.className = "lightbox-btn";
      zoomBtn.textContent = "Ingrandisci";

      closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "lightbox-btn";
      closeBtn.setAttribute("aria-label", "Chiudi immagine");
      closeBtn.textContent = "Chiudi ✕";

      actions.appendChild(zoomBtn);
      actions.appendChild(closeBtn);
      toolbar.appendChild(captionEl);
      toolbar.appendChild(actions);

      stage = document.createElement("div");
      stage.className = "lightbox-stage";

      imgEl = document.createElement("img");
      imgEl.className = "lightbox-img";
      imgEl.alt = "";

      stage.appendChild(imgEl);
      overlay.appendChild(toolbar);
      overlay.appendChild(stage);
      document.body.appendChild(overlay);

      zoomBtn.addEventListener("click", function () {
        setZoom(!isZoomed);
      });

      imgEl.addEventListener("click", function (e) {
        e.stopPropagation();
        setZoom(!isZoomed);
      });

      closeBtn.addEventListener("click", closeLightbox);

      stage.addEventListener("click", function (e) {
        if (e.target === stage) closeLightbox();
      });

      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && overlay && !overlay.hidden) {
          e.preventDefault();
          e.stopImmediatePropagation();
          closeLightbox();
        }
      });
    }

    function setZoom(zoomed) {
      isZoomed = zoomed;
      if (!stage || !zoomBtn) return;
      stage.classList.toggle("is-zoomed", isZoomed);
      zoomBtn.textContent = isZoomed ? "Adatta" : "Ingrandisci";
      zoomBtn.setAttribute("aria-pressed", isZoomed ? "true" : "false");
    }

    function cleanCaption(rawAlt) {
      var alt = String(rawAlt || "").trim();
      if (!alt || /^pasted[\s_-]image/i.test(alt)) {
        return "Schema / Figura";
      }
      return alt;
    }

    function openLightbox(sourceImg) {
      if (!overlay) buildLightbox();
      previousFocus = document.activeElement;
      imgEl.src = sourceImg.currentSrc || sourceImg.src;
      var caption = cleanCaption(sourceImg.alt);
      imgEl.alt = caption;
      captionEl.textContent = caption;
      setZoom(false);
      overlay.hidden = false;
      document.body.classList.add("lightbox-open");
      closeBtn.focus();
    }

    function closeLightbox() {
      if (!overlay || overlay.hidden) return;
      overlay.hidden = true;
      document.body.classList.remove("lightbox-open");
      setZoom(false);
      if (previousFocus && typeof previousFocus.focus === "function") {
        previousFocus.focus();
      }
    }

    document.addEventListener("click", function (e) {
      var img = e.target.closest("img.zoomable-img");
      if (!img) return;
      if (performance.now() < mapDragSuppressUntil) return;
      e.preventDefault();
      openLightbox(img);
    });
  }

  /* ------------------------------------------------------------------------
     8. Right Table of Contents Active Heading Spy
     ------------------------------------------------------------------------ */
  function initTocSpy() {
    var tocNav = document.querySelector(".page-toc .toc-nav");
    if (!tocNav) return;

    var links = Array.prototype.slice.call(tocNav.querySelectorAll(".toc-link"));
    if (!links.length) return;

    var pairs = [];
    for (var i = 0; i < links.length; i++) {
      var href = links[i].getAttribute("href") || "";
      if (href.charAt(0) !== "#") continue;
      var heading = document.getElementById(decodeURIComponent(href.slice(1)));
      if (heading) {
        pairs.push({ link: links[i], heading: heading });
      }
    }

    if (!pairs.length) return;

    var currentActive = null;

    function setActive(link) {
      if (currentActive === link) return;
      if (currentActive) {
        currentActive.classList.remove("is-active");
        currentActive.removeAttribute("aria-current");
      }
      currentActive = link;
      if (currentActive) {
        currentActive.classList.add("is-active");
        currentActive.setAttribute("aria-current", "location");
      }
    }

    setActive(pairs[0].link);

    if ("IntersectionObserver" in window) {
      var visibleSet = new Set();
      var observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) visibleSet.add(entry.target);
            else visibleSet.delete(entry.target);
          });

          if (visibleSet.size > 0) {
            for (var k = 0; k < pairs.length; k++) {
              if (visibleSet.has(pairs[k].heading)) {
                setActive(pairs[k].link);
                return;
              }
            }
          } else {
            // Find the last heading scrolled past the top offset
            var chosen = pairs[0].link;
            for (var m = 0; m < pairs.length; m++) {
              if (pairs[m].heading.getBoundingClientRect().top <= 110) {
                chosen = pairs[m].link;
              } else {
                break;
              }
            }
            setActive(chosen);
          }
        },
        {
          rootMargin: "-76px 0px -68% 0px",
          threshold: 0,
        }
      );

      pairs.forEach(function (p) {
        observer.observe(p.heading);
      });
    }
  }

  /* ------------------------------------------------------------------------
     Bootstrap
     ------------------------------------------------------------------------ */
  function init() {
    initTheme();
    initSidebar();
    initSearch();
    initChapterViews();
    initGlossary();
    initLightbox();
    initTocSpy();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
