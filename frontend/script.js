const BAD_WORDS = [
  "shit", "ass", "bitch", "crap", "dick", "bastard",
  "piss", "slut", "whore", "cock", "cunt", "douche", "fag", "nigger",
  "nigga", "chink", "spic", "kike", "gook", "tranny", "retard",
  "motherfucker", "twat", "wanker", "porn", "sex",
];

function containsBadWords(text) {
  const lower = text.toLowerCase();
  return BAD_WORDS.some(w => lower.includes(w));
}

const TYPE_LABELS = {
  web_playable: "Web",
  windows_playable: "Windows",
  mac_playable: "Mac",
  linux_playable: "Linux",
  cross_platform_playable: "Cross-platform",
  hardware: "Hardware",
  mobile_app: "Mobile",
};

const API = document.currentScript.dataset.api || "http://127.0.0.1:6767/projects.json";
const ORIGIN = API.replace(/\/projects\.json.*$/, "");
let projects = [];
let filtered = [];
let activeTypes = new Set();
let authUser = null;
let authToken = localStorage.getItem("authToken") || null;
const PAGE_SIZE = 36;
let currentPage = 1;

function apiHeaders() {
  const h = { "Content-Type": "application/json" };
  if (authToken) h["Authorization"] = `Bearer ${authToken}`;
  return h;
}

async function checkAuth() {
  if (!authToken) { authUser = null; return; }
  try {
    const resp = await fetch(`${ORIGIN}/api/auth/me`, { headers: apiHeaders() });
    const data = await resp.json();
    authUser = data.user || null;
    if (!data.user) {
      authToken = null;
      localStorage.removeItem("authToken");
    }
  } catch {
    authUser = null;
  }
}

async function load() {
  const hash = window.location.hash.slice(1);
  const params = new URLSearchParams(hash);
  const token = params.get("token") || localStorage.getItem("authToken");
  if (token) {
    authToken = token;
    localStorage.setItem("authToken", token);
    window.history.replaceState({}, "", window.location.pathname);
  }
  await checkAuth();
  try {
    const resp = await fetch(API);
    projects = await resp.json();
    projects.sort((a, b) => a.projectId - b.projectId);
  } catch {
    document.getElementById("grid").innerHTML =
      `<div class="grid-empty">Failed to load projects.json. Run scrape.py first.</div>`;
    return;
  }
  renderFilters();
  applyFilters();
}

function renderFilters() {
  const types = [...new Set(projects.map(p => p.projectType).filter(Boolean))];
  const container = document.getElementById("typeFilters");
  const allBtn = document.createElement("button");
  allBtn.textContent = "All";
  allBtn.classList.add("active");
  allBtn.dataset.type = "__all";
  allBtn.addEventListener("click", () => {
    activeTypes.clear();
    container.querySelectorAll("button").forEach(b => b.classList.remove("active"));
    allBtn.classList.add("active");
    applyFilters();
  });
  container.appendChild(allBtn);

  types.sort().forEach(t => {
    const btn = document.createElement("button");
    btn.textContent = TYPE_LABELS[t] || t.replace(/_/g, " ");
    btn.dataset.type = t;

    btn.addEventListener("click", () => {
      allBtn.classList.remove("active");
      btn.classList.toggle("active");
      if (btn.classList.contains("active")) activeTypes.add(t);
      else activeTypes.delete(t);
      if (activeTypes.size === 0) allBtn.classList.add("active");
      applyFilters();
    });
    container.appendChild(btn);
  });
}

function applyFilters() {
  const q = document.getElementById("search").value.toLowerCase().trim();
  const hasTypeFilter = activeTypes.size > 0;

  filtered = projects.filter(p => {
    if (hasTypeFilter && !activeTypes.has(p.projectType)) return false;
    if (q) {
      const title = (p.projectTitle || "").toLowerCase();
      const desc = (p.description || "").toLowerCase();
      const author = (p.user?.displayName || "").toLowerCase();
      if (!title.includes(q) && !desc.includes(q) && !author.includes(q)) return false;
    }
    return true;
  });

  currentPage = 1;
  renderGrid();
  document.getElementById("stats").textContent = `${filtered.length} / ${projects.length} projects`;
}

