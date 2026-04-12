/**
 * Base de la API: con XAMPP suele ser ../backend/api respecto a /frontend/.
 * Con Live Server / Vite (puertos típicos) se usa php -S en :8000 (README).
 * Opcional: <meta name="api-base" content="http://localhost/mi-proyecto/backend/api">
 */
function resolveApiBase() {
  const meta = document.querySelector('meta[name="api-base"]');
  const fromMeta = meta?.getAttribute("content")?.trim();
  if (fromMeta) return fromMeta.replace(/\/$/, "");

  if (window.location.protocol === "file:") {
    return "http://127.0.0.1:8000/api";
  }

  const port = window.location.port || (window.location.protocol === "https:" ? "443" : "80");
  const staticOnlyPorts = new Set(["5500", "5173", "4173", "3000"]);
  if (staticOnlyPorts.has(port)) {
    return "http://127.0.0.1:8000/api";
  }

  if (/\/frontend(\/|$)/.test(window.location.pathname)) {
    try {
      return new URL("../backend/api", window.location.href).href.replace(/\/$/, "");
    } catch {
      /* fall through */
    }
  }

  return "http://127.0.0.1:8000/api";
}

const API_BASE = resolveApiBase();
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png"]);
const TOKEN_KEY = "bvv_api_token";

const state = {
  token: localStorage.getItem(TOKEN_KEY) || "",
  session: null,
  /** Evita mostrar el login hasta validar token / terminar bootstrap (quita el parpadeo). */
  sessionResolved: false,
  posts: [],
  pending: [],
  users: [],
  draft: { title: "", body: "", location: "" },
  editingPostId: null,
  editingPostImages: [],
};

function formatTime(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function normalize(s) {
  return (s || "").toString().toLowerCase().trim();
}

function routeForRole(role) {
  if (role === "rector") return "#rector";
  if (role === "padre") return "#padres";
  return "#estudiante";
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
    else node.setAttribute(k, v);
  }
  for (const child of children) node.append(child);
  return node;
}

function renderBadge(status) {
  const m = status === "pending"
    ? { cls: "badge badge--warn", text: "Pendiente" }
    : status === "rejected"
      ? { cls: "badge badge--danger", text: "Rechazada" }
      : { cls: "badge badge--ok", text: "Visible" };
  return el("span", { class: m.cls, text: m.text });
}

async function api(path, { method = "GET", body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
    // Apache a menudo no pasa Authorization a PHP; el backend acepta X-Auth-Token igual.
    headers["X-Auth-Token"] = state.token;
  }
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    throw new Error(
      `No se pudo conectar con la API (${API_BASE}). Comprueba que Apache/XAMPP esté activo o ejecuta: cd backend && php -S 127.0.0.1:8000 -t . — ${detail}`,
    );
  }
  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(
      res.ok
        ? "Respuesta no válida del servidor (no es JSON)."
        : `Error HTTP ${res.status}. Si ves HTML en lugar de JSON, revisa errores PHP en ${API_BASE}${path}`,
    );
  }
  if (!res.ok || data.ok === false) {
    throw new Error(data.message || `Error de servidor (${res.status}).`);
  }
  return data;
}

async function readImagesFromInput(fileInput, hintEl) {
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

  return Promise.all(okFiles.map((f) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`No se pudo leer ${f.name}`));
    reader.onload = () => resolve({ name: f.name, type: f.type, size: f.size, dataUrl: reader.result });
    reader.readAsDataURL(f);
  })));
}

