import { useEffect, useMemo, useState } from "react";

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0
});

const emptyClient = {
  name: "",
  phone: "",
  email: "",
  birthDate: "",
  birthTime: "",
  birthPlace: "",
  concern: "",
  segment: "Standard"
};

const emptyConsultation = {
  clientId: "",
  type: "Kundli Reading",
  date: "",
  time: "",
  pandit: "Acharya Dev",
  fee: 2500,
  notes: ""
};

const emptyTraining = {
  title: "",
  category: "",
  content: ""
};

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}

export default function App() {
  const [activeView, setActiveView] = useState("dashboard");
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState("");
  const [loading, setLoading] = useState(true);
  const [clients, setClients] = useState([]);
  const [consultations, setConsultations] = useState([]);
  const [training, setTraining] = useState([]);
  const [stats, setStats] = useState({});
  const [clientForm, setClientForm] = useState(emptyClient);
  const [consultForm, setConsultForm] = useState(emptyConsultation);
  const [trainingForm, setTrainingForm] = useState(emptyTraining);
  const [aiClientId, setAiClientId] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [aiQuestion, setAiQuestion] = useState("Prepare a premium consultation plan with next best action.");
  const [aiOutput, setAiOutput] = useState("Select a client and generate guidance.");
  const [aiLoading, setAiLoading] = useState(false);

  const showToast = (message) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  };

  const loadData = async () => {
    const data = await api("/api/bootstrap");
    setClients(data.clients || []);
    setConsultations(data.consultations || []);
    setTraining(data.training || []);
    setStats(data.stats || {});
    setAiClientId((current) => current || data.clients?.[0]?.id || "");
    setSelectedCustomerId((current) => current || data.clients?.[0]?.id || "");
    setConsultForm((current) => ({ ...current, clientId: current.clientId || data.clients?.[0]?.id || "" }));
    setLoading(false);
  };

  useEffect(() => {
    loadData().catch((error) => {
      setLoading(false);
      showToast(error.message);
    });
  }, []);

  useEffect(() => {
    const onKey = (event) => {
      if (event.target.matches("input, textarea, select")) return;
      const map = { 1: "dashboard", 2: "customers", 3: "clients", 4: "consultations", 5: "training" };
      if (map[event.key]) setActiveView(map[event.key]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const filteredClients = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return clients;
    return clients.filter((client) =>
      [client.name, client.phone, client.email, client.birthPlace, client.concern, client.segment, client.status]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(search))
    );
  }, [clients, query]);

  const clientsById = useMemo(() => new Map(clients.map((client) => [client.id, client])), [clients]);

  const createClient = async (event) => {
    event.preventDefault();
    const client = await api("/api/clients", {
      method: "POST",
      body: JSON.stringify(clientForm)
    });
    setClients((items) => [client, ...items]);
    setClientForm(emptyClient);
    setAiClientId(client.id);
    setSelectedCustomerId(client.id);
    setConsultForm((current) => ({ ...current, clientId: client.id }));
    showToast("Client profile created");
  };

  const createConsultation = async (event) => {
    event.preventDefault();
    const consultation = await api("/api/consultations", {
      method: "POST",
      body: JSON.stringify({ ...consultForm, fee: Number(consultForm.fee || 0) })
    });
    setConsultations((items) => [consultation, ...items]);
    setConsultForm({ ...emptyConsultation, clientId: clients[0]?.id || "" });
    showToast("Consultation booked");
  };

  const createTraining = async (event) => {
    event.preventDefault();
    const item = await api("/api/training", {
      method: "POST",
      body: JSON.stringify(trainingForm)
    });
    setTraining((items) => [item, ...items]);
    setTrainingForm(emptyTraining);
    showToast("AI training knowledge added");
  };

  const askAi = async () => {
    setAiLoading(true);
    setAiOutput("Reading CRM context and training knowledge...");
    try {
      const result = await api("/api/ai/insight", {
        method: "POST",
        body: JSON.stringify({ clientId: aiClientId, question: aiQuestion })
      });
      setAiOutput(`${result.source === "gemini" ? "Gemini AI" : "Local AI"}\n\n${result.text}`);
      if (result.warning) showToast("Gemini failed, local AI fallback used");
    } catch (error) {
      setAiOutput(error.message);
    } finally {
      setAiLoading(false);
    }
  };

  const updateClientForm = (field, value) => setClientForm((current) => ({ ...current, [field]: value }));
  const updateConsultForm = (field, value) => setConsultForm((current) => ({ ...current, [field]: value }));
  const updateTrainingForm = (field, value) => setTrainingForm((current) => ({ ...current, [field]: value }));

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">HP</div>
          <div>
            <strong>Humara Pandit</strong>
            <span>Astrology CRM</span>
          </div>
        </div>
        <nav className="nav-list" aria-label="Primary">
          {[
            ["dashboard", "Dashboard", "1"],
            ["customers", "Customers", "2"],
            ["clients", "Leads", "3"],
            ["consultations", "Consultations", "4"],
            ["training", "Training Studio", "5"]
          ].map(([id, label, key]) => (
            <button key={id} className={activeView === id ? "active" : ""} onClick={() => setActiveView(id)}>
              <span>{label}</span>
              <kbd>{key}</kbd>
            </button>
          ))}
        </nav>
        <div className="sidebar-panel">
          <span className="eyebrow">AI Status</span>
          <strong>{stats.aiReady ? "Gemini connected" : "Local fallback active"}</strong>
          <p>Gemini-backed when your server has a valid key, with local CRM-trained fallback.</p>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div>
            <span className="eyebrow">Enterprise console</span>
            <h1>Astrology operations, client intelligence, and AI guidance</h1>
          </div>
          <div className="top-actions">
            <label className="search">
              <span>Search</span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder="Client, concern, city..." />
            </label>
            <button className="icon-button" onClick={() => loadData().then(() => showToast("CRM data refreshed"))} title="Refresh CRM data" aria-label="Refresh CRM data">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 0 1-15.4 6.4M3 12A9 9 0 0 1 18.4 5.6M18 2v5h-5M6 22v-5h5" /></svg>
            </button>
          </div>
        </header>

        {loading ? <section className="panel">Loading Humara Pandit CRM...</section> : null}

        {!loading && activeView === "dashboard" ? (
          <Dashboard
            stats={stats}
            clients={filteredClients}
            aiClientId={aiClientId}
            setAiClientId={setAiClientId}
            aiQuestion={aiQuestion}
            setAiQuestion={setAiQuestion}
            aiOutput={aiOutput}
            aiLoading={aiLoading}
            askAi={askAi}
            openCustomers={() => setActiveView("customers")}
          />
        ) : null}

        {!loading && activeView === "customers" ? (
          <CustomersView
            clients={filteredClients}
            allClients={clients}
            consultations={consultations}
            selectedCustomerId={selectedCustomerId}
            setSelectedCustomerId={setSelectedCustomerId}
            openBooking={(clientId) => {
              setConsultForm((current) => ({ ...current, clientId }));
              setActiveView("consultations");
            }}
            openAi={(clientId) => {
              setAiClientId(clientId);
              setActiveView("dashboard");
            }}
          />
        ) : null}

        {!loading && activeView === "clients" ? (
          <ClientsView
            clients={filteredClients}
            form={clientForm}
            updateForm={updateClientForm}
            onSubmit={createClient}
          />
        ) : null}

        {!loading && activeView === "consultations" ? (
          <ConsultationsView
            consultations={consultations}
            clients={clients}
            clientsById={clientsById}
            form={consultForm}
            updateForm={updateConsultForm}
            onSubmit={createConsultation}
          />
        ) : null}

        {!loading && activeView === "training" ? (
          <TrainingView
            training={training}
            form={trainingForm}
            updateForm={updateTrainingForm}
            onSubmit={createTraining}
          />
        ) : null}
      </main>

      <div className={`toast ${toast ? "show" : ""}`} role="status" aria-live="polite">{toast}</div>
    </div>
  );
}

