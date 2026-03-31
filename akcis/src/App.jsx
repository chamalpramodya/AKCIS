import { useState, useEffect, useRef, useCallback } from "react";

// ─── Helpers ────────────────────────────────────────────────────────────────
const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const now = () => new Date().toLocaleString("en-US", { month: "short", day: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);

async function callClaude(messages, systemPrompt, maxTokens = 2000) {
  const res = await fetch("http://localhost:3001/api/claude", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: maxTokens,
      system: systemPrompt,
      messages,
    }),
  });
  const data = await res.json();
  return data.content?.map(b => b.text || "").join("") || "";
}

function parseJSON(text) {
  try {
    const clean = text.replace(/```json|```/g, "").trim();
    return JSON.parse(clean);
  } catch {
    return null;
  }
}

// ─── STORAGE (in-memory for artifact) ────────────────────────────────────────
const DB = {
  cases: [],
  notes: [],
  folders: ["General", "VoIP / SIP", "Networking", "Security", "Hardware", "Software"],
  chatHistory: [],
};

// ─── ICONS (inline SVG) ──────────────────────────────────────────────────────
const Icon = ({ name, size = 18, cls = "" }) => {
  const icons = {
    cases: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>,
    notes: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>,
    search: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>,
    chat: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"/>,
    plus: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/>,
    send: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"/>,
    tag: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A2 2 0 013 12V7a4 4 0 014-4z"/>,
    clock: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>,
    folder: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 7a2 2 0 012-2h4l2 2h6a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"/>,
    check: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7"/>,
    spark: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M13 10V3L4 14h7v7l9-11h-7z"/>,
    eye: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>,
    back: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18"/>,
    logo: <><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/></>,
    trash: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" className={cls}>
      {icons[name]}
    </svg>
  );
};

// ─── LOADING SKELETON ────────────────────────────────────────────────────────
const Skeleton = ({ lines = 3 }) => (
  <div className="animate-pulse space-y-2 mt-2">
    {Array.from({ length: lines }).map((_, i) => (
      <div key={i} className="h-3 rounded" style={{ background: "var(--surface2)", width: `${70 + Math.random() * 25}%` }} />
    ))}
  </div>
);

