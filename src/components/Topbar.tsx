"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, clearAuth } from "@/lib/api";
import { useStoredUser } from "@/lib/useStoredUser";

type RepairNotification = {
  kind: "repair";
  id: number;
  repair_id: number;
  registration: string;
  company: string;
  repair_type: string;
  description: string;
  created_at: string | null;
  unread: boolean;
};

type RepairNotificationsResponse = {
  items: Omit<RepairNotification, "kind">[];
  unread_count: number;
};

type DocumentNotification = {
  kind: "document";
  id: string;
  car_id: string;
  document_type: "tax" | "act" | "insurance";
  document_label: string;
  registration: string;
  company: string;
  expiry_date: string;
  days_remaining: number;
  unread: boolean;
};

type DocumentNotificationsResponse = {
  items: Omit<DocumentNotification, "kind">[];
  unread_count: number;
};

type AppNotification = RepairNotification | DocumentNotification;

const EMPTY_REPAIR_NOTIFICATIONS: RepairNotificationsResponse = { items: [], unread_count: 0 };
const EMPTY_DOCUMENT_NOTIFICATIONS: DocumentNotificationsResponse = { items: [], unread_count: 0 };
const BANGKOK_DATE_TIME_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Bangkok",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function documentDueText(daysRemaining: number) {
  if (daysRemaining < 0) return `หมดอายุแล้ว ${Math.abs(daysRemaining)} วัน`;
  if (daysRemaining === 0) return "หมดอายุวันนี้";
  return `เหลือ ${daysRemaining} วัน`;
}

function formatExpiryDate(value: string) {
  const [year, month, day] = value.split("-");
  return year && month && day ? `${day}/${month}/${year}` : value;
}

