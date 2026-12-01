import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { getApiBase } from "../lib/api";
import ContributeLayout from "./ContributeLayout";

const SECRET_KEY = "vheritage_contribute_secret";

function headers(secret) {
  const h = {};
  if (secret) h["X-Contribute-Secret"] = secret;
  return h;
}

export default function ReviewSubmissions() {
  const [secret, setSecret] = useState(() => {
    try {
      return sessionStorage.getItem(SECRET_KEY) || "";
    } catch {
      return "";
    }
  });
  const [auth, setAuth] = useState(null);
  const [items, setItems] = useState([]);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [filter, setFilter] = useState("needs_human");

  const api = useMemo(() => axios.create({ baseURL: getApiBase() }), []);

  const persist = (s) => {
    setSecret(s);
    try {
      sessionStorage.setItem(SECRET_KEY, s);
    } catch {
      /* ignore */
    }
  };

  const load = async (s = secret) => {
    setErr("");
    try {
      const a = await api.get("/api/contribute/review/auth", { headers: headers(s) });
      setAuth(a.data);
      if (!a.data.ok) {
        setItems([]);
        return;
      }
      const r = await api.get("/api/contribute/review/list", { headers: headers(s) });
      setItems(r.data.items || []);
    } catch (e) {
      setErr(e.response?.data?.message || "Cannot load curator list");
      setItems([]);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const decide = async (id, action) => {
    setErr("");
    try {
      await api.post(
        `/api/contribute/review/${id}/decide`,
        { action, note, secret },
        { headers: headers(secret) }
      );
      setNote("");
      await load();
    } catch (e) {
      setErr(e.response?.data?.message || "Decision failed");
    }
  };

  const reverify = async (id) => {
    try {
      if (id) {
        await api.post(`/api/contribute/review/${id}/reverify`, { secret }, { headers: headers(secret) });
      } else {
        await api.post("/api/contribute/review/reverify", { secret }, { headers: headers(secret) });
      }
      await load();
    } catch (e) {
      setErr(e.response?.data?.message || "Re-verify failed");
    }
  };

  const shown = items.filter((it) => (filter === "all" ? true : it.status === filter));

  return (
    <ContributeLayout
      title="Curator review"
      subtitle="Local agent reports. Accept publishes to Contributions only — never heritage_sites, CSV, clustering, or chat. Never share the secret."
    >
      <div className="bg-white border border-stone-200 rounded-2xl p-4 mb-6 flex flex-col sm:flex-row gap-3">
        <input
          type="password"
          className="flex-1 px-3 py-2 rounded-xl border border-stone-200 text-sm"
          placeholder="CONTRIBUTE_SECRET (blank if reviewing on this laptop)"
          value={secret}
          onChange={(e) => persist(e.target.value)}
        />
        <button
          type="button"
          onClick={() => load(secret)}
          className="px-4 py-2 rounded-xl bg-stone-900 text-white text-sm"
        >
          Unlock
        </button>
        <button
          type="button"
          onClick={() => reverify()}
          className="px-4 py-2 rounded-xl border border-stone-200 text-sm bg-white"
        >
          Re-run agents
        </button>
      </div>
      {auth && !auth.ok && (
        <p className="text-sm text-amber-800 mb-4">
          Curator API blocked. Use this machine, or set CONTRIBUTE_SECRET in the App .env.
        </p>
      )}
      {err && <p className="text-sm text-red-700 mb-4">{err}</p>}

      <div className="flex flex-wrap gap-2 mb-4">
        {["needs_human", "needs_sources", "pending", "accepted", "rejected", "all"].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilter(s)}
            className={`px-3 py-1.5 rounded-full text-sm border ${
              filter === s ? "bg-stone-900 text-white border-stone-900" : "bg-white border-stone-200"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <label className="block text-sm text-stone-600 mb-4">
        Decision note
        <input
          className="mt-1 w-full px-3 py-2 rounded-xl border border-stone-200 text-sm"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>

      <ul className="space-y-4">
        {shown.map((it) => (
          <li key={it.id} className="bg-white border border-stone-200 rounded-2xl p-4">
            <div className="flex justify-between gap-3">
              <div>
                <p className="font-semibold">{it.name}</p>
                <p className="text-xs text-stone-500">
                  {it.kind} · {it.status}
                  {it.contact_email ? ` · ${it.contact_email}` : ""}
                </p>
              </div>
              <span className="text-xs text-stone-400">{String(it.id).slice(0, 8)}</span>
            </div>
            {it.has_photo !== false && (
              <img
                alt=""
                src={`${getApiBase()}/api/contribute/${it.id}/photo`}
                className="mt-3 w-full h-40 object-cover rounded-xl"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            )}
            <p className="text-sm mt-3">{it.why_belongs}</p>
            {it.source_url && (
              <a className="text-xs text-amber-800 break-all" href={it.source_url} target="_blank" rel="noreferrer">
                {it.source_url}
              </a>
            )}
            {it.kind === "improvement" && (
              <p className="text-sm mt-2">
                {it.field_name}: <strong>{it.proposed_value}</strong>
              </p>
            )}
            {it.latitude != null && (
              <p className="text-xs text-stone-500 mt-1">
                {it.latitude}, {it.longitude} · {it.photo_license}
              </p>
            )}
            <div className="mt-3 text-xs bg-stone-50 rounded-xl p-3 space-y-1">
              {(it.agent_report?.agents || []).map((a) => (
                <p key={a.id}>
                  <span className={a.ok ? "text-emerald-700" : "text-red-700"}>{a.id}</span>
                  {" — "}
                  {a.notes}
                </p>
              ))}
              {it.agent_report?.recommendation && (
                <p className="pt-1 font-medium">Agents: {it.agent_report.recommendation}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2 mt-3">
              <button
                type="button"
                className="px-3 py-1.5 rounded-xl bg-emerald-800 text-white text-sm"
                onClick={() => decide(it.id, "accept")}
              >
                Accept to Contributions
              </button>
              <button
                type="button"
                className="px-3 py-1.5 rounded-xl bg-red-800 text-white text-sm"
                onClick={() => decide(it.id, "reject")}
              >
                Reject
              </button>
              <button
                type="button"
                className="px-3 py-1.5 rounded-xl border border-stone-200 text-sm"
                onClick={() => decide(it.id, "needs_sources")}
              >
                Ask for sources
              </button>
              <button
                type="button"
                className="px-3 py-1.5 rounded-xl border border-stone-200 text-sm"
                onClick={() => reverify(it.id)}
              >
                Re-run agents
              </button>
            </div>
          </li>
        ))}
        {!shown.length && <p className="text-sm text-stone-500">Nothing in this filter.</p>}
      </ul>
    </ContributeLayout>
  );
}
