import React, { useState } from "react";
import { NavLink } from "react-router-dom";
import { ReactComponent as MenuIcon } from "../Dashboard/Hamburg_icon.svg";
import Sidebar from "../Dashboard/Sidebar";
import { NAV_LINKS } from "../lib/navLinks";

const SECONDARY = [
  { name: "Hub", to: "/contribute" },
  { name: "Propose site", to: "/contribute/propose" },
  { name: "Improve a site", to: "/contribute/improve" },
  { name: "Public queue", to: "/contribute/queue" },
  { name: "Contributions", to: "/contributions" },
  { name: "Curator review", to: "/contribute/review" },
];

export default function ContributeLayout({ title, subtitle, children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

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
            <NavLink
              key={link.name}
              to={link.to}
              className="px-3 py-2 rounded hover:bg-gray-100 no-underline"
            >
              {link.name}
            </NavLink>
          ))}
        </div>
      </nav>
      <Sidebar sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} links={NAV_LINKS} />

      <div className="px-6 md:px-16 pt-28 pb-16 max-w-4xl mx-auto w-full">
        <p className="text-xs uppercase tracking-[0.2em] text-amber-800 mb-2">Contribute</p>
        <h1 className="text-3xl font-semibold text-stone-900 mb-2">{title}</h1>
        {subtitle && <p className="text-stone-600 mb-6">{subtitle}</p>}
        <div className="flex flex-wrap gap-2 mb-8">
          {SECONDARY.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.to === "/contribute"}
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-full text-sm no-underline border ${
                  isActive
                    ? "bg-stone-900 text-white border-stone-900"
                    : "bg-white text-stone-700 border-stone-200 hover:bg-stone-100"
                }`
              }
            >
              {l.name}
            </NavLink>
          ))}
        </div>
        {children}
      </div>
    </div>
  );
}
