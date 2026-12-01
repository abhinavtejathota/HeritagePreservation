import React from "react";
import { useNavigate } from "react-router-dom";
import ContributeLayout from "./ContributeLayout";

const CARDS = [
  {
    to: "/contribute/propose",
    kicker: "New site",
    title: "Propose a heritage site",
    body: "Full metadata, photo, coordinates, and a UNESCO / museum / academic source. Agents triage; a curator can send it to Contributions.",
  },
  {
    to: "/contribute/improve",
    kicker: "Correction",
    title: "Improve an existing site",
    body: "Suggest a field change for one of the live n=49 sites. If accepted it becomes a community note — live research fields are never overwritten.",
  },
  {
    to: "/contributions",
    kicker: "Gallery",
    title: "Contributions",
    body: "The public gallery of accepted community sites. Separate from Explore. Never used by chat, map, or CLIP.",
  },
  {
    to: "/contribute/queue",
    kicker: "Transparency",
    title: "Public queue",
    body: "See pending, needs-sources, rejected, and accepted proposals. Pending rows never appear on the map, chat, or similarity.",
  },
  {
    to: "/contribute/review",
    kicker: "This laptop",
    title: "Curator review",
    body: "Local agent reports plus accept / reject. Accept sends the site to Contributions, not heritage_sites.",
  },
];

export default function ContributeHub() {
  const navigate = useNavigate();
  return (
    <ContributeLayout
      title="Open contributions"
      subtitle="Anyone can propose. Accepted rows go to Contributions only. Explore / chat / CLIP stay on verified n=49."
    >
      <div className="rounded-2xl border border-amber-200 bg-amber-50 text-amber-950 text-sm px-4 py-3 mb-8">
        Accept publishes to Contributions. The research corpus stays frozen at n=49.
      </div>

      <div className="grid sm:grid-cols-2 gap-4 mb-10">
        {CARDS.map((c) => (
          <button
            key={c.to}
            type="button"
            onClick={() => navigate(c.to)}
            className="text-left bg-white border border-stone-200 rounded-2xl p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition"
          >
            <p className="text-[11px] uppercase tracking-wide text-stone-500 mb-1">{c.kicker}</p>
            <h2 className="text-lg font-semibold text-stone-900 mb-2">{c.title}</h2>
            <p className="text-sm text-stone-600">{c.body}</p>
          </button>
        ))}
      </div>

      <div className="bg-white border border-stone-200 rounded-2xl p-5">
        <h2 className="text-lg font-semibold text-stone-900 mb-2">Git pull request (preferred for researchers)</h2>
        <p className="text-sm text-stone-600 mb-3">
          Non-form path: add a verified row to <code>Dataset/candidates/candidates.csv</code>, put a
          matching <code>.jpg</code> in <code>Application/frontend/public/sites/</code>, then:
        </p>
        <pre className="text-xs bg-stone-100 rounded-xl p-3 overflow-x-auto mb-3">{`python scripts/validate_site_growth.py
# curator merges into Dataset/heritage_sites_v2.csv
python scripts/sync_sites_to_db.py`}</pre>
        <p className="text-sm text-stone-500">
          Required candidate columns include SourceURL and VerifiedBy. Do not invent UNESCO sites.
          After a live merge, re-run clustering / RAG only when you want models to include the new
          row. Paper metrics stay at n=49 until you re-benchmark.
        </p>
      </div>
    </ContributeLayout>
  );
}
