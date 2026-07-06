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

  document.getElementById("modalOverlay").classList.add("open");
  document.body.style.overflow = "hidden";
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
