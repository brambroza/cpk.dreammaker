"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { customerApiFetch } from "@/lib/customerApi";

type CheckDetailItem = {
  wheel_position: string;
  brand_name: string;
  generation: string;
  tire_serial: string;
  tread: string;
  tread_depth: number | null;
  pressure: number | null;
  remark: string;
  accumulated_km: number | null;
};

type CheckDetail = {
  check_id: string;
  car_id: string;
  registration: string;
  odometer: number | null;
  checked_at: string;
  note: string;
  items: CheckDetailItem[];
};

/** รายละเอียดใบเช็ค 1 ใบ พร้อมระยะสะสมของยางแต่ละเส้น */
export default function CheckDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [detail, setDetail] = useState<CheckDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    customerApiFetch<CheckDetail>(`/api/customer/checks/${id}`)
      .then(setDetail)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "โหลดข้อมูลไม่สำเร็จ")
      )
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-7">
      <div className="mx-auto w-full max-w-2xl space-y-5">
        <header className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-semibold text-slate-900">รายละเอียดการเช็ค</h1>
          <Link
            href="/customer/checks"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 hover:bg-slate-100"
          >
            กลับ
          </Link>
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

        {detail && (
          <>
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-lg font-semibold text-slate-900">
                    {detail.registration || detail.car_id}
                  </p>
                  <p className="mt-0.5 text-sm text-slate-500">{detail.checked_at}</p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-semibold text-slate-900">
                    {detail.odometer !== null ? detail.odometer.toLocaleString() : "-"}
                  </p>
                  <p className="text-xs text-slate-500">กม.</p>
                </div>
              </div>
              {detail.note && (
                <p className="mt-3 border-t border-slate-100 pt-3 text-sm text-slate-600">
                  {detail.note}
                </p>
              )}
              <p className="mt-3 text-xs text-slate-400">เลขที่ {detail.check_id}</p>
            </section>

            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-600">
                ยางที่บันทึก ({detail.items.length} ตำแหน่ง)
              </h2>
              {detail.items.map((item) => (
                <div
                  key={item.wheel_position}
                  className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-sm font-semibold text-emerald-700">
                      ล้อที่ {item.wheel_position}
                    </span>
                    {item.accumulated_km !== null && (
                      <span className="text-xs text-slate-500">
                        ระยะสะสม {item.accumulated_km.toLocaleString()} กม.
                      </span>
                    )}
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                    <div>
                      <dt className="text-xs text-slate-500">ยี่ห้อ</dt>
                      <dd className="text-slate-900">{item.brand_name || "-"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">รุ่น</dt>
                      <dd className="text-slate-900">{item.generation || "-"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">เลขยาง</dt>
                      <dd className="text-slate-900">{item.tire_serial || "-"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">ดอกยาง</dt>
                      <dd className="text-slate-900">{item.tread || "-"}</dd>
                    </div>
                  </dl>
                  {item.remark && (
                    <p className="mt-2 text-xs text-slate-500">{item.remark}</p>
                  )}
                </div>
              ))}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
