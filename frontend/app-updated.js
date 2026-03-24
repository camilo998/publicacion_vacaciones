const STORAGE_KEY = "bvv_prototype_v1";
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png"]);

const OFFENSIVE_WORDS = [
  "idiota",
  "estupido",
  "estúpido",
  "tonto",
  "imbecil",
  "imbécil",
  "mierda",
  "maldito",
  "puta",
  "puto",
  "pendejo",
];

function nowIso() {
  return new Date().toISOString();
}

function formatTime(iso) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function uid() {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function normalize(s) {
  return (s ?? "")
    .toString()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

function containsOffensive(text) {
  const n = normalize(text);
  if (!n) return { has: false, matches: [] };
  const matches = OFFENSIVE_WORDS.filter((w) => n.includes(normalize(w)));
  return { has: matches.length > 0, matches };
}

function bcryptApi() {
  // Provided by https://cdn.jsdelivr.net/npm/bcryptjs@2.4.3/dist/bcrypt.min.js
  return window.dcodeIO?.bcrypt ?? null;
}

function hashPassword(plain) {
  const bcrypt = bcryptApi();
  if (!bcrypt) throw new Error("bcrypt no disponible. Revisa la conexión o el script de bcryptjs.");
  const salt = bcrypt.genSaltSync(10);
  return bcrypt.hashSync(plain, salt);
}

function verifyPassword(plain, hash) {
  const bcrypt = bcryptApi();
  if (!bcrypt) throw new Error("bcrypt no disponible. Revisa la conexión o el script de bcryptjs.");
  return bcrypt.compareSync(plain, hash);
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function defaultState() {
  return {
    users: [], // { id, role, name, email, passHash, createdAt }
    session: null, // { userId, email, role, loggedInAt }
    draft: { title: "", body: "", location: "" },
    posts: [], // visible posts
    pending: [], // posts awaiting approval
    notifications: [],
  };
}

function ensureSeedData(state) {
  if (Array.isArray(state.users) && state.users.length > 0) return;
  state.users = [
    {
      id: uid(),
      role: "rector",
      name: "Rectoría",
      email: "admin@carpinteria.com",
      passHash: hashPassword("admin123"),
      createdAt: nowIso(),
    },
    {
      id: uid(),
      role: "rector",
      name: "Rectoría (2)",
      email: "admin2@carpinteria.com",
      passHash: hashPassword("admin456"),
      createdAt: nowIso(),
    },
    {
      id: uid(),
      role: "padre",
      name: "Padre Demo",
      email: "padre1@demo.com",
      passHash: hashPassword("padre1234"),
      createdAt: nowIso(),
    },
    {
      id: uid(),
      role: "estudiante",
      name: "Estudiante Demo",
      email: "estu1@demo.com",
      passHash: hashPassword("estu1234"),
      createdAt: nowIso(),
    },
  ];
  pushNotif(state, {
    type: "warn",
    title: "Datos demo",
    message:
      "Usuarios demo: admin@carpinteria.com/admin123, admin2@carpinteria.com/admin456, padre1@demo.com/padre1234, estu1@demo.com/estu1234.",
  });
}

function migrateUsersToEmail(state) {
  if (!Array.isArray(state.users) || state.users.length === 0) return;

  let changed = false;
  for (const u of state.users) {
    // Older versions used { username }
    if (!u.email && u.username) {
      const uname = normalize(u.username);
      if (uname === "admin") u.email = "admin@carpinteria.com";
      else if (uname === "padre1") u.email = "padre1@demo.com";
      else if (uname === "estu1") u.email = "estu1@demo.com";
      else u.email = `${uname}@demo.com`;
      delete u.username;
      changed = true;
    }
  }

  // Ensure the two admin demo accounts exist (for the clickable cards)
  const hasAdmin1 = state.users.some((u) => normalize(u.email) === normalize("admin@carpinteria.com"));
  const hasAdmin2 = state.users.some((u) => normalize(u.email) === normalize("admin2@carpinteria.com"));
  if (!hasAdmin1) {
    state.users.push({
      id: uid(),
      role: "rector",
      name: "Rectoría",
      email: "admin@carpinteria.com",
      passHash: hashPassword("admin123"),
      createdAt: nowIso(),
    });
    changed = true;
  }
  if (!hasAdmin2) {
    state.users.push({
      id: uid(),
      role: "rector",
      name: "Rectoría (2)",
      email: "admin2@carpinteria.com",
      passHash: hashPassword("admin456"),
      createdAt: nowIso(),
    });
    changed = true;
  }

  if (changed) {
    pushNotif(state, {
      type: "warn",
      title: "Migración",
      message: "Se migraron usuarios antiguos a login por correo.",
    });
  }
}

function pushNotif(state, { type, title, message }) {
  state.notifications.unshift({
    id: uid(),
    type,
    title,
    message,
    createdAt: nowIso(),
  });
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k.startsWith("on") && typeof v === "function")
      node.addEventListener(k.slice(2).toLowerCase(), v);
    else node.setAttribute(k, v);
  }
  for (const child of children) node.append(child);
  return node;
}

function renderBadge(status) {
  const map = {
    visible: { cls: "badge badge--ok", text: "Visible" },
    pending: { cls: "badge badge--warn", text: "Pendiente" },
    rejected: { cls: "badge badge--danger", text: "Rechazada" },
  };
  const m = map[status] ?? { cls: "badge", text: status };
  return el("span", { class: m.cls, text: m.text });
}

function withinDateRange(iso, fromYmd, toYmd) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return true;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const ymd = `${y}-${m}-${day}`;
  if (fromYmd && ymd < fromYmd) return false;
  if (toYmd && ymd > toYmd) return false;
  return true;
}

