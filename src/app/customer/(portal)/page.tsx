"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { clearCustomerAuth, customerApiFetch } from "@/lib/customerApi";

type CustomerProfile = {
  user_id: string;
  user_name: string;
  firstname: string;
  lastname: string;
  phone: string;
  email: string;
  company_id: string;
  company_name: string;
  car_total: number;
};

/** หน้าแรกของลูกค้าหลัง login — แสดงโปรไฟล์และทางเข้าฟีเจอร์หลัก */
export default function CustomerHomePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setProfile(await customerApiFetch<CustomerProfile>("/api/customer/me"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  function logout() {
    clearCustomerAuth();
    router.replace("/customer/login");
  }

  const fullName = profile ? `${profile.firstname} ${profile.lastname}`.trim() : "";

  return (
    <div className="min-h-screen bg-slate-50 px-5 py-8">
      <div className="mx-auto w-full max-w-2xl space-y-5">
        <header className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">สวัสดี</p>
            <h1 className="text-xl font-semibold text-slate-900">
              {fullName || profile?.user_name || "ลูกค้า"}
            </h1>
          </div>
          <button
            type="button"
            onClick={logout}
            className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-100"
          >
            ออกจากระบบ
          </button>
        </header>

        {loading && (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-slate-500">
            กำลังโหลด...
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}

        {profile && !loading && (
          <>
            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-sm font-semibold text-slate-500">ข้อมูลบัญชี</h2>
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">ชื่อผู้ใช้</dt>
                  <dd className="font-medium text-slate-900">{profile.user_name}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">บริษัท</dt>
                  <dd className="font-medium text-slate-900">
                    {profile.company_name || profile.company_id || "-"}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">เบอร์โทร</dt>
                  <dd className="font-medium text-slate-900">{profile.phone || "-"}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">รถที่เข้าถึงได้</dt>
                  <dd className="font-medium text-slate-900">{profile.car_total} คัน</dd>
                </div>
              </dl>
            </section>

            {profile.car_total === 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                ยังไม่มีรถที่ผูกกับบัญชีนี้ กรุณาติดต่อผู้ดูแลเพื่อกำหนดสิทธิ์การเข้าถึงรถ
              </div>
            )}

            <section className="grid gap-3 sm:grid-cols-2">
              <Link
                href="/customer/checks/new"
                className="rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 p-5 text-white shadow-lg shadow-emerald-500/25 transition hover:opacity-95"
              >
                <span className="text-2xl">📝</span>
                <p className="mt-2 font-semibold">บันทึกการเช็ครถ</p>
                <p className="mt-0.5 text-xs text-white/80">กรอกเลขไมล์และข้อมูลยาง</p>
              </Link>
              <Link
                href="/customer/checks"
                className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-300"
              >
                <span className="text-2xl">📋</span>
                <p className="mt-2 font-semibold text-slate-900">ประวัติการเช็ค</p>
                <p className="mt-0.5 text-xs text-slate-500">ดูรายการที่เคยบันทึกไว้</p>
              </Link>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
