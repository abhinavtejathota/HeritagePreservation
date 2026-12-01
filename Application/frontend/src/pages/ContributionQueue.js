import React, { useEffect, useState } from "react";
import axios from "axios";
import { getApiBase } from "../lib/api";
import ContributeLayout from "./ContributeLayout";

const STATUSES = [
  { id: "", label: "All" },
  { id: "pending", label: "Pending" },
  { id: "needs_human", label: "Needs human" },
  { id: "needs_sources", label: "Needs sources" },
  { id: "accepted", label: "Accepted" },
  { id: "rejected", label: "Rejected" },
];

const BADGE = {
  pending: "bg-stone-200 text-stone-800",
  needs_human: "bg-amber-100 text-amber-900",
  needs_sources: "bg-sky-100 text-sky-900",
  accepted: "bg-emerald-100 text-emerald-900",
  rejected: "bg-red-100 text-red-800",
};

export default function ContributionQueue() {
  const [status, setStatus] = useState("");
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(null);

  const load = () => {
    const q = status ? `?status=${encodeURIComponent(status)}` : "";
    axios
      .get(`${getApiBase()}/api/contribute/queue${q}`)
      .then((r) => setItems(r.data.items || []))
      .catch(() => setItems([]));
  };

  useEffect(() => {
    load();
  }, [status]);

  const show = async (id) => {
    const r = await axios.get(`${getApiBase()}/api/contribute/queue/${id}`);
    setOpen(r.data);
  };

  return (
    <ContributeLayout
      title="Public queue"
      subtitle="Everyone can see proposal status. Emails stay private. Pending rows are not on the map, in chat, or in clustering."
    >
      <div className="flex flex-wrap gap-2 mb-6">
        {STATUSES.map((s) => (
          <button
            key={s.id || "all"}
            type="button"
            onClick={() => setStatus(s.id)}
            className={`px-3 py-1.5 rounded-full text-sm border ${
              status === s.id ? "bg-stone-900 text-white border-stone-900" : "bg-white border-stone-200"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
      <ul className="space-y-3">
        {items.map((it) => (
          <li key={it.id}>
            <button
              type="button"
              onClick={() => show(it.id)}
              className="w-full text-left bg-white border border-stone-200 rounded-2xl p-4 hover:bg-stone-50"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-stone-900">{it.name || "Untitled"}</p>
                  <p className="text-xs text-stone-500 mt-1">
                    {it.kind === "improvement" ? "Improvement" : "New site"}
                    {it.country ? ` · ${it.country}` : ""}
                    {it.field_name ? ` · ${it.field_name}` : ""}
                  </p>
                  <p className="text-sm text-stone-600 mt-2">{it.public_summary}</p>
                </div>
                <span className={`shrink-0 text-[11px] px-2 py-1 rounded-full ${BADGE[it.status] || BADGE.pending}`}>
                  {it.status}
                </span>
              </div>
            </button>
          </li>
        ))}
        {!items.length && <p className="text-sm text-stone-500">No proposals in this filter yet.</p>}
      </ul>

      {open && (
        <div className="fixed inset-0 bg-black/40 z-[1000] flex items-end md:items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl">
            <p className="text-xs uppercase tracking-wide text-stone-500 mb-1">{open.status}</p>
            <h2 className="text-xl font-semibold mb-2">{open.name}</h2>
            <p className="text-sm text-stone-600 mb-3">{open.public_summary}</p>
            {open.why_belongs && <p className="text-sm mb-3">{open.why_belongs}</p>}
            {open.source_host && (
              <p className="text-xs text-stone-500 mb-3">Source host: {open.source_host}</p>
            )}
            {open.has_photo && (
              <img
                alt=""
                src={`${getApiBase()}/api/contribute/${open.id}/photo`}
                className="w-full h-40 object-cover rounded-xl mb-3"
              />
            )}
            {open.agent_reasons?.length ? (
              <ul className="text-xs text-stone-500 list-disc pl-4 mb-4">
                {open.agent_reasons.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            ) : null}
            <button
              type="button"
              className="px-4 py-2 rounded-xl bg-stone-900 text-white text-sm"
              onClick={() => setOpen(null)}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </ContributeLayout>
  );
}