function renderGrid() {
  const grid = document.getElementById("grid");
  if (filtered.length === 0) {
    grid.innerHTML = `<div class="grid-empty">No projects match your filters.</div>`;
    document.getElementById("pagination") && (document.getElementById("pagination").innerHTML = "");
    return;
  }
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  if (currentPage > totalPages) currentPage = totalPages;
  const start = (currentPage - 1) * PAGE_SIZE;
  const page = filtered.slice(start, start + PAGE_SIZE);
  grid.innerHTML = page.map(p => `
    <div class="card" data-id="${p.projectId}">
      <img class="card-img" src="${esc(p.screenshotUrl || "")}" alt="${esc(p.projectTitle)}" loading="lazy"
           onerror="this.style.display='none'">
      <div class="card-body">
        <div class="card-title">${esc(p.projectTitle)}</div>
        <div class="card-author">by ${esc(p.user?.displayName || "Anonymous")}</div>
        <div class="card-desc">${esc(p.description || "")}</div>
        <div class="card-footer">
          <span class="type-badge">${esc(TYPE_LABELS[p.projectType] || p.projectType || "")}</span>
          <a class="card-link" href="https://horizons.hackclub.com/projects/${p.projectId}" target="_blank">View &rarr;</a>
        </div>
      </div>
    </div>
  `).join("");

  grid.querySelectorAll(".card").forEach(el => {
    el.addEventListener("click", () => {
      const id = parseInt(el.dataset.id);
      const p = projects.find(x => x.projectId === id);
      if (p) openModal(p);
    });
  });

  renderPagination(totalPages);
}

function renderPagination(totalPages) {
  const existing = document.getElementById("pagination");
  const wrap = existing || document.createElement("div");
  if (!existing) { wrap.id = "pagination"; document.getElementById("grid-wrap").appendChild(wrap); }
  if (totalPages <= 1) { wrap.innerHTML = ""; return; }
  wrap.innerHTML = `
    <button ${currentPage <= 1 ? "disabled" : ""} data-page="${currentPage - 1}">&larr; Prev</button>
    <span>Page ${currentPage} of ${totalPages}</span>
    <button ${currentPage >= totalPages ? "disabled" : ""} data-page="${currentPage + 1}">Next &rarr;</button>
  `;
  wrap.querySelectorAll("button:not([disabled])").forEach(btn => {
    btn.addEventListener("click", () => {
      currentPage = parseInt(btn.dataset.page);
      renderGrid();
      document.getElementById("stats").textContent = `${filtered.length} / ${projects.length} projects`;
    });
  });
}

