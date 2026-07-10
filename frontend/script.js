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

const API = document.currentScript.dataset.api || "/projects.json";
const ORIGIN = API.replace(/\/projects\.json.*$/, "");

const componentCache = {};
async function loadComponent(name) {
  if (componentCache[name]) return componentCache[name];
  try {
    const resp = await fetch(`components/${name}.html`);
    const html = await resp.text();
    componentCache[name] = html;
    return html;
  } catch {
    return "";
  }
}

let projects = [];
let filtered = [];
let activeTypes = new Set();
let authUser = null;
let authToken = localStorage.getItem("authToken") || null;
const PAGE_SIZE = 36;
let currentPage = 1;
let cardTemplate = "";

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

  if (authUser) {
    fetch(`${ORIGIN}/api/admin/check`, { headers: apiHeaders() })
      .then(r => r.json())
      .then(d => {
        if (d.admin) {
          const btn = document.createElement("a");
          btn.href = `admin/admin.html?token=${encodeURIComponent(authToken)}&api=${encodeURIComponent(ORIGIN)}`;
          btn.className = "admin-btn";
          btn.textContent = "Admin";
          document.querySelector(".top").appendChild(btn);
        }
      })
      .catch(() => {});
  }

  const [modalHtml, cardHtml, reportHtml, commentsHtml] = await Promise.all([
    loadComponent("project-modal"),
    loadComponent("card"),
    loadComponent("report"),
    loadComponent("comments"),
  ]);
  document.getElementById("modalContainer").innerHTML = modalHtml;
  cardTemplate = cardHtml;
  componentCache.report = reportHtml;
  componentCache.comments = commentsHtml;

  document.getElementById("modalClose").addEventListener("click", closeModal);
  document.getElementById("modalOverlay").addEventListener("click", e => {
    if (e.target === document.getElementById("modalOverlay")) closeModal();
  });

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
  grid.innerHTML = page.map(p => cardTemplate
    .replaceAll("{{projectId}}", p.projectId)
    .replaceAll("{{screenshotUrl}}", esc(p.screenshotUrl || ""))
    .replaceAll("{{projectTitle}}", esc(p.projectTitle))
    .replaceAll("{{author}}", esc(p.user?.displayName || "Anonymous"))
    .replaceAll("{{description}}", esc(p.description || ""))
    .replaceAll("{{type}}", esc(TYPE_LABELS[p.projectType] || p.projectType || ""))
    .replaceAll("{{projectUrl}}", `https://horizons.hackclub.com/projects/${p.projectId}`)
  ).join("");

  grid.querySelectorAll(".card").forEach(el => {
    el.addEventListener("click", () => {
      const id = parseInt(el.dataset.id);
      const p = projects.find(x => x.projectId === id);
      if (p) openModal(p);
    });
  });

  const hourEls = grid.querySelectorAll(".card-hours");
  if (hourEls.length > 0) {
    const ids = [...hourEls].map(el => parseInt(el.dataset.projectId)).filter(Boolean);
    fetch(`${ORIGIN}/api/projects/hours`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    })
      .then(r => r.json())
      .then(data => {
        hourEls.forEach(el => {
          const h = data[el.dataset.projectId];
          if (h != null) {
            const hours = Math.floor(h);
            const mins = Math.round((h - hours) * 60);
            el.textContent = `⏱ ${hours}h ${mins}m`;
          }
        });
      })
      .catch(() => {});
  }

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

  const hoursEl = document.getElementById("modalHours");
  if (hoursEl) {
    hoursEl.textContent = "Loading hours...";
    hoursEl.style.opacity = "0.5";
    fetch(`${ORIGIN}/api/projects/${p.projectId}/hours`)
      .then(r => r.json())
      .then(d => {
        hoursEl.style.opacity = "1";
        if (d.totalHours != null) {
          const h = Math.floor(d.totalHours);
          const m = Math.round((d.totalHours - h) * 60);
          hoursEl.textContent = `⏱ ${h}h ${m}m spent`;
        } else {
          hoursEl.style.display = "none";
        }
      })
      .catch(() => { hoursEl.style.display = "none"; });
  }

  const existingReport = document.getElementById("reportWrap");
  if (!existingReport) {
    document.getElementById("modalLinks").insertAdjacentHTML("afterend", componentCache.report);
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
    document.getElementById("reportWrap").insertAdjacentHTML("afterend", componentCache.comments);
  }
  document.getElementById("commentsWrap").dataset.projectId = p.projectId;
  closeCommentForm();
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
  const container = document.getElementById("commentTopActions");
  if (authUser) {
    container.innerHTML = `<button class="comment-top-btn" id="commentTopBtn">Comment</button>`;
    document.getElementById("commentTopBtn").addEventListener("click", () => {
      openCommentForm(null);
    });
  } else {
    container.innerHTML = `<button class="hc-signin" id="hcSignIn"><svg viewBox="0 0 20 20" width="18" height="18" fill="none"><path d="M3 2h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zm2 3v10h3V5H5zm5 0v10h3V5h-3z" fill="#fff"/><rect x="2" y="2" width="16" height="16" rx="2" stroke="#fff" stroke-width="1.5" fill="none"/><path d="M5 5h3v3H5V5zm5 0h3v3h-3V5z" fill="#fff"/></svg>Sign in with Hack Club</button>`;
    document.getElementById("hcSignIn").addEventListener("click", () => {
      window.location.href = `${ORIGIN}/api/auth/login`;
    });
  }
}

