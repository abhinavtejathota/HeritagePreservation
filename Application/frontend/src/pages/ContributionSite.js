import React, { useEffect, useState } from "react";
import { NavLink, useParams } from "react-router-dom";
import axios from "axios";
import { ReactComponent as MenuIcon } from "../Dashboard/Hamburg_icon.svg";
import Sidebar from "../Dashboard/Sidebar";
import { getApiBase } from "../lib/api";
import { NAV_LINKS } from "../lib/navLinks";

const FIELDS = [
  ["country", "Country"],
  ["continent", "Continent"],
  ["era", "Era"],
  ["year_midpoint", "Year (midpoint)"],
  ["civilization", "Civilization"],
  ["religion", "Religion"],
  ["architecture_style", "Architecture"],
  ["material", "Material"],
  ["structure", "Structure"],
  ["area_m2", "Area (m²)"],
  ["preservation", "Preservation"],
  ["popularity", "Popularity"],
];

export default function ContributionSite() {
  const { id } = useParams();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [site, setSite] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    axios
      .get(`${getApiBase()}/api/contribute/gallery/${id}`)
      .then((r) => setSite(r.data))
      .catch(() => setErr("This contribution is not in the public gallery."));
  }, [id]);

  return (
    <div className="flex flex-col min-h-screen bg-stone-50">
      <nav className="fixed left-0 right-0 top-0 bg-white text-black px-6 py-4 flex justify-between items-center shadow z-50">
        <div className="flex items-center gap-4">
          <button type="button" onClick={() => setSidebarOpen(!sidebarOpen)}>
            <MenuIcon className="w-6 h-6" />
          </button>
          <a href="/">
            <h1 className="text-xl font-sans">vHeritage Archive</h1>
          </a>
        </div>
        <div className="hidden md:flex gap-4">
          {NAV_LINKS.map((link) => (
            <NavLink key={link.name} to={link.to} className="px-3 py-2 rounded hover:bg-gray-100 no-underline">
              {link.name}
            </NavLink>
          ))}
        </div>
      </nav>
      <Sidebar sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} links={NAV_LINKS} />

      <div className="px-6 md:px-16 pt-28 pb-16 max-w-3xl mx-auto w-full">
        <NavLink to="/contributions" className="text-sm text-amber-800 no-underline hover:underline">
          ← Contributions
        </NavLink>
        {err && <p className="mt-6 text-stone-600">{err}</p>}
        {site && (
          <>
            <p className="text-xs uppercase tracking-[0.2em] text-amber-800 mt-4 mb-2">Community site</p>
            <h1 className="text-3xl font-semibold text-stone-900 mb-2">{site.name}</h1>
            <div className="rounded-2xl border border-amber-200 bg-amber-50 text-amber-950 text-sm px-4 py-3 mb-6">
              Community contribution — not in the research corpus (n=49). Not used by Explore, map, chat, or CLIP.
            </div>
            {site.has_photo && (
              <img
                alt={site.name}
                src={`${getApiBase()}${site.photo_url}`}
                className="w-full max-h-80 object-cover rounded-2xl mb-6"
              />
            )}
            {site.why_belongs && <p className="text-stone-700 mb-6">{site.why_belongs}</p>}
            <dl className="bg-white border border-stone-200 rounded-2xl divide-y">
              {FIELDS.filter(([k]) => site[k]).map(([k, label]) => (
                <div key={k} className="px-4 py-3 grid grid-cols-[8rem_1fr] gap-2 text-sm">
                  <dt className="text-stone-500">{label}</dt>
                  <dd className="text-stone-900 m-0">{site[k]}</dd>
                </div>
              ))}
              {site.latitude != null && (
                <div className="px-4 py-3 grid grid-cols-[8rem_1fr] gap-2 text-sm">
                  <dt className="text-stone-500">Coordinates</dt>
                  <dd className="text-stone-900 m-0">
                    {site.latitude}, {site.longitude}
                  </dd>
                </div>
              )}
              {site.photo_license && (
                <div className="px-4 py-3 grid grid-cols-[8rem_1fr] gap-2 text-sm">
                  <dt className="text-stone-500">Photo license</dt>
                  <dd className="text-stone-900 m-0">{site.photo_license}</dd>
                </div>
              )}
              {site.source_url && (
                <div className="px-4 py-3 grid grid-cols-[8rem_1fr] gap-2 text-sm">
                  <dt className="text-stone-500">Source</dt>
                  <dd className="m-0">
                    <a className="text-amber-800 break-all" href={site.source_url} target="_blank" rel="noreferrer">
                      {site.source_host || site.source_url}
                    </a>
                  </dd>
                </div>
              )}
            </dl>
            {site.kind === "improvement" && (
              <p className="text-sm text-stone-600 mt-4">
                Note on {site.target_site}: {site.field_name} → {site.proposed_value}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