function openModal(p) {
  document.getElementById("modalImg").src = p.screenshotUrl || "";
  document.getElementById("modalImg").style.display = p.screenshotUrl ? "block" : "none";
  document.getElementById("modalTitle").textContent = p.projectTitle;
  document.getElementById("modalAuthor").textContent = `by ${p.user?.displayName || "Anonymous"}`;
  document.getElementById("modalType").textContent = TYPE_LABELS[p.projectType] || p.projectType || "";
  document.getElementById("modalType").style.display = p.projectType ? "inline-block" : "none";
  document.getElementById("modalDesc").textContent = p.description || "";

  const links = document.getElementById("modalLinks");
  links.innerHTML = "";
  function addLink(href, label, cls = "") {
    if (!href.startsWith("http://") && !href.startsWith("https://")) return;
    const a = document.createElement("a");
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener";
    a.className = cls;
    a.textContent = label;
    links.appendChild(a);
  }
  addLink(`https://horizons.hackclub.com/projects/${p.projectId}`, "View on Horizons", "external");
  if (p.playableUrl) addLink(p.playableUrl, "Play");
  if (p.repoUrl) addLink(p.repoUrl, "Repository");
  if (p.readmeUrl) addLink(p.readmeUrl, "README");
  if (p.journalUrl) addLink(p.journalUrl, "Journal");

  const existingReport = document.getElementById("reportWrap");
  if (!existingReport) {
    const wrap = document.createElement("div");
    wrap.id = "reportWrap";
    wrap.className = "report-wrap";
    wrap.innerHTML = `
      <button class="report-toggle" id="reportToggle">Report this project</button>
      <div class="report-form" id="reportForm">
        <div class="cdrop" id="reportReason">
          <button class="cdrop-trigger" id="reportReasonTrigger">Select a reason...</button>
          <div class="cdrop-menu" id="reportReasonMenu">
            <button class="cdrop-opt" data-value="ai-generated">AI-generated content</button>
            <button class="cdrop-opt" data-value="fraud">Hackatime Fraud</button>
            <button class="cdrop-opt" data-value="inappropriate">Inappropriate content</button>
            <button class="cdrop-opt" data-value="other">Other</button>
          </div>
        </div>
        <textarea id="reportDetails" placeholder="Optional details..." rows="2"></textarea>
        <input id="reportContact" placeholder="Slack User ID (get from #what-is-my-slack-id)" autocomplete="off">
        <div class="report-actions">
          <button class="report-cancel" id="reportCancel">Cancel</button>
          <button class="report-submit" id="reportSubmit">Submit report</button>
        </div>
        <p class="report-thanks" id="reportThanks">Report submitted. Thanks.</p>
      </div>`;
    document.getElementById("modalLinks").after(wrap);
    document.getElementById("reportToggle").addEventListener("click", () => {
      document.getElementById("reportForm").classList.toggle("open");
    });
    document.getElementById("reportCancel").addEventListener("click", () => {
      document.getElementById("reportForm").classList.remove("open");
    });
    document.getElementById("reportSubmit").addEventListener("click", submitReport);
    setupCustomDropdown();
  }
  document.getElementById("reportWrap").dataset.projectId = p.projectId;
  document.getElementById("reportForm").classList.remove("open");
  document.getElementById("reportThanks").style.display = "none";
  document.getElementById("reportReasonTrigger").textContent = "Select a reason...";
  document.getElementById("reportDetails").value = "";
  document.getElementById("reportContact").value = "";

  const existingComments = document.getElementById("commentsWrap");
  if (!existingComments) {
    const wrap = document.createElement("div");
    wrap.id = "commentsWrap";
    wrap.className = "comments-wrap";
    wrap.innerHTML = `
      <h3 class="comments-heading">Comments</h3>
      <div class="comments-list" id="commentsList"></div>
      <div class="comments-form" id="commentsForm">
        <div class="comment-auth" id="commentAuth">
          <button class="hc-signin" id="hcSignIn">Sign in with Hack Club</button>
        </div>
        <div class="comment-reply" id="commentReply">
          <div class="comment-reply-user" id="commentReplyUser"></div>
          <textarea class="comment-text" id="commentText" placeholder="Write a comment..." rows="2"></textarea>
          <div class="comment-actions">
            <button class="comment-submit" id="commentSubmit">Post comment</button>
          </div>
        </div>
        <p class="comment-error" id="commentError"></p>
      </div>`;
    document.getElementById("reportWrap").after(wrap);
    document.getElementById("hcSignIn").addEventListener("click", () => {
      window.location.href = `${ORIGIN}/api/auth/login`;
    });
    document.getElementById("commentSubmit").addEventListener("click", submitComment);
    document.getElementById("commentText").addEventListener("keydown", e => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submitComment(); }
    });
  }
  document.getElementById("commentsWrap").dataset.projectId = p.projectId;
  document.getElementById("commentText").value = "";
  document.getElementById("commentError").textContent = "";
  document.getElementById("commentError").style.display = "none";
  renderCommentAuth();
  loadComments(p.projectId);

  document.getElementById("modalOverlay").classList.add("open");
  document.body.style.overflow = "hidden";
}

const REASONS = { "ai-generated": "AI-generated content", fraud: "Hackatime Fraud", other: "Other" };

function setupCustomDropdown() {
  const cdrop = document.getElementById("reportReason");
  const trigger = document.getElementById("reportReasonTrigger");
  const menu = document.getElementById("reportReasonMenu");
  trigger.addEventListener("click", e => { e.stopPropagation(); menu.classList.toggle("open"); cdrop.classList.toggle("open"); });
  menu.querySelectorAll(".cdrop-opt").forEach(opt => {
    opt.addEventListener("click", () => {
      trigger.textContent = opt.textContent;
      trigger.dataset.value = opt.dataset.value;
      menu.classList.remove("open");
      cdrop.classList.remove("open");
    });
  });
  document.addEventListener("click", () => { menu.classList.remove("open"); cdrop.classList.remove("open"); }, { capture: true });
}

