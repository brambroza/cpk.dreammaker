"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { clearAuth, getToken } from "@/lib/api";
import { useStoredUser } from "@/lib/useStoredUser";

const ALL_ROLES = ["R0001", "R0002", "R0003", "R0004"];
const ROUTE_ROLES: Array<[string, string[]]> = [
  ["/users", ["R0001", "R0003"]],
  ["/customer-access", ["R0001", "R0003"]],
  ["/company", ["R0001", "R0002"]],
  ["/sales-tracking", ["R0001", "R0002"]],
  ["/vehicle-maintenance", ["R0001", "R0002", "R0003"]],
  ["/repair-approvals", ["R0001", "R0002", "R0003"]],
  ["/cars-new", ["R0001", "R0002", "R0003"]],
  ["/tires", ["R0001", "R0002"]],
  ["/stock", ["R0001"]],
  ["/brand-tires", ["R0001"]],
  ["/brand-cars", ["R0001"]],
  ["/tire-sizes", ["R0001"]],
];

function canOpenRoute(pathname: string, role: string) {
  const rule = ROUTE_ROLES.find(([prefix]) => pathname.startsWith(prefix));
  return rule ? rule[1].includes(role) : ALL_ROLES.includes(role);
}

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const user = useStoredUser();
  const role = user?.user_role || "";
  const token = getToken();
  const authorized = Boolean(token && role && canOpenRoute(pathname, role));

  useEffect(() => {
    if (!token) {
      router.replace("/login");
      return;
    }
    if (!role) return;
    if (!ALL_ROLES.includes(role)) {
      clearAuth();
      router.replace("/login");
      return;
    }
    if (!canOpenRoute(pathname, role)) {
      router.replace("/dashboard");
    }
  }, [pathname, role, router, token]);

  if (!authorized) {
    return <div className="min-h-screen flex items-center justify-center text-slate-500">Loading...</div>;
  }

  return <>{children}</>;
}
