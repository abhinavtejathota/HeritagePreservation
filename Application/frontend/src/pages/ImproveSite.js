import React, { useEffect, useState } from "react";
import axios from "axios";
import { getApiBase } from "../lib/api";
import ContributeLayout from "./ContributeLayout";

const INPUT =
  "w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-sm";

const FIELD_LABELS = [
  ["country", "Country"],
  ["continent", "Continent"],
  ["era", "Era"],
  ["year_midpoint", "Year (midpoint)"],
  ["civilization", "Civilization"],
  ["religion", "Religion"],
  ["architecture_style", "Architecture style"],
  ["material", "Material"],
  ["structure", "Structure"],
  ["area_m2", "Area (m²)"],
  ["preservation", "Preservation"],
  ["popularity", "Popularity"],
  ["latitude", "Latitude"],
  ["longitude", "Longitude"],
];

export default function ImproveSite() {
  const [sites, setSites] = useState([]);
  const [target, setTarget] = useState("");
  const [field, setField] = useState("architecture_style");
  const [value, setValue] = useState("");
  const [source, setSource] = useState("");
  const [reason, setReason] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [challenge, setChallenge] = useState(null);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [err, setErr] = useState("");

  const loadChallenge = () => {
    axios
      .get(`${getApiBase()}/api/contribute/challenge`)
      .then((r) => {
        setChallenge(r.data);
        setAnswer("");
      })
      .catch(() => {});
  };

  useEffect(() => {
    axios
      .get(`${getApiBase()}/api/sites?limit=100`)
      .then((r) => {
        const list = r.data || [];
        setSites(list);
        if (list[0]?.name) setTarget(list[0].name);
      })
      .catch(() => {});
    loadChallenge();
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const res = await axios.post(`${getApiBase()}/api/contribute/improvements`, {
        target_site: target,
        field_name: field,
        proposed_value: value,
        source_url: source,
        why_belongs: reason,
        contact_email: email,
        website,
        challenge_id: challenge?.challenge_id,
        challenge_answer: answer,
      });
      setDone(res.data);
    } catch (ex) {
      setErr(ex.response?.data?.message || "Submit failed");
      loadChallenge();
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <ContributeLayout title="Improvement queued" subtitle="Not applied to the live site yet.">
        <div className="bg-white border border-stone-200 rounded-2xl p-6">
          <p className="text-stone-800 mb-2">{done.message}</p>
          <a className="text-amber-800 underline" href="/contribute/queue">
            Open the public queue
          </a>
        </div>
      </ContributeLayout>
    );
  }

  return (
    <ContributeLayout
      title="Improve an existing site"
      subtitle="Pick one of the verified live sites and suggest a single field, with a source. Curators apply it; agents only triage."
    >
      <form onSubmit={submit} className="space-y-4 bg-white border border-stone-200 rounded-2xl p-6">
        <label className="block text-sm">
          Live site *
          <select className={`${INPUT} mt-1`} value={target} onChange={(e) => setTarget(e.target.value)}>
            {sites.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
                {s.country ? ` — ${s.country}` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Field *
          <select className={`${INPUT} mt-1`} value={field} onChange={(e) => setField(e.target.value)}>
            {FIELD_LABELS.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Proposed value *
          <input className={`${INPUT} mt-1`} required value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        <label className="block text-sm">
          Source URL *
          <input
            className={`${INPUT} mt-1`}
            type="url"
            required
            value={source}
            onChange={(e) => setSource(e.target.value)}
          />
        </label>
        <label className="block text-sm">
          Why this change (20+ characters) *
          <textarea
            className={`${INPUT} mt-1`}
            rows={3}
            required
            minLength={20}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <label className="block text-sm">
          Contact email (optional)
          <input
            className={`${INPUT} mt-1`}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <input
          className="hidden"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
        <label className="block text-sm">
          {challenge?.question || "Captcha"}
          <input className={`${INPUT} mt-1`} required value={answer} onChange={(e) => setAnswer(e.target.value)} />
        </label>
        {err && <p className="text-red-700 text-sm">{err}</p>}
        <button
          type="submit"
          disabled={busy}
          className="px-5 py-2 rounded-xl bg-stone-900 text-white text-sm hover:bg-stone-700 disabled:opacity-50"
        >
          {busy ? "Sending…" : "Queue this correction"}
        </button>
      </form>
    </ContributeLayout>
  );
}
