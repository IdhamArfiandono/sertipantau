"use client";

// Client Component karena perlu tahu URL aktif (usePathname) untuk menandai menu.
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function NavLinks({ links }) {
  const pathname = usePathname();

  return (
    <nav className="flex gap-1 text-sm">
      {links.map(({ href, label }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={
              active
                ? "rounded-md bg-stone-900 px-3 py-1.5 text-white"
                : "rounded-md px-3 py-1.5 text-stone-700 hover:bg-stone-100"
            }
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
