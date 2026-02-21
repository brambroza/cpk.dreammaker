"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import StatCard from "@/components/StatCard";
import { formatThaiCurrency } from "@/utils/format-number";

type DashboardStats = {
  car_all: number;
  count_serviced: number;
  count_not_serviced: number;
  companies_active: number;
  users_active: number;
  tires_active: number;
  checks_today: number;
  checks_7d: number;
  recent_checks: {
    id: string;
    car_registration: string;
    check_date: string;
    distance: string;
  }[];
  low_stock: {
    tire_id: string;
    identity: string;
    brand: string;
    amount: number;
  }[];
};

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<DashboardStats>("/api/dashboard")
      .then((data) => setStats(data))
      .catch((e) => setError(e instanceof Error ? e.message : "Load dashboard failed"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Dashboard</h1>
        <p className="text-sm text-slate-500">ภาพรวมสถานะรถในระบบ</p>
      </div>

      {loading ? (
        <div className="text-sm text-slate-500">Loading...</div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </div>
      ) : (
        <>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            <StatCard
              title="จำนวนรถทั้งหมด"
              value={stats?.car_all ?? 0}
              hint="รวมทั้งหมดในระบบ"
              variant="primary"
            />
            <StatCard
              title="รถเข้ารับบริการ"
              value={stats?.count_serviced ?? 0}
              hint="มีประวัติการเช็ค"
              variant="success"
            />
            <StatCard
              title="รถไม่เข้ารับบริการ"
              value={stats?.count_not_serviced ?? 0}
              hint="ยังไม่มีประวัติ"
              variant="warning"
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <div className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
              <div className="text-sm font-semibold text-slate-700">สรุปองค์กร</div>
              <div className="mt-4 grid gap-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">บริษัทที่ใช้งาน</span>
                  <span className="font-semibold text-slate-900">{stats?.companies_active ?? 0}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">ผู้ใช้งานทั้งหมด</span>
                  <span className="font-semibold text-slate-900">{stats?.users_active ?? 0}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">รายการยาง</span>
                  <span className="font-semibold text-slate-900">{stats?.tires_active ?? 0}</span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
              <div className="text-sm font-semibold text-slate-700">การเช็คสภาพ</div>
              <div className="mt-4 grid gap-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">วันนี้</span>
                  <span className="font-semibold text-slate-900">{stats?.checks_today ?? 0}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">7 วันล่าสุด</span>
                  <span className="font-semibold text-slate-900">{stats?.checks_7d ?? 0}</span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
              <div className="text-sm font-semibold text-slate-700">ยางคงเหลือน้อย</div>
              <div className="mt-4 space-y-3 text-sm">
                {stats?.low_stock?.length ? (
                  stats.low_stock.map((item) => (
                    <div key={item.tire_id} className="flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-slate-900">{item.identity || item.tire_id}</div>
                        <div className="text-xs text-slate-500">{item.brand}</div>
                      </div>
                      <span className="rounded-full bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-600">
                        {item.amount}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="text-xs text-slate-500">ไม่มีรายการคงเหลือน้อย</div>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-blue-100 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-blue-50 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-700">การเช็คล่าสุด</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-blue-50 text-slate-600">
                  <tr>
                    <th className="px-5 py-3 text-left font-semibold">ทะเบียนรถ</th>
                    <th className="px-5 py-3 text-left font-semibold">วันที่เช็ค</th>
                    <th className="px-5 py-3 text-left font-semibold">เลขไมล์</th>
                  </tr>
                </thead>
                <tbody>
                  {stats?.recent_checks?.length ? (
                    stats.recent_checks.map((row) => (
                      <tr key={row.id} className="border-t border-blue-50">
                        <td className="px-5 py-3">{row.car_registration}</td>
                        <td className="px-5 py-3">{row.check_date}</td>
                        <td className="px-5 py-3">{formatThaiCurrency(row.distance, { showSymbol: false, decimals: 0 })}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={3} className="px-5 py-6 text-center text-slate-500">
                        ยังไม่มีข้อมูล
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
