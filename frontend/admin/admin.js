const params = new URLSearchParams(window.location.search);
const ORIGIN = params.get("api") || window.location.origin;

function getToken() {
  const token = params.get("token") || localStorage.getItem("adminToken");
  if (params.get("token")) {
    localStorage.setItem("adminToken", params.get("token"));
    window.history.replaceState({}, "", window.location.pathname);
  }
  return token;
}

function apiHeaders() {
  const h = { "Content-Type": "application/json" };
  const t = getToken();
  if (t) h["Authorization"] = `Bearer ${t}`;
  return h;
}

function esc(s) {
  const d = document.createElement("div");
  d.textContent = s;
  return d.innerHTML;
}

function adminUrl() {
  let url = window.location.pathname;
  const t = getToken();
  if (t) url += `?token=${encodeURIComponent(t)}`;
  if (ORIGIN !== window.location.origin) url += `${t ? "&" : "?"}api=${encodeURIComponent(ORIGIN)}`;
  return url;
}

async function dismissReport(type, index) {
  if (!confirm("Dismiss this report?")) return;
  try {
    await fetch(`${ORIGIN}/api/admin/reports/dismiss`, {
      method: "POST", headers: apiHeaders(),
      body: JSON.stringify({ type, index }),
    });
    loadDashboard();
  } catch { alert("Failed to dismiss report."); }
}

async function deleteComment(commentId) {
  if (!confirm("Delete this comment permanently?")) return;
  try {
    await fetch(`${ORIGIN}/api/admin/comments/delete`, {
      method: "POST", headers: apiHeaders(),
      body: JSON.stringify({ commentId }),
    });
    loadDashboard();
  } catch { alert("Failed to delete comment."); }
}

async function deleteProject(projectId) {
  if (!confirm(`Delete project #${projectId} permanently? This will also dismiss all its reports.`)) return;
  try {
    await fetch(`${ORIGIN}/api/admin/projects/delete`, {
      method: "POST", headers: apiHeaders(),
      body: JSON.stringify({ projectId }),
    });
    loadDashboard();
  } catch { alert("Failed to delete project."); }
}

async function loadDashboard() {
  const app = document.getElementById("app");
  app.innerHTML = `<div class="admin-status loading">Loading reports...</div>`;

  try {
    const resp = await fetch(`${ORIGIN}/api/admin/reports`, { headers: apiHeaders() });
    if (resp.status === 403) {
      app.innerHTML = `<div class="admin-status error">Access denied. You are not an admin.</div>`;
      return;
    }
    const data = await resp.json();
    renderDashboard(data);
  } catch {
    app.innerHTML = `<div class="admin-status error">Failed to load reports. Is the server running?</div>`;
  }
}

function renderDashboard(data) {
  const pr = data.projectReports;
  const cr = data.commentReports;
  const total = pr.length + cr.length;

  let html = `
    <div class="admin-top">
      <h1>Admin Dashboard</h1>
      <span class="admin-user">${getToken() ? "Signed in" : "Not signed in"}</span>
      <a href="${adminUrl()}">Refresh</a>
      <a href="/">← Back to Directory</a>
    </div>
    <div class="admin-wrap">
      <div class="admin-stats">
        <div class="stat-box"><div class="num">${total}</div><div class="label">Total Reports</div></div>
        <div class="stat-box"><div class="num">${pr.length}</div><div class="label">Project Reports</div></div>
        <div class="stat-box"><div class="num">${cr.length}</div><div class="label">Comment Reports</div></div>
      </div>
  `;

  html += `<div class="section"><h2>Project Reports</h2>`;
  if (pr.length === 0) {
    html += `<div class="admin-empty">No project reports.</div>`;
  } else {
    html += `<table class="admin-table"><thead><tr>
      <th>#</th><th>Project</th><th>Reason</th><th>Details</th><th>Contact</th><th>Date</th><th>Actions</th>
    </tr></thead><tbody>`;
    pr.forEach((r, i) => {
      html += `<tr>
        <td>${esc(String(r.projectId))}</td>
        <td><strong>${esc(r.projectTitle)}</strong> (#${r.projectId})</td>
        <td>${esc(r.reason)}</td>
        <td>${esc((r.details || "").slice(0, 100))}${(r.details || "").length > 100 ? "..." : ""}</td>
        <td>${esc(r.contact || "—")}</td>
        <td>${new Date(r.timestamp).toLocaleDateString()}</td>
        <td class="actions">
          <button class="btn-dismiss" onclick="dismissReport('project', ${i})">Dismiss</button>
          <button class="btn-delete-project" onclick="deleteProject(${r.projectId})">Delete Project</button>
        </td>
      </tr>`;
    });
    html += `</tbody></table>`;
  }
  html += `</div>`;

  html += `<div class="section"><h2>Comment Reports</h2>`;
  if (cr.length === 0) {
    html += `<div class="admin-empty">No comment reports.</div>`;
  } else {
    html += `<table class="admin-table"><thead><tr>
      <th>ID</th><th>Comment</th><th>Author</th><th>Project</th><th>Date</th><th>Actions</th>
    </tr></thead><tbody>`;
    cr.forEach((r, i) => {
      html += `<tr>
        <td>#${r.commentId}</td>
        <td class="comment-text-preview">${esc(r.commentText)}</td>
        <td>${esc(r.commentAuthor)}</td>
        <td>#${r.projectId}</td>
        <td>${new Date(r.timestamp).toLocaleDateString()}</td>
        <td class="actions">
          <button class="btn-dismiss" onclick="dismissReport('comment', ${i})">Dismiss</button>
          <button class="btn-delete-comment" onclick="deleteComment(${r.commentId})">Delete Comment</button>
        </td>
      </tr>`;
    });
    html += `</tbody></table>`;
  }
  html += `</div>`;

  html += `</div>`;
  document.getElementById("app").innerHTML = html;
}

async function init() {
  const app = document.getElementById("app");
  const token = getToken();

  if (!token) {
    app.innerHTML = `
      <div class="auth-wall">
        <h1>Admin Dashboard</h1>
        <p>You need to sign in with Hack Club to access the admin panel.</p>
        <a href="${ORIGIN}/api/auth/login">Sign in with Hack Club</a>
      </div>
    `;
    return;
  }

  app.innerHTML = `<div class="admin-status loading">Checking access...</div>`;

  try {
    const resp = await fetch(`${ORIGIN}/api/admin/check`, { headers: apiHeaders() });
    const data = await resp.json();
    if (data.admin) {
      loadDashboard();
    } else {
      app.innerHTML = `
        <div class="auth-wall">
          <h1>Access Denied</h1>
          <p>Your Hack Club account is not authorized as an admin.</p>
          <a href="/">← Back to Directory</a>
        </div>
      `;
    }
  } catch {
    app.innerHTML = `
      <div class="auth-wall">
        <h1>Connection Error</h1>
        <p>Could not connect to the server. Make sure the backend is running.</p>
        <a href="/">← Back to Directory</a>
      </div>
    `;
  }
}

init();
