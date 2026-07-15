"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/api";
import { AutoCompleteSelect } from "@/components/AutoComplete";
import Pagination from "@/components/Pagination";

type SelectOption = { id: string; label: string };
type CarOptionsResponse = { companies: { value: string; label: string }[] };
type TrackingItem = {
  id: string;
  company: string;
  registration: string;
  check_count: number;
  check_dates: string[];
  last_check_date: string;
  status: "complete" | "follow_up";
};
type TrackingResponse = { items: TrackingItem[]; total: number; page: number; per_page: number };

const CHECK_COLUMNS = ["ครั้งที่ 1", "ครั้งที่ 2", "ครั้งที่ 3", "ครั้งที่ 4"];

function formatCheckDate(value: string) {
  if (!value) return "—";
  return value.split(" ")[0] || value;
}

function CheckCell({ value, index }: { value?: string; index: number }) {
  if (value) {
    return <div className="inline-flex items-center gap-2 whitespace-nowrap text-slate-700"><span className="flex h-5 w-5 items-center justify-center rounded-md bg-emerald-100 text-xs font-bold text-emerald-600">✓</span><span>{formatCheckDate(value)}</span></div>;
  }
  return <span className={index === 3 ? "text-amber-500" : "text-rose-400"}>{index === 3 ? "⌛ รอตรวจ" : "✕"}</span>;
}

export default function CarCheckTrackingPage() {
  const [items, setItems] = useState<TrackingItem[]>([]);
  const [companyOptions, setCompanyOptions] = useState<SelectOption[]>([]);
  const [company, setCompany] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const perPage = 20;

  const loadTracking = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), per_page: String(perPage) });
      if (company) params.set("company", company);
      if (startDate) params.set("start_date", startDate);
      if (endDate) params.set("end_date", endDate);
      const data = await apiFetch<TrackingResponse>(`/api/car-check-tracking?${params.toString()}`);
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ไม่สามารถโหลดรายงานได้");
    } finally {
      setLoading(false);
    }
  }, [company, endDate, page, startDate]);

  useEffect(() => {
    apiFetch<CarOptionsResponse>("/api/car/options")
      .then((data) => setCompanyOptions((data.companies || []).map((item) => ({ id: item.value, label: item.label }))))
      .catch(() => setCompanyOptions([]));
  }, []);

  useEffect(() => { loadTracking(); }, [loadTracking]);

  const totalPages = useMemo(() => Math.max(1, Math.ceil(total / perPage)), [total]);
  const isFiltered = Boolean(company || startDate || endDate);

  function clearFilters() {
    setCompany("");
    setStartDate("");
    setEndDate("");
    setPage(1);
  }

  return (
    <div className="space-y-6">
      <section className="relative z-10 rounded-3xl border border-blue-100 bg-white shadow-sm">
        <div className="rounded-t-3xl border-b border-blue-50 bg-gradient-to-r from-blue-700 via-sky-600 to-cyan-500 px-6 py-6 text-white sm:px-7">
          <h1 className="text-2xl font-semibold tracking-tight">รายงานติดตามการเช็ครถ</h1>
          <p className="mt-1 text-sm text-white/80">ติดตามสถานะการตรวจรถของแต่ละบริษัทในมุมมองเดียว</p>
        </div>
        <div className="grid gap-4 p-5 sm:p-6 lg:grid-cols-[minmax(240px,1fr)_180px_180px_auto] lg:items-end">
          <AutoCompleteSelect label="บริษัท / สาขา" value={company} options={companyOptions} placeholder="ทุกบริษัท" onChange={(value) => { setCompany(value); setPage(1); }} />
          <label className="block text-sm font-semibold text-slate-600">วันที่ตรวจล่าสุด ตั้งแต่<input value={startDate} onChange={(event) => { setStartDate(event.target.value); setPage(1); }} type="date" className="mt-2 h-11 w-full rounded-xl border border-blue-100 bg-white px-3 text-sm font-normal text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100" /></label>
          <label className="block text-sm font-semibold text-slate-600">ถึงวันที่<input value={endDate} onChange={(event) => { setEndDate(event.target.value); setPage(1); }} type="date" className="mt-2 h-11 w-full rounded-xl border border-blue-100 bg-white px-3 text-sm font-normal text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100" /></label>
          {isFiltered ? <button onClick={clearFilters} className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-600 transition hover:bg-slate-50">ล้างตัวกรอง</button> : <div className="hidden lg:block" />}
        </div>
      </section>

      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_16px_45px_rgba(15,23,42,0.06)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div><h2 className="font-semibold text-slate-800">ภาพรวมการตรวจสภาพ</h2><p className="mt-0.5 text-sm text-slate-500">สีเขียว = ตรวจครบอย่างน้อย 3 ครั้ง · สีแดง = ต้องติดตาม</p></div>
          <span className="rounded-full bg-sky-50 px-3 py-1.5 text-sm font-semibold text-sky-700">{total.toLocaleString("th-TH")} คัน</span>
        </div>
        {error ? <div className="m-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
        <div className="overflow-x-auto">
          <table className="min-w-[1050px] w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500"><tr><th className="px-6 py-4 font-semibold">บริษัท</th><th className="px-5 py-4 font-semibold">ทะเบียนรถ</th>{CHECK_COLUMNS.map((column) => <th key={column} className="px-5 py-4 font-semibold">{column}</th>)}<th className="px-5 py-4 font-semibold">ตรวจล่าสุด</th><th className="px-6 py-4 font-semibold">สถานะ</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? <tr><td colSpan={8} className="px-6 py-12 text-center text-slate-500">กำลังโหลดรายงาน...</td></tr> : null}
              {!loading && items.length === 0 ? <tr><td colSpan={8} className="px-6 py-12 text-center text-slate-500">ไม่พบข้อมูลรถตามตัวกรองที่เลือก</td></tr> : null}
              {!loading && items.map((item) => <tr key={item.id} className="transition-colors hover:bg-sky-50/40"><td className="max-w-[250px] px-6 py-4 font-medium text-slate-700">{item.company}</td><td className="px-5 py-4 text-base font-semibold text-slate-900">{item.registration || "—"}</td>{CHECK_COLUMNS.map((_, index) => <td key={index} className="px-5 py-4"><CheckCell value={item.check_dates[index]} index={index} /></td>)}<td className="px-5 py-4 font-medium text-slate-700">{formatCheckDate(item.last_check_date)}</td><td className="px-6 py-4"><span className={item.status === "complete" ? "inline-flex items-center gap-2 text-emerald-700" : "inline-flex items-center gap-2 text-rose-600"}><span className={item.status === "complete" ? "h-3 w-3 rounded-full bg-emerald-400 shadow-[0_0_0_4px_rgba(52,211,153,0.12)]" : "h-3 w-3 rounded-full bg-rose-500 shadow-[0_0_0_4px_rgba(244,63,94,0.12)]"} />{item.status === "complete" ? "ปกติ" : `ติดตาม (${item.check_count}/3)`}</span></td></tr>)}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 px-6 py-4"><p className="text-sm text-slate-500">แสดง {items.length} จาก {total.toLocaleString("th-TH")} รายการ</p><Pagination current={page} totalPages={totalPages} onChange={setPage} /></div>
      </section>
    </div>
  );
}
