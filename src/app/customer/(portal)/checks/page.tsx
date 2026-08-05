"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { customerApiFetch } from "@/lib/customerApi";

type CheckItem = {
  check_id: string;
  car_id: string;
  registration: string;
  odometer: number | null;
  checked_at: string;
  item_count: number;
  note: string;
};

type CarItem = { car_id: string; registration: string };

/** ประวัติการเช็คของลูกค้า — กรองตามคันได้ และกดเข้าไปดูรายละเอียดแต่ละใบ */
export default function CheckHistoryPage() {
  const [items, setItems] = useState<CheckItem[]>([]);
  const [cars, setCars] = useState<CarItem[]>([]);
  const [carId, setCarId] = useState("");
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    customerApiFetch<{ items: CarItem[] }>("/api/customer/cars?per_page=100")
      .then((res) => setCars(res.items))
      .catch(() => setCars([]));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const query = carId ? `?car_id=${encodeURIComponent(carId)}` : "";
      const res = await customerApiFetch<{ items: CheckItem[]; total: number }>(
        `/api/customer/checks${query}`
      );
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [carId]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-7">
      <div className="mx-auto w-full max-w-2xl space-y-5">
        <header className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">ประวัติการเช็ค</h1>
            <p className="text-sm text-slate-500">ทั้งหมด {total} รายการ</p>
          </div>
          <Link
            href="/customer"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 hover:bg-slate-100"
          >
            กลับ
          </Link>
        </header>

        <select
          value={carId}
          onChange={(e) => setCarId(e.target.value)}
          className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-500"
        >
          <option value="">ทุกคัน</option>
          {cars.map((car) => (
            <option key={car.car_id} value={car.car_id}>
              {car.registration || car.car_id}
            </option>
          ))}
        </select>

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

        {!loading && !error && items.length === 0 && (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white/60 p-8 text-center text-sm text-slate-500">
            ยังไม่มีประวัติการเช็ค
            <div className="mt-3">
              <Link
                href="/customer/checks/new"
                className="inline-block rounded-xl bg-emerald-500 px-4 py-2 text-sm font-medium text-white"
              >
                บันทึกครั้งแรก
              </Link>
            </div>
          </div>
        )}

        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.check_id}>
              <Link
                href={`/customer/checks/${item.check_id}`}
                className="block rounded-3xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-emerald-300 hover:shadow"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {item.registration || item.car_id}
                    </p>
                    <p className="mt-0.5 text-sm text-slate-500">{item.checked_at}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-medium text-slate-900">
                      {item.odometer !== null ? item.odometer.toLocaleString() : "-"} กม.
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">{item.item_count} ล้อ</p>
                  </div>
                </div>
                {item.note && (
                  <p className="mt-2 border-t border-slate-100 pt-2 text-xs text-slate-500">
                    {item.note}
                  </p>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