function buildCommentTree(comments) {
  const map = {};
  const roots = [];
  comments.forEach(c => { map[c.id] = { ...c, replies: [] }; });
  comments.forEach(c => {
    if (c.parentId && map[c.parentId]) {
      map[c.parentId].replies.push(map[c.id]);
    } else {
      roots.push(map[c.id]);
    }
  });
  return roots;
}

function renderComment(c) {
  let html = `<div class="comment${c.parentId ? ' comment--nested' : ''}">`;
  html += `<div class="comment-meta">`;
  html += `<span class="comment-user">${esc(c.username)}</span>`;
  html += `<span class="comment-time">${new Date(c.timestamp).toLocaleString()}</span>`;
  html += `</div>`;
  html += `<div class="comment-body">${esc(c.text)}</div>`;
  html += `<div class="comment-actions-row">`;
  if (authUser) {
    html += `<button class="comment-reply-btn" data-comment-id="${c.id}" data-username="${esc(c.username)}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>Reply</button>`;
  }
  html += `<button class="comment-report" data-comment-id="${c.id}" data-project-id="${c.projectId}" style="margin-left:auto">Report</button>`;
  html += `</div>`;
  if (c.replies.length > 0) {
    html += `<div class="comment-replies">`;
    html += c.replies.map(r => renderComment(r)).join("");
    html += `</div>`;
  }
  html += `</div>`;
  return html;
}

function openCommentForm(parentId, username) {
  closeCommentForm();

  let replyingHtml = '';
  if (username) {
    replyingHtml = `<div class="comment-form-replying">Replying to <strong>@${esc(username)}</strong></div>`;
  }

  const isTopLevel = !parentId;
  const html = `
    <div class="comment-form${isTopLevel ? ' comment-form--top' : ''}" data-parent-id="${parentId !== null ? parentId : ''}">
      <div class="comment-form-user">Commenting as ${esc(authUser.name)}</div>
      ${replyingHtml}
      <textarea class="comment-text" placeholder="Write a comment..." rows="2"></textarea>
      <div class="comment-actions">
        <button class="comment-submit" type="button">Post</button>
        <button class="comment-cancel" type="button">Cancel</button>
      </div>
      <p class="comment-error" style="display:none"></p>
    </div>
  `;

  if (parentId) {
    const btn = document.querySelector(`.comment-reply-btn[data-comment-id="${parentId}"]`);
    if (btn) {
      btn.closest('.comment-actions-row').insertAdjacentHTML('afterend', html);
    }
  } else {
    document.querySelector('.comments-header').insertAdjacentHTML('afterend', html);
  }

  const form = document.querySelector('.comment-form');
  if (form) {
    form.querySelector('.comment-text').focus();
    form.querySelector('.comment-cancel').addEventListener('click', closeCommentForm);
    form.querySelector('.comment-submit').addEventListener('click', () => submitComment(form));
    form.querySelector('.comment-text').addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitComment(form);
      }
    });
  }
}