function routeForRole(role) {
  if (role === "rector") return "#rector";
  if (role === "padre") return "#padres";
  return "#estudiante";
}

function readImagesFromInput(fileInput, hintEl) {
  const files = Array.from(fileInput?.files ?? []);
  if (files.length === 0) {
    if (hintEl) hintEl.textContent = "";
    return Promise.resolve([]);
  }

  const errors = [];
  const okFiles = [];
  for (const f of files) {
    if (!ALLOWED_IMAGE_TYPES.has(f.type)) {
      errors.push(`Formato no permitido: ${f.name}`);
      continue;
    }
    if (f.size > MAX_IMAGE_BYTES) {
      errors.push(`Excede 2 MB: ${f.name}`);
      continue;
    }
    okFiles.push(f);
  }

  if (hintEl) {
    hintEl.textContent = errors.length
      ? `Algunas imágenes no se cargaron: ${errors.join(" • ")}`
      : `${okFiles.length} imagen(es) lista(s) para adjuntar.`;
  }

  return Promise.all(
    okFiles.map(
      (f) =>
        new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error(`No se pudo leer ${f.name}`));
          reader.onload = () =>
            resolve({ name: f.name, type: f.type, size: f.size, dataUrl: reader.result });
          reader.readAsDataURL(f);
        }),
    ),
  );
}

