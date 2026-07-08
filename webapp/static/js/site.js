(() => {
  const sidebar = document.getElementById("sidebar");
  const pageContent = document.getElementById("pageContent");
  const THEME_KEY = "siteTheme";
  const DESKTOP_MIN = 1201;
  let authState = { authenticated: false, userId: "" };
  let authMode = "signup";
  let pendingProtectedUrl = "";
  const isDevBypass = () => document.body.getAttribute("data-dev-bypass") === "1";

  if (!sidebar || !pageContent) return;

  const csrfToken = () => {
    const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : "";
  };

  const setSidebarOpen = (open) => {
    document.body.classList.toggle("sidebar-open", open);
  };
  const isMobile = () => window.innerWidth < DESKTOP_MIN;
  const syncSidebarMode = () => {
    // Sidebar is permanently compact, no-op
  };

  const scrollToHash = (hash) => {
    if (!hash) return;
    const target = document.querySelector(hash);
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const setActiveLinks = () => {
    const currentPath = window.location.pathname.replace(/\/+$/, "") || "/";
    const currentHash = window.location.hash;
    document.querySelectorAll("a[data-nav]").forEach((link) => {
      const href = link.getAttribute("href") || "";
      const url = new URL(href, window.location.origin);
      const linkPath = url.pathname.replace(/\/+$/, "") || "/";
      const isPathActive = linkPath === currentPath;
      const isHashActive = !!url.hash && currentHash === url.hash && isPathActive;
      link.classList.toggle("is-active", (isPathActive && !url.hash) || isHashActive);
    });
    document.querySelectorAll(".header-cta[data-nav]").forEach((link) => {
      const href = link.getAttribute("href") || "";
      const url = new URL(href, window.location.origin);
      const linkPath = url.pathname.replace(/\/+$/, "") || "/";
      link.classList.toggle("is-active", linkPath === currentPath);
    });
  };

  const applyTheme = (theme) => {
    const isDark = theme === "dark";
    document.body.classList.toggle("dark-theme", isDark);
    const themeToggle = document.getElementById("themeToggle");
    if (!themeToggle) return;
    const textEl = themeToggle.querySelector(".theme-toggle-text");
    if (textEl) textEl.textContent = isDark ? "Light Theme" : "Dark Theme";
    themeToggle.setAttribute("aria-pressed", isDark ? "true" : "false");
  };

  const syncThemeButton = () => {
    applyTheme(localStorage.getItem(THEME_KEY) || "light");
    const themeToggle = document.getElementById("themeToggle");
    if (!themeToggle || themeToggle.getAttribute("data-bound") === "1") return;
    themeToggle.setAttribute("data-bound", "1");
    themeToggle.addEventListener("click", (event) => {
      event.stopPropagation();
      const nextTheme = document.body.classList.contains("dark-theme") ? "light" : "dark";
      localStorage.setItem(THEME_KEY, nextTheme);
      applyTheme(nextTheme);
    });
  };

  const openLoginModal = () => {
    const modal = document.getElementById("loginModal");
    if (!modal) return;
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
  };
  const closeLoginModal = () => {
    const modal = document.getElementById("loginModal");
    if (!modal) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
  };

  const setAuthMode = (mode) => {
    authMode = mode === "login" ? "login" : "signup";
    const title = document.getElementById("loginTitle");
    const copy = document.querySelector(".auth-copy");
    const submit = document.getElementById("authSubmitBtn");
    const switchBtn = document.getElementById("authSwitchBtn");
    const switchText = document.querySelector(".auth-switch-text");
    if (title) title.textContent = authMode === "signup" ? "Create Your Account" : "Login to Your Account";
    if (copy) copy.textContent = authMode === "signup"
      ? "Sign up to access user contact and resources."
      : "Login with your User ID and Password.";
    if (submit) submit.textContent = authMode === "signup" ? "Sign Up" : "Login";
    if (switchBtn) switchBtn.textContent = authMode === "signup" ? "Login" : "Sign Up";
    if (switchText) {
      switchText.textContent = authMode === "signup"
        ? "Are you already Sign Up? then click Login button."
        : "Need an account? then click Sign Up button.";
    }
  };

  const setAuthMessage = (msg, isError = false) => {
    const el = document.getElementById("authMessage");
    if (!el) return;
    el.textContent = msg;
    el.style.color = isError ? "#c73535" : "";
  };

  const syncAuthUI = () => {
    document.querySelectorAll("[data-login]").forEach((el) => {
      if (!(el instanceof HTMLElement)) return;
      el.textContent = authState.authenticated ? "Logout" : "Sign Up";
    });
  };

  const fetchAuthStatus = async () => {
    try {
      const res = await fetch("/auth/status/", { credentials: "same-origin" });
      if (!res.ok) return;
      const data = await res.json();
      authState = { authenticated: !!data.authenticated, userId: data.user_id || "" };
      syncAuthUI();
    } catch (_e) {}
  };

  const submitAuth = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!(form instanceof HTMLFormElement)) return;
    const formData = new FormData(form);
    const url = authMode === "signup" ? "/auth/signup/" : "/auth/login/";
    setAuthMessage("Processing...");
    try {
      const res = await fetch(url, {
        method: "POST",
        credentials: "same-origin",
        headers: { "X-CSRFToken": csrfToken() },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setAuthMessage(data.message || "Authentication failed.", true);
        return;
      }
      authState = { authenticated: true, userId: data.user_id || "" };
      syncAuthUI();
      setAuthMessage(data.message || "Success");
      closeLoginModal();
      if (pendingProtectedUrl) {
        const target = pendingProtectedUrl;
        pendingProtectedUrl = "";
        window.location.assign(target);
        return;
      }
      if (window.location.pathname === "/") return;
      window.location.reload();
    } catch (_e) {
      setAuthMessage("Something went wrong. Please try again.", true);
    }
  };

  const logout = async () => {
    try {
      await fetch("/auth/logout/", {
        method: "POST",
        credentials: "same-origin",
        headers: { "X-CSRFToken": csrfToken() },
      });
    } catch (_e) {}
    authState = { authenticated: false, userId: "" };
    syncAuthUI();
  };

  const bindAuthEvents = () => {
    document.querySelectorAll("[data-login]").forEach((el) => {
      if (el.getAttribute("data-auth-bound") === "1") return;
      el.setAttribute("data-auth-bound", "1");
      el.addEventListener("click", async (event) => {
        event.preventDefault();
        if (authState.authenticated) {
          await logout();
          return;
        }
        setAuthMode("signup");
        setAuthMessage("");
        openLoginModal();
      });
    });

    const modal = document.getElementById("loginModal");
    if (!modal) return;
    modal.querySelectorAll("[data-auth-close]").forEach((el) => {
      if (el.getAttribute("data-auth-bound") === "1") return;
      el.setAttribute("data-auth-bound", "1");
      el.addEventListener("click", closeLoginModal);
    });

    const switchBtn = document.getElementById("authSwitchBtn");
    if (switchBtn && switchBtn.getAttribute("data-auth-bound") !== "1") {
      switchBtn.setAttribute("data-auth-bound", "1");
      switchBtn.addEventListener("click", () => setAuthMode(authMode === "signup" ? "login" : "signup"));
    }

    const form = document.getElementById("authForm");
    if (form && form.getAttribute("data-auth-bound") !== "1") {
      form.setAttribute("data-auth-bound", "1");
      form.addEventListener("submit", submitAuth);
    }
  };

  const showToast = (text) => {
    const toast = document.getElementById("copyToast");
    if (!toast) return;
    const textEl = toast.querySelector(".toast-text");
    if (textEl) textEl.textContent = text;
    toast.hidden = false;
    toast.classList.add("is-visible");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toast.classList.remove("is-visible");
      setTimeout(() => { toast.hidden = true; }, 300);
    }, 2800);
  };

  const bindCopyEmail = () => {
    document.querySelectorAll("[data-copy-email]").forEach((btn) => {
      if (btn.getAttribute("data-copy-bound") === "1") return;
      btn.setAttribute("data-copy-bound", "1");
      btn.addEventListener("click", async () => {
        const email = btn.getAttribute("data-copy-email");
        if (!email) return;
        try {
          await navigator.clipboard.writeText(email);
          showToast("Email copied to clipboard");
        } catch (_e) {
          showToast("Could not copy — please copy manually");
        }
      });
    });
  };

  const bindContactForm = () => {
    const form = document.getElementById("contactForm");
    if (!form || form.getAttribute("data-form-bound") === "1") return;
    form.setAttribute("data-form-bound", "1");

    const messageField = document.getElementById("contactMessage");
    const charCount = document.getElementById("charCount");
    if (messageField && charCount) {
      const updateCount = () => {
        const len = messageField.value.length;
        charCount.textContent = String(len);
        if (len > 1000) messageField.value = messageField.value.slice(0, 1000);
      };
      messageField.addEventListener("input", updateCount);
      updateCount();
    }

    const clearErrors = () => {
      form.querySelectorAll(".is-invalid").forEach((el) => el.classList.remove("is-invalid"));
      form.querySelectorAll(".field-error").forEach((el) => { el.textContent = ""; });
    };

    const setError = (id, msg) => {
      const input = document.getElementById(id);
      const err = form.querySelector(`[data-error-for="${id}"]`);
      if (input) input.classList.add("is-invalid");
      if (err) err.textContent = msg;
    };

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      clearErrors();
      const name = (document.getElementById("contactName")?.value || "").trim();
      const email = (document.getElementById("contactEmail")?.value || "").trim();
      const topic = document.getElementById("contactTopic")?.value || "General conversation";
      const message = (document.getElementById("contactMessage")?.value || "").trim();
      let valid = true;

      if (!name) { setError("contactName", "Please enter your name."); valid = false; }
      if (!email) { setError("contactEmail", "Please enter your email."); valid = false; }
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError("contactEmail", "Please enter a valid email."); valid = false; }
      if (!message) { setError("contactMessage", "Please write a message."); valid = false; }
      if (!valid) return;

      const subject = encodeURIComponent(`[brainrot.ai] ${topic}`);
      const body = encodeURIComponent(`Name: ${name}\nEmail: ${email}\nTopic: ${topic}\n\n${message}`);
      window.location.href = `mailto:ankitrathaur.du.or.26@gmail.com?subject=${subject}&body=${body}`;
      showToast("Opening your email client…");
    });
  };

  const bindPageFeatures = () => {
    bindCopyEmail();
    bindContactForm();

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('active');
        }
      });
    }, { threshold: 0.15, rootMargin: "0px 0px -50px 0px" });

    document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
  };

  const replaceHomeThemeToggle = (nextDoc) => {
    const currentToggle = document.getElementById("themeToggle");
    const incomingToggle = nextDoc.getElementById("themeToggle");
    if (currentToggle && !incomingToggle) return currentToggle.remove();
    if (!currentToggle && incomingToggle) return document.body.appendChild(incomingToggle.cloneNode(true));
    if (currentToggle && incomingToggle) currentToggle.replaceWith(incomingToggle.cloneNode(true));
  };

  const updatePageFromHTML = (html, url) => {
    const parser = new DOMParser();
    const nextDoc = parser.parseFromString(html, "text/html");
    const incomingContent = nextDoc.getElementById("pageContent");
    const incomingSidebar = nextDoc.querySelector("#sidebar .sidebar-scroll");
    const currentSidebar = document.querySelector("#sidebar .sidebar-scroll");
    if (!incomingContent || !incomingSidebar || !currentSidebar) return (window.location.href = url.toString());

    pageContent.innerHTML = incomingContent.innerHTML;
    currentSidebar.innerHTML = incomingSidebar.innerHTML;
    document.title = nextDoc.title;
    document.body.setAttribute("data-page", nextDoc.body.getAttribute("data-page") || "");
    document.body.setAttribute("data-dev-bypass", nextDoc.body.getAttribute("data-dev-bypass") || "0");

    replaceHomeThemeToggle(nextDoc);
    syncThemeButton();
    bindAuthEvents();
    bindPageFeatures();
    setActiveLinks();
    startJellyfishAnimation();
    if (url.hash) scrollToHash(url.hash);
    else window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const loadPage = async (url, push) => {
    try {
      const res = await fetch(url.toString(), { headers: { "X-Requested-With": "fetch" }, credentials: "same-origin" });
      if (!res.ok) throw new Error("Navigation fetch failed");
      updatePageFromHTML(await res.text(), url);
      if (push) history.pushState({}, "", url.toString());
      setSidebarOpen(false);
    } catch (_e) {
      window.location.href = url.toString();
    }
  };

  const handleNavClick = (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const link = target.closest("a[data-nav]");
    if (!(link instanceof HTMLAnchorElement)) return;
    if (link.target && link.target !== "_self") return;
    const url = new URL(link.href, window.location.origin);
    if (url.origin !== window.location.origin) return;
    const currentPath = window.location.pathname.replace(/\/+$/, "") || "/";
    const nextPath = url.pathname.replace(/\/+$/, "") || "/";
    const protectedPaths = new Set(["/projects", "/resources"]);
    link.blur();
    window.setTimeout(() => link.blur(), 0);

    if (!isDevBypass() && !authState.authenticated && protectedPaths.has(nextPath)) {
      event.preventDefault();
      pendingProtectedUrl = url.toString();
      setAuthMode("login");
      setAuthMessage("Please login to access this page.");
      openLoginModal();
      return;
    }

    event.preventDefault();
    if (currentPath === nextPath) {
      history.pushState({}, "", url.toString());
      setActiveLinks();
      return scrollToHash(url.hash);
    }
    loadPage(url, true);
  };

  document.addEventListener("click", handleNavClick);
  sidebar.addEventListener("click", (event) => {
    if (!isMobile()) return;
    if (event.target instanceof Element && event.target.closest("a[data-nav]")) setSidebarOpen(false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    setSidebarOpen(false);
    closeLoginModal();
  });

  window.addEventListener("resize", syncSidebarMode);
  window.addEventListener("popstate", () => loadPage(new URL(window.location.href), false));
  if (window.location.hash.length > 0) scrollToHash(window.location.hash);

  setSidebarOpen(false);
  syncSidebarMode();
  syncThemeButton();
  bindAuthEvents();
  bindPageFeatures();
  fetchAuthStatus();
  setActiveLinks();
  startJellyfishAnimation();

  // Jellyfish Particle Animation Definition
  let jellyfish = {
    x: 0,
    y: 0,
    radius: 65,
    pulsePhase: 0,
    driftAngle: -Math.PI / 3,
    driftSpeed: 0.35,
    particles: []
  };
  let jellyfishAnimationId = null;

  function initJellyfish(canvas) {
    jellyfish.x = canvas.width * 0.75;
    jellyfish.y = canvas.height * 0.7;
    jellyfish.pulsePhase = Math.random() * Math.PI;
    jellyfish.particles = [];

    const capCount = 120;
    const tentacleCount = 5;
    const segmentsPerTentacle = 25;

    for (let i = 0; i < capCount; i++) {
      const angle = -Math.PI + (i / capCount) * Math.PI;
      jellyfish.particles.push({
        type: "cap",
        angle: angle,
        x: jellyfish.x + Math.cos(angle) * jellyfish.radius,
        y: jellyfish.y + Math.sin(angle) * jellyfish.radius * 0.6,
        vx: 0,
        vy: 0,
        size: 1.2 + Math.random() * 1.5
      });
    }

    for (let t = 0; t < tentacleCount; t++) {
      const baseX = -jellyfish.radius * 0.7 + (t / (tentacleCount - 1)) * jellyfish.radius * 1.4;
      for (let s = 0; s < segmentsPerTentacle; s++) {
        const ratio = s / segmentsPerTentacle;
        jellyfish.particles.push({
          type: "tentacle",
          tentacleIndex: t,
          segmentIndex: s,
          baseX: baseX,
          x: jellyfish.x + baseX,
          y: jellyfish.y + s * 8,
          vx: 0,
          vy: 0,
          size: 0.9 + Math.random() * 1.2
        });
      }
    }
  }

  function updateJellyfish(canvas) {
    jellyfish.pulsePhase += 0.012;
    const pulse = Math.pow(Math.sin(jellyfish.pulsePhase) * 0.5 + 0.5, 2);

    const pulseDeriv = Math.sin(jellyfish.pulsePhase) * Math.cos(jellyfish.pulsePhase);
    const thrust = Math.max(0, pulseDeriv) * 1.5;

    const angle = jellyfish.driftAngle + Math.sin(jellyfish.pulsePhase * 0.4) * 0.15;
    jellyfish.x += Math.cos(angle) * (jellyfish.driftSpeed + thrust);
    jellyfish.y += Math.sin(angle) * (jellyfish.driftSpeed + thrust);

    const margin = 160;
    if (jellyfish.x < -margin) jellyfish.x = canvas.width + margin;
    if (jellyfish.x > canvas.width + margin) jellyfish.x = -margin;
    if (jellyfish.y < -margin) jellyfish.y = canvas.height + margin;
    if (jellyfish.y > canvas.height + margin) jellyfish.y = -margin;

    const rx = jellyfish.radius * (1.0 - 0.24 * pulse);
    const ry = jellyfish.radius * 0.55 * (1.0 + 0.18 * pulse);

    const ctx = canvas.getContext("2d");
    const isDark = document.body.classList.contains("dark-theme");
    ctx.fillStyle = isDark ? "rgba(255, 255, 255, 0.5)" : "rgba(0, 0, 0, 0.65)";

    for (let p of jellyfish.particles) {
      let targetX = jellyfish.x;
      let targetY = jellyfish.y;

      if (p.type === "cap") {
        targetX += Math.cos(p.angle) * rx;
        targetY += Math.sin(p.angle) * ry;
        targetY += Math.cos(p.angle * 2) * 5 * (1.0 - pulse);
      } else if (p.type === "tentacle") {
        const ratio = p.segmentIndex / 25;
        const baseX = p.baseX * (1.0 - 0.28 * pulse);
        const wave = Math.sin(jellyfish.pulsePhase * 2.2 - ratio * 3.8 + p.tentacleIndex) * 14 * ratio;
        targetX += baseX + wave;
        targetY += ry + p.segmentIndex * 7.5 + Math.cos(jellyfish.pulsePhase * 2 - ratio * 2) * 6;
      }

      const dx = targetX - p.x;
      const dy = targetY - p.y;

      const springForce = 0.045;
      const friction = 0.86;

      p.vx += dx * springForce;
      p.vy += dy * springForce;
      p.vx *= friction;
      p.vy *= friction;

      p.x += p.vx + (Math.random() - 0.5) * 0.25;
      p.y += p.vy + (Math.random() - 0.5) * 0.25;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function startJellyfishAnimation() {
    if (jellyfishAnimationId) {
      cancelAnimationFrame(jellyfishAnimationId);
      jellyfishAnimationId = null;
    }

    const canvas = document.getElementById("jellyfishCanvas");
    if (!canvas) return;

    const resizeCanvas = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };

    window.addEventListener("resize", resizeCanvas);
    resizeCanvas();

    initJellyfish(canvas);

    const tick = () => {
      if (!document.getElementById("jellyfishCanvas")) {
        window.removeEventListener("resize", resizeCanvas);
        jellyfishAnimationId = null;
        return;
      }

      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      updateJellyfish(canvas);

      jellyfishAnimationId = requestAnimationFrame(tick);
    };

    jellyfishAnimationId = requestAnimationFrame(tick);
  }
})();


