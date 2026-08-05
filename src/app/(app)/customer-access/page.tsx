"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/api";

type CustomerAccount = {
  user_id: string;
  user_name: string;
  display_name: string;
  company_id: string;
  company_name: string;
  user_role: string;
  role_name: string;
  status: string;
  car_count: number;
  tire_count: number;
  last_login_at: string;
};

type CarRow = {
  car_id: string;
  registration: string;
  car_type: string;
  linked: boolean;
};

type TireRow = {
  tire_id: string;
  brand_id: string;
  brand_name: string;
  generation: string;
  tread: string;
  size: string;
  allowed: boolean;
};

type Tab = "cars" | "tires";

/** role ที่กำหนดสิทธิ์ Customer Portal ได้ — ต้องตรงกับ PORTAL_ROLES ใน customer_admin.py */
type RoleFilter = "all" | "R0003" | "R0005";

const ROLE_FILTERS: { value: RoleFilter; label: string }[] = [
  { value: "all", label: "ทั้งหมด" },
  { value: "R0003", label: "ผู้ดูแลบริษัท" },
  { value: "R0005", label: "ลูกค้า" },
];

/** ป้ายสถานะบัญชี — Active = ใช้งานอยู่ (login พอร์ทัลได้), Inactive = ปิดใช้งาน */
function StatusBadge({ status }: { status: string }) {
  const active = status === "Active";
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
        active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
      }`}
    >
      {active ? "ใช้งานอยู่" : "ปิดใช้งาน"}
    </span>
  );
}

/**
 * หน้าจัดการสิทธิ์การใช้งาน Customer Portal ของบัญชี R0003 (ผู้ดูแลบริษัท) และ R0005 (ลูกค้า)
 *
 * ตัวบัญชีสร้าง/แก้ไขที่หน้า "ข้อมูลผู้ใช้งาน" เดิม — หน้านี้ดูแลเฉพาะสิ่งที่หน้าเดิมไม่มีช่อง
 * คือรถที่ลูกค้าเข้าถึงได้ และรุ่นยางที่ลูกค้าเลือกได้ตอนบันทึกการเช็ค
 */
export default function CustomerAccessPage() {
  const [accounts, setAccounts] = useState<CustomerAccount[]>([]);
  const [selected, setSelected] = useState<CustomerAccount | null>(null);
  const [tab, setTab] = useState<Tab>("cars");
  const [cars, setCars] = useState<CarRow[]>([]);
  const [tires, setTires] = useState<TireRow[]>([]);
  const [search, setSearch] = useState("");
  const [accountSearch, setAccountSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [showInactive, setShowInactive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: CustomerAccount[] }>("/api/customer-accounts");
      setAccounts(res.items);
      // ให้แผงข้อมูลด้านขวาใช้ค่าล่าสุดหลังบันทึก (จำนวนรถ/ยาง, สถานะ) แทนค่าตอนกดเลือก
      setSelected((prev) =>
        prev ? res.items.find((item) => item.user_id === prev.user_id) ?? prev : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const openAccount = useCallback(async (account: CustomerAccount) => {
    setSelected(account);
    setTab("cars");
    setSearch("");
    setMessage("");
    setError("");
    try {
      const [carRes, tireRes] = await Promise.all([
        apiFetch<{ items: CarRow[] }>(`/api/customer-accounts/${account.user_id}/cars`),
        apiFetch<{ items: TireRow[] }>(`/api/customer-accounts/${account.user_id}/allowed-tires`),
      ]);
      setCars(carRes.items);
      setTires(tireRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "โหลดข้อมูลไม่สำเร็จ");
    }
  }, []);

  /**
   * รายการบัญชีที่แสดงจริง — ค่าเริ่มต้นเห็นเฉพาะบัญชีสถานะ Active
   * เพราะบัญชีที่ปิดใช้งานแล้ว login เข้าพอร์ทัลไม่ได้ การกำหนดสิทธิ์จึงไม่มีผล
   * (ติ๊ก "แสดงที่ปิดใช้งาน" เพื่อกลับมาแก้ของเดิมได้)
   */
  const visibleAccounts = useMemo(() => {
    const term = accountSearch.trim().toLowerCase();
    return accounts.filter((account) => {
      if (!showInactive && account.status !== "Active") return false;
      if (roleFilter !== "all" && account.user_role !== roleFilter) return false;
      if (!term) return true;
      return [
        account.user_name,
        account.display_name,
        account.company_name,
        account.company_id,
        account.user_id,
      ]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [accounts, accountSearch, roleFilter, showInactive]);

  const activeCount = useMemo(
    () => accounts.filter((account) => account.status === "Active").length,
    [accounts]
  );

  const visibleCars = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return cars;
    return cars.filter(
      (car) =>
        car.registration.toLowerCase().includes(term) ||
        car.car_id.toLowerCase().includes(term)
    );
  }, [cars, search]);

  const visibleTires = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return tires;
    return tires.filter((tire) =>
      [tire.brand_name, tire.generation, tire.size, tire.tire_id]
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }, [tires, search]);

  async function save() {
    if (!selected) return;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      if (tab === "cars") {
        const res = await apiFetch<{ linked: number; skipped: number }>(
          `/api/customer-accounts/${selected.user_id}/cars`,
          {
            method: "PUT",
            body: JSON.stringify({ car_ids: cars.filter((c) => c.linked).map((c) => c.car_id) }),
          }
        );
        setMessage(`บันทึกแล้ว — ผูกรถ ${res.linked} คัน`);
      } else {
        const res = await apiFetch<{ allowed: number }>(
          `/api/customer-accounts/${selected.user_id}/allowed-tires`,
          {
            method: "PUT",
            body: JSON.stringify({ tire_ids: tires.filter((t) => t.allowed).map((t) => t.tire_id) }),
          }
        );
        setMessage(`บันทึกแล้ว — อนุญาตยาง ${res.allowed} รุ่น`);
      }
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  function toggleAllCars(checked: boolean) {
    const ids = new Set(visibleCars.map((c) => c.car_id));
    setCars((prev) => prev.map((c) => (ids.has(c.car_id) ? { ...c, linked: checked } : c)));
  }

  function toggleAllTires(checked: boolean) {
    const ids = new Set(visibleTires.map((t) => t.tire_id));
    setTires((prev) => prev.map((t) => (ids.has(t.tire_id) ? { ...t, allowed: checked } : t)));
  }

  const selectedCarCount = cars.filter((c) => c.linked).length;
  const selectedTireCount = tires.filter((t) => t.allowed).length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">สิทธิ์การใช้งานของลูกค้า</h1>
        <p className="mt-1 text-sm text-slate-500">
          กำหนดรถที่เข้าถึงได้ และรุ่นยางที่เลือกได้ตอนบันทึกการเช็ค — ใช้ได้กับบัญชีสิทธิ์
          &ldquo;ผู้ดูแลบริษัท&rdquo; และ &ldquo;ลูกค้า&rdquo; ส่วนการสร้างบัญชีทำที่หน้า
          &ldquo;ข้อมูลผู้ใช้งาน&rdquo;
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {message}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-600">
            บัญชีที่กำหนดสิทธิ์ได้ ({visibleAccounts.length}
            {showInactive ? ` / ${accounts.length}` : ` / ${activeCount} ที่ใช้งานอยู่`})
          </h2>

          <div className="mb-2 flex gap-1.5">
            {ROLE_FILTERS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setRoleFilter(item.value)}
                className={`rounded-lg px-2.5 py-1 text-xs transition ${
                  roleFilter === item.value
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <input
            value={accountSearch}
            onChange={(e) => setAccountSearch(e.target.value)}
            placeholder="ค้นหาชื่อ / username / บริษัท..."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
          />
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-slate-500">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300"
            />
            แสดงบัญชีที่ปิดใช้งานด้วย
          </label>

          {loading && <p className="mt-3 text-sm text-slate-500">กำลังโหลด...</p>}
          {!loading && accounts.length === 0 && (
            <p className="mt-3 text-sm text-slate-500">
              ยังไม่มีบัญชีที่กำหนดสิทธิ์ได้ — สร้างที่หน้า &ldquo;ข้อมูลผู้ใช้งาน&rdquo;
            </p>
          )}
          {!loading && accounts.length > 0 && visibleAccounts.length === 0 && (
            <p className="mt-3 text-sm text-slate-500">
              ไม่พบบัญชีที่ตรงกับเงื่อนไข
              {!showInactive && " — บัญชีที่ปิดใช้งานถูกซ่อนอยู่"}
            </p>
          )}
          {/* บัญชี R0003 มีหลายร้อยราย — จำกัดความสูงแล้วเลื่อนแทนการดันหน้าให้ยาว */}
          <ul className="mt-3 max-h-[560px] space-y-2 overflow-y-auto pr-1">
            {visibleAccounts.map((account) => (
              <li key={account.user_id}>
                <button
                  type="button"
                  onClick={() => openAccount(account)}
                  className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${
                    selected?.user_id === account.user_id
                      ? "border-blue-400 bg-blue-50"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium text-slate-900">
                      {account.display_name || account.user_name}
                    </p>
                    <StatusBadge status={account.status} />
                  </div>
                  <p className="text-xs text-slate-500">
                    {account.user_name} · {account.company_name || account.company_id || "-"}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {account.role_name || account.user_role} · รถ {account.car_count} · ยาง{" "}
                    {account.tire_count}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          {!selected && (
            <p className="py-16 text-center text-sm text-slate-500">
              เลือกบัญชีลูกค้าทางซ้ายเพื่อกำหนดสิทธิ์
            </p>
          )}

          {selected && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-slate-900">
                      {selected.display_name || selected.user_name}
                    </p>
                    <StatusBadge status={selected.status} />
                  </div>
                  <p className="text-xs text-slate-500">
                    {selected.company_name || selected.company_id || "ยังไม่ได้กำหนดบริษัท"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={save}
                  disabled={busy}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-60"
                >
                  {busy ? "กำลังบันทึก..." : "บันทึก"}
                </button>
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl bg-slate-50 px-3 py-3 text-sm sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-slate-500">ชื่อผู้ใช้</dt>
                  <dd className="text-slate-900">{selected.user_name || "-"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">บริษัท</dt>
                  <dd className="text-slate-900">
                    {selected.company_name || selected.company_id || "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">สิทธิ์</dt>
                  <dd className="text-slate-900">
                    {selected.role_name || selected.user_role || "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">สถานะ</dt>
                  <dd className={selected.status === "Active" ? "text-emerald-700" : "text-slate-500"}>
                    {selected.status === "Active" ? "ใช้งานอยู่" : "ปิดใช้งาน"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">เข้าใช้ล่าสุด</dt>
                  <dd className="text-slate-900">{selected.last_login_at || "ยังไม่เคยเข้าใช้"}</dd>
                </div>
              </dl>

              {selected.status !== "Active" && (
                <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
                  บัญชีนี้ถูกปิดใช้งาน — แก้สิทธิ์ได้ แต่ลูกค้าจะยัง login เข้าพอร์ทัลไม่ได้จนกว่าจะเปิดใช้งานที่หน้า
                  &ldquo;ข้อมูลผู้ใช้งาน&rdquo;
                </p>
              )}

              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => { setTab("cars"); setSearch(""); }}
                  className={`rounded-lg px-3 py-1.5 text-sm ${
                    tab === "cars" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  รถ ({selectedCarCount}/{cars.length})
                </button>
                <button
                  type="button"
                  onClick={() => { setTab("tires"); setSearch(""); }}
                  className={`rounded-lg px-3 py-1.5 text-sm ${
                    tab === "tires" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  ยาง ({selectedTireCount}/{tires.length})
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tab === "cars" ? "ค้นหาทะเบียน..." : "ค้นหายี่ห้อ/รุ่น/ขนาด..."}
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
                />
                <button
                  type="button"
                  onClick={() => (tab === "cars" ? toggleAllCars(true) : toggleAllTires(true))}
                  className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600 hover:bg-slate-200"
                >
                  เลือกทั้งหมดที่แสดง
                </button>
                <button
                  type="button"
                  onClick={() => (tab === "cars" ? toggleAllCars(false) : toggleAllTires(false))}
                  className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600 hover:bg-slate-200"
                >
                  ล้างที่แสดง
                </button>
              </div>

              <div className="mt-3 max-h-[480px] overflow-y-auto rounded-xl border border-slate-100">
                {tab === "cars" ? (
                  <ul className="divide-y divide-slate-100">
                    {visibleCars.map((car) => (
                      <li key={car.car_id}>
                        <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-slate-50">
                          <input
                            type="checkbox"
                            checked={car.linked}
                            onChange={(e) =>
                              setCars((prev) =>
                                prev.map((c) =>
                                  c.car_id === car.car_id ? { ...c, linked: e.target.checked } : c
                                )
                              )
                            }
                            className="h-4 w-4 rounded border-slate-300"
                          />
                          <span className="flex-1 text-sm text-slate-900">{car.registration || car.car_id}</span>
                          <span className="text-xs text-slate-400">{car.car_type}</span>
                        </label>
                      </li>
                    ))}
                    {visibleCars.length === 0 && (
                      <li className="px-3 py-6 text-center text-sm text-slate-500">ไม่พบรถ</li>
                    )}
                  </ul>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {visibleTires.map((tire) => (
                      <li key={tire.tire_id}>
                        <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-slate-50">
                          <input
                            type="checkbox"
                            checked={tire.allowed}
                            onChange={(e) =>
                              setTires((prev) =>
                                prev.map((t) =>
                                  t.tire_id === tire.tire_id
                                    ? { ...t, allowed: e.target.checked }
                                    : t
                                )
                              )
                            }
                            className="h-4 w-4 rounded border-slate-300"
                          />
                          <span className="flex-1 text-sm text-slate-900">
                            {tire.brand_name || "-"}
                            {tire.generation ? ` · ${tire.generation}` : ""}
                          </span>
                          <span className="text-xs text-slate-400">
                            {tire.size}
                            {tire.tread ? ` · ดอก ${tire.tread}` : ""}
                          </span>
                        </label>
                      </li>
                    ))}
                    {visibleTires.length === 0 && (
                      <li className="px-3 py-6 text-center text-sm text-slate-500">ไม่พบยาง</li>
                    )}
                  </ul>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