function render() {
  const sessionBadge = document.getElementById("sessionBadge");
  const logoutBtn = document.getElementById("logoutBtn");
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

  const sessionReady = state.sessionResolved;
  const isLoggedIn = Boolean(state.session);
  const role = state.session?.role || null;
  const isStudent = role === "estudiante";
  const canPublish = isStudent;
  const canReview = role === "padre" || role === "rector";
  const isRector = role === "rector";

  document.body.classList.toggle("authMode", sessionReady && !isLoggedIn);
  document.body.classList.toggle("sessionBooting", !sessionReady);

  const publishCard = document.getElementById("publishCard");
  const reviewCard = document.getElementById("reviewCard");
  const feedCard = document.getElementById("feedCard");
  const notifCard = document.getElementById("notifCard");
  const authCard = document.getElementById("authCard");

  sessionBadge.className = `badge ${isLoggedIn ? "badge--ok" : "badge--muted"}`;
  sessionBadge.textContent = !sessionReady
    ? "Sesión: comprobando…"
    : isLoggedIn
      ? `Sesión: ${state.session.email} (${role})`
      : "Sesión: no iniciada";
  logoutBtn.hidden = !sessionReady || !isLoggedIn;

  if (publishCard) publishCard.hidden = !sessionReady || !isLoggedIn || !canPublish;
  if (reviewCard) reviewCard.hidden = !sessionReady || !isLoggedIn || !canReview;
  if (feedCard) feedCard.hidden = !sessionReady || !isLoggedIn;
  if (notifCard) notifCard.hidden = !sessionReady || !isLoggedIn || !isRector;
  if (authCard) authCard.hidden = !sessionReady || isLoggedIn;

  if (isLoggedIn) {
    const desired = routeForRole(role);
    if (location.hash !== desired) location.hash = desired;
  } else if (sessionReady && location.hash !== "#login") {
    location.hash = "#login";
  }

  if (sessionReady && !isLoggedIn && password) password.value = "";
  if (loginError && isLoggedIn) {
    loginError.hidden = true;
    loginError.textContent = "";
  }

  postTitle.value = state.draft.title || "";
  postBody.value = state.draft.body || "";
  if (postLocation) postLocation.value = state.draft.location || "";
  if (imageHint) imageHint.textContent = "";

  sendBtn.disabled = !sessionReady || !isLoggedIn || !canPublish;
  sendBtn.textContent = state.editingPostId ? "Guardar cambios" : "Enviar publicación";
  saveDraftBtn.disabled = !sessionReady || !isLoggedIn || !canPublish;
  clearDraftBtn.disabled = !sessionReady || !isLoggedIn || !canPublish;
  if (postLocation) postLocation.disabled = !sessionReady || !isLoggedIn || !canPublish;
  if (postImages) postImages.disabled = !sessionReady || !isLoggedIn || !canPublish;

  if (!sessionReady) {
    composerHint.textContent = "";
  } else if (!isLoggedIn) {
    composerHint.textContent = "Inicia sesión como Estudiante para redactar y enviar publicaciones.";
  } else if (isStudent) {
    composerHint.textContent = state.editingPostId
      ? "Estás editando tu publicación. Al guardar, se recalcula el estado del filtro."
      : "Borrador listo. Al enviar, el sistema aplica el filtro de lenguaje ofensivo.";
  } else if (canReview) {
    composerHint.textContent = "Has iniciado como Padre/Rector. Solo puedes revisar y aprobar/rechazar publicaciones.";
  } else {
    composerHint.textContent = "";
  }

  if (adminCard) adminCard.hidden = !sessionReady || !isLoggedIn || !isRector;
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

  reviewPanel.innerHTML = "";
  if (state.pending.length === 0) {
    reviewPanel.append(
      el("div", { class: "empty muted", text: "No hay publicaciones pendientes de revisión." }),
    );
  } else {
    for (const item of state.pending) {
      const flagged = item.flaggedWords ?? [];
      const meta = `${item.authorEmail} • ${formatTime(item.created_at)}`;
      reviewPanel.append(
        el("div", { class: "review" }, [
          el("div", { class: "row row--wrap" }, [
            el("div", { class: "post__title", text: item.title }),
            renderBadge("pending"),
          ]),
          el("div", { class: "post__meta", text: meta }),
          el("div", { class: "pillRow" }, [
            el("span", { class: "badge badge--danger", text: "Lenguaje ofensivo detectado" }),
            el("span", { class: "badge", text: `Coincidencias: ${flagged.length ? flagged.join(", ") : "(sin detalle)"}` }),
          ]),
          el("div", { class: "post__body", text: item.body }),
          el("div", { class: "row row--wrap" }, canReview
            ? [
                el("button", { class: "btn btn--secondary", type: "button", onClick: () => approve(item.id), text: "Aprobar" }),
                el("button", { class: "btn", type: "button", onClick: () => reject(item.id), text: "Rechazar" }),
              ]
            : [el("span", { class: "muted", text: "Solo Padre o Rector pueden aprobar o rechazar." })]),
        ]),
      );
    }
  }

  const q = normalize(document.getElementById("searchInput").value);
  const filterUser = normalize(document.getElementById("filterUser")?.value);
  const visible = state.posts.filter((p) => {
    if (q && !normalize(`${p.title} ${p.body}`).includes(q)) return false;
    if (filterUser && !normalize(p.authorEmail).includes(filterUser)) return false;
    return true;
  });

  feed.innerHTML = "";
  if (visible.length === 0) {
    feed.append(el("div", { class: "empty muted", text: "Aún no hay publicaciones visibles." }));
  } else {
    for (const post of visible) {
      const meta = `${post.authorEmail} • ${formatTime(post.created_at)}`;
      feed.append(
        el("div", { class: "post" }, [
          el("div", { class: "post__top" }, [
            el("div", { class: "post__title", text: post.title }),
            el("div", { class: "row row--wrap" }, [
              renderBadge(post.status || "visible"),
              isStudent
                ? el("button", {
                    class: "btn btn--ghost",
                    type: "button",
                    text: "Editar",
                    onClick: () => startEditPost(post),
                  })
                : el("span", {}),
              isRector
                ? el("button", { class: "btn btn--ghost", type: "button", text: "Eliminar", onClick: () => deletePost(post.id) })
                : el("span", {}),
            ]),
          ]),
          el("div", { class: "post__meta", text: meta }),
          el("div", { class: "post__body", text: post.body }),
        ]),
      );
    }
  }

  notifications.innerHTML = "";
  if (state.pending.length === 0 && state.posts.length === 0) {
    notifications.append(el("div", { class: "empty muted", text: "Sin notificaciones." }));
  } else {
    notifications.append(el("div", { class: "empty muted", text: "Notificaciones disponibles en base de datos." }));
  }
}

