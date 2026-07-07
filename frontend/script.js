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

async function load() {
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

  renderGrid();
  document.getElementById("stats").textContent = `${filtered.length} / ${projects.length} projects`;
}

function renderGrid() {
  const grid = document.getElementById("grid");
  if (filtered.length === 0) {
    grid.innerHTML = `<div class="grid-empty">No projects match your filters.</div>`;
    return;
  }
  grid.innerHTML = filtered.map(p => `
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
