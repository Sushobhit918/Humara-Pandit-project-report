const state = {
  clients: [],
  consultations: [],
  tasks: [],
  training: [],
  stats: {},
  query: ""
};

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0
});

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

function toast(message) {
  const node = $("#toast");
  node.textContent = message;
  node.classList.add("show");
  window.setTimeout(() => node.classList.remove("show"), 2600);
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    ...options
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}

function filteredClients() {
  const query = state.query.trim().toLowerCase();
  if (!query) return state.clients;
  return state.clients.filter((client) => {
    return [client.name, client.phone, client.email, client.birthPlace, client.concern, client.segment, client.status]
      .filter(Boolean)
      .some((value) => value.toLowerCase().includes(query));
  });
}

function renderMetrics() {
  $("#metricRevenue").textContent = money.format(state.stats.revenue || 0);
  $("#metricClients").textContent = state.stats.activeClients ?? 0;
  $("#metricTasks").textContent = state.stats.pendingTasks ?? 0;
  $("#metricSatisfaction").textContent = `${state.stats.satisfaction || 0}%`;
  if ($("#aiStatus")) $("#aiStatus").textContent = state.stats.aiReady ? "Gemini connected" : "Local fallback active";
}

function renderClientRows() {
  const rows = filteredClients().map((client) => {
    return `
      <tr>
        <td>
          <div class="person">
            <strong>${escapeHtml(client.name)}</strong>
            <span>${escapeHtml(client.phone || "")}</span>
          </div>
        </td>
        <td>${escapeHtml(client.concern || "")}</td>
        <td><span class="pill">${escapeHtml(client.segment || "Standard")}</span></td>
        <td>${escapeHtml(client.status || "New")}</td>
        <td>
          <strong>${client.score || 0}</strong>
          <div class="score"><span style="width:${Math.min(client.score || 0, 100)}%"></span></div>
        </td>
      </tr>
    `;
  });
  $("#clientRows").innerHTML = rows.join("") || `<tr><td colspan="5">No clients match this search.</td></tr>`;
}

function renderSelectors() {
  const options = state.clients.map((client) => `<option value="${client.id}">${escapeHtml(client.name)} - ${escapeHtml(client.concern || "General")}</option>`).join("");
  $("#aiClient").innerHTML = options;
  $("#consultClient").innerHTML = options;
}

function renderClientCards() {
  $("#clientCards").innerHTML = filteredClients().map((client) => `
    <article class="client-card">
      <header>
        <div>
          <h2>${escapeHtml(client.name)}</h2>
          <div class="meta-line">${escapeHtml(client.phone || "")} · ${escapeHtml(client.email || "")}</div>
        </div>
        <span class="pill">${escapeHtml(client.status || "New")}</span>
      </header>
      <p>${escapeHtml(client.concern || "No concern captured.")}</p>
      <div class="meta-line">${escapeHtml(client.birthDate || "Birth date pending")} · ${escapeHtml(client.birthTime || "Time pending")} · ${escapeHtml(client.birthPlace || "Place pending")}</div>
      <div>
        <strong>Relationship score ${client.score || 0}</strong>
        <div class="score"><span style="width:${Math.min(client.score || 0, 100)}%"></span></div>
      </div>
    </article>
  `).join("");
}

function renderConsultations() {
  const byId = new Map(state.clients.map((client) => [client.id, client]));
  $("#consultationList").innerHTML = state.consultations.map((item) => {
    const client = byId.get(item.clientId);
    return `
      <article class="timeline-item">
        <div class="timeline-date">${escapeHtml(item.date)}<br>${escapeHtml(item.time)}</div>
        <div class="timeline-main">
          <strong>${escapeHtml(item.type)} · ${escapeHtml(client?.name || "Unknown client")}</strong>
          <span class="meta-line">${escapeHtml(item.pandit)} · ${escapeHtml(item.notes || "")}</span>
        </div>
        <span class="pill">${money.format(Number(item.fee || 0))}</span>
      </article>
    `;
  }).join("");
}

function renderTraining() {
  $("#trainingList").innerHTML = state.training.map((item) => `
    <article class="knowledge-item">
      <div>
        <span class="pill">${escapeHtml(item.category)}</span>
      </div>
      <h2>${escapeHtml(item.title)}</h2>
      <p>${escapeHtml(item.content)}</p>
    </article>
  `).join("");
}

function renderAll() {
  renderMetrics();
  renderClientRows();
  renderSelectors();
  renderClientCards();
  renderConsultations();
  renderTraining();
}

async function loadData() {
  const data = await api("/api/bootstrap");
  Object.assign(state, data);
  renderAll();
}

function switchView(viewId) {
  $$(".view").forEach((view) => view.classList.toggle("active", view.id === viewId));
  $$(".nav-list button").forEach((button) => button.classList.toggle("active", button.dataset.view === viewId));
}

function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function bindEvents() {
  $$(".nav-list button").forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.view));
  });

  $$("[data-view-jump]").forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.viewJump));
  });

  $("#refreshButton").addEventListener("click", async () => {
    await loadData();
    toast("CRM data refreshed");
  });

  $("#searchInput").addEventListener("input", (event) => {
    state.query = event.target.value;
    renderClientRows();
    renderClientCards();
  });

  $("#clientForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector("button[type='submit']");
    button.disabled = true;
    button.textContent = "Creating...";
    try {
      await api("/api/clients", {
        method: "POST",
        body: JSON.stringify(formData(form))
      });
      form.reset();
      await loadData();
      toast("Client profile created");
    } catch (error) {
      toast(error.message);
    } finally {
      button.disabled = false;
      button.textContent = "Create Client";
    }
  });

  $("#consultationForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector("button[type='submit']");
    button.disabled = true;
    button.textContent = "Booking...";
    try {
      const payload = formData(form);
      payload.fee = Number(payload.fee || 0);
      await api("/api/consultations", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      form.reset();
      await loadData();
      toast("Consultation booked");
    } catch (error) {
      toast(error.message);
    } finally {
      button.disabled = false;
      button.textContent = "Book Slot";
    }
  });

  $("#trainingForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector("button[type='submit']");
    button.disabled = true;
    button.textContent = "Adding...";
    try {
      await api("/api/training", {
        method: "POST",
        body: JSON.stringify(formData(form))
      });
      form.reset();
      await loadData();
      toast("AI training knowledge added");
    } catch (error) {
      toast(error.message);
    } finally {
      button.disabled = false;
      button.textContent = "Add Training";
    }
  });

  $("#askAiButton").addEventListener("click", async () => {
    const button = $("#askAiButton");
    const output = $("#aiOutput");
    button.disabled = true;
    button.textContent = "Generating...";
    output.textContent = "Reading CRM context and training knowledge...";
    try {
      const result = await api("/api/ai/insight", {
        method: "POST",
        body: JSON.stringify({
          clientId: $("#aiClient").value,
          question: $("#aiQuestion").value
        })
      });
      output.textContent = `${result.source === "gemini" ? "Gemini AI" : "Local AI"}\n\n${result.text}`;
      if (result.warning) toast("Gemini failed, local AI fallback used");
    } catch (error) {
      output.textContent = error.message;
    } finally {
      button.disabled = false;
      button.textContent = "Generate AI Guidance";
    }
  });

  window.addEventListener("keydown", (event) => {
    if (event.target.matches("input, textarea, select")) return;
    const map = { 1: "dashboard", 2: "clients", 3: "consultations", 4: "training" };
    if (map[event.key]) switchView(map[event.key]);
  });
}

bindEvents();
loadData().catch((error) => {
  toast(error.message);
});