function formatBangkokDateTime(value: string) {
  const normalizedValue = value.trim().replace(" ", "T");
  const hasTimeZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalizedValue);
  const date = new Date(hasTimeZone ? normalizedValue : `${normalizedValue}Z`);

  if (Number.isNaN(date.getTime())) return value;

  const parts = Object.fromEntries(
    BANGKOK_DATE_TIME_FORMATTER.formatToParts(date).map(({ type, value: partValue }) => [type, partValue])
  );
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute} น.`;
}

function NotificationItem({
  notification,
  onOpen,
}: {
  notification: AppNotification;
  onOpen: (notification: AppNotification) => void;
}) {
  const isDocument = notification.kind === "document";

  return (
    <button
      type="button"
      onClick={() => onOpen(notification)}
      className="w-full rounded-xl px-3 py-3 text-left transition hover:bg-blue-50"
    >
      <div className="flex gap-3">
        <span
          className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${isDocument ? "bg-amber-500" : "bg-rose-500"}`}
          style={{ opacity: notification.unread ? 1 : 0 }}
        />
        <div className="min-w-0 flex-1">
          {isDocument ? (
            <>
              <p className="truncate text-sm font-semibold text-slate-800">
                {notification.document_label}{notification.days_remaining < 0 ? "หมดอายุ" : "ใกล้หมดอายุ"} · {notification.registration}
              </p>
              <p className="mt-0.5 truncate text-xs text-slate-500">{notification.company}</p>
              <p className={`mt-1 text-xs font-semibold ${notification.days_remaining < 0 ? "text-rose-600" : "text-amber-700"}`}>
                {documentDueText(notification.days_remaining)} · {formatExpiryDate(notification.expiry_date)}
              </p>
            </>
          ) : (
            <>
              <p className="truncate text-sm font-semibold text-slate-800">แจ้งซ่อมใหม่ · {notification.registration}</p>
              <p className="mt-0.5 truncate text-xs text-slate-500">{notification.company} · {notification.repair_type}</p>
              <p className="mt-1 line-clamp-2 text-xs text-slate-600">{notification.description}</p>
              {notification.created_at ? (
                <p className="mt-1.5 text-[11px] text-slate-400">
                  {formatBangkokDateTime(notification.created_at)}
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>
    </button>
  );
}

export default function Topbar({ onToggle ,collapsed }: { onToggle: () => void; collapsed: boolean }) {
  const router = useRouter();
  const user = useStoredUser();
  const userName = user?.user_name || user?.user_username || "Administrator";
  const userRole = user?.user_role || "";
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);

  const canViewNotifications = ["R0001", "R0002", "R0003"].includes(userRole);

  useEffect(() => {
    if (!canViewNotifications) return;

    let active = true;
    async function loadNotifications() {
      const [repairs, documents] = await Promise.all([
        apiFetch<RepairNotificationsResponse>(
          "/api/vehicle-maintenance/repair-notifications?limit=8"
        ).catch(() => EMPTY_REPAIR_NOTIFICATIONS),
        apiFetch<DocumentNotificationsResponse>(
          "/api/vehicle-maintenance/document-notifications?days=30&limit=8"
        ).catch(() => EMPTY_DOCUMENT_NOTIFICATIONS),
      ]);
      if (!active) return;

      const repairItems: RepairNotification[] = repairs.items.map((item) => ({ ...item, kind: "repair" }));
      const documentItems: DocumentNotification[] = documents.items.map((item) => ({ ...item, kind: "document" }));
      setNotifications([...repairItems, ...documentItems].slice(0, 12));
      setUnreadCount((repairs.unread_count || 0) + (documents.unread_count || 0));
    }
    loadNotifications();
    const interval = window.setInterval(loadNotifications, 30_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [canViewNotifications]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (!menuRef.current) return;
      if (!menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setNotificationsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  function onLogout() {
    clearAuth();
    router.replace("/login");
  }

  async function openNotification(notification: AppNotification) {
    setNotificationsOpen(false);
    if (notification.unread) {
      setNotifications((items) =>
        items.map((item) =>
          item.kind === notification.kind && item.id === notification.id
            ? { ...item, unread: false }
            : item
        )
      );
      setUnreadCount((count) => Math.max(0, count - 1));
      try {
        const path = notification.kind === "repair"
          ? `/api/vehicle-maintenance/repair-notifications/${notification.id}/read`
          : `/api/vehicle-maintenance/document-notifications/${encodeURIComponent(notification.car_id)}/${notification.document_type}/read`;
        await apiFetch(path, { method: "POST" });
      } catch {
        // ไปยังหน้ารายละเอียดได้แม้สถานะอ่านไม่อัปเดต
      }
    }
    router.push(notification.kind === "repair" ? "/repair-approvals" : "/vehicle-maintenance");
  }

  return (
    <header className="sticky top-0 z-20 bg-white/80 backdrop-blur border-b border-blue-100">
      <div className="flex items-center justify-between px-4 py-3 sm:px-6 sm:py-4">
        <button
          onClick={onToggle}
          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-blue-600 to-sky-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-blue-200"
        >
          <span className="text-base">☰</span>
          <span className="hidden sm:inline">{collapsed? 'แสดง' : 'ย่อ'}</span>
          <span className="sm:hidden">เมนู</span>
        </button>
        <div className="flex items-center gap-2" ref={menuRef}>
          {canViewNotifications ? <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotificationsOpen((prev) => !prev);
                setMenuOpen(false);
              }}
              aria-label="การแจ้งเตือน"
              className="relative grid h-11 w-11 place-items-center rounded-full border border-blue-100 bg-white text-lg text-slate-600 shadow-sm transition hover:bg-blue-50"
            >
              <span aria-hidden="true">🔔</span>
              {unreadCount > 0 ? (
                <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-rose-500 px-1 text-center text-[10px] font-bold leading-5 text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              ) : null}
            </button>

            {notificationsOpen && (
              <div className="absolute right-0 mt-3 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <p className="font-semibold text-slate-800">การแจ้งเตือน</p>
                  {unreadCount > 0 ? <span className="text-xs font-medium text-rose-600">ใหม่ {unreadCount} รายการ</span> : null}
                </div>
                <div className="max-h-96 overflow-y-auto p-2">
                  {notifications.length === 0 ? (
                    <p className="px-3 py-8 text-center text-sm text-slate-500">ยังไม่มีรายการแจ้งเตือน</p>
                  ) : notifications.map((notification) => (
                    <NotificationItem
                      key={`${notification.kind}-${notification.id}`}
                      notification={notification}
                      onOpen={openNotification}
                    />
                  ))}
                </div>
                <div className="grid grid-cols-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setNotificationsOpen(false);
                      router.push("/repair-approvals");
                    }}
                    className="px-3 py-3 text-xs font-semibold text-blue-600 hover:bg-blue-50"
                  >
                    ดูงานซ่อม
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNotificationsOpen(false);
                      router.push("/vehicle-maintenance");
                    }}
                    className="border-l border-slate-100 px-3 py-3 text-xs font-semibold text-amber-700 hover:bg-amber-50"
                  >
                    ดูเอกสารรถ
                  </button>
                </div>
              </div>
            )}
          </div> : null}

          <div className="relative">
            <button
              onClick={() => {
                setMenuOpen((prev) => !prev);
                setNotificationsOpen(false);
              }}
              className="flex items-center gap-3 rounded-full border border-blue-100 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm"
            >
              <span className="h-8 w-8 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs">
                {userName?.[0]?.toUpperCase() || "U"}
              </span>
              <span className="hidden sm:inline">{userName}</span>
              <span className="text-slate-400">▾</span>
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-3 w-52 rounded-2xl border border-blue-100 bg-white p-2 shadow-xl">
              <button
                onClick={() => {
                  setMenuOpen(false);
                  router.push("/myprofile");
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-slate-600 hover:bg-blue-50"
              >
                <span>🙍</span>
                <span>โปรไฟล์</span>
              </button>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  router.push("/change-password");
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-slate-600 hover:bg-blue-50"
              >
                <span>🔐</span>
                <span>เปลี่ยนรหัสผ่าน</span>
              </button>
              <div className="my-2 h-px bg-blue-100" />
              <button
                onClick={onLogout}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
              >
                <span>↩</span>
                <span>ออกจากระบบ</span>
              </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