function closeCommentForm() {
  const existing = document.querySelector('.comment-form');
  if (existing) existing.remove();
}

async function loadComments(projectId) {
  const list = document.getElementById("commentsList");
  try {
    const resp = await fetch(`${ORIGIN}/api/comments/${projectId}`);
    const comments = await resp.json();
    if (comments.length === 0) {
      list.innerHTML = `<p class="comments-empty">No comments yet.</p>`;
    } else {
      const tree = buildCommentTree(comments);
      list.innerHTML = tree.map(c => renderComment(c)).join("");
      list.querySelectorAll(".comment-report").forEach(btn => {
        btn.addEventListener("click", () => reportComment(btn));
      });
      list.querySelectorAll(".comment-reply-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          openCommentForm(parseInt(btn.dataset.commentId), btn.dataset.username);
        });
      });
    }
  } catch {
    list.innerHTML = `<p class="comments-empty">Failed to load comments.</p>`;
  }
}

async function submitComment(form) {
  const parentId = form.dataset.parentId ? parseInt(form.dataset.parentId) : null;
  const projectId = parseInt(document.getElementById("commentsWrap").dataset.projectId);
  const textarea = form.querySelector('.comment-text');
  const error = form.querySelector('.comment-error');
  const text = textarea.value.trim();

  if (!text) { error.textContent = "Comment cannot be empty."; error.style.display = "block"; return; }
  if (text.length > 1000) { error.textContent = "Comment is too long (max 1000 chars)."; error.style.display = "block"; return; }
  if (containsBadWords(text)) {
    error.textContent = "Comment contains inappropriate language."; error.style.display = "block"; return;
  }

  const btn = form.querySelector('.comment-submit');
  btn.disabled = true;
  btn.textContent = "Posting...";
  try {
    const body = { projectId, text };
    if (parentId) body.parentId = parentId;
    const resp = await fetch(`${ORIGIN}/api/comments`, {
      method: "POST",
      headers: apiHeaders(),
      body: JSON.stringify(body),
    });
    const data = await resp.json();
    if (data.ok) {
      closeCommentForm();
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
  btn.textContent = "Post";
}

function reportComment(btn) {
  const existing = btn.parentElement.querySelector(".report-popup");
  if (existing) { existing.remove(); return; }

  const popup = document.createElement("div");
  popup.className = "report-popup";
  popup.innerHTML = `
    <div class="report-popup-text">Report this comment?</div>
    <div class="report-popup-actions">
      <button class="report-popup-yes">Yes, Report</button>
      <button class="report-popup-no">Cancel</button>
    </div>
  `;
  btn.parentElement.appendChild(popup);

  popup.querySelector(".report-popup-yes").addEventListener("click", async () => {
    const commentId = parseInt(btn.dataset.commentId);
    const projectId = parseInt(btn.dataset.projectId);
    popup.remove();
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
  });

  popup.querySelector(".report-popup-no").addEventListener("click", () => {
    popup.remove();
  });
}

function closeModal() {
  document.getElementById("modalOverlay").classList.remove("open");
  document.body.style.overflow = "";
}

document.getElementById("search").addEventListener("input", applyFilters);
document.addEventListener("keydown", e => {
  if (e.key === "Escape") closeModal();
});

function esc(s) {
  const d = document.createElement("div");
  d.textContent = s;
  return d.innerHTML;
}

const scrollWarning = document.createElement("div");
scrollWarning.className = "scroll-warning";
scrollWarning.textContent = "twin you're scrolling the wrong way";
document.body.appendChild(scrollWarning);

let scrollTimer;
window.addEventListener("scroll", () => {
  if (window.scrollX > 10) {
    scrollWarning.classList.add("visible");
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => scrollWarning.classList.remove("visible"), 3000);
  } else {
    scrollWarning.classList.remove("visible");
  }
});

load();