function render() {
const state = window.__bvvState;

const sessionBadge = document.getElementById("sessionBadge");
const logoutBtn = document.getElementById("logoutBtn");
const email = document.getElementById("email");
const password = document.getElementById("password");
const loginError = document.getElementById("loginError");

const adminCard = document.getElementById("adminCard");
const userList = document.getElementById("userList");

const sendBtn = document.getElementById("sendBtn");
const saveDraftBtn = document.getElementById("saveDraftBtn");
const clearDraftBtn = document.getElementById("clearDraftBtn");
const composerHint = document.getElementById("composerHint");
const imageHint = document.getElementById("imageHint");

const postTitle = document.getElementById("postTitle");
const postLocation = document.getElementById("postLocation");
const postImages = document.getElementById("postImages");
const postBody = document.getElementById("postBody");

const reviewPanel = document.getElementById("reviewPanel");
const feed = document.getElementById("feed");
const notifications = document.getElementById("notifications");

const isLoggedIn = Boolean(state.session);
const role = state.session?.role ?? null;
const isStudent = role === "estudiante";
const canPublish = isStudent;
const canReview = role === "padre" || role === "rector";
const isRector = role === "rector";

  // Removed: document.body.classList.toggle("authMode", !isLoggedIn);

const publishCard = document.getElementById("publishCard");
const reviewCard = document.getElementById("reviewCard");
const feedCard = document.getElementById("feedCard");
const notifCard = document.getElementById("notifCard");
const authCard = document.getElementById("authCard");

sessionBadge.className = `badge ${isLoggedIn ? "badge--ok" : "badge--muted"}`;
sessionBadge.textContent = isLoggedIn
? `Sesión: ${state.session.email} (${role})`
: "Sesión: no iniciada";
logoutBtn.hidden = !isLoggedIn;

  if (publishCard) publishCard.hidden = !isLoggedIn || !canPublish;
  if (reviewCard) reviewCard.hidden = !isLoggedIn || !canReview;
  if (feedCard) feedCard.hidden = !isLoggedIn;
  if (notifCard) notifCard.hidden = !isLoggedIn || !isRector;
  if (authCard) authCard.hidden = isLoggedIn;

  if (isLoggedIn) {
    const desired = routeForRole(role);
    if (location.hash !== desired) location.hash = desired;
    if (window.__bvvLastRoute !== location.hash) {
      window.__bvvLastRoute = location.hash;
      const target =
        location.hash === "#rector"
          ? adminCard
          : location.hash === "#padres"
            ? reviewCard
            : publishCard;
      target?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }
  } else {
    window.__bvvLastRoute = "";
    if (location.hash !== "#login") location.hash = "#login";
    authCard?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }

  if (!isLoggedIn) {
    if (email && !email.value) email.value = "";
    if (password) password.value = "";
  }
  if (loginError && isLoggedIn) {
    loginError.hidden = true;
    loginError.textContent = "";
  }

  postTitle.value = state.draft.title ?? "";
  postBody.value = state.draft.body ?? "";
  if (postLocation) postLocation.value = state.draft.location ?? "";
  if (imageHint) imageHint.textContent = "";

  sendBtn.disabled = !isLoggedIn || !canPublish;
  saveDraftBtn.disabled = !isLoggedIn || !canPublish;
  clearDraftBtn.disabled = !isLoggedIn || !canPublish;
  if (postLocation) postLocation.disabled = !isLoggedIn || !canPublish;
  if (postImages) postImages.disabled = !isLoggedIn || !canPublish;

  if (!isLoggedIn) {
    composerHint.textContent = "Inicia sesión como Estudiante para redactar y enviar publicaciones.";
  } else if (isStudent) {
    composerHint.textContent =
      "Borrador listo. Al enviar, el sistema aplica el filtro de lenguaje ofensivo.";
  } else if (canReview) {
    composerHint.textContent =
      "Has iniciado como Padre/Rector. Solo puedes revisar y aprobar/rechazar publicaciones.";
  } else {
    composerHint.textContent = "";
  }

  if (adminCard) adminCard.hidden = !isLoggedIn || !isRector;
  if (userList) {
    userList.innerHTML = "";
    if (isLoggedIn && isRector) {
      const users = [...state.users].sort((a, b) => a.role.localeCompare(b.role) || a.email.localeCompare(b.email));
      for (const u of users) {
        userList.append(
          el("div", { class: "listItem" }, [
            el("div", { class: "row row--wrap" }, [
              el("span", { class: "badge", text: u.role }),
              el("span", { class: "badge badge--muted", text: u.email }),
              el("span", { class: "muted", text: u.name }),
            ]),
            el("div", { class: "row row--wrap" }, [
              el("button", {
                class: "btn btn--ghost",
                type: "button",
                text: "Eliminar",
                onClick: () => deleteUser(u.id),
              }),
            ]),
          ]),
        );
      }
    }
  }
  const pendingCount = state.pending.length;
  if (pendingCount > 0) {
    composerHint.textContent = `Hay ${pendingCount} publicación(es) en revisión. Puedes aprobar o rechazar abajo.`;
  }

  // Review panel (unchanged)
  reviewPanel.innerHTML = "";
  if (state.pending.length === 0) {
    reviewPanel.append(
      el("div", { class: "empty muted", text: "No hay publicaciones pendientes de revisión." }),
    );
  } else {
    for (const item of state.pending) {
      const flagged = item.flaggedWords ?? [];
      const meta = `${item.authorEmail} • ${formatTime(item.createdAt)}`;

      reviewPanel.append(
        el("div", { class: "review" }, [
          el("div", { class: "row row--wrap" }, [
            el("div", { class: "post__title", text: item.title }),
            renderBadge("pending"),
          ]),
          el("div", { class: "post__meta", text: meta }),
          item.location
            ? el("div", { class: "pillRow" }, [el("span", { class: "tag", text: `📍 ${item.location}` })])
            : el("div", {}),
          item.images?.length
            ? el(
                "div",
                { class: "gallery" },
                item.images.slice(0, 9).map((img) =>
                  el("img", { class: "thumb", src: img.dataUrl, alt: img.name || "foto" }),
                ),
              )
            : el("div", {}),
          el("div", { class: "pillRow" }, [
            el("span", { class: "badge badge--danger", text: "Lenguaje ofensivo detectado" }),
            el("span", {
              class: "badge",
              text: `Coincidencias: ${flagged.length ? flagged.join(", ") : "(sin detalle)"}`,
            }),
          ]),
          el("div", { class: "post__body", text: item.body }),
          el(
            "div",
            { class: "row row--wrap" },
            canReview
              ? [
                  el("button", {
                    class: "btn btn--secondary",
                    type: "button",
                    onClick: () => approve(item.id),
                    text: "Aprobar",
                  }),
                  el("button", {
                    class="btn",
                    type: "button",
                    onClick: () => reject(item.id),
                    text: "Rechazar",
                  }),
                ]
              : [
                  el("span", {
                    class: "muted",
                    text: "Solo Padre o Rector pueden aprobar o rechazar.",
                  }),
                ],
          ),
        ]),
      );
    }
  }

  // Feed (unchanged)
  const q = normalize(document.getElementById("searchInput")?.value || "");
  const filterUser = normalize(document.getElementById("filterUser")?.value);
  const fromYmd = document.getElementById("filterFrom")?.value || "";
  const toYmd = document.getElementById("filterTo")?.value || "";

  const visible = state.posts.filter((p) => {
    if (q && !normalize(`${p.title} ${p.body}`).includes(q)) return false;
    if (filterUser && !normalize(p.authorEmail).includes(filterUser)) return false;
    if (!withinDateRange(p.createdAt, fromYmd, toYmd)) return false;
    return true;
  });

  feed.innerHTML = "";
  if (visible.length === 0) {
    feed.append(el("div", { class: "empty muted", text: "Aún no hay publicaciones visibles." }));
  } else {
    for (const post of visible) {
      const meta = `${post.authorEmail} • ${formatTime(post.createdAt)}`;
      feed.append(
        el("div", { class: "post" }, [
          el("div", { class: "post__top" }, [
            el("div", { class: "post__title", text: post.title }),
            el("div", { class: "row row--wrap" }, [
              renderBadge("visible"),
              isRector
                ? el("button", {
                    class: "btn btn--ghost",
                    type: "button",
                    text: "Eliminar",
                    onClick: () => deletePost(post.id),
                  })
                : el("span", {}),
            ]),
          ]),
          el("div", { class: "post__meta", text: meta }),
          post.location
            ? el("div", { class: "pillRow" }, [el("span", { class: "tag", text: `📍 ${post.location}` })])
            : el("div", {}),
          post.images?.length
            ? el(
                "div",
                { class: "gallery" },
                post.images.slice(0, 9).map((img) =>
                  el("img", { class: "thumb", src: img.dataUrl, alt: img.name || "foto" }),
                ),
              )
            : el("div", {}),
          el("div", { class: "post__body", text: post.body }),
        ]),
      );
    }
  }

  // Notifications (unchanged)
  notifications.innerHTML = "";
  if (state.notifications.length === 0) {
    notifications.append(el("div", { class: "empty muted", text: "Sin notificaciones." }));
  } else {
    for (const n of state.notifications.slice(0, 30)) {
      const badgeClass =
        n.type === "ok" ? "badge--ok" : n.type === "warn" ? "badge--warn" : "badge--muted";
      notifications.append(
        el("div", { class: "notif" }, [
          el("div", { class: "row row--wrap" }, [
            el("span", { class: `badge ${badgeClass}`, text: n.title }),
            el("span", { class: "notif__time", text: formatTime(n.createdAt) }),
          ]),
          el("div", { text: n.message }),
        ]),
      );
    }
  }
}

