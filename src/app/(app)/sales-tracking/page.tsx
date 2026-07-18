"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/api";
import { AutoCompleteSelect } from "@/components/AutoComplete";
import Drawer from "@/components/Drawer";

type SelectOption = { id: string; label: string };
type SalesRow = { id: string; label: string; months: Record<string, number>; total: number; average: number };
type SummaryResponse = { months: string[]; items: SalesRow[]; staff: SelectOption[]; start_date: string; end_date: string };
type Job = { id: string; company: string; registration: string; check_date: string };
type JobsResponse = { items: Job[]; total: number };

const MONTH_LABELS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

function monthLabel(key: string) {
  const month = Number(key.slice(5, 7));
  return MONTH_LABELS[month - 1] || key;
}

function formatDate(value: string) {
  return value ? value.split(" ")[0] : "—";
}

export default function SalesTrackingPage() {
  const [months, setMonths] = useState<string[]>([]);
  const [rows, setRows] = useState<SalesRow[]>([]);
  const [staffOptions, setStaffOptions] = useState<SelectOption[]>([]);
  const [staffId, setStaffId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeSales, setActiveSales] = useState<SalesRow | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobsLoading, setJobsLoading] = useState(false);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (staffId) params.set("user_id", staffId);
      if (startDate) params.set("start_date", startDate);
      if (endDate) params.set("end_date", endDate);
      const query = params.toString();
      const data = await apiFetch<SummaryResponse>(`/api/sales-tracking${query ? `?${query}` : ""}`);
      setMonths(data.months || []);
      setRows(data.items || []);
      setStaffOptions(data.staff || []);
      if (!startDate) setStartDate(data.start_date || "");
      if (!endDate) setEndDate(data.end_date || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "ไม่สามารถโหลดรายงานได้");
    } finally {
      setLoading(false);
    }
  }, [endDate, staffId, startDate]);

  useEffect(() => { loadSummary(); }, [loadSummary]);

  const grandTotal = useMemo(() => rows.reduce((total, row) => total + row.total, 0), [rows]);
  const selectedName = activeSales?.label || "";

  async function openJobs(row: SalesRow) {
    setActiveSales(row);
    setJobs([]);
    setJobsLoading(true);
    try {
      const params = new URLSearchParams({ start_date: startDate, end_date: endDate });
      const data = await apiFetch<JobsResponse>(`/api/sales-tracking/${row.id}/jobs?${params.toString()}`);
      setJobs(data.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ไม่สามารถโหลดรายการงานได้");
    } finally {
      setJobsLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="relative z-10 rounded-3xl border border-indigo-100 bg-white shadow-sm">
        <div className="rounded-t-3xl bg-gradient-to-r from-indigo-700 via-blue-700 to-sky-600 px-6 py-6 text-white sm:px-7">
          <h1 className="text-2xl font-semibold tracking-tight">รายงานติดตามงานของเซล</h1>
          <p className="mt-1 text-sm text-white/80">เปรียบเทียบจำนวนงานเช็ครถของผู้ดูแลฝ่ายขายรายเดือน</p>
        </div>
        <div className="grid gap-4 p-5 sm:p-6 lg:grid-cols-[minmax(240px,1fr)_180px_180px_auto] lg:items-end">
          <AutoCompleteSelect label="พนักงานขาย" value={staffId} options={staffOptions} placeholder="พนักงานทุกคน" onChange={setStaffId} />
          <label className="block text-sm font-semibold text-slate-600">ตั้งแต่วันที่<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-indigo-100 px-3 text-sm font-normal outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" /></label>
          <label className="block text-sm font-semibold text-slate-600">ถึงวันที่<input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-indigo-100 px-3 text-sm font-normal outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" /></label>
          <button onClick={loadSummary} className="h-11 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700">แสดงรายงาน</button>
        </div>
      </section>

      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_16px_45px_rgba(15,23,42,0.06)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4"><div><h2 className="font-semibold text-slate-800">สรุปผลงานรายเดือน</h2><p className="mt-0.5 text-sm text-slate-500">คลิก “ดูรายการ” เพื่อดูรายละเอียดงานของเซล</p></div><span className="rounded-full bg-indigo-50 px-3 py-1.5 text-sm font-semibold text-indigo-700">รวม {grandTotal.toLocaleString("th-TH")} งาน</span></div>
        {error ? <div className="m-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
        <div className="overflow-x-auto">
          <table className="min-w-[850px] w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="sticky left-0 z-1 bg-slate-50 px-6 py-4 font-semibold">พนักงาน</th>
                {months.map((month) => <th key={month} className="px-5 py-4 text-center font-semibold">{monthLabel(month)}</th>)}<th className="px-5 py-4 text-center font-semibold">รวม</th><th className="px-5 py-4 text-center font-semibold">เฉลี่ย/เดือน</th><th className="px-6 py-4 font-semibold" /></tr></thead><tbody className="divide-y divide-slate-100">{loading ? <tr><td colSpan={months.length + 4} className="px-6 py-12 text-center text-slate-500">กำลังโหลดรายงาน...</td></tr> : null}{!loading && rows.length === 0 ? <tr><td colSpan={months.length + 4} className="px-6 py-12 text-center text-slate-500">ไม่พบข้อมูลผลงานตามตัวกรองที่เลือก</td></tr> : null}{!loading && rows.map((row) => <tr key={row.id} className="hover:bg-indigo-50/40"><td className="sticky left-0 bg-white px-6 py-4 font-semibold text-slate-800">{row.label}</td>{months.map((month) => <td key={month} className="px-5 py-4 text-center text-slate-600">{row.months[month] || "—"}</td>)}<td className="px-5 py-4 text-center text-base font-semibold text-indigo-700">{row.total}</td><td className="px-5 py-4 text-center font-medium text-slate-600">{row.average}</td><td className="px-6 py-4"><button onClick={() => openJobs(row)} className="rounded-xl bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100">ดูรายการ</button></td></tr>)}</tbody></table>
        </div>
      </section>

      <Drawer open={Boolean(activeSales)} title={`งานของ ${selectedName}`} onClose={() => setActiveSales(null)}>
        <p className="mb-5 text-sm text-slate-500">บริษัท · ทะเบียนรถ · วันที่ตรวจ</p>
        <div className="overflow-hidden rounded-2xl border border-slate-200"><table className="w-full text-sm"><thead className="bg-slate-50 text-left text-slate-500"><tr><th className="px-4 py-3 font-semibold">บริษัท</th><th className="px-4 py-3 font-semibold">ทะเบียนรถ</th><th className="px-4 py-3 font-semibold">วันที่</th></tr></thead><tbody className="divide-y divide-slate-100">{jobsLoading ? <tr><td colSpan={3} className="px-4 py-8 text-center text-slate-500">กำลังโหลดรายการ...</td></tr> : null}{!jobsLoading && jobs.length === 0 ? <tr><td colSpan={3} className="px-4 py-8 text-center text-slate-500">ไม่พบรายการงาน</td></tr> : null}{!jobsLoading && jobs.map((job) => <tr key={job.id}><td className="px-4 py-3 text-slate-700">{job.company}</td><td className="px-4 py-3 font-semibold text-slate-800">{job.registration}</td><td className="px-4 py-3 text-slate-600">{formatDate(job.check_date)}</td></tr>)}</tbody></table></div>
      </Drawer>
    </div>
  );
}
