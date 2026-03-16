const STORAGE_KEY = "bvv_prototype_v1";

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
    session: null, // { name, user, role, loggedInAt }
    draft: { title: "", body: "" },
    posts: [], // visible posts
    pending: [], // posts awaiting approval
    notifications: [],
  };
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
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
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

function render() {
  const state = window.__bvvState;

  const sessionBadge = document.getElementById("sessionBadge");
  const logoutBtn = document.getElementById("logoutBtn");
  const studentName = document.getElementById("studentName");
  const studentUser = document.getElementById("studentUser");
  const roleStudent = document.getElementById("roleStudent");
  const roleParent = document.getElementById("roleParent");
  const roleRector = document.getElementById("roleRector");

  const sendBtn = document.getElementById("sendBtn");
  const saveDraftBtn = document.getElementById("saveDraftBtn");
  const clearDraftBtn = document.getElementById("clearDraftBtn");
  const composerHint = document.getElementById("composerHint");

  const postTitle = document.getElementById("postTitle");
  const postBody = document.getElementById("postBody");

  const reviewPanel = document.getElementById("reviewPanel");
  const feed = document.getElementById("feed");
  const notifications = document.getElementById("notifications");

  const isLoggedIn = Boolean(state.session);
  const role = state.session?.role ?? null;
  const isStudent = role === "estudiante";
  const canPublish = isStudent;
  const canReview = role === "padre" || role === "rector";

  sessionBadge.className = `badge ${isLoggedIn ? "badge--ok" : "badge--muted"}`;
  sessionBadge.textContent = isLoggedIn
    ? `Sesión: ${state.session.user} (${role})`
    : "Sesión: no iniciada";
  logoutBtn.hidden = !isLoggedIn;

  studentName.value = state.session?.name ?? "";
  studentUser.value = state.session?.user ?? "";
  studentName.disabled = isLoggedIn;
  studentUser.disabled = isLoggedIn;
  if (roleStudent && roleParent && roleRector) {
    roleStudent.disabled = isLoggedIn;
    roleParent.disabled = isLoggedIn;
    roleRector.disabled = isLoggedIn;
    if (role === "estudiante") roleStudent.checked = true;
    else if (role === "padre") roleParent.checked = true;
    else if (role === "rector") roleRector.checked = true;
  }

  postTitle.value = state.draft.title ?? "";
  postBody.value = state.draft.body ?? "";

  sendBtn.disabled = !isLoggedIn || !canPublish;
  saveDraftBtn.disabled = !isLoggedIn || !canPublish;
  clearDraftBtn.disabled = !isLoggedIn || !canPublish;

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

  const pendingCount = state.pending.length;
  if (pendingCount > 0) {
    composerHint.textContent = `Hay ${pendingCount} publicación(es) en revisión. Puedes aprobar o rechazar abajo.`;
  }

  // Review panel
  reviewPanel.innerHTML = "";
  if (state.pending.length === 0) {
    reviewPanel.append(
      el("div", { class: "empty muted", text: "No hay publicaciones pendientes de revisión." }),
    );
  } else {
    for (const item of state.pending) {
      const flagged = item.flaggedWords ?? [];
      const meta = `${item.authorUser} • ${formatTime(item.createdAt)}`;

      reviewPanel.append(
        el("div", { class: "review" }, [
          el("div", { class: "row row--wrap" }, [
            el("div", { class: "post__title", text: item.title }),
            renderBadge("pending"),
          ]),
          el("div", { class: "post__meta", text: meta }),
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
                    class: "btn",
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

  // Feed
  const q = normalize(document.getElementById("searchInput").value);
  const visible = q
    ? state.posts.filter((p) => normalize(`${p.title} ${p.body}`).includes(q))
    : state.posts;

  feed.innerHTML = "";
  if (visible.length === 0) {
    feed.append(el("div", { class: "empty muted", text: "Aún no hay publicaciones visibles." }));
  } else {
    for (const post of visible) {
      const meta = `${post.authorUser} • ${formatTime(post.createdAt)}`;
      feed.append(
        el("div", { class: "post" }, [
          el("div", { class: "post__top" }, [
            el("div", { class: "post__title", text: post.title }),
            renderBadge("visible"),
          ]),
          el("div", { class: "post__meta", text: meta }),
          el("div", { class: "post__body", text: post.body }),
        ]),
      );
    }
  }

  // Notifications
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

function login(name, user, role) {
  const state = window.__bvvState;
  state.session = { name, user, role, loggedInAt: nowIso() };
  pushNotif(state, {
    type: "ok",
    title: "Inicio de sesión",
    message: `Sesión iniciada como ${user}.`,
  });
  saveState(state);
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
  render();
}

function saveDraft({ title, body }) {
  const state = window.__bvvState;
  state.draft = { title, body };
  saveState(state);
  render();
}

function clearDraft() {
  const state = window.__bvvState;
  state.draft = { title: "", body: "" };
  saveState(state);
  render();
}

function sendPost({ title, body }) {
  const state = window.__bvvState;
  if (!state.session) return;

  const createdAt = nowIso();
  const base = {
    id: uid(),
    title: title.trim(),
    body: body.trim(),
    createdAt,
    authorUser: state.session.user,
  };

  const filter = containsOffensive(`${base.title}\n${base.body}`);

  if (filter.has) {
    state.pending.unshift({ ...base, status: "pending", flaggedWords: filter.matches });
    pushNotif(state, {
      type: "warn",
      title: "En revisión",
      message:
        "La publicación fue enviada a Rectoría/Padres por lenguaje ofensivo detectado.",
    });
    pushNotif(state, {
      type: "warn",
      title: "Aviso al estudiante",
      message: "Tu publicación está pendiente de aprobación.",
    });
  } else {
    state.posts.unshift({ ...base, status: "visible" });
    pushNotif(state, {
      type: "ok",
      title: "Publicada",
      message: "La publicación se hizo visible en tu perfil.",
    });
    pushNotif(state, {
      type: "ok",
      title: "Notificación a seguidores",
      message: `Nueva publicación de ${state.session.user}: “${base.title}”.`,
    });
  }

  state.draft = { title: "", body: "" };
  saveState(state);
  render();
}

function approve(id) {
  const state = window.__bvvState;
  const idx = state.pending.findIndex((p) => p.id === id);
  if (idx === -1) return;
  const item = state.pending.splice(idx, 1)[0];
  state.posts.unshift({ ...item, status: "visible", approvedAt: nowIso() });
  pushNotif(state, {
    type: "ok",
    title: "Aprobada",
    message: `Rectoría/Padres aprobó la publicación “${item.title}”.`,
  });
  pushNotif(state, {
    type: "ok",
    title: "Notificación a seguidores",
    message: `Nueva publicación de ${item.authorUser}: “${item.title}”.`,
  });
  pushNotif(state, {
    type: "ok",
    title: "Aviso al estudiante",
    message: "Tu publicación fue aprobada y ya es visible en tu perfil.",
  });
  saveState(state);
  render();
}

function reject(id) {
  const state = window.__bvvState;
  const idx = state.pending.findIndex((p) => p.id === id);
  if (idx === -1) return;
  const item = state.pending.splice(idx, 1)[0];
  pushNotif(state, {
    type: "warn",
    title: "Rechazada",
    message: `Rectoría/Padres rechazó la publicación “${item.title}”.`,
  });
  pushNotif(state, {
    type: "warn",
    title: "Aviso al estudiante",
    message: "Tu publicación fue rechazada. Ajusta el contenido e inténtalo de nuevo.",
  });
  saveState(state);
  render();
}

function init() {
  window.__bvvState = loadState() ?? defaultState();

  const loginForm = document.getElementById("loginForm");
  const logoutBtn = document.getElementById("logoutBtn");
  const postForm = document.getElementById("postForm");
  const saveDraftBtn = document.getElementById("saveDraftBtn");
  const clearDraftBtn = document.getElementById("clearDraftBtn");
  const clearNotifsBtn = document.getElementById("clearNotifsBtn");
  const searchInput = document.getElementById("searchInput");

  loginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("studentName").value.trim();
    const user = document.getElementById("studentUser").value.trim();
    const role =
      document.querySelector("input[name='role']:checked")?.value || "estudiante";
    if (!name || !user) return;
    login(name, user, role);
  });

  logoutBtn.addEventListener("click", () => logout());

  postForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = document.getElementById("postTitle").value;
    const body = document.getElementById("postBody").value;
    sendPost({ title, body });
  });

  saveDraftBtn.addEventListener("click", () => {
    const title = document.getElementById("postTitle").value;
    const body = document.getElementById("postBody").value;
    saveDraft({ title, body });
    const state = window.__bvvState;
    pushNotif(state, { type: "ok", title: "Borrador", message: "Borrador guardado." });
    saveState(state);
    render();
  });

  clearDraftBtn.addEventListener("click", () => {
    clearDraft();
    const state = window.__bvvState;
    pushNotif(state, { type: "warn", title: "Borrador", message: "Borrador limpiado." });
    saveState(state);
    render();
  });

  clearNotifsBtn.addEventListener("click", () => {
    const state = window.__bvvState;
    state.notifications = [];
    saveState(state);
    render();
  });

  searchInput.addEventListener("input", () => render());

  render();
}

init();

