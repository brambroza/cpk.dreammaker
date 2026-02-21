"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";

const navItems = [
  { label: "ภาพรวม", href: "/dashboard", icon: "📊" },
  { label: "ข้อมูลรถ", href: "/car", icon: "🚚" },
  { label: "ยาง", href: "/tires", icon: "🛞" },
  { label: "คลังสินค้า", href: "/stock", icon: "📦" },
  { label: "ยี่ห้อยาง", href: "/brand-tires", icon: "🏷️" },
  { label: "ยี่ห้อรถ", href: "/brand-cars", icon: "🚗" },
  { label: "ขนาดยาง", href: "/tire-sizes", icon: "📏" },
  { label: "ผู้ใช้งาน", href: "/users", icon: "👥" },
  { label: "ข้อมูลบริษัท", href: "/company", icon: "🏢" },
  { label: "โปรไฟล์", href: "/myprofile", icon: "🙍" },
  { label: "เปลี่ยนรหัสผ่าน", href: "/change-password", icon: "🔐" },
];

export default function Sidebar({
  open,
  collapsed,
  onClose,
}: {
  open: boolean;
  collapsed: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();

  return (
    <>
      <div
        className={clsx(
          "fixed inset-0 z-30 bg-slate-900/40 transition-opacity lg:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0"
        )}
        onClick={onClose}
      />
      <aside
        className={clsx(
          "fixed left-0 top-0 z-40 h-full bg-gradient-to-b from-blue-900 via-blue-800 to-blue-700 text-white transition-all duration-200",
          open ? "translate-x-0" : "-translate-x-full",
          "lg:translate-x-0",
          collapsed ? "lg:w-20" : "lg:w-64",
          "w-72 max-w-[85vw]"
        )}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-5 lg:px-6">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-white/15 flex items-center justify-center font-bold">D</div>
            {!collapsed && <div className="text-lg font-semibold">Dreammaker</div>}
          </div>
          <button
            onClick={onClose}
            className="lg:hidden rounded-full bg-white/10 px-3 py-2 text-sm font-semibold"
          >
            ปิด
          </button>
        </div>
        <nav className="px-4 pb-6 space-y-1 overflow-y-auto">
          <p className={clsx("px-3 pb-2 text-xs uppercase tracking-wider text-white/60", collapsed && "hidden")}>
            เมนูหลัก
          </p>
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={clsx(
                  "flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition touch-manipulation",
                  active ? "bg-white/20" : "hover:bg-white/10"
                )}
              >
                <span className="text-lg">{item.icon}</span>
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