async function submitReport() {
  const projectId = parseInt(document.getElementById("reportWrap").dataset.projectId);
  const reason = document.getElementById("reportReasonTrigger").dataset.value;
  const details = document.getElementById("reportDetails").value.trim();
  const contact = document.getElementById("reportContact").value.trim();
  if (!reason) { document.getElementById("reportReasonTrigger").focus(); return; }
  const btn = document.getElementById("reportSubmit");
  btn.disabled = true;
  btn.textContent = "Submitting...";
  try {
    await fetch(`${ORIGIN}/api/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId, reason, details, contact }),
    });
    document.getElementById("reportForm").classList.remove("open");
    document.getElementById("reportThanks").style.display = "block";
  } catch {
    alert("Failed to submit report. Try again.");
  }
  btn.disabled = false;
  btn.textContent = "Submit report";
}

function renderCommentAuth() {
  const auth = document.getElementById("commentAuth");
  const reply = document.getElementById("commentReply");
  const userLabel = document.getElementById("commentReplyUser");
  if (authUser) {
    auth.style.display = "none";
    reply.style.display = "block";
    userLabel.textContent = `Commenting as ${esc(authUser.name)}`;
  } else {
    auth.style.display = "block";
    reply.style.display = "none";
  }
}

async function loadComments(projectId) {
  const list = document.getElementById("commentsList");
  try {
    const resp = await fetch(`${ORIGIN}/api/comments/${projectId}`);
    const comments = await resp.json();
    if (comments.length === 0) {
      list.innerHTML = `<p class="comments-empty">No comments yet.</p>`;
    } else {
      list.innerHTML = comments.map(c => `
        <div class="comment">
          <div class="comment-meta">
            <span class="comment-user">${esc(c.username)}</span>
            <span class="comment-time">${new Date(c.timestamp).toLocaleString()}</span>
          </div>
          <div class="comment-body">${esc(c.text)}</div>
          <button class="comment-report" data-comment-id="${c.id}" data-project-id="${c.projectId}">Report</button>
        </div>
      `).join("");
      list.querySelectorAll(".comment-report").forEach(btn => {
        btn.addEventListener("click", () => reportComment(btn));
      });
    }
  } catch {
    list.innerHTML = `<p class="comments-empty">Failed to load comments.</p>`;
  }
}

async function submitComment() {
  const wrap = document.getElementById("commentsWrap");
  const projectId = parseInt(wrap.dataset.projectId);
  const text = document.getElementById("commentText").value.trim();
  const error = document.getElementById("commentError");

  if (!text) { error.textContent = "Comment cannot be empty."; error.style.display = "block"; return; }
  if (text.length > 1000) { error.textContent = "Comment is too long (max 1000 chars)."; error.style.display = "block"; return; }
  if (containsBadWords(text)) {
    error.textContent = "Comment contains inappropriate language."; error.style.display = "block"; return;
  }

  const btn = document.getElementById("commentSubmit");
  btn.disabled = true;
  btn.textContent = "Posting...";
  try {
    const resp = await fetch(`${ORIGIN}/api/comments`, {
      method: "POST",
      headers: apiHeaders(),
      body: JSON.stringify({ projectId, text }),
    });
    const data = await resp.json();
    if (data.ok) {
      document.getElementById("commentText").value = "";
      error.style.display = "none";
      await loadComments(projectId);
    } else {
      error.textContent = data.error || "Failed to post comment.";
      error.style.display = "block";
    }
  } catch {
    error.textContent = "Failed to post comment. Try again.";
    error.style.display = "block";
  }
  btn.disabled = false;
  btn.textContent = "Post comment";
}

async function reportComment(btn) {
  const commentId = parseInt(btn.dataset.commentId);
  const projectId = parseInt(btn.dataset.projectId);
  btn.disabled = true;
  btn.textContent = "Reporting...";
  try {
    await fetch(`${ORIGIN}/api/comment-report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commentId, projectId }),
    });
    btn.textContent = "Reported";
    btn.style.opacity = "0.4";
    btn.style.pointerEvents = "none";
  } catch {
    btn.textContent = "Failed";
    btn.disabled = false;
  }
}

function closeModal() {
  document.getElementById("modalOverlay").classList.remove("open");
  document.body.style.overflow = "";
}

document.getElementById("search").addEventListener("input", applyFilters);
document.getElementById("modalClose").addEventListener("click", closeModal);
document.getElementById("modalOverlay").addEventListener("click", e => {
  if (e.target === document.getElementById("modalOverlay")) closeModal();
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") closeModal();
});

function esc(s) {
  const d = document.createElement("div");
  d.textContent = s;
  return d.innerHTML;
}

load();
