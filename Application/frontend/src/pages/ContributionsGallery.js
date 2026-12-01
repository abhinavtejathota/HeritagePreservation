import React, { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import axios from "axios";
import { ReactComponent as MenuIcon } from "../Dashboard/Hamburg_icon.svg";
import Sidebar from "../Dashboard/Sidebar";
import { getApiBase } from "../lib/api";
import { NAV_LINKS } from "../lib/navLinks";

export default function ContributionsGallery() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sites, setSites] = useState([]);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios
      .get(`${getApiBase()}/api/contribute/gallery`)
      .then((r) => {
        setSites(r.data.sites || []);
        setNotes(r.data.notes || []);
      })
      .catch(() => {
        setSites([]);
        setNotes([]);
      })
      .finally(() => setLoading(false));
  }, []);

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

      <div className="px-6 md:px-16 pt-28 pb-16 max-w-5xl mx-auto w-full">
        <p className="text-xs uppercase tracking-[0.2em] text-amber-800 mb-2">Open source</p>
        <h1 className="text-3xl font-semibold text-stone-900 mb-2">Contributions</h1>
        <p className="text-stone-600 mb-4">
          Community sites accepted by a curator. This is <strong>not</strong> the research corpus.
          Explore, map, chat, and CLIP still use verified n=49 only.
        </p>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 text-amber-950 text-sm px-4 py-3 mb-8">
          Community contribution — not in the research corpus.
        </div>

        {loading ? (
          <p className="text-stone-500 text-sm">Loading…</p>
        ) : (
          <>
            <h2 className="text-lg font-semibold text-stone-900 mb-4">Community sites</h2>
            <ul className="space-y-3 mb-12">
              {sites.map((site) => (
                <li key={site.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/contributions/${site.id}`)}
                    className="w-full flex gap-4 text-left bg-white border border-stone-200 rounded-2xl p-3 hover:bg-stone-50"
                  >
                    {site.has_photo ? (
                      <img
                        alt=""
                        src={`${getApiBase()}${site.photo_url}`}
                        className="w-28 h-28 rounded-xl object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-28 h-28 rounded-xl bg-stone-200 shrink-0" />
                    )}
                    <div className="py-1">
                      <p className="font-semibold text-stone-900">{site.name}</p>
                      <p className="text-sm text-stone-500">
                        {[site.country, site.continent].filter(Boolean).join(" · ")}
                      </p>
                      <p className="text-sm text-stone-500">
                        {[site.era, site.architecture_style].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
              {!sites.length && (
                <p className="text-sm text-stone-500">No accepted community sites yet.</p>
              )}
            </ul>

            <h2 className="text-lg font-semibold text-stone-900 mb-2">Community notes</h2>
            <p className="text-sm text-stone-500 mb-4">
              Suggested corrections to live n=49 rows. These are public notes only — live fields were not changed.
            </p>
            <ul className="space-y-3">
              {notes.map((n) => (
                <li key={n.id} className="bg-white border border-stone-200 rounded-2xl p-4">
                  <p className="font-medium text-stone-900">{n.target_site}</p>
                  <p className="text-sm text-stone-600 mt-1">
                    {n.field_name}: {n.proposed_value}
                  </p>
                  {n.why_belongs && <p className="text-sm text-stone-500 mt-2">{n.why_belongs}</p>}
                </li>
              ))}
              {!notes.length && <p className="text-sm text-stone-500">No accepted notes yet.</p>}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