// ─── STATUS BADGE ────────────────────────────────────────────────────────────
const Badge = ({ label, color = "accent" }) => {
  const colors = {
    accent: { bg: "rgba(0,229,160,0.12)", border: "rgba(0,229,160,0.35)", text: "#00e5a0" },
    yellow: { bg: "rgba(255,200,0,0.12)", border: "rgba(255,200,0,0.35)", text: "#ffc800" },
    blue: { bg: "rgba(64,144,255,0.12)", border: "rgba(64,144,255,0.35)", text: "#4090ff" },
    red: { bg: "rgba(255,80,80,0.12)", border: "rgba(255,80,80,0.35)", text: "#ff5050" },
  };
  const c = colors[color] || colors.accent;
  return (
    <span style={{ background: c.bg, border: `1px solid ${c.border}`, color: c.text, borderRadius: 4, padding: "2px 8px", fontSize: 11, fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase" }}>
      {label}
    </span>
  );
};

// ─── CASE MANAGER ───────────────────────────────────────────────────────────
function CaseManager({ cases, setCases }) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(null);
  const [updateInput, setUpdateInput] = useState("");
  const [updating, setUpdating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const textRef = useRef(null);

  const deleteCase = async (c, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm(`Delete ${c.id}? This cannot be undone.`)) return;
    setDeleting(true);
    try {
      const res = await fetch(`http://localhost:3001/api/cases/${c.uid}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('delete failed');
      setCases(prev => prev.filter(x => x.uid !== c.uid));
      if (selected?.uid === c.uid) setSelected(null);
    } catch {
      alert('Delete failed. Try again.');
    } finally {
      setDeleting(false);
    }
  };

  const processCase = async () => {
    if (!input.trim()) return;
    setLoading(true);
    try {
      const sys = `/no_think You are an AI case management system for technical support engineers. Parse input and return ONLY valid JSON with this schema:
{
  "isNew": boolean,
  "matchKeywords": ["keyword1", "keyword2"],
  "customer": "extracted customer name or 'Unknown'",
  "contact": "contact person or 'Unknown'",
  "method": "Phone/Email/Chat/Ticket/Unknown",
  "issue": "one-line issue summary",
  "severity": "Critical/High/Medium/Low",
  "observations": ["bullet 1", "bullet 2"],
  "troubleshootingActions": ["action 1", "action 2"],
  "tacSupport": ["tac step 1"] or [],
  "resolution": "resolution text or 'Pending'",
  "conclusion": "conclusion or 'Ongoing'",
  "tags": ["tag1","tag2","tag3"],
  "status": "Open/In Progress/Resolved"
}`;
      const raw = await callClaude([{ role: "user", content: input }], sys, 2000);
      const data = parseJSON(raw);
      if (!data) throw new Error("parse fail");

      const newCase = {
        id: `CASE-${String(cases.length + 1).padStart(4, "0")}`,
        uid: uid(),
        createdAt: now(),
        updatedAt: now(),
        timeline: [{ ts: now(), content: input, action: "Created" }],
        ...data,
      };
      try {
        const res = await fetch("http://localhost:3001/api/cases", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(newCase)
        });
        if (!res.ok) throw new Error('save failed');
        const savedCase = await res.json();
        setCases(prev => [savedCase, ...prev]);
        setSelected(savedCase);
      } catch (error) {
        alert("Failed to save case to database!");
        return;
      }
      setInput("");
    } catch {
      alert("AI parsing failed. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const updateCase = async () => {
    if (!updateInput.trim() || !selected) return;
    setUpdating(true);
    try {
      const sys = `/no_think You are updating an existing technical support case. Given the original case and new update text, return ONLY valid JSON with updated fields. Keep all original data but update relevant fields and add new observations/actions. Return same schema as original.`;
      const prompt = `Original Case: ${JSON.stringify(selected)}\n\nNew Update: ${updateInput}`;
      const raw = await callClaude([{ role: "user", content: prompt }], sys, 2000);
      const data = parseJSON(raw);
      if (!data) throw new Error("parse fail");

      const updated = {
        ...selected,
        ...data,
        id: selected.id,
        uid: selected.uid,
        createdAt: selected.createdAt,
        updatedAt: now(),
        timeline: [...selected.timeline, { ts: now(), content: updateInput, action: "Updated" }],
      };
      const res = await fetch(`http://localhost:3001/api/cases/${selected.uid}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated),
      });
      if (!res.ok) throw new Error('update failed');
      const savedCase = await res.json();
      setCases(prev => prev.map(c => c.uid === selected.uid ? savedCase : c));
      setSelected(savedCase);
      setUpdateInput("");
    } catch {
      alert("Update failed. Try again.");
    } finally {
      setUpdating(false);
    }
  };

  if (selected) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20, height: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <button onClick={() => setSelected(null)} style={{ background: "var(--surface2)", border: "none", borderRadius: 8, padding: "6px 12px", color: "var(--text2)", cursor: "pointer", display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
          <Icon name="back" size={14} /> Back
        </button>
        <span style={{ color: "var(--accent)", fontFamily: "var(--mono)", fontSize: 13 }}>{selected.id}</span>
        <Badge label={selected.status} color={selected.status === "Resolved" ? "accent" : selected.status === "Critical" ? "red" : "yellow"} />
        <Badge label={selected.severity} color={selected.severity === "Critical" ? "red" : selected.severity === "High" ? "yellow" : "blue"} />
        <span style={{ marginLeft: "auto", color: "var(--text3)", fontSize: 12 }}>{selected.updatedAt}</span>
        <button onClick={(e) => deleteCase(selected, e)} disabled={deleting} style={{ background: "rgba(255,80,80,0.12)", border: "1px solid rgba(255,80,80,0.3)", borderRadius: 8, padding: "6px 12px", color: "#ff5050", cursor: "pointer", display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
          <Icon name="trash" size={14} /> Delete
        </button>
      </div>

      <div style={{ background: "var(--surface1)", borderRadius: 12, padding: 20, border: "1px solid var(--border)" }}>
        <h2 style={{ margin: "0 0 12px", fontSize: 18, color: "var(--text1)" }}>{selected.issue}</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12, marginBottom: 16 }}>
          {[["Customer", selected.customer], ["Contact", selected.contact], ["Method", selected.method]].map(([k, v]) => (
            <div key={k} style={{ background: "var(--surface2)", borderRadius: 8, padding: "10px 14px" }}>
              <div style={{ fontSize: 10, color: "var(--text3)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>{k}</div>
              <div style={{ fontSize: 14, color: "var(--text1)", fontWeight: 500 }}>{v}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {selected.tags?.map(t => <Badge key={t} label={t} color="blue" />)}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, flex: 1, overflow: "auto" }}>
        {[
          ["Observations", selected.observations],
          ["Troubleshooting Actions", selected.troubleshootingActions],
          ["TAC Support", selected.tacSupport],
          ["Resolution", [selected.resolution]],
        ].map(([title, items]) => (
          <div key={title} style={{ background: "var(--surface1)", borderRadius: 12, padding: 18, border: "1px solid var(--border)" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 12 }}>{title}</div>
            {Array.isArray(items) && items.length > 0 ? items.map((item, i) => (
              <div key={i} style={{ display: "flex", gap: 10, marginBottom: 8, fontSize: 13, color: "var(--text2)", alignItems: "flex-start" }}>
                <span style={{ color: "var(--accent)", marginTop: 2, flexShrink: 0 }}>▸</span>
                <span>{item}</span>
              </div>
            )) : <span style={{ color: "var(--text3)", fontSize: 13 }}>—</span>}
          </div>
        ))}
      </div>

      {/* Timeline */}
      <div style={{ background: "var(--surface1)", borderRadius: 12, padding: 18, border: "1px solid var(--border)" }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 14, display: "flex", alignItems: "center", gap: 6 }}>
          <Icon name="clock" size={13} /> Timeline
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, maxHeight: 150, overflow: "auto" }}>
          {selected.timeline.map((entry, i) => (
            <div key={i} style={{ display: "flex", gap: 12, fontSize: 13 }}>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, flexShrink: 0 }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: i === 0 ? "var(--accent)" : "var(--border)", border: "2px solid var(--surface1)" }} />
                {i < selected.timeline.length - 1 && <div style={{ width: 2, flex: 1, background: "var(--border)" }} />}
              </div>
              <div style={{ paddingBottom: 8 }}>
                <span style={{ color: "var(--accent)", fontWeight: 600 }}>{entry.action}</span>
                <span style={{ color: "var(--text3)", margin: "0 8px" }}>·</span>
                <span style={{ color: "var(--text3)" }}>{entry.ts}</span>
                <div style={{ color: "var(--text2)", marginTop: 2, fontSize: 12, opacity: 0.8 }}>{entry.content.slice(0, 80)}{entry.content.length > 80 ? "…" : ""}</div>
              </div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 14, display: "flex", gap: 10 }}>
          <textarea
            value={updateInput}
            onChange={e => setUpdateInput(e.target.value)}
            placeholder="Add an update to this case…"
            rows={2}
            style={{ flex: 1, background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: 8, padding: "10px 12px", color: "var(--text1)", fontSize: 13, resize: "none", fontFamily: "inherit" }}
          />
          <button onClick={updateCase} disabled={updating || !updateInput.trim()} style={{ background: "var(--accent)", border: "none", borderRadius: 8, padding: "0 18px", cursor: "pointer", color: "#000", fontWeight: 700, fontSize: 13, opacity: updating ? 0.6 : 1 }}>
            {updating ? "…" : "Update"}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={{ background: "var(--surface1)", borderRadius: 14, padding: 20, border: "1px solid var(--border)" }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 12, display: "flex", gap: 6, alignItems: "center" }}>
          <Icon name="spark" size={13} /> AI Case Intake
        </div>
        <textarea
          ref={textRef}
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder={"Describe the technical issue in natural language...\n\nExample: Customer cannot register SIP phone, tried reset and firmware update, still failing with 401 error..."}
          rows={6}
          style={{ width: "100%", background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: 10, padding: "14px 16px", color: "var(--text1)", fontSize: 14, resize: "none", fontFamily: "inherit", boxSizing: "border-box" }}
        />
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 10 }}>
          <button onClick={processCase} disabled={loading || !input.trim()} style={{ background: loading ? "var(--surface2)" : "var(--accent)", border: "none", borderRadius: 8, padding: "10px 24px", cursor: loading ? "not-allowed" : "pointer", color: loading ? "var(--text3)" : "#000", fontWeight: 700, fontSize: 14, transition: "all 0.2s", display: "flex", alignItems: "center", gap: 8 }}>
            <Icon name="spark" size={15} />
            {loading ? "Processing…" : "Process with AI"}
          </button>
        </div>
        {loading && <Skeleton lines={4} />}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ fontSize: 12, color: "var(--text3)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em" }}>
          {cases.length} Case{cases.length !== 1 ? "s" : ""}
        </div>
        {cases.length === 0 && (
          <div style={{ textAlign: "center", padding: "40px 20px", color: "var(--text3)", fontSize: 14 }}>
            No cases yet. Enter a technical issue above to get started.
          </div>
        )}
        {cases.map(c => (
          <div key={c.uid} onClick={() => setSelected(c)} style={{ background: "var(--surface1)", border: "1px solid var(--border)", borderRadius: 12, padding: "16px 18px", cursor: "pointer", transition: "border-color 0.2s, transform 0.1s" }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = "var(--accent)"; e.currentTarget.style.transform = "translateX(3px)"; }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--border)"; e.currentTarget.style.transform = "translateX(0)"; }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span style={{ fontFamily: "var(--mono)", fontSize: 12, color: "var(--accent)" }}>{c.id}</span>
                <Badge label={c.status} color={c.status === "Resolved" ? "accent" : "yellow"} />
                <Badge label={c.severity} color={c.severity === "Critical" ? "red" : c.severity === "High" ? "yellow" : "blue"} />
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 11, color: "var(--text3)" }}>{c.updatedAt}</span>
                <button onClick={(e) => deleteCase(c, e)} style={{ background: "transparent", border: "none", color: "var(--text3)", cursor: "pointer", padding: 4, borderRadius: 6, display: "flex", alignItems: "center" }}
                  onMouseEnter={e => e.currentTarget.style.color = "#ff5050"}
                  onMouseLeave={e => e.currentTarget.style.color = "var(--text3)"} title="Delete case">
                  <Icon name="trash" size={14} />
                </button>
              </div>
            </div>
            <div style={{ fontWeight: 600, color: "var(--text1)", fontSize: 14, marginBottom: 6 }}>{c.issue}</div>
            <div style={{ fontSize: 12, color: "var(--text2)", marginBottom: 8 }}>
              <span style={{ color: "var(--text3)" }}>Customer:</span> {c.customer} · <span style={{ color: "var(--text3)" }}>Via:</span> {c.method}
            </div>
            <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
              {c.tags?.slice(0, 4).map(t => <Badge key={t} label={t} color="blue" />)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── NOTE TAKER ──────────────────────────────────────────────────────────────
function NoteTaker({ notes, setNotes, folders, setFolders }) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [manualFolder, setManualFolder] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeFolder, setActiveFolder] = useState("All");
  const [selected, setSelected] = useState(null);

  const deleteNote = async (n, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm(`Delete "${n.title}"? This cannot be undone.`)) return;
    try {
      const res = await fetch(`http://localhost:3001/api/notes/${n.uid}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('delete failed');
      setNotes(prev => prev.filter(x => x.uid !== n.uid));
      if (selected?.uid === n.uid) setSelected(null);
    } catch {
      alert('Delete failed. Try again.');
    }
  };

  const processNote = async () => {
    if (!title.trim() || !content.trim()) return;
    setLoading(true);
    try {
      const sys = `/no_think You are an AI knowledge organizer. Parse a note and return ONLY valid JSON:
{
  "folder": "best matching folder from: ${folders.join(", ")} — or create a new folder name",
  "isNewFolder": boolean,
  "summary": "2-3 sentence summary",
  "tags": ["tag1", "tag2", "tag3", "tag4"],
  "keywords": ["kw1", "kw2", "kw3"],
  "hasCode": boolean,
  "codeLanguage": "language or null",
  "relatedTopics": ["topic1", "topic2"]
}`;
      const raw = await callClaude([{ role: "user", content: `Title: ${title}\n\n${content}` }], sys, 1500);
      const data = parseJSON(raw);
      if (!data) throw new Error("parse");

      const assignedFolder = manualFolder || data.folder || "General";
      if (!folders.includes(assignedFolder)) {
        setFolders(prev => [...prev, assignedFolder]);
      }

      const note = {
        uid: uid(),
        title,
        content,
        createdAt: now(),
        folder: assignedFolder,
        summary: data.summary,
        tags: data.tags || [],
        keywords: data.keywords || [],
        hasCode: data.hasCode,
        codeLanguage: data.codeLanguage,
        relatedTopics: data.relatedTopics || [],
      };
      try {
        const res = await fetch("http://localhost:3001/api/notes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(note)
        });
        if (!res.ok) throw new Error('save failed');
        const savedNote = await res.json();
        setNotes(prev => [savedNote, ...prev]);
        setSelected(savedNote);
      } catch (error) {
        alert("Failed to save to database!");
        return;
      }
      setTitle("");
      setContent("");
      setManualFolder("");
    } catch {
      alert("AI processing failed.");
    } finally {
      setLoading(false);
    }
  };

  const filtered = activeFolder === "All" ? notes : notes.filter(n => n.folder === activeFolder);

  if (selected) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <button onClick={() => setSelected(null)} style={{ background: "var(--surface2)", border: "none", borderRadius: 8, padding: "6px 12px", color: "var(--text2)", cursor: "pointer", display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
          <Icon name="back" size={14} /> Back
        </button>
        <span style={{ color: "var(--text3)", fontSize: 12 }}>{selected.folder}</span>
        <span style={{ color: "var(--text3)" }}>·</span>
        <span style={{ color: "var(--text3)", fontSize: 12 }}>{selected.createdAt}</span>
        <button onClick={(e) => deleteNote(selected, e)} style={{ marginLeft: "auto", background: "rgba(255,80,80,0.12)", border: "1px solid rgba(255,80,80,0.3)", borderRadius: 8, padding: "6px 12px", color: "#ff5050", cursor: "pointer", display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
          <Icon name="trash" size={14} /> Delete
        </button>
      </div>
      <h2 style={{ margin: 0, fontSize: 22, color: "var(--text1)" }}>{selected.title}</h2>
      <div style={{ background: "var(--surface1)", borderRadius: 12, padding: 18, border: "1px solid var(--border)" }}>
        <div style={{ fontSize: 11, color: "var(--accent)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>AI Summary</div>
        <p style={{ margin: 0, color: "var(--text2)", fontSize: 14, lineHeight: 1.7 }}>{selected.summary}</p>
      </div>
      <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
        {selected.tags?.map(t => <Badge key={t} label={t} color="blue" />)}
        {selected.keywords?.map(k => <Badge key={k} label={k} color="yellow" />)}
      </div>
      {selected.hasCode && <Badge label={`Code: ${selected.codeLanguage}`} color="red" />}
      <div style={{ background: "var(--surface1)", borderRadius: 12, padding: 20, border: "1px solid var(--border)", whiteSpace: "pre-wrap", color: "var(--text2)", fontSize: 14, lineHeight: 1.7, maxHeight: 400, overflow: "auto", fontFamily: selected.hasCode ? "var(--mono)" : "inherit" }}>
        {selected.content}
      </div>
    </div>
  );

  return (
    <div style={{ display: "flex", gap: 20, height: "100%" }}>
      {/* Folder sidebar */}
      <div style={{ width: 180, flexShrink: 0 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text3)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>Folders</div>
        {["All", ...folders].map(f => (
          <div key={f} onClick={() => setActiveFolder(f)} style={{ padding: "8px 12px", borderRadius: 8, cursor: "pointer", fontSize: 13, marginBottom: 4, background: activeFolder === f ? "rgba(0,229,160,0.1)" : "transparent", color: activeFolder === f ? "var(--accent)" : "var(--text2)", border: activeFolder === f ? "1px solid rgba(0,229,160,0.25)" : "1px solid transparent", display: "flex", alignItems: "center", gap: 8, transition: "all 0.15s" }}>
            <Icon name="folder" size={13} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f}</span>
            <span style={{ marginLeft: "auto", fontSize: 11, color: "var(--text3)" }}>{f === "All" ? notes.length : notes.filter(n => n.folder === f).length}</span>
          </div>
        ))}
      </div>

      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ background: "var(--surface1)", borderRadius: 14, padding: 20, border: "1px solid var(--border)" }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 14, display: "flex", gap: 6, alignItems: "center" }}>
            <Icon name="spark" size={13} /> New Note
          </div>
          <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Note title…" style={{ width: "100%", background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: 8, padding: "10px 14px", color: "var(--text1)", fontSize: 14, marginBottom: 10, boxSizing: "border-box", fontFamily: "inherit" }} />
          <textarea value={content} onChange={e => setContent(e.target.value)} placeholder="Write knowledge, steps, code snippets, solutions…" rows={5} style={{ width: "100%", background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: 10, padding: "12px 14px", color: "var(--text1)", fontSize: 14, resize: "none", fontFamily: "inherit", boxSizing: "border-box" }} />
          <div style={{ display: "flex", alignItems: "flex-end", gap: 10, marginTop: 10 }}>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: 11, color: "var(--text3)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4, display: "block" }}>Folder (optional — AI will suggest if blank)</label>
              {manualFolder === "__new__" ? (
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    autoFocus
                    placeholder="New folder name…"
                    onKeyDown={e => {
                      if (e.key === "Enter" && e.target.value.trim()) {
                        const name = e.target.value.trim();
                        if (!folders.includes(name)) setFolders(prev => [...prev, name]);
                        setManualFolder(name);
                      }
                      if (e.key === "Escape") setManualFolder("");
                    }}
                    onBlur={e => {
                      const name = e.target.value.trim();
                      if (name) {
                        if (!folders.includes(name)) setFolders(prev => [...prev, name]);
                        setManualFolder(name);
                      } else {
                        setManualFolder("");
                      }
                    }}
                    style={{ flex: 1, background: "var(--surface2)", border: "1px solid var(--accent)", borderRadius: 8, padding: "8px 12px", color: "var(--text1)", fontSize: 13, fontFamily: "inherit" }}
                  />
                  <button onClick={() => setManualFolder("")} style={{ background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 10px", color: "var(--text2)", cursor: "pointer", fontSize: 12 }}>Cancel</button>
                </div>
              ) : (
                <select value={manualFolder} onChange={e => setManualFolder(e.target.value)} style={{ width: "100%", background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px", color: manualFolder ? "var(--text1)" : "var(--text3)", fontSize: 13, fontFamily: "inherit" }}>
                  <option value="">Let AI decide</option>
                  {folders.map(f => <option key={f} value={f}>{f}</option>)}
                  <option value="__new__">+ Create new folder…</option>
                </select>
              )}
            </div>
            <button onClick={processNote} disabled={loading || !title.trim() || !content.trim()} style={{ background: loading ? "var(--surface2)" : "var(--accent)", border: "none", borderRadius: 8, padding: "10px 22px", cursor: loading ? "not-allowed" : "pointer", color: loading ? "var(--text3)" : "#000", fontWeight: 700, fontSize: 14, display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
              <Icon name="spark" size={15} />
              {loading ? "Organizing…" : "Save & Organize"}
            </button>
          </div>
          {loading && <Skeleton lines={3} />}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ fontSize: 12, color: "var(--text3)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em" }}>
            {filtered.length} Note{filtered.length !== 1 ? "s" : ""} {activeFolder !== "All" ? `in ${activeFolder}` : ""}
          </div>
          {filtered.length === 0 && <div style={{ textAlign: "center", padding: "30px 0", color: "var(--text3)", fontSize: 14 }}>No notes yet.</div>}
          {filtered.map(n => (
            <div key={n.uid} onClick={() => setSelected(n)} style={{ background: "var(--surface1)", border: "1px solid var(--border)", borderRadius: 12, padding: "16px 18px", cursor: "pointer", transition: "border-color 0.2s, transform 0.1s" }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = "var(--accent)"; e.currentTarget.style.transform = "translateX(3px)"; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--border)"; e.currentTarget.style.transform = "translateX(0)"; }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ fontWeight: 600, color: "var(--text1)", fontSize: 14 }}>{n.title}</span>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 11, color: "var(--text3)" }}>{n.createdAt}</span>
                  <button onClick={(e) => deleteNote(n, e)} style={{ background: "transparent", border: "none", color: "var(--text3)", cursor: "pointer", padding: 4, borderRadius: 6, display: "flex", alignItems: "center" }}
                    onMouseEnter={e => e.currentTarget.style.color = "#ff5050"}
                    onMouseLeave={e => e.currentTarget.style.color = "var(--text3)"} title="Delete note">
                    <Icon name="trash" size={14} />
                  </button>
                </div>
              </div>
              <div style={{ fontSize: 13, color: "var(--text2)", marginBottom: 8, lineHeight: 1.5 }}>{n.summary?.slice(0, 100)}…</div>
              <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                <Badge label={n.folder} color="accent" />
                {n.tags?.slice(0, 3).map(t => <Badge key={t} label={t} color="blue" />)}
                {n.hasCode && <Badge label={n.codeLanguage || "code"} color="red" />}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── SEARCH ──────────────────────────────────────────────────────────────────
function Search({ cases, notes }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);

  const doSearch = async () => {
    if (!query.trim()) return;
    setLoading(true);
    try {
      const allContent = [
        ...cases.map(c => ({ type: "case", id: c.id, title: c.issue, summary: `${c.customer} - ${c.observations?.join(". ")} ${c.resolution}`, tags: c.tags, status: c.status, severity: c.severity, uid: c.uid })),
        ...notes.map(n => ({ type: "note", title: n.title, summary: n.summary, tags: n.tags, folder: n.folder, uid: n.uid })),
      ];
      if (allContent.length === 0) { setResults([]); setLoading(false); return; }

      const sys = `You are a semantic search engine. Given a query and a list of items, return ONLY valid JSON array of matches ordered by relevance:
[{"uid":"...", "relevance": 0-100, "reason": "why it matches"}]
Only include items with relevance > 30.`;
      const raw = await callClaude([{ role: "user", content: `Query: ${query}\n\nItems: ${JSON.stringify(allContent)}` }], sys, 800);
      const ranked = parseJSON(raw);
      if (!ranked) { setResults([]); setLoading(false); return; }

      const enriched = ranked
        .map(r => {
          const c = cases.find(c => c.uid === r.uid);
          const n = notes.find(n => n.uid === r.uid);
          return { ...r, item: c || n, type: c ? "case" : "note" };
        })
        .filter(r => r.item);
      setResults(enriched);
    } catch { setResults([]); }
    finally { setLoading(false); }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={{ display: "flex", gap: 12 }}>
        <div style={{ flex: 1, position: "relative" }}>
          <div style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--text3)" }}>
            <Icon name="search" size={17} />
          </div>
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === "Enter" && doSearch()}
            placeholder="Search your knowledge base… (e.g. 'SIP registration NAT issue')"
            style={{ width: "100%", background: "var(--surface1)", border: "1px solid var(--border)", borderRadius: 12, padding: "14px 16px 14px 44px", color: "var(--text1)", fontSize: 15, boxSizing: "border-box", fontFamily: "inherit" }}
          />
        </div>
        <button onClick={doSearch} disabled={loading || !query.trim()} style={{ background: "var(--accent)", border: "none", borderRadius: 12, padding: "0 24px", cursor: "pointer", color: "#000", fontWeight: 700, fontSize: 14, flexShrink: 0 }}>
          {loading ? "…" : "Search"}
        </button>
      </div>

      {loading && (
        <div style={{ textAlign: "center", padding: "30px 0", color: "var(--text3)" }}>
          <div style={{ fontSize: 28, marginBottom: 8 }}>🧠</div>
          <div>Searching your knowledge base…</div>
          <Skeleton lines={3} />
        </div>
      )}

      {results && !loading && (
        <div>
          <div style={{ fontSize: 12, color: "var(--text3)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 12 }}>
            {results.length} Result{results.length !== 1 ? "s" : ""} for "{query}"
          </div>
          {results.length === 0 && <div style={{ textAlign: "center", padding: "30px 0", color: "var(--text3)" }}>No matches found. Try different keywords.</div>}
          {results.map((r, i) => (
            <div key={r.uid} style={{ background: "var(--surface1)", border: "1px solid var(--border)", borderRadius: 12, padding: "16px 18px", marginBottom: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                <span style={{ background: "rgba(0,229,160,0.15)", color: "var(--accent)", borderRadius: 6, padding: "2px 8px", fontSize: 12, fontWeight: 700 }}>#{i + 1}</span>
                <Badge label={r.type === "case" ? "Case" : "Note"} color={r.type === "case" ? "yellow" : "blue"} />
                {r.type === "case" && <span style={{ fontFamily: "var(--mono)", fontSize: 12, color: "var(--accent)" }}>{r.item.id}</span>}
                <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--text3)" }}>
                  <span>Relevance</span>
                  <span style={{ color: r.relevance > 70 ? "var(--accent)" : r.relevance > 50 ? "#ffc800" : "var(--text2)", fontWeight: 700 }}>{r.relevance}%</span>
                </div>
              </div>
              <div style={{ fontWeight: 600, color: "var(--text1)", fontSize: 14, marginBottom: 5 }}>{r.item.title || r.item.issue}</div>
              <div style={{ fontSize: 13, color: "var(--text2)", marginBottom: 8 }}>{r.reason}</div>
              <div style={{ fontSize: 12, color: "var(--text3)", fontStyle: "italic" }}>{r.item.summary?.slice(0, 120)}…</div>
            </div>
          ))}
        </div>
      )}

      {!results && !loading && (
        <div style={{ textAlign: "center", padding: "50px 20px", color: "var(--text3)" }}>
          <Icon name="search" size={40} cls="opacity-20" />
          <div style={{ marginTop: 16, fontSize: 15 }}>Search across all cases and notes</div>
          <div style={{ fontSize: 13, marginTop: 6, opacity: 0.6 }}>Uses AI semantic matching — not just keywords</div>
          <div style={{ marginTop: 20, display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
            {["SIP registration issue", "VPN firewall config", "network timeout", "firmware update"].map(q => (
              <button key={q} onClick={() => { setQuery(q); }} style={{ background: "var(--surface1)", border: "1px solid var(--border)", borderRadius: 20, padding: "6px 14px", cursor: "pointer", color: "var(--text2)", fontSize: 12 }}>
                {q}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── CHATBOT ─────────────────────────────────────────────────────────────────
function Chatbot({ cases, notes }) {
  const [messages, setMessages] = useState([
    { role: "assistant", content: "Hi! I'm your AKCIS AI assistant. I have full context of all your cases and notes. Ask me anything — 'Have I solved this before?', 'What's the status of SIP cases?', 'Summarize my latest cases'…" }
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const send = async () => {
    if (!input.trim()) return;
    const userMsg = { role: "user", content: input };
    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setLoading(true);
    try {
      const context = `
KNOWLEDGE BASE CONTEXT:
CASES (${cases.length} total):
${cases.map(c => `- ${c.id}: ${c.issue} | Status: ${c.status} | Customer: ${c.customer} | Tags: ${c.tags?.join(", ")} | Resolution: ${c.resolution}`).join("\n")}

NOTES (${notes.length} total):
${notes.map(n => `- ${n.title} | Folder: ${n.folder} | Tags: ${n.tags?.join(", ")} | Summary: ${n.summary}`).join("\n")}
`;
      const sys = `You are a helpful AI assistant for a technical support knowledge system called AKCIS. You have access to the user's case history and notes. Answer questions using this context. Be concise, precise, and actionable. If referencing cases, mention their ID.\n\n${context}`;
      const history = messages.slice(-6).map(m => ({ role: m.role, content: m.content }));
      const reply = await callClaude([...history, userMsg], sys, 600);
      setMessages(prev => [...prev, { role: "assistant", content: reply }]);
    } catch {
      setMessages(prev => [...prev, { role: "assistant", content: "Sorry, I ran into an error. Please try again." }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", gap: 16 }}>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 14, overflow: "auto", paddingRight: 4 }}>
        {messages.map((m, i) => (
          <div key={i} style={{ display: "flex", justifyContent: m.role === "user" ? "flex-end" : "flex-start", gap: 10 }}>
            {m.role === "assistant" && (
              <div style={{ width: 32, height: 32, borderRadius: "50%", background: "linear-gradient(135deg, var(--accent), #0090ff)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <Icon name="logo" size={16} cls="text-black" />
              </div>
            )}
            <div style={{ maxWidth: "75%", background: m.role === "user" ? "var(--accent)" : "var(--surface1)", color: m.role === "user" ? "#000" : "var(--text1)", borderRadius: m.role === "user" ? "14px 14px 4px 14px" : "14px 14px 14px 4px", padding: "12px 16px", fontSize: 14, lineHeight: 1.6, border: m.role === "assistant" ? "1px solid var(--border)" : "none" }}>
              {m.content}
            </div>
          </div>
        ))}
        {loading && (
          <div style={{ display: "flex", gap: 10 }}>
            <div style={{ width: 32, height: 32, borderRadius: "50%", background: "linear-gradient(135deg, var(--accent), #0090ff)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Icon name="logo" size={16} />
            </div>
            <div style={{ background: "var(--surface1)", borderRadius: "14px 14px 14px 4px", padding: "12px 16px", border: "1px solid var(--border)" }}>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                {[0, 1, 2].map(i => (
                  <div key={i} style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--accent)", animation: `bounce 1s ease-in-out ${i * 0.2}s infinite` }} />
                ))}
              </div>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div style={{ display: "flex", gap: 10, paddingTop: 4 }}>
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === "Enter" && !loading && send()}
          placeholder="Ask about your cases and notes…"
          style={{ flex: 1, background: "var(--surface1)", border: "1px solid var(--border)", borderRadius: 12, padding: "12px 16px", color: "var(--text1)", fontSize: 14, fontFamily: "inherit" }}
        />
        <button onClick={send} disabled={loading || !input.trim()} style={{ background: "var(--accent)", border: "none", borderRadius: 12, padding: "0 18px", cursor: "pointer", color: "#000" }}>
          <Icon name="send" size={18} />
        </button>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {["Have I solved this before?", "Summarize latest cases", "Most common issues", "Open critical cases"].map(q => (
          <button key={q} onClick={() => setInput(q)} style={{ background: "var(--surface1)", border: "1px solid var(--border)", borderRadius: 16, padding: "5px 12px", cursor: "pointer", color: "var(--text2)", fontSize: 12, transition: "border-color 0.15s" }}
            onMouseEnter={e => e.currentTarget.style.borderColor = "var(--accent)"}
            onMouseLeave={e => e.currentTarget.style.borderColor = "var(--border)"}>
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── MAIN APP ────────────────────────────────────────────────────────────────
export default function AKCIS() {
  const [tab, setTab] = useState("cases");
  const [cases, setCases] = useState([]);
  const [notes, setNotes] = useState([]);
  const [folders, setFolders] = useState(DB.folders);

  // Fetch data from the database when the app loads
  useEffect(() => {
    const fetchDatabase = async () => {
      try {
        const notesRes = await fetch("http://localhost:3001/api/notes");
        if (notesRes.ok) {
          const dbNotes = await notesRes.json();
          setNotes(dbNotes);
        } else {
          console.error("Failed to load notes from database");
        }

        const casesRes = await fetch("http://localhost:3001/api/cases");
        if (casesRes.ok) {
          const dbCases = await casesRes.json();
          setCases(dbCases);
        } else {
          console.error("Failed to load cases from database");
        }
      } catch (error) {
        console.error("Database connection failed:", error);
      }
    };

    fetchDatabase();
  }, []);

  const stats = {
    open: cases.filter(c => c.status === "Open" || c.status === "In Progress").length,
    resolved: cases.filter(c => c.status === "Resolved").length,
    critical: cases.filter(c => c.severity === "Critical").length,
    notes: notes.length,
  };

  const tabs = [
    { id: "cases", label: "Cases", icon: "cases", badge: stats.open || null },
    { id: "notes", label: "Notes", icon: "notes", badge: stats.notes || null },
    { id: "search", label: "Search", icon: "search" },
    { id: "chat", label: "AI Chat", icon: "chat" },
  ];

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&family=DM+Sans:wght@300;400;500;600;700&display=swap');
        :root {
          --bg: #0a0c0f;
          --surface1: #111417;
          --surface2: #1a1d22;
          --border: #242830;
          --accent: #00e5a0;
          --accent2: #0090ff;
          --text1: #f0f2f5;
          --text2: #8a9099;
          --text3: #4a5060;
          --mono: 'Space Mono', monospace;
          --sans: 'DM Sans', sans-serif;
        }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { background: var(--bg); color: var(--text1); font-family: var(--sans); }
        textarea, input { outline: none; }
        textarea:focus, input:focus { border-color: var(--accent) !important; box-shadow: 0 0 0 3px rgba(0,229,160,0.08); }
        ::-webkit-scrollbar { width: 5px; height: 5px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: var(--border); border-radius: 3px; }
        @keyframes bounce {
          0%, 100% { transform: translateY(0); opacity: 0.5; }
          50% { transform: translateY(-4px); opacity: 1; }
        }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
        .panel { animation: fadeIn 0.25s ease; }
      `}</style>

      <div style={{ minHeight: "100vh", background: "var(--bg)", display: "flex", flexDirection: "column" }}>

        {/* Header */}
        <header style={{ borderBottom: "1px solid var(--border)", padding: "0 28px", height: 60, display: "flex", alignItems: "center", justifyContent: "space-between", background: "rgba(10,12,15,0.95)", backdropFilter: "blur(10px)", position: "sticky", top: 0, zIndex: 100 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: "linear-gradient(135deg, var(--accent) 0%, #0090ff 100%)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Icon name="logo" size={18} cls="" />
            </div>
            <div>
              <div style={{ fontFamily: "var(--mono)", fontSize: 14, fontWeight: 700, color: "var(--text1)", letterSpacing: "0.02em" }}>AKCIS</div>
              <div style={{ fontSize: 10, color: "var(--text3)", letterSpacing: "0.08em" }}>AI KNOWLEDGE & CASE INTELLIGENCE</div>
            </div>
          </div>

          {/* Stats bar */}
          <div style={{ display: "flex", gap: 20 }}>
            {[
              { label: "Open", value: stats.open, color: "#ffc800" },
              { label: "Resolved", value: stats.resolved, color: "var(--accent)" },
              { label: "Critical", value: stats.critical, color: "#ff5050" },
              { label: "Notes", value: stats.notes, color: "var(--accent2)" },
            ].map(s => (
              <div key={s.label} style={{ textAlign: "center" }}>
                <div style={{ fontFamily: "var(--mono)", fontSize: 18, fontWeight: 700, color: s.color, lineHeight: 1 }}>{s.value}</div>
                <div style={{ fontSize: 10, color: "var(--text3)", textTransform: "uppercase", letterSpacing: "0.06em", marginTop: 2 }}>{s.label}</div>
              </div>
            ))}
          </div>
        </header>

        <div style={{ display: "flex", flex: 1, minHeight: 0 }}>

          {/* Sidebar */}
          <nav style={{ width: 220, borderRight: "1px solid var(--border)", padding: "24px 16px", display: "flex", flexDirection: "column", gap: 4, background: "var(--surface1)", flexShrink: 0 }}>
            {tabs.map(t => (
              <button key={t.id} onClick={() => setTab(t.id)} style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 14px", borderRadius: 10, border: "none", cursor: "pointer", background: tab === t.id ? "rgba(0,229,160,0.12)" : "transparent", color: tab === t.id ? "var(--accent)" : "var(--text2)", fontFamily: "var(--sans)", fontSize: 14, fontWeight: tab === t.id ? 600 : 400, textAlign: "left", transition: "all 0.15s", position: "relative", width: "100%" }}>
                <Icon name={t.icon} size={17} />
                {t.label}
                {t.badge !== null && t.badge !== undefined && (
                  <span style={{ marginLeft: "auto", background: tab === t.id ? "var(--accent)" : "var(--surface2)", color: tab === t.id ? "#000" : "var(--text3)", borderRadius: 10, padding: "2px 7px", fontSize: 11, fontWeight: 700 }}>{t.badge}</span>
                )}
                {tab === t.id && <div style={{ position: "absolute", left: 0, top: "50%", transform: "translateY(-50%)", width: 3, height: "60%", background: "var(--accent)", borderRadius: "0 3px 3px 0" }} />}
              </button>
            ))}

            <div style={{ marginTop: "auto", paddingTop: 20, borderTop: "1px solid var(--border)" }}>
              <div style={{ fontSize: 11, color: "var(--text3)", lineHeight: 1.6, padding: "0 4px" }}>
                <div style={{ fontWeight: 600, color: "var(--text2)", marginBottom: 4 }}>System Status</div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3 }}>
                  <div style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--accent)" }} />
                  AI Engine Online
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <div style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--accent)" }} />
                  Vector Search Ready
                </div>
              </div>
            </div>
          </nav>

          {/* Main Content */}
          <main style={{ flex: 1, overflow: "auto", padding: 28 }}>
            <div className="panel" key={tab}>
              {tab === "cases" && <CaseManager cases={cases} setCases={setCases} />}
              {tab === "notes" && <NoteTaker notes={notes} setNotes={setNotes} folders={folders} setFolders={setFolders} />}
              {tab === "search" && <Search cases={cases} notes={notes} />}
              {tab === "chat" && (
                <div style={{ height: "calc(100vh - 140px)", display: "flex", flexDirection: "column" }}>
                  <div style={{ marginBottom: 18 }}>
                    <h2 style={{ fontSize: 18, color: "var(--text1)", marginBottom: 4 }}>AI Chat Assistant</h2>
                    <p style={{ fontSize: 13, color: "var(--text3)" }}>Context-aware assistant with full access to your {cases.length} cases and {notes.length} notes</p>
                  </div>
                  <div style={{ flex: 1, minHeight: 0 }}>
                    <Chatbot cases={cases} notes={notes} />
                  </div>
                </div>
              )}
            </div>
          </main>
        </div>
      </div>
    </>
  );
}
