"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Award, Building, FileBadge2, Grid } from "lucide-react";

const TABS = [
  { href: "/master/document-types", label: "Jenis Dokumen", icon: FileBadge2 },
  { href: "/master/ranks", label: "Rank / Jabatan", icon: Award },
  { href: "/master/principals", label: "Principal & Kapal", icon: Building },
  { href: "/master/document-matrix", label: "Document Matrix", icon: Grid }
];

export default function MasterSubNav() {
  const pathname = usePathname();

  return (
    <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const active = pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              active
                ? "text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
            style={active ? { backgroundColor: "var(--brand-primary)" } : undefined}
          >
            <Icon className="h-4 w-4" />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </div>
  );
}