async function refreshData() {
  if (!state.session) {
    state.posts = [];
    state.pending = [];
    state.users = [];
    render();
    return;
  }
  const search = document.getElementById("searchInput")?.value || "";
  const filterUser = document.getElementById("filterUser")?.value || "";
  const filterFrom = document.getElementById("filterFrom")?.value || "";
  const filterTo = document.getElementById("filterTo")?.value || "";

  // Estudiante: ve todas sus publicaciones (cualquier estado) con ?mine=1.
  // Padre / Rector: ven solo publicaciones visibles con filtros.
  let postsResponse;
  if (state.session.role === "estudiante") {
    const query = new URLSearchParams({ mine: "1" });
    postsResponse = await api(`/posts.php?${query.toString()}`);
  } else {
    const query = new URLSearchParams({ q: search, user: filterUser, from: filterFrom, to: filterTo });
    postsResponse = await api(`/posts.php?${query.toString()}`);
  }

  state.posts = (postsResponse.posts || []).map((p) => ({
    ...p,
    authorEmail: p.authorEmail || p.author_email,
  }));
  if (state.session.role === "padre" || state.session.role === "rector") {
    const pend = await api("/pending.php");
    state.pending = pend.pending || [];
  } else {
    state.pending = [];
  }
  if (state.session.role === "rector") {
    const u = await api("/users.php");
    state.users = u.users || [];
  } else {
    state.users = [];
  }
  render();
}

async function loginWithPassword({ email, password }) {
  const loginError = document.getElementById("loginError");
  try {
    const res = await api("/login.php", { method: "POST", body: { email, password } });
    state.token = res.token;
    localStorage.setItem(TOKEN_KEY, state.token);
    state.session = res.user;
    if (loginError) {
      loginError.hidden = true;
      loginError.textContent = "";
    }
    location.hash = routeForRole(state.session.role);
    await refreshData();
  } catch (err) {
    if (loginError) {
      loginError.hidden = false;
      loginError.textContent = err.message;
    }
  }
}

async function logout() {
  try { await api("/logout.php", { method: "POST" }); } catch {}
  state.token = "";
  state.session = null;
  localStorage.removeItem(TOKEN_KEY);
  location.hash = "#login";
  render();
}

async function sendPost({ title, body, location, images }) {
  if (state.editingPostId) {
    const imagesToSave = images.length ? images : (state.editingPostImages || []);
    await api(`/posts.php?id=${state.editingPostId}`, {
      method: "PUT",
      body: { title, body, location, images: imagesToSave },
    });
    state.editingPostId = null;
    state.editingPostImages = [];
  } else {
    await api("/posts.php", { method: "POST", body: { title, body, location, images } });
  }
  state.draft = { title: "", body: "", location: "" };
  await refreshData();
}

function startEditPost(post) {
  if (state.session?.role !== "estudiante") return;
  state.editingPostId = post.id;
  state.editingPostImages = Array.isArray(post.images) ? post.images : [];
  state.draft = {
    title: post.title || "",
    body: post.body || "",
    location: post.location || "",
  };
  render();
}