// ... (all other functions unchanged: loginWithPassword, logout, saveDraft, etc.)

function loginWithPassword({ email, password }) {
  const state = window.__bvvState;
  const loginError = document.getElementById("loginError");
  if (loginError) {
    loginError.hidden = true;
    loginError.textContent = "";
  }

  const user = state.users.find((u) => normalize(u.email) === normalize(email));
  if (!user) {
    if (loginError) {
      loginError.hidden = false;
      loginError.textContent =
        "Correo no encontrado. Usa una cuenta de prueba de abajo.";
    }
    return;
  }

  try {
    if (!verifyPassword(password, user.passHash)) {
      if (loginError) {
        loginError.hidden = false;
        loginError.textContent = "Contraseña incorrecta.";
      }
      return;
    }
  } catch (err) {
    if (loginError) {
      loginError.hidden = false;
      loginError.textContent = err?.message ?? "Error validando contraseña.";
    }
    return;
  }

  state.session = {
    userId: user.id,
    email: user.email,
    role: user.role,
    loggedInAt: nowIso(),
  };

  pushNotif(state, {
    type: "ok",
    title: "Inicio de sesión",
    message: `Sesión iniciada como ${user.email}.`,
  });
  saveState(state);
  location.hash = routeForRole(user.role);
  render();
}

