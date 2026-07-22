"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiBase, apiFetch } from "@/lib/api";

type RepairStatus = "pending" | "approved" | "rejected";
type RepairAttachment = {
  url: string;
  original_name: string;
  mime_type: string;
  file_size: number;
  uploaded_at: string | null;
};
type RepairRow = {
  repair_id: number;
  car_id: string;
  registration: string;
  company: string;
  mileage: number | null;
  repair_type: string;
  description: string;
  cost: number | null;
  status: RepairStatus;
  created_at: string | null;
  source: "driver" | "staff";
  attachment_path: string;
  attachments: RepairAttachment[];
};
type RepairsResponse = { items: RepairRow[]; total: number; total_cost: number };

const STATUS_LABEL: Record<RepairStatus, string> = { pending: "รอตรวจ", approved: "อนุมัติ", rejected: "ปฏิเสธ" };
const STATUS_STYLE: Record<RepairStatus, string> = {
  pending: "bg-amber-100 text-amber-700",
  approved: "bg-emerald-100 text-emerald-700",
  rejected: "bg-rose-100 text-rose-700",
};

function baht(value: number | null) {
  return value == null ? "—" : value.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function attachmentHref(path: string) {
  if (!path || path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${apiBase.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
}

function fileSize(value: number) {
  if (!value) return "";
  if (value < 1024 * 1024) return `${Math.ceil(value / 1024)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

export default function RepairApprovalsPage() {
  const [rows, setRows] = useState<RepairRow[]>([]);
  const [totalCost, setTotalCost] = useState(0);
  const [status, setStatus] = useState<RepairStatus | "">("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [reviewing, setReviewing] = useState<RepairRow | null>(null);
  const [cost, setCost] = useState("");
  const [attachments, setAttachments] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (startDate) params.set("start_date", startDate);
      if (endDate) params.set("end_date", endDate);
      if (search) params.set("search", search);
      const data = await apiFetch<RepairsResponse>(`/api/vehicle-maintenance/repairs?${params.toString()}`);
      setRows(data.items || []);
      setTotalCost(data.total_cost || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ไม่สามารถโหลดรายการได้");
    } finally {
      setLoading(false);
    }
  }, [status, startDate, endDate, search]);

  useEffect(() => {
    load();
  }, [load]);

  function openReview(row: RepairRow) {
    setReviewing(row);
    setCost(row.cost != null ? String(row.cost) : "");
    setAttachments([]);
  }

  async function decide(newStatus: RepairStatus) {
    if (!reviewing) return;
    setSaving(true);
    setError("");
    try {
      const body = new FormData();
      body.append("status", newStatus);
      if (newStatus === "approved") body.append("cost", cost);
      attachments.forEach((file) => body.append("attachments", file));
      await apiFetch(`/api/vehicle-maintenance/repairs/${reviewing.repair_id}`, {
        method: "PUT",
        body,
      });
      setReviewing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  function exportCsv() {
    const header = ["ทะเบียน", "บริษัท", "เลขไมล์", "รายการซ่อม", "รายละเอียด", "ค่าซ่อม", "สถานะ", "วันที่"];
    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = rows.map((r) =>
      [
        r.registration,
        r.company,
        r.mileage ?? "",
        r.repair_type,
        r.description,
        r.cost ?? "",
        STATUS_LABEL[r.status],
        r.created_at ? r.created_at.slice(0, 10) : "",
      ]
        .map((cell) => escape(String(cell)))
        .join(",")
    );
    const csv = "﻿" + [header.map(escape).join(","), ...lines].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `repairs_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const summaryText = useMemo(() => `${rows.length.toLocaleString("th-TH")} รายการ`, [rows.length]);

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-orange-100 bg-white shadow-sm">
        <div className="rounded-t-3xl bg-gradient-to-r from-orange-600 via-amber-500 to-yellow-400 px-6 py-6 text-white sm:px-7">
          <h1 className="text-2xl font-semibold tracking-tight">อนุมัติงานซ่อม</h1>
          <p className="mt-1 text-sm text-white/85">ตรวจรายการที่คนขับแจ้ง ใส่ค่าซ่อม แล้วอนุมัติ</p>
        </div>
        <div className="grid gap-4 p-5 sm:p-6 lg:grid-cols-[160px_170px_170px_1fr_auto] lg:items-end">
          <label className="block text-sm font-semibold text-slate-600">สถานะ
            <select value={status} onChange={(e) => setStatus(e.target.value as RepairStatus | "")} className="mt-2 h-11 w-full rounded-xl border border-orange-100 bg-white px-3 text-sm outline-none focus:ring-4 focus:ring-orange-100">
              <option value="">ทั้งหมด</option>
              <option value="pending">รอตรวจ</option>
              <option value="approved">อนุมัติแล้ว</option>
              <option value="rejected">ปฏิเสธ</option>
            </select>
          </label>
          <label className="block text-sm font-semibold text-slate-600">ตั้งแต่วันที่
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="mt-2 h-11 w-full rounded-xl border border-orange-100 px-3 text-sm outline-none focus:ring-4 focus:ring-orange-100" />
          </label>
          <label className="block text-sm font-semibold text-slate-600">ถึงวันที่
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="mt-2 h-11 w-full rounded-xl border border-orange-100 px-3 text-sm outline-none focus:ring-4 focus:ring-orange-100" />
          </label>
          <label className="block text-sm font-semibold text-slate-600">ค้นหา
            <input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="ทะเบียน / บริษัท / รายการซ่อม" className="mt-2 h-11 w-full rounded-xl border border-orange-100 px-3 text-sm outline-none focus:ring-4 focus:ring-orange-100" />
          </label>
          <button onClick={exportCsv} disabled={rows.length === 0} className="h-11 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50">ดาวน์โหลด Excel</button>
        </div>
      </section>

      {error ? <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <h2 className="font-semibold text-slate-800">รายการซ่อม</h2>
          <div className="flex items-center gap-3 text-sm">
            <span className="rounded-full bg-slate-100 px-3 py-1.5 font-semibold text-slate-600">{summaryText}</span>
            <span className="rounded-full bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-700">รวมค่าซ่อม (อนุมัติ) {baht(totalCost)} บาท</span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-[980px] w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="px-5 py-4 font-semibold">ทะเบียน</th>
                <th className="px-5 py-4 font-semibold">เลขไมล์</th>
                <th className="px-5 py-4 font-semibold">รายการซ่อม</th>
                <th className="px-5 py-4 font-semibold">รายละเอียด</th>
                <th className="px-5 py-4 text-right font-semibold">ค่าซ่อม</th>
                <th className="px-5 py-4 font-semibold">สถานะ</th>
                <th className="px-5 py-4 font-semibold">วันที่แจ้ง</th>
                <th className="px-5 py-4 font-semibold">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={8} className="px-6 py-12 text-center text-slate-500">กำลังโหลด...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={8} className="px-6 py-12 text-center text-slate-500">ไม่พบรายการ</td></tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.repair_id} className="hover:bg-orange-50/30">
                    <td className="px-5 py-4 font-semibold text-slate-800">{row.registration}{row.source === "driver" ? <span className="ml-2 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">คนขับ</span> : null}</td>
                    <td className="px-5 py-4 text-slate-600">{row.mileage != null ? row.mileage.toLocaleString("th-TH") : "—"}</td>
                    <td className="px-5 py-4 text-slate-700">{row.repair_type || "—"}</td>
                    <td className="max-w-[280px] truncate px-5 py-4 text-slate-600" title={row.description}>{row.description}</td>
                    <td className="px-5 py-4 text-right font-medium text-slate-700">{baht(row.cost)}</td>
                    <td className="px-5 py-4"><span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_STYLE[row.status]}`}>{STATUS_LABEL[row.status]}</span></td>
                    <td className="px-5 py-4 text-slate-600">{row.created_at ? row.created_at.slice(0, 10) : "—"}</td>
                    <td className="px-5 py-4"><button onClick={() => openReview(row)} className="rounded-lg bg-orange-100 px-3 py-1.5 text-xs font-semibold text-orange-700 transition hover:bg-orange-200">{row.status === "pending" ? "ตรวจสอบ" : "แก้ไข"}</button></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {reviewing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setReviewing(null)}>
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-slate-800">ตรวจงานซ่อม — {reviewing.registration}</h3>
            <div className="mt-3 space-y-1 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">
              <p><span className="font-semibold text-slate-700">รายการ:</span> {reviewing.repair_type || "—"}</p>
              <p><span className="font-semibold text-slate-700">เลขไมล์:</span> {reviewing.mileage != null ? reviewing.mileage.toLocaleString("th-TH") : "—"}</p>
              <p><span className="font-semibold text-slate-700">รายละเอียด:</span> {reviewing.description}</p>
              <p><span className="font-semibold text-slate-700">เลขงานซ่อม:</span> {reviewing.repair_id}</p>
            </div>
            {reviewing.attachments?.length ? (
              <div className="mt-4 space-y-2">
                <p className="text-sm font-semibold text-slate-600">ไฟล์ในงานซ่อมนี้</p>
                {reviewing.attachments.map((attachment, index) => (
                  <a key={`${attachment.url}-${index}`} href={attachmentHref(attachment.url)} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 rounded-xl border border-sky-100 bg-sky-50 px-3 py-2 text-sm text-sky-700 hover:bg-sky-100">
                    <span className="min-w-0 truncate font-medium">{attachment.original_name || `ไฟล์แนบ ${index + 1}`}</span>
                    <span className="shrink-0 text-xs">{fileSize(attachment.file_size) || "เปิด ↗"}</span>
                  </a>
                ))}
              </div>
            ) : null}
            <label className="mt-4 block text-sm font-semibold text-slate-600">ค่าซ่อม (บาท)
              <input value={cost} onChange={(e) => setCost(e.target.value)} inputMode="decimal" placeholder="เช่น 2700" className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 outline-none focus:ring-4 focus:ring-orange-100" />
            </label>
            <div className="mt-4">
              <label className="block text-sm font-semibold text-slate-600">เพิ่มไฟล์ในงานซ่อม
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                  onChange={(event) => {
                    setAttachments((current) => [...current, ...Array.from(event.target.files || [])]);
                    event.target.value = "";
                  }}
                  className="mt-2 block w-full rounded-xl border border-slate-200 p-2 text-sm font-normal file:mr-3 file:rounded-lg file:border-0 file:bg-orange-100 file:px-3 file:py-2 file:font-semibold file:text-orange-700"
                />
              </label>
              <p className="mt-1 text-xs text-slate-400">รวมไฟล์เดิมสูงสุด 10 ไฟล์ ไม่เกิน 10 MB ต่อไฟล์</p>
              {attachments.length ? (
                <div className="mt-2 space-y-2">
                  {attachments.map((file, index) => (
                    <div key={`${file.name}-${file.size}-${file.lastModified}-${index}`} className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                      <span className="min-w-0 truncate">{file.name} · {fileSize(file.size)}</span>
                      <button type="button" onClick={() => setAttachments((current) => current.filter((_, fileIndex) => fileIndex !== index))} className="shrink-0 font-semibold hover:text-rose-600">ลบ</button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => decide("rejected")} disabled={saving} className="rounded-xl border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50">ปฏิเสธ</button>
              <button onClick={() => decide("approved")} disabled={saving} className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50">{saving ? "กำลังบันทึก..." : "อนุมัติ"}</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
