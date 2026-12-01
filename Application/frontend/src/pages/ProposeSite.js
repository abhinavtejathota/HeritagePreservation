import React, { useEffect, useState } from "react";
import axios from "axios";
import { getApiBase } from "../lib/api";
import ContributeLayout from "./ContributeLayout";

const empty = {
  name: "",
  country: "",
  continent: "",
  era: "",
  year_midpoint: "",
  civilization: "",
  religion: "",
  architecture_style: "",
  material: "",
  structure: "",
  area_m2: "",
  preservation: "",
  popularity: "",
  latitude: "",
  longitude: "",
  source_url: "",
  photo_license: "own-work",
  why_belongs: "",
  contact_email: "",
  website: "",
};

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

async function shrinkImage(file) {
  const url = await fileToDataUrl(file);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const max = 1600;
      let { width, height } = img;
      if (width > max || height > max) {
        const s = Math.min(max / width, max / height);
        width = Math.round(width * s);
        height = Math.round(height * s);
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d").drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => resolve(url);
    img.src = url;
  });
}

const INPUT =
  "w-full px-3 py-2 rounded-xl border border-stone-200 bg-white text-sm";

export default function ProposeSite() {
  const [form, setForm] = useState(empty);
  const [vocab, setVocab] = useState({});
  const [licenses, setLicenses] = useState([]);
  const [challenge, setChallenge] = useState(null);
  const [answer, setAnswer] = useState("");
  const [image, setImage] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [err, setErr] = useState("");

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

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
      .get(`${getApiBase()}/api/contribute/vocab`)
      .then((r) => {
        setVocab(r.data.vocab || {});
        setLicenses(r.data.licenses || []);
      })
      .catch(() => {});
    loadChallenge();
  }, []);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImage(await shrinkImage(file));
  };

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const res = await axios.post(`${getApiBase()}/api/contribute/sites`, {
        ...form,
        image_base64: image,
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

  const field = (key, label, extra = {}) => (
    <label className="block text-sm text-stone-700">
      <span className="block mb-1">{label}</span>
      {vocab[key]?.length ? (
        <input
          list={`dl-${key}`}
          className={INPUT}
          value={form[key]}
          onChange={(e) => set(key, e.target.value)}
          {...extra}
        />
      ) : (
        <input
          className={INPUT}
          value={form[key]}
          onChange={(e) => set(key, e.target.value)}
          {...extra}
        />
      )}
      {vocab[key]?.length ? (
        <datalist id={`dl-${key}`}>
          {vocab[key].map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      ) : null}
    </label>
  );

  if (done) {
    return (
      <ContributeLayout
        title="Proposal queued"
        subtitle="Agents will triage this on the host machine. Nothing is live yet."
      >
        <div className="bg-white border border-stone-200 rounded-2xl p-6">
          <p className="text-stone-800 mb-2">{done.message}</p>
          <p className="text-sm text-stone-500 mb-4">id {done.id}</p>
          <div className="flex gap-4 text-sm">
            <a className="text-amber-800 underline" href="/contribute/queue">
              Public queue
            </a>
            <a className="text-amber-800 underline" href="/contributions">
              Contributions gallery
            </a>
          </div>
        </div>
      </ContributeLayout>
    );
  }

  return (
    <ContributeLayout
      title="Propose a new site"
      subtitle="Use UNESCO, a museum, or an academic source. Found-online photos are auto-rejected. No login — captcha + rate limit only."
    >
      <form onSubmit={submit} className="space-y-4 bg-white border border-stone-200 rounded-2xl p-6">
        <div className="grid sm:grid-cols-2 gap-4">
          {field("name", "Name *", { required: true })}
          {field("country", "Country *", { required: true })}
          {field("continent", "Continent")}
          {field("era", "Era")}
          {field("year_midpoint", "Year (midpoint)")}
          {field("civilization", "Civilization *", { required: true })}
          {field("religion", "Religion")}
          {field("architecture_style", "Architecture style *", { required: true })}
          {field("material", "Material *", { required: true })}
          {field("structure", "Structure")}
          {field("area_m2", "Area (m²)")}
          {field("preservation", "Preservation")}
          {field("popularity", "Popularity")}
          {field("latitude", "Latitude *", { required: true })}
          {field("longitude", "Longitude *", { required: true })}
        </div>
        <label className="block text-sm">
          <span className="block mb-1">Source URL * (UNESCO / museum / paper)</span>
          <input
            className={INPUT}
            type="url"
            required
            value={form.source_url}
            onChange={(e) => set("source_url", e.target.value)}
            placeholder="https://whc.unesco.org/…"
          />
        </label>
        <label className="block text-sm">
          <span className="block mb-1">Photo * (jpg/png, CC or your own work)</span>
          <input className="text-sm" type="file" accept="image/*" onChange={onFile} required />
          {image && <img alt="preview" src={image} className="mt-3 h-32 rounded-xl object-cover" />}
        </label>
        <label className="block text-sm">
          <span className="block mb-1">Photo license *</span>
          <select
            className={INPUT}
            value={form.photo_license}
            onChange={(e) => set("photo_license", e.target.value)}
          >
            {licenses.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="block mb-1">Why this belongs (20+ characters) *</span>
          <textarea
            className={INPUT}
            rows={3}
            required
            minLength={20}
            value={form.why_belongs}
            onChange={(e) => set("why_belongs", e.target.value)}
          />
        </label>
        <label className="block text-sm">
          <span className="block mb-1">Contact email (optional, not an account)</span>
          <input
            className={INPUT}
            type="email"
            value={form.contact_email}
            onChange={(e) => set("contact_email", e.target.value)}
          />
        </label>
        <input
          className="hidden"
          tabIndex={-1}
          autoComplete="off"
          value={form.website}
          onChange={(e) => set("website", e.target.value)}
        />
        <label className="block text-sm">
          <span className="block mb-1">{challenge?.question || "Captcha"}</span>
          <input
            className={INPUT}
            required
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
          />
        </label>
        {err && <p className="text-red-700 text-sm">{err}</p>}
        <button
          type="submit"
          disabled={busy || !image}
          className="px-5 py-2 rounded-xl bg-stone-900 text-white text-sm hover:bg-stone-700 disabled:opacity-50"
        >
          {busy ? "Sending…" : "Queue for verification"}
        </button>
      </form>
    </ContributeLayout>
  );
}