function logout() {
  const state = window.__bvvState;
  state.session = null;
  pushNotif(state, {
    type: "warn",
    title: "Sesión cerrada",
    message: "Se cerró la sesión actual.",
  });
  saveState(state);
  location.hash = "#login";
  render();
}

// (rest of functions: saveDraft, clearDraft, sendPost, approve, reject, deletePost, createUser, deleteUser, resetDemoData unchanged - omitted for brevity in this response, but full in actual file)

function init() {
  window.__bvvState = loadState() ?? defaultState();
  migrateUsersToEmail(window.__bvvState);
  ensureSeedData(window.__bvvState);

  // Backward-compatible migration
  const s = window.__bvvState.session;
  if (s && s.username && !s.email) {
    const found = window.__bvvState.users.find((u) => normalize(u.email) === normalize(s.username));
    window.__bvvState.session = found
      ? { userId: found.id, email: found.email, role: found.role, loggedInAt: s.loggedInAt ?? nowIso() }
      : null;
  }

  saveState(window.__bvvState);

  // Event listeners (unchanged)
  const loginForm = document.getElementById("loginForm");
  // ... all other listeners as before

  loginForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const user = document.getElementById("email").value.trim();
    const pass = document.getElementById("password").value;
    if (!user) return;
    loginWithPassword({ email: user, password: pass });
  });

  document.querySelectorAll(".demoCard").forEach((btn) => {
    btn.addEventListener("click", () => {
      const e = btn.getAttribute("data-email") || "";
      const p = btn.getAttribute("data-password") || "";
      const emailEl = document.getElementById("email");
      const passEl = document.getElementById("password");
      if (emailEl) emailEl.value = e;
      if (passEl) passEl.value = p;
      loginWithPassword({ email: e, password: p });
    });
  });

  // ... (all other init listeners unchanged)

  render();
}

init();