function Dashboard({ stats, clients, aiClientId, setAiClientId, aiQuestion, setAiQuestion, aiOutput, aiLoading, askAi, openCustomers }) {
  return (
    <section>
      <div className="metric-grid">
        <Metric label="Booked Revenue" value={money.format(stats.revenue || 0)} note="Across active consultations" />
        <Metric label="Active Clients" value={stats.activeClients ?? 0} note="Relationship pipeline" />
        <Metric label="Open Tasks" value={stats.pendingTasks ?? 0} note="Team follow-ups" />
        <Metric label="Satisfaction" value={`${stats.satisfaction || 0}%`} note="Post-call quality score" />
      </div>
      <div className="dashboard-grid">
        <section className="panel wide">
          <div className="panel-header">
            <div>
              <span className="eyebrow">Live pipeline</span>
              <h2>Client Command Center</h2>
            </div>
            <button className="ghost-button" onClick={openCustomers}>Open customers</button>
          </div>
          <ClientTable clients={clients} />
        </section>
        <section className="panel">
          <div className="panel-header">
            <div>
              <span className="eyebrow">Assistant</span>
              <h2>AI Consultation Desk</h2>
            </div>
          </div>
          <label className="field">
            <span>Client</span>
            <select value={aiClientId} onChange={(event) => setAiClientId(event.target.value)}>
              {clients.map((client) => <option key={client.id} value={client.id}>{client.name} - {client.concern || "General"}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Question</span>
            <textarea value={aiQuestion} onChange={(event) => setAiQuestion(event.target.value)} rows="4" />
          </label>
          <button className="primary-button" onClick={askAi} disabled={aiLoading}>{aiLoading ? "Generating..." : "Generate AI Guidance"}</button>
          <div className="ai-output">{aiOutput}</div>
        </section>
      </div>
    </section>
  );
}

function Metric({ label, value, note }) {
  return (
    <article className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </article>
  );
}

function ClientTable({ clients }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Client</th>
            <th>Concern</th>
            <th>Segment</th>
            <th>Status</th>
            <th>Score</th>
          </tr>
        </thead>
        <tbody>
          {clients.map((client) => (
            <tr key={client.id}>
              <td><div className="person"><strong>{client.name}</strong><span>{client.phone}</span></div></td>
              <td>{client.concern}</td>
              <td><span className="pill">{client.segment || "Standard"}</span></td>
              <td>{client.status || "New"}</td>
              <td><strong>{client.score || 0}</strong><div className="score"><span style={{ width: `${Math.min(client.score || 0, 100)}%` }} /></div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ClientsView({ clients, form, updateForm, onSubmit }) {
  return (
    <section className="split-grid">
      <section className="panel">
        <div className="panel-header"><div><span className="eyebrow">New relationship</span><h2>Add Client</h2></div></div>
        <form className="stack-form" onSubmit={onSubmit}>
          <Field label="Name" value={form.name} onChange={(value) => updateForm("name", value)} required placeholder="Client name" />
          <Field label="Phone" value={form.phone} onChange={(value) => updateForm("phone", value)} required placeholder="+91..." />
          <Field label="Email" type="email" value={form.email} onChange={(value) => updateForm("email", value)} placeholder="client@example.com" />
          <div className="two-col">
            <Field label="Birth date" type="date" value={form.birthDate} onChange={(value) => updateForm("birthDate", value)} />
            <Field label="Birth time" type="time" value={form.birthTime} onChange={(value) => updateForm("birthTime", value)} />
          </div>
          <Field label="Birth place" value={form.birthPlace} onChange={(value) => updateForm("birthPlace", value)} placeholder="City, country" />
          <TextField label="Primary concern" value={form.concern} onChange={(value) => updateForm("concern", value)} required rows="3" placeholder="Marriage, career, health, business..." />
          <label className="field"><span>Segment</span><select value={form.segment} onChange={(event) => updateForm("segment", event.target.value)}><option>Standard</option><option>Premium</option><option>Enterprise</option></select></label>
          <button className="primary-button" type="submit">Create Client</button>
        </form>
      </section>
      <section className="panel wide">
        <div className="panel-header"><div><span className="eyebrow">Profiles</span><h2>Client Directory</h2></div></div>
        <div className="card-grid">
          {clients.map((client) => (
            <article className="client-card" key={client.id}>
              <header>
                <div><h2>{client.name}</h2><div className="meta-line">{client.phone} · {client.email}</div></div>
                <span className="pill">{client.status || "New"}</span>
              </header>
              <p>{client.concern || "No concern captured."}</p>
              <div className="meta-line">{client.birthDate || "Birth date pending"} · {client.birthTime || "Time pending"} · {client.birthPlace || "Place pending"}</div>
              <div><strong>Relationship score {client.score || 0}</strong><div className="score"><span style={{ width: `${Math.min(client.score || 0, 100)}%` }} /></div></div>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}

function CustomersView({ clients, allClients, consultations, selectedCustomerId, setSelectedCustomerId, openBooking, openAi }) {
  const selected = clients.find((client) => client.id === selectedCustomerId) || clients[0] || allClients[0];

  if (!selected) {
    return <section className="panel">No customers found.</section>;
  }

  const customerConsultations = consultations.filter((item) => item.clientId === selected.id);
  const lifetimeValue = customerConsultations.reduce((sum, item) => sum + Number(item.fee || 0), 0);
  const nextConsultation = customerConsultations[0];
  const profileFields = [selected.name, selected.phone, selected.email, selected.birthDate, selected.birthTime, selected.birthPlace, selected.concern];
  const completionPercent = Math.round((profileFields.filter(Boolean).length / profileFields.length) * 100);
  const relationshipStage = selected.segment === "Enterprise" ? "Family account" : selected.segment === "Premium" ? "High-touch customer" : "Growth customer";
  const concern = (selected.concern || "").toLowerCase();
  const serviceFit = concern.includes("marriage")
    ? "Kundli Matching + family follow-up"
    : concern.includes("business")
      ? "Business Muhurat + quarterly guidance"
      : concern.includes("career")
        ? "Career Reading + 30-day check-in"
        : "Kundli Reading + remedy planning";

  return (
    <section className="customer-page">
      <section className="panel customer-list-panel">
        <div className="panel-header">
          <div>
            <span className="eyebrow">Customer 360</span>
            <h2>Customer Accounts</h2>
          </div>
        </div>
        <div className="customer-list">
          {clients.map((client) => (
            <button
              className={`customer-list-item ${client.id === selected.id ? "active" : ""}`}
              key={client.id}
              onClick={() => setSelectedCustomerId(client.id)}
            >
              <span className="avatar">{client.name?.slice(0, 2).toUpperCase() || "HP"}</span>
              <span>
                <strong>{client.name}</strong>
                <small>{client.segment || "Standard"} / {client.status || "New"}</small>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="customer-main">
        <div className="customer-hero panel">
          <div className="customer-identity">
            <div className="avatar large">{selected.name?.slice(0, 2).toUpperCase()}</div>
            <div>
              <span className="eyebrow">{relationshipStage}</span>
              <h2>{selected.name}</h2>
              <p>{selected.concern}</p>
              <div className="customer-tags">
                <span className="pill">{selected.segment || "Standard"}</span>
                <span className="pill">{selected.status || "New"}</span>
                <span className="pill">Score {selected.score || 0}</span>
              </div>
            </div>
          </div>
          <div className="customer-actions">
            <button className="primary-button" onClick={() => openBooking(selected.id)}>Book Consultation</button>
            <button className="ghost-button" onClick={() => openAi(selected.id)}>Ask AI</button>
          </div>
        </div>

        <div className="customer-metrics">
          <Metric label="Lifetime Value" value={money.format(lifetimeValue)} note="Recorded consultation revenue" />
          <Metric label="Consultations" value={customerConsultations.length} note="Total booked services" />
          <Metric label="Profile Health" value={`${completionPercent}%`} note="Birth and contact completeness" />
          <Metric label="Next Step" value={nextConsultation ? nextConsultation.status : "Plan"} note={nextConsultation ? `${nextConsultation.date} at ${nextConsultation.time}` : "Create first booking"} />
        </div>

        <div className="customer-detail-grid">
          <section className="panel">
            <div className="panel-header">
              <div>
                <span className="eyebrow">Profile</span>
                <h2>Birth & Contact Details</h2>
              </div>
            </div>
            <div className="detail-list">
              <Detail label="Phone" value={selected.phone} />
              <Detail label="Email" value={selected.email || "Not captured"} />
              <Detail label="Birth Date" value={selected.birthDate || "Pending"} />
              <Detail label="Birth Time" value={selected.birthTime || "Pending"} />
              <Detail label="Birth Place" value={selected.birthPlace || "Pending"} />
              <Detail label="Last Contact" value={selected.lastContact || "Pending"} />
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <span className="eyebrow">Personalization</span>
                <h2>Recommended Care Plan</h2>
              </div>
            </div>
            <div className="care-plan">
              <strong>{serviceFit}</strong>
              <p>Keep the tone reassuring, verify exact birth details before reading, and follow up with a short written summary after the consultation.</p>
              <div className="next-action">
                <span>Priority action</span>
                <strong>{completionPercent < 100 ? "Complete profile before consultation" : "Send premium preparation checklist"}</strong>
              </div>
            </div>
          </section>
        </div>

        <section className="panel">
          <div className="panel-header">
            <div>
              <span className="eyebrow">History</span>
              <h2>Consultation Timeline</h2>
            </div>
          </div>
          <div className="timeline">
            {customerConsultations.length ? customerConsultations.map((item) => (
              <article className="timeline-item" key={item.id}>
                <div className="timeline-date">{item.date}<br />{item.time}</div>
                <div className="timeline-main">
                  <strong>{item.type}</strong>
                  <span className="meta-line">{item.pandit} / {item.notes || "No preparation notes"}</span>
                </div>
                <span className="pill">{money.format(Number(item.fee || 0))}</span>
              </article>
            )) : (
              <article className="timeline-item">
                <div className="timeline-date">New</div>
                <div className="timeline-main">
                  <strong>No consultations yet</strong>
                  <span className="meta-line">Book the first session to start the customer history.</span>
                </div>
                <button className="ghost-button" onClick={() => openBooking(selected.id)}>Book</button>
              </article>
            )}
          </div>
        </section>
      </section>
    </section>
  );
}

function Detail({ label, value }) {
  return (
    <div className="detail-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function ConsultationsView({ consultations, clients, clientsById, form, updateForm, onSubmit }) {
  return (
    <section className="split-grid">
      <section className="panel">
        <div className="panel-header"><div><span className="eyebrow">Schedule</span><h2>Book Consultation</h2></div></div>
        <form className="stack-form" onSubmit={onSubmit}>
          <label className="field"><span>Client</span><select value={form.clientId} onChange={(event) => updateForm("clientId", event.target.value)}>{clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select></label>
          <label className="field"><span>Service</span><select value={form.type} onChange={(event) => updateForm("type", event.target.value)}><option>Kundli Reading</option><option>Kundli Matching</option><option>Career Reading</option><option>Business Muhurat</option><option>Remedy Planning</option></select></label>
          <div className="two-col">
            <Field label="Date" type="date" value={form.date} onChange={(value) => updateForm("date", value)} required />
            <Field label="Time" type="time" value={form.time} onChange={(value) => updateForm("time", value)} required />
          </div>
          <label className="field"><span>Pandit</span><select value={form.pandit} onChange={(event) => updateForm("pandit", event.target.value)}><option>Acharya Dev</option><option>Acharya Kavya</option><option>Acharya Naman</option></select></label>
          <Field label="Fee" type="number" value={form.fee} onChange={(value) => updateForm("fee", value)} />
          <TextField label="Notes" value={form.notes} onChange={(value) => updateForm("notes", value)} rows="3" placeholder="Preparation notes" />
          <button className="primary-button" type="submit">Book Slot</button>
        </form>
      </section>
      <section className="panel wide">
        <div className="panel-header"><div><span className="eyebrow">Calendar</span><h2>Upcoming Consultations</h2></div></div>
        <div className="timeline">
          {consultations.map((item) => {
            const client = clientsById.get(item.clientId);
            return (
              <article className="timeline-item" key={item.id}>
                <div className="timeline-date">{item.date}<br />{item.time}</div>
                <div className="timeline-main"><strong>{item.type} · {client?.name || "Unknown client"}</strong><span className="meta-line">{item.pandit} · {item.notes}</span></div>
                <span className="pill">{money.format(Number(item.fee || 0))}</span>
              </article>
            );
          })}
        </div>
      </section>
    </section>
  );
}

function TrainingView({ training, form, updateForm, onSubmit }) {
  return (
    <section className="split-grid">
      <section className="panel">
        <div className="panel-header"><div><span className="eyebrow">Self training</span><h2>Teach the AI</h2></div></div>
        <form className="stack-form" onSubmit={onSubmit}>
          <Field label="Title" value={form.title} onChange={(value) => updateForm("title", value)} required placeholder="Policy or knowledge title" />
          <Field label="Category" value={form.category} onChange={(value) => updateForm("category", value)} required placeholder="Remedies, Sales, Brand..." />
          <TextField label="Knowledge" value={form.content} onChange={(value) => updateForm("content", value)} required rows="7" placeholder="Write the rule, remedy style, pricing guideline, or consultation process..." />
          <button className="primary-button" type="submit">Add Training</button>
        </form>
      </section>
      <section className="panel wide">
        <div className="panel-header"><div><span className="eyebrow">Knowledge base</span><h2>AI Training Library</h2></div></div>
        <div className="knowledge-list">
          {training.map((item) => (
            <article className="knowledge-item" key={item.id}>
              <div><span className="pill">{item.category}</span></div>
              <h2>{item.title}</h2>
              <p>{item.content}</p>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}

function Field({ label, value, onChange, type = "text", ...props }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type={type} value={value} onChange={(event) => onChange(event.target.value)} {...props} />
    </label>
  );
}

function TextField({ label, value, onChange, ...props }) {
  return (
    <label className="field">
      <span>{label}</span>
      <textarea value={value} onChange={(event) => onChange(event.target.value)} {...props} />
    </label>
  );
}
