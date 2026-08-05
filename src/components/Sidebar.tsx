"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { useMemo } from "react";
import { useStoredUser } from "@/lib/useStoredUser";

type NavItem = {
  label: string;
  href: string;
  icon: string;
  roles?: readonly string[];
};

type NavSection = {
  label: string;
  roles?: readonly string[];
  items: NavItem[];
};

const ALL_ROLES = ["R0001", "R0002", "R0003", "R0004"];
const ADMIN_ROLES = ["R0001", "R0003"];
const SALES_ROLES = ["R0001", "R0002"];
const REPAIR_APPROVAL_ROLES = ["R0001", "R0002", "R0003"];

const navSections: NavSection[] = [
  {
    label: "overview",
    items: [{ label: "Dashboard", href: "/dashboard", icon: "📊", roles: ALL_ROLES }],
  },
  {
    label: "จัดการผู้ใช้งาน",
    roles: ADMIN_ROLES,
    items: [
      { label: "ข้อมูลผู้ใช้งาน", href: "/users", icon: "👥" },
      { label: "สิทธิ์ลูกค้า", href: "/customer-access", icon: "🔑", roles: ["R0001", "R0003"] },
    ],
  },
  {
    label: "จัดการบริษัท",
    items: [
      { label: "ข้อมูลบริษัท", href: "/company", icon: "🏢", roles: SALES_ROLES },
      { label: "ข้อมูลรถ", href: "/car", icon: "🚚", roles: ALL_ROLES },
      { label: "ติดตามการเช็ครถ", href: "/car-check-tracking", icon: "📋", roles: ALL_ROLES },
      { label: "ติดตามงานของเซล", href: "/sales-tracking", icon: "📈", roles: SALES_ROLES },
      { label: "บันทึกการซ่อม", href: "/vehicle-maintenance", icon: "🔧", roles: REPAIR_APPROVAL_ROLES },
      { label: "อนุมัติงานซ่อม", href: "/repair-approvals", icon: "✅", roles: REPAIR_APPROVAL_ROLES },
    ],
  },
  {
    label: "Data",
    roles: SALES_ROLES,
    items: [{ label: "ข้อมูลยาง", href: "/tires", icon: "🛞", roles: SALES_ROLES }],
  },
  {
    label: "การจัดการ",
    roles: ["R0001"],
    items: [
      { label: "แบรนด์ยาง", href: "/brand-tires", icon: "🏷️" },
      { label: "แบรนด์รถ", href: "/brand-cars", icon: "🚗" },
      { label: "ตั้งขนาดยาง", href: "/tire-sizes", icon: "📏" },
    ],
  },
  {
    label: "คลังสินค้า",
    roles: ["R0001"],
    items: [{ label: "ข้อมูลคลังสินค้า", href: "/stock", icon: "📦" }],
  },
  {
    label: "Account",
    items: [
      { label: "My Profile", href: "/myprofile", icon: "🙍", roles: ALL_ROLES },
      { label: "Change Password", href: "/change-password", icon: "🔐", roles: ALL_ROLES },
    ],
  },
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
  const user = useStoredUser();
  const role = user?.user_role || "";

  const visibleSections = useMemo(() => {
    const canShow = (roles?: readonly string[]) => !roles || roles.includes(role);
    return navSections
      .filter((section) => canShow(section.roles))
      .map((section) => ({
        ...section,
        items: section.items.filter((item) => canShow(item.roles)),
      }))
      .filter((section) => section.items.length > 0);
  }, [role]);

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
        <nav className="px-4 pb-6 space-y-5 overflow-y-auto">
          {visibleSections.map((section) => (
            <div key={section.label}>
              <p
                className={clsx(
                  "px-3 pb-2 text-xs uppercase tracking-wider text-white/60",
                  collapsed && "hidden"
                )}
              >
                {section.label}
              </p>
              <div className="space-y-1">
                {section.items.map((item) => {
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
              </div>
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}
