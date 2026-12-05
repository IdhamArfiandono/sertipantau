"use client";

// Client Component karena perlu tahu URL aktif (usePathname) untuk menandai menu.
import Link from "next/link";
import { usePathname } from "next/navigation";

// Ikon garis sederhana (SVG inline, tanpa library tambahan).
const ICONS = {
  dashboard: "M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6v-9h-6v9Zm0-16v5h6V4h-6Z",
  clients:
    "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm13 9v-1a4 4 0 0 0-3-3.87M16 4.13a4 4 0 0 1 0 7.75",
  monitoring: "M12 9v4m0 4h.01M10.3 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.7 3.86a2 2 0 0 0-3.4 0Z",
  notifications: "M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0",
};

function Icon({ name }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-4 w-4 shrink-0"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

export default function NavLinks({ links }) {
  const pathname = usePathname();

  return (
    <nav className="flex gap-1 text-sm md:flex-col">
      {links.map(({ href, label, icon, badge }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 rounded-md px-3 py-2 ${
              active ? "bg-stone-700 font-medium text-white" : "text-stone-300 hover:bg-stone-800 hover:text-white"
            }`}
          >
            <Icon name={icon} />
            {label}
            {badge && (
              <span
                title={badge.title}
                className="ml-auto rounded-full bg-orange-500 px-1.5 py-0.5 text-xs font-semibold leading-none text-white"
              >
                {badge.count}
                <span className="sr-only"> ({badge.title})</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