async function approve(id) {
  await api("/review.php", { method: "POST", body: { id, action: "approve" } });
  await refreshData();
}

async function reject(id) {
  await api("/review.php", { method: "POST", body: { id, action: "reject" } });
  await refreshData();
}

async function deletePost(id) {
  if (!confirm("¿Eliminar esta publicación?")) return;
  await api(`/posts.php?id=${id}`, { method: "DELETE" });
  await refreshData();
}

async function createUser({ role, name, email, password }) {
  await api("/users.php", { method: "POST", body: { role, name, email, password } });
  await refreshData();
}

async function deleteUser(id) {
  await api(`/users.php?id=${id}`, { method: "DELETE" });
  await refreshData();
}

async function bootstrapSession() {
  if (!state.token) return;
  try {
    const res = await api("/session.php");
    state.session = res.user || null;
    if (!state.session) {
      state.token = "";
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    state.session = null;
    state.token = "";
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function init() {
  const loginForm = document.getElementById("loginForm");
  const logoutBtn = document.getElementById("logoutBtn");
  const postForm = document.getElementById("postForm");
  const saveDraftBtn = document.getElementById("saveDraftBtn");
  const clearDraftBtn = document.getElementById("clearDraftBtn");
  const clearNotifsBtn = document.getElementById("clearNotifsBtn");
  const searchInput = document.getElementById("searchInput");
  const filterUser = document.getElementById("filterUser");
  const filterFrom = document.getElementById("filterFrom");
  const filterTo = document.getElementById("filterTo");
  const clearFiltersBtn = document.getElementById("clearFiltersBtn");

  const userForm = document.getElementById("userForm");
  const seedBtn = document.getElementById("seedBtn");

  const postImages = document.getElementById("postImages");
  const imageHint = document.getElementById("imageHint");

  loginForm.addEventListener("submit", (e) => {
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

  logoutBtn.addEventListener("click", () => logout());

  postForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = document.getElementById("postTitle").value;
    const body = document.getElementById("postBody").value;
    const location = document.getElementById("postLocation")?.value ?? "";
    const images = await readImagesFromInput(document.getElementById("postImages"), imageHint);
    const fileInput = document.getElementById("postImages");
    if (fileInput) fileInput.value = "";
    sendPost({ title, body, location, images });
  });

  saveDraftBtn.addEventListener("click", () => {
    const title = document.getElementById("postTitle").value;
    const body = document.getElementById("postBody").value;
    const location = document.getElementById("postLocation")?.value ?? "";
    state.draft = { title, body, location };
    render();
  });

  clearDraftBtn.addEventListener("click", () => {
    state.draft = { title: "", body: "", location: "" };
    state.editingPostId = null;
    state.editingPostImages = [];
    render();
  });

  clearNotifsBtn.addEventListener("click", () => {
    render();
  });

  searchInput.addEventListener("input", () => refreshData());
  filterUser?.addEventListener("input", () => refreshData());
  filterFrom?.addEventListener("input", () => refreshData());
  filterTo?.addEventListener("input", () => refreshData());
  clearFiltersBtn?.addEventListener("click", () => {
    if (filterUser) filterUser.value = "";
    if (filterFrom) filterFrom.value = "";
    if (filterTo) filterTo.value = "";
    refreshData();
  });

  postImages?.addEventListener("change", async () => {
    await readImagesFromInput(postImages, imageHint);
  });

  userForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (state.session?.role !== "rector") return;
    const role = document.getElementById("newUserRole").value;
    const name = document.getElementById("newUserName").value.trim();
    const email = document.getElementById("newUserUsername").value.trim();
    const password = document.getElementById("newUserPassword").value;
    const adminHint = document.getElementById("adminHint");
    createUser({ role, name, email, password })
      .then(() => {
        if (adminHint) adminHint.textContent = `Usuario ${email} creado.`;
        document.getElementById("newUserName").value = "";
        document.getElementById("newUserUsername").value = "";
        document.getElementById("newUserPassword").value = "";
      })
      .catch((err) => {
        if (adminHint) adminHint.textContent = err.message || "No se pudo crear el usuario.";
      });
  });

  seedBtn?.addEventListener("click", () => {
    if (confirm("Los usuarios demo se crean automáticamente en base de datos al iniciar backend.")) {
      location.reload();
    }
  });

  render();

  await bootstrapSession();
  state.sessionResolved = true;
  render();
  await refreshData();
}

init();

