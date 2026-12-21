/* =========================================================
   Encuadre — Fotografía
   Modo álbumes: varias galerías, cada una con sus fotos.
   - El carrusel del hero muestra la portada de cada galería.
   - La sección "Galerías" muestra las portadas; al entrar en
     una se abre a pantalla completa (visor), navegable.

   Incluye: carga progresiva (blur-up con LQIP), precarga de
   la foto anterior/siguiente en el visor y gestos táctiles.

   Los datos vienen de window.GALERIAS (assets/js/galerias.js),
   que se genera con: npm run build
   ========================================================= */
(function () {
  "use strict";

  var GALERIAS = Array.isArray(window.GALERIAS) ? window.GALERIAS : [];
  var SLIDE_INTERVAL = 5500; // ms entre portadas del hero

  // Caché de imágenes ya precargadas (por URL) para la precarga del visor
  var preloaded = Object.create(null);

  var prefersReduced = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  // Galería y foto actualmente abiertas en el lightbox
  var lb = {};
  var currentAlbum = null; // galería abierta en la vista de detalle

  document.addEventListener("DOMContentLoaded", function () {
    initHeader();
    initNav();
    initSlideshow();
    buildAlbums();
    initReveal();
    initLightbox();
    setYear();
  });

  /* ---------------- Header con fondo al hacer scroll ------------- */
  function initHeader() {
    var header = document.getElementById("siteHeader");
    if (!header) return;
    var onScroll = function () {
      header.classList.toggle("scrolled", window.scrollY > 40);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  /* ---------------- Menú de navegación (móvil) ------------------- */
  function initNav() {
    var toggle = document.getElementById("navToggle");
    var list = document.getElementById("navList");
    if (!toggle || !list) return;

    var setOpen = function (open) {
      toggle.classList.toggle("open", open);
      list.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", String(open));
    };

    toggle.addEventListener("click", function () {
      setOpen(!list.classList.contains("open"));
    });

    list.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        setOpen(false);
        // Si hay una colección abierta y se pulsa "Colecciones",
        // vuelve a la rejilla de colecciones (ya no hay botón "Volver").
        var href = a.getAttribute("href") || "";
        if (href === "#galeria" && currentAlbum) {
          closeAlbum();
        }
      });
    });
  }

  /* ---------------- Slideshow del hero --------------------------- */
  /* Una diapositiva por galería: su portada (primera foto).        */
  function initSlideshow() {
    var container = document.getElementById("slideshow");
    var dotsWrap = document.getElementById("slideDots");
    if (!container) return;

    container.innerHTML = "";

    // Solo las galerías marcadas para el hero (por defecto, todas)
    var heroGalerias = GALERIAS.filter(function (g) { return g.hero !== false; });

    if (heroGalerias.length === 0) {
      // Sin fotos todavía: deja un fondo neutro
      var empty = document.createElement("figure");
      empty.className = "slide is-active slide-empty";
      container.appendChild(empty);
      return;
    }

    heroGalerias.forEach(function (g, i) {
      var fig = document.createElement("figure");
      fig.className = "slide" + (i === 0 ? " is-active" : "");

      // Blur-up: muestra primero el placeholder diminuto y, cuando la
      // portada real carga, la cambia con una transición suave.
      if (g.portadaLqip) {
        fig.style.backgroundImage = "url('" + g.portadaLqip + "')";
      }
      loadBackground(fig, g.portada);

      container.appendChild(fig);
    });

    var slides = Array.prototype.slice.call(
      container.querySelectorAll(".slide")
    );
    var index = 0;
    var timer = null;

    var dots = [];
    if (dotsWrap) {
      dotsWrap.innerHTML = "";
      slides.forEach(function (_, i) {
        var b = document.createElement("button");
        b.setAttribute("role", "tab");
        b.setAttribute("aria-label", "Galería " + (i + 1));
        if (i === 0) b.className = "active";
        b.addEventListener("click", function () { goTo(i, true); });
        dotsWrap.appendChild(b);
        dots.push(b);
      });
    }

    function render() {
      slides.forEach(function (s, i) {
        s.classList.toggle("is-active", i === index);
      });
      dots.forEach(function (d, i) {
        d.classList.toggle("active", i === index);
      });
    }

    function goTo(i, manual) {
      index = (i + slides.length) % slides.length;
      render();
      if (manual) restart();
    }

    function start() {
      if (prefersReduced || slides.length < 2) return;
      timer = window.setInterval(function () { goTo(index + 1); }, SLIDE_INTERVAL);
    }
    function stop() {
      if (timer) { window.clearInterval(timer); timer = null; }
    }
    function restart() { stop(); start(); }

    container.addEventListener("mouseenter", stop);
    container.addEventListener("mouseleave", start);

    // Swipe en el carrusel (móvil)
    addSwipe(container, {
      onLeft: function () { goTo(index + 1, true); },
      onRight: function () { goTo(index - 1, true); }
    });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stop(); else start();
    });

    window.addEventListener("keydown", function (e) {
      if (document.getElementById("lightbox").classList.contains("open")) return;
      if (window.scrollY > window.innerHeight * 0.6) return;
      if (e.key === "ArrowRight") goTo(index + 1, true);
      if (e.key === "ArrowLeft") goTo(index - 1, true);
    });

    // Flechas de navegación del hero (prev/next)
    var heroPrev = document.getElementById("heroPrev");
    var heroNext = document.getElementById("heroNext");
    if (heroPrev) heroPrev.addEventListener("click", function () { goTo(index - 1, true); });
    if (heroNext) heroNext.addEventListener("click", function () { goTo(index + 1, true); });

    // Ocultar puntos y flechas si solo hay una galería
    if (slides.length < 2) {
      if (dotsWrap) dotsWrap.style.display = "none";
      if (heroPrev) heroPrev.style.display = "none";
      if (heroNext) heroNext.style.display = "none";
    }

    render();
    start();
  }

  /* ---------------- Rejilla de álbumes (portadas) ---------------- */
  function buildAlbums() {
    var wrap = document.getElementById("albums");
    if (!wrap) return;
    wrap.innerHTML = "";

    if (GALERIAS.length === 0) {
      wrap.innerHTML =
        '<p class="albums-empty">Aún no hay fotos. Crea una carpeta por galería en ' +
        "<code>assets/originales/</code> (p. ej. <code>Nature</code>), pon tus fotos dentro y ejecuta " +
        "<code>npm run build</code>.</p>";
      return;
    }

    GALERIAS.forEach(function (g, i) {
      var card = document.createElement("button");
      card.className = "album-card reveal";
      card.type = "button";
      card.setAttribute("aria-label", "Abrir galería " + g.titulo);
      card.style.transitionDelay = (i % 3) * 0.08 + "s";

      var cover = document.createElement("span");
      cover.className = "album-cover";
      if (g.portadaLqip) {
        cover.style.backgroundImage = "url('" + g.portadaLqip + "')";
      }
      loadBackground(cover, g.portada);

      var meta = document.createElement("span");
      meta.className = "album-meta";
      meta.innerHTML =
        '<span class="album-title">' + escapeHtml(g.titulo) + "</span>" +
        '<span class="album-count">' + countLabel(g.fotos) + "</span>";

      card.appendChild(cover);
      card.appendChild(meta);
      wrap.appendChild(card);

      card.addEventListener("click", function () { openAlbum(g); });
    });
  }

  /* ---------------- Vista de una galería abierta ----------------- */
  /* Al abrir una galería se muestra una matriz paginada de miniaturas
     (2 filas x 4 columnas = 8 por página), con flechas para pasar de
     página. Al pulsar una miniatura, se amplía en el visor. */
  var GALLERY_PAGE_SIZE = 8;
  var currentPage = 0;

  // Columnas de la rejilla según el ancho (mismos cortes que style.css)
  function gridColumns() {
    if (window.matchMedia("(max-width: 520px)").matches) return 2;
    if (window.matchMedia("(max-width: 860px)").matches) return 3;
    return 4;
  }

  // Fotos por página: si la galería define "filas", una página = filas x
  // columnas visibles (p. ej. Timelapse: una sola fila); si no, 8.
  function pageSize() {
    if (currentAlbum && currentAlbum.filas) return currentAlbum.filas * gridColumns();
    return GALLERY_PAGE_SIZE;
  }

  // Al cambiar de ancho, las galerías por filas recalculan su paginación
  var lastPageSize = 0;
  window.addEventListener("resize", function () {
    if (!currentAlbum || !currentAlbum.filas || galleryAnimating) return;
    var size = pageSize();
    if (size === lastPageSize) return;
    var firstIndex = currentPage * lastPageSize; // conserva la primera foto visible
    currentPage = Math.floor(firstIndex / size);
    renderGalleryPage();
  });

  function openAlbum(g) {
    currentAlbum = g;
    if (!g.fotos || g.fotos.length === 0) return;

    var albumsView = document.getElementById("albumsView");
    var detail = document.getElementById("albumDetail");
    var title = document.getElementById("albumTitle");
    var subtitle = document.getElementById("albumSubtitle");
    if (!detail) return;

    title.textContent = g.titulo;
    subtitle.textContent = g.subtitulo || "";

    currentPage = 0;
    renderGalleryPage();

    albumsView.hidden = true;
    detail.hidden = false;
    document.getElementById("galeria").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function pageCount() {
    if (!currentAlbum) return 0;
    return Math.ceil(currentAlbum.fotos.length / pageSize());
  }

  var galleryAnimating = false;

  // Construye el elemento de una página concreta (rejilla de miniaturas).
  function buildGalleryPage(pageIndex) {
    var page = document.createElement("div");
    page.className = "gallery-page";

    var size = pageSize();
    lastPageSize = size;
    var start = pageIndex * size;
    var slice = currentAlbum.fotos.slice(start, start + size);

    slice.forEach(function (foto, j) {
      var globalIndex = start + j; // índice real en currentAlbum.fotos
      var item = document.createElement("figure");
      item.className = "gallery-item";
      item.setAttribute("tabindex", "0");
      item.setAttribute("role", "button");
      item.setAttribute("aria-label", "Ampliar: " + (foto.alt || currentAlbum.titulo));
      if (foto.lqip) item.style.backgroundImage = "url('" + foto.lqip + "')";

      var img = document.createElement("img");
      img.alt = foto.alt || currentAlbum.titulo;
      img.loading = "lazy";
      img.decoding = "async";
      img.className = "thumb-img";
      // Reserva el hueco con la proporción real de la miniatura para que
      // la rejilla no "salte" cuando la imagen termina de cargar.
      if (foto.w && foto.h) {
        img.width = foto.w;
        img.height = foto.h;
        item.style.aspectRatio = foto.w + " / " + foto.h;
      }
      img.onload = function () { img.classList.add("is-loaded"); };
      img.src = foto.thumb;

      item.appendChild(img);
      if (foto.tipo === "video") {
        item.classList.add("is-video");
        var badge = document.createElement("span");
        badge.className = "play-badge";
        badge.setAttribute("aria-hidden", "true");
        item.appendChild(badge);
        item.setAttribute("aria-label", "Reproducir: " + (foto.alt || currentAlbum.titulo));
      }
      page.appendChild(item);

      item.addEventListener("click", function () { openLightbox(globalIndex); });
      item.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openLightbox(globalIndex);
        }
      });
    });

    return page;
  }

  // dir: -1 (venimos de la izquierda), +1 (de la derecha), 0 (sin animación)
  function renderGalleryPage(dir) {
    var grid = document.getElementById("gallery");
    if (!grid || !currentAlbum) return;

    var total = pageCount();
    updateGalleryArrows(total);

    var newPage = buildGalleryPage(currentPage);

    // Sin animación (apertura inicial o movimiento reducido)
    if (!dir || prefersReduced) {
      grid.innerHTML = "";
      grid.appendChild(newPage);
      return;
    }

    // Deslizamiento continuo tipo carrusel: la página saliente y la
    // entrante conviven en un "track" horizontal que se desplaza a la vez.
    galleryAnimating = true;

    var oldPage = grid.querySelector(".gallery-page");

    var track = document.createElement("div");
    track.className = "gallery-track";

    // dir > 0 (avanzar): nueva a la derecha, el track se mueve a la izquierda.
    // dir < 0 (retroceder): nueva a la izquierda, el track se mueve a la derecha.
    if (dir > 0) {
      if (oldPage) track.appendChild(oldPage);
      track.appendChild(newPage);
      track.style.transform = "translate3d(0,0,0)";
    } else {
      track.appendChild(newPage);
      if (oldPage) track.appendChild(oldPage);
      track.style.transform = "translate3d(-50%,0,0)";
    }

    grid.innerHTML = "";
    grid.appendChild(track);

    // Fija la altura del viewport para que el swap final no provoque un
    // salto vertical ("escalón") si la página nueva tiene distinta altura
    // que la saliente.
    var startH = grid.offsetHeight;
    grid.style.height = startH + "px";
    var endH = newPage.offsetHeight;
    if (endH && endH !== startH) {
      // Transición de altura en paralelo al deslizamiento, misma curva.
      grid.style.transition = "height 0.9s cubic-bezier(0.16, 1, 0.3, 1)";
    }

    // Fuerza reflow para fijar la posición inicial antes de animar
    void track.offsetWidth;

    track.classList.add("is-sliding");
    track.style.transform =
      dir > 0 ? "translate3d(-50%,0,0)" : "translate3d(0,0,0)";
    if (endH) grid.style.height = endH + "px";

    var done = false;
    var finish = function () {
      if (done) return;
      done = true;
      track.removeEventListener("transitionend", onEnd);
      // Deja solo la página nueva y libera la altura fija y las capas GPU.
      grid.innerHTML = "";
      grid.style.transition = "";
      grid.style.height = "";
      grid.appendChild(newPage);
      galleryAnimating = false;
    };
    // Solo nos interesa el fin de la transición del propio track (transform).
    var onEnd = function (e) {
      if (e.target === track && e.propertyName === "transform") finish();
    };
    track.addEventListener("transitionend", onEnd);
    // Red de seguridad por si transitionend no dispara (algo mayor que la
    // duración de la transición CSS, 0.9s)
    window.setTimeout(finish, 1100);
  }

  function updateGalleryArrows(total) {
    var prev = document.getElementById("galleryPrev");
    var next = document.getElementById("galleryNext");
    var single = total <= 1;
    [prev, next].forEach(function (b) {
      if (b) b.style.display = single ? "none" : "";
    });
    if (prev) prev.disabled = currentPage === 0;
    if (next) next.disabled = currentPage >= total - 1;
  }

  function changeGalleryPage(dir) {
    if (galleryAnimating) return;
    var total = pageCount();
    var p = currentPage + dir;
    if (p < 0 || p >= total) return;
    currentPage = p;
    renderGalleryPage(dir);
  }

  function closeAlbum() {
    var albumsView = document.getElementById("albumsView");
    var detail = document.getElementById("albumDetail");
    if (detail) detail.hidden = true;
    if (albumsView) albumsView.hidden = false;
    currentAlbum = null;
    document.getElementById("galeria").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ---------------- Aparición al hacer scroll -------------------- */
  function initReveal() {
    var wrap = document.getElementById("albums");

    function reveal(el) { el.classList.add("visible"); }

    if (prefersReduced || !("IntersectionObserver" in window)) {
      document.querySelectorAll(".reveal").forEach(reveal);
      return;
    }

    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            reveal(entry.target);
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    if (wrap) {
      wrap.querySelectorAll(".reveal").forEach(function (el) { io.observe(el); });
    }
  }

  /* ---------------- Visor a pantalla completa (lightbox) --------- */
  function initLightbox() {
    lb.root = document.getElementById("lightbox");
    lb.img = document.getElementById("lightboxImg");
    lb.caption = document.getElementById("lightboxCaption");
    lb.close = document.getElementById("lightboxClose");
    lb.prev = document.getElementById("lightboxPrev");
    lb.next = document.getElementById("lightboxNext");
    lb.video = document.getElementById("lightboxVideo");
    lb.index = 0;
    if (!lb.root) return;

    lb.close.addEventListener("click", closeLightbox);
    lb.next.addEventListener("click", function () { stepLightbox(1); });
    lb.prev.addEventListener("click", function () { stepLightbox(-1); });

    lb.root.addEventListener("click", function (e) {
      if (e.target === lb.root) closeLightbox();
    });

    window.addEventListener("keydown", function (e) {
      if (!lb.root.classList.contains("open")) return;
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowRight") stepLightbox(1);
      if (e.key === "ArrowLeft") stepLightbox(-1);
    });

    // Gestos táctiles: swipe horizontal para cambiar de foto,
    // swipe vertical hacia abajo para cerrar.
    addSwipe(lb.root, {
      onLeft: function () { stepLightbox(1); },
      onRight: function () { stepLightbox(-1); },
      onDown: function () { closeLightbox(); },
      // Los gestos sobre el vídeo son para sus controles (barra de progreso)
      ignore: function (t) { return t === lb.video; }
    });

    // Flechas de paginación de la matriz de miniaturas
    var gPrev = document.getElementById("galleryPrev");
    var gNext = document.getElementById("galleryNext");
    if (gPrev) gPrev.addEventListener("click", function () { changeGalleryPage(-1); });
    if (gNext) gNext.addEventListener("click", function () { changeGalleryPage(1); });
  }

  function openLightbox(i) {
    if (!currentAlbum) return;
    lb.lastFocus = document.activeElement; // recuerda dónde estaba el foco
    lb.index = i;
    var single = currentAlbum.fotos.length < 2;
    lb.prev.style.display = single ? "none" : "";
    lb.next.style.display = single ? "none" : "";
    updateLightbox();
    lb.root.classList.add("open");
    lb.root.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    // Lleva el foco al botón de cerrar para navegar con teclado
    if (lb.close) lb.close.focus();
  }

  // Detiene y descarga el vídeo del visor (al cerrar o cambiar de elemento).
  function stopVideo() {
    if (!lb.video || lb.video.hidden) return;
    lb.video.pause();
    lb.video.removeAttribute("src");
    lb.video.load();
    lb.video.hidden = true;
  }

  function closeLightbox() {
    stopVideo();
    lb.root.classList.remove("open");
    lb.root.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    // Devuelve el foco al elemento que abrió el visor (la tarjeta de galería)
    if (lb.lastFocus && typeof lb.lastFocus.focus === "function") {
      lb.lastFocus.focus();
    }
  }

  function stepLightbox(dir) {
    if (!currentAlbum) return;
    var n = currentAlbum.fotos.length;
    if (n < 2) return; // un solo elemento: nada que pasar (y no reinicia el vídeo)
    lb.index = (lb.index + dir + n) % n;
    // dir: +1 = "siguiente", -1 = "anterior". Marca la dirección para la
    // transición de deslizamiento al cambiar de foto.
    updateLightbox(dir > 0 ? "next" : "prev");
  }

  // Quita todas las clases de animación del visor (entrada/salida).
  function clearLightboxAnim() {
    lb.img.classList.remove(
      "is-entering",
      "is-entering-next",
      "is-entering-prev",
      "is-leaving-next",
      "is-leaving-prev"
    );
  }

  // dir: "next" | "prev" | undefined (apertura inicial, sin direccionalidad)
  function updateLightbox(dir) {
    var foto = currentAlbum.fotos[lb.index];

    lb.caption.textContent =
      currentAlbum.titulo + " · " + (lb.index + 1) + "/" + currentAlbum.fotos.length;

    stopVideo();

    // Vídeo: se muestra en el <video> del visor (con el fotograma de portada
    // mientras carga) y se oculta la foto. Sin animación de cruce.
    if (foto.tipo === "video" && lb.video) {
      clearLightboxAnim();
      lb.root.classList.remove("is-loading");
      lb.img.hidden = true;
      lb.video.hidden = false;
      lb.video.poster = foto.src;
      lb.video.setAttribute("aria-label", foto.alt || currentAlbum.titulo);
      lb.video.src = foto.video;
      lb.video.muted = false;
      // Se abre con un clic (gesto del usuario), así que suele poder sonar;
      // si el navegador lo bloquea, arranca en silencio.
      var p = lb.video.play();
      if (p && p.catch) {
        p.catch(function () { lb.video.muted = true; lb.video.play().catch(function () {}); });
      }
      preloadNeighbors();
      return;
    }
    // Si venimos de un vídeo, la <img> tiene una foto antigua: se vacía y se
    // entra sin cruce para no mostrarla de golpe.
    if (lb.img.hidden) {
      lb.img.hidden = false;
      lb.img.removeAttribute("src");
      lb.img.alt = "";
      dir = undefined;
    }

    // Muestra la nueva foto con la animación de entrada adecuada.
    var show = function () {
      lb.img.src = foto.src;
      lb.img.alt = foto.alt || currentAlbum.titulo;
      lb.root.classList.remove("is-loading");

      if (!prefersReduced) {
        clearLightboxAnim();
        void lb.img.offsetWidth; // fuerza reflow para reiniciar la animación
        if (dir === "next") lb.img.classList.add("is-entering-next");
        else if (dir === "prev") lb.img.classList.add("is-entering-prev");
        else lb.img.classList.add("is-entering"); // apertura: fundido + micro-zoom
      }
      preloadNeighbors();
    };

    // Precarga/decodifica la foto grande antes de mostrarla.
    var loadThen = function (cb) {
      lb.root.classList.add("is-loading");
      var img = new Image();
      img.onload = function () {
        lb.root.classList.remove("is-loading");
        cb();
      };
      img.src = foto.src;
      if (img.complete) { lb.root.classList.remove("is-loading"); cb(); }
    };

    // Apertura inicial o movimiento reducido: sin animación de salida.
    if (!dir || prefersReduced) {
      loadThen(show);
      return;
    }

    // Cambio con flechas: CROSSFADE real. Clonamos la foto actual como una
    // capa "saliente" superpuesta que se desvanece, mientras la nueva foto
    // entra por debajo. Así ambas coexisten durante la transición (sin salto).
    var ghost = lb.img.cloneNode(false);
    ghost.classList.add("lightbox-ghost");
    ghost.classList.add(dir === "next" ? "is-leaving-next" : "is-leaving-prev");
    ghost.removeAttribute("id");
    if (lb.img.parentNode) lb.img.parentNode.insertBefore(ghost, lb.img.nextSibling);
    // Retira el clon al terminar su animación (o por red de seguridad).
    var removeGhost = function () {
      if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
      ghost = null;
    };
    ghost.addEventListener("animationend", removeGhost);
    window.setTimeout(removeGhost, 1400);

    // La nueva foto entra en cuanto esté lista (en paralelo con el fundido
    // de salida del clon), logrando el cruce.
    loadThen(show);
  }

  // Precarga la foto siguiente y la anterior de la galería actual
  function preloadNeighbors() {
    if (!currentAlbum) return;
    var n = currentAlbum.fotos.length;
    if (n < 2) return;
    [1, -1].forEach(function (d) {
      var foto = currentAlbum.fotos[(lb.index + d + n) % n];
      preloadImage(foto.src);
    });
  }

  /* ---------------- Utilidades ----------------------------------- */

  /* Blur-up para fondos CSS: carga la imagen real y, cuando está lista,
     la aplica como background-image sobre el placeholder y marca .is-loaded
     para el fundido. */
  function loadBackground(el, url) {
    if (!url) return;
    var img = new Image();
    img.onload = function () {
      el.style.backgroundImage = "url('" + encodeURI(url) + "')";
      el.classList.add("is-loaded");
      preloaded[url] = true;
    };
    img.src = url;
    if (img.complete) img.onload();
  }

  function preloadImage(url) {
    if (!url || preloaded[url]) return;
    var img = new Image();
    img.onload = function () { preloaded[url] = true; };
    img.src = url;
  }

  /* Gestos táctiles sencillos. callbacks: onLeft, onRight, onDown. */
  function addSwipe(el, cb) {
    var x0 = 0, y0 = 0, t0 = 0, tracking = false;
    var THRESH = 45;   // px mínimos de desplazamiento
    var MAXOFF = 70;    // px máximos en el eje perpendicular
    var MAXT = 700;     // ms máximos del gesto

    el.addEventListener("touchstart", function (e) {
      if (e.touches.length !== 1) { tracking = false; return; }
      if (cb.ignore && cb.ignore(e.target)) { tracking = false; return; }
      var t = e.touches[0];
      x0 = t.clientX; y0 = t.clientY; t0 = Date.now();
      tracking = true;
    }, { passive: true });

    el.addEventListener("touchend", function (e) {
      if (!tracking) return;
      tracking = false;
      var t = e.changedTouches[0];
      var dx = t.clientX - x0;
      var dy = t.clientY - y0;
      var dt = Date.now() - t0;
      if (dt > MAXT) return;

      if (Math.abs(dx) > THRESH && Math.abs(dy) < MAXOFF) {
        if (dx < 0 && cb.onLeft) cb.onLeft();
        else if (dx > 0 && cb.onRight) cb.onRight();
      } else if (dy > THRESH && Math.abs(dx) < MAXOFF) {
        if (cb.onDown) cb.onDown();
      }
    }, { passive: true });
  }

  // "8 fotos", "1 vídeo", "5 fotos · 1 vídeo"
  function countLabel(items) {
    var v = items.filter(function (f) { return f.tipo === "video"; }).length;
    var f = items.length - v;
    var parts = [];
    if (f) parts.push(f + (f === 1 ? " foto" : " fotos"));
    if (v) parts.push(v + (v === 1 ? " vídeo" : " vídeos"));
    return parts.join(" · ");
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function setYear() {
    var el = document.getElementById("year");
    if (el) el.textContent = String(new Date().getFullYear());
  }
})();
