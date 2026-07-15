"use client";

import { ChangeEvent, DragEvent, FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/api";
import { AutoCompleteSelect } from "@/components/AutoComplete";

type CarOption = { id: string; label: string };

type RecordRow = {
  car_id: string;
  car_registration_number: string;
  company: string;
  last_repair_at: string | null;
  tax_expiry: string | null;
  act_expiry: string | null;
  insurance_expiry: string | null;
};

type RepairLink = { url: string; registration: string };

function formatFileSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function dueStyle(value: string | null) {
  if (!value) return "bg-slate-100 text-slate-500";

  const days = Math.ceil((new Date(`${value}T00:00:00`).getTime() - Date.now()) / 86400000);
  if (days < 0) return "bg-rose-100 text-rose-700";
  if (days <= 30) return "bg-amber-100 text-amber-700";
  return "bg-emerald-100 text-emerald-700";
}

function ExpiryBadge({ value }: { value: string | null }) {
  return (
    <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${dueStyle(value)}`}>
      {value || "ยังไม่บันทึก"}
    </span>
  );
}

function AttachmentDropzone({ file, onChange }: { file: File | null; onChange: (file: File | null) => void }) {
  const [dragging, setDragging] = useState(false);

  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    onChange(event.target.files?.[0] || null);
  }

  function dropFile(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    onChange(event.dataTransfer.files?.[0] || null);
  }

  return (
    <div className="space-y-3">
      <label
        onDragEnter={() => setDragging(true)}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={() => setDragging(false)}
        onDrop={dropFile}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-7 text-center transition ${dragging ? "border-orange-500 bg-orange-50" : "border-orange-200 bg-orange-50/40 hover:border-orange-400 hover:bg-orange-50"}`}
      >
        <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" onChange={selectFile} className="sr-only" />
        <span className="text-2xl">📎</span>
        <span className="mt-2 text-sm font-semibold text-slate-700">ลากไฟล์มาวางที่นี่ หรือคลิกเพื่อเลือกไฟล์</span>
        <span className="mt-1 text-xs text-slate-500">รองรับ PDF, รูปภาพ และ Word</span>
      </label>
      {file ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
          <div className="min-w-0"><p className="truncate text-sm font-semibold text-emerald-800">{file.name}</p><p className="mt-0.5 text-xs text-emerald-700">{formatFileSize(file.size)}</p></div>
          <button type="button" onClick={() => onChange(null)} className="shrink-0 rounded-lg px-2 py-1 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100">ลบ</button>
        </div>
      ) : null}
    </div>
  );
}

function RepairLinkModal({
  link,
  onClose,
  onCopied,
}: {
  link: RepairLink;
  onClose: () => void;
  onCopied: () => void;
}) {
  async function copyLink() {
    await navigator.clipboard.writeText(link.url);
    onCopied();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(event) => event.stopPropagation()}>
        <h3 className="text-lg font-semibold text-slate-800">ลิงก์แจ้งซ่อม — ทะเบียน {link.registration}</h3>
        <p className="mt-1 text-sm text-slate-500">ส่งลิงก์นี้ให้คนขับกรอกแจ้งซ่อม โดยไม่ต้อง login</p>
        <input
          readOnly
          value={link.url}
          onFocus={(event) => event.target.select()}
          className="mt-4 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 outline-none"
        />
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={copyLink} className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange-700">
            คัดลอกลิงก์
          </button>
          <button onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-50">
            ปิด
          </button>
        </div>
      </div>
    </div>
  );
}

export default function VehicleMaintenancePage() {
  const [cars, setCars] = useState<CarOption[]>([]);
  const [rows, setRows] = useState<RecordRow[]>([]);
  const [carId, setCarId] = useState("");
  const [mileage, setMileage] = useState("");
  const [description, setDescription] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [linkBusyId, setLinkBusyId] = useState<string | null>(null);
  const [linkModal, setLinkModal] = useState<RepairLink | null>(null);
  const [copyNotice, setCopyNotice] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [options, records] = await Promise.all([
        apiFetch<{ cars: CarOption[] }>("/api/vehicle-maintenance/options"),
        apiFetch<{ items: RecordRow[] }>("/api/vehicle-maintenance"),
      ]);
      setCars(options.cars || []);
      setRows(records.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ไม่สามารถโหลดข้อมูลได้");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const selectedCar = useMemo(() => cars.find((car) => car.id === carId), [cars, carId]);

  async function saveRepair(event: FormEvent) {
    event.preventDefault();
    if (!carId || !description.trim()) return;

    setSaving(true);
    setError("");
    setMessage("");
    try {
      const body = new FormData();
      body.append("car_id", carId);
      body.append("mileage", mileage);
      body.append("description", description.trim());
      if (attachment) body.append("attachment", attachment);

      await apiFetch("/api/vehicle-maintenance/repairs", { method: "POST", body });
      setDescription("");
      setMileage("");
      setAttachment(null);
      setMessage("บันทึกข้อมูลการซ่อมแล้ว");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกการซ่อมไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  async function generateLink(row: RecordRow) {
    setLinkBusyId(row.car_id);
    setError("");
    try {
      const data = await apiFetch<{ token: string }>("/api/vehicle-maintenance/repair-links", {
        method: "POST",
        body: JSON.stringify({ car_id: row.car_id }),
      });
      setLinkModal({
        url: `${window.location.origin}/repair/${data.token}`,
        registration: row.car_registration_number,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "สร้างลิงก์ไม่สำเร็จ");
    } finally {
      setLinkBusyId(null);
    }
  }

  function showCopyNotice() {
    setCopyNotice(true);
    window.setTimeout(() => setCopyNotice(false), 3000);
  }

  return (
    <div className="space-y-6">
      <section className="relative z-10 rounded-3xl border border-orange-100 bg-white shadow-sm">
        <div className="rounded-t-3xl bg-gradient-to-r from-orange-600 via-amber-500 to-yellow-400 px-6 py-6 text-white">
          <h1 className="text-2xl font-semibold">บันทึกการซ่อมและเอกสารรถ</h1>
          <p className="mt-1 text-sm text-white/85">จัดการงานซ่อม ภาษี พรบ. และประกัน พร้อมสถานะวันหมดอายุ</p>
        </div>
        <div className="p-5 sm:p-6">
          <AutoCompleteSelect label="บริษัท / ทะเบียนรถ" value={carId} options={cars} placeholder="เลือกรถที่ต้องการบันทึก" onChange={setCarId} />
          {selectedCar ? <p className="mt-3 text-sm text-slate-500">กำลังบันทึกสำหรับ <span className="font-semibold text-slate-700">{selectedCar.label}</span></p> : null}
        </div>
      </section>

      {error ? <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
      {message ? <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{message}</div> : null}

      <form onSubmit={saveRepair} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-800">บันทึกการซ่อม</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold text-slate-600">เลขไมล์<input value={mileage} onChange={(event) => setMileage(event.target.value)} inputMode="decimal" className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 font-normal outline-none focus:ring-4 focus:ring-orange-100" placeholder="เช่น 125,000" /></label>
          <div className="text-sm font-semibold text-slate-600">ไฟล์แนบ<div className="mt-2"><AttachmentDropzone file={attachment} onChange={setAttachment} /></div></div>
        </div>
        <label className="mt-4 block text-sm font-semibold text-slate-600">รายละเอียดการซ่อม<textarea value={description} onChange={(event) => setDescription(event.target.value)} required rows={4} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal outline-none focus:ring-4 focus:ring-orange-100" placeholder="ระบุอาการ รายการอะไหล่ หรือค่าใช้จ่าย" /></label>
        <button disabled={saving || !carId} className="mt-5 rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:opacity-50">{saving ? "กำลังบันทึก..." : "บันทึกงานซ่อม"}</button>
      </form>

      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-6 py-4"><h2 className="font-semibold text-slate-800">สถานะรถและเอกสาร</h2><p className="mt-1 text-sm text-slate-500">แดง = หมดอายุ · เหลือง = เหลือไม่เกิน 30 วัน · เขียว = ปกติ</p></div>
        <div className="overflow-x-auto"><table className="min-w-[850px] w-full text-sm"><thead className="bg-slate-50 text-left text-slate-500"><tr><th className="px-6 py-4 font-semibold">บริษัท</th><th className="px-5 py-4 font-semibold">ทะเบียนรถ</th><th className="px-5 py-4 font-semibold">ภาษี</th><th className="px-5 py-4 font-semibold">พรบ.</th><th className="px-5 py-4 font-semibold">ประกัน</th><th className="px-5 py-4 font-semibold">ซ่อมล่าสุด</th><th className="px-5 py-4 font-semibold">ลิงก์คนขับ</th></tr></thead><tbody className="divide-y divide-slate-100">{loading ? <tr><td colSpan={7} className="px-6 py-12 text-center text-slate-500">กำลังโหลดข้อมูล...</td></tr> : rows.map((row) => <tr key={row.car_id} className="hover:bg-orange-50/30"><td className="px-6 py-4 font-medium text-slate-700">{row.company}</td><td className="px-5 py-4 font-semibold text-slate-800">{row.car_registration_number}</td><td className="px-5 py-4"><ExpiryBadge value={row.tax_expiry} /></td><td className="px-5 py-4"><ExpiryBadge value={row.act_expiry} /></td><td className="px-5 py-4"><ExpiryBadge value={row.insurance_expiry} /></td><td className="px-5 py-4 text-slate-600">{row.last_repair_at ? row.last_repair_at.slice(0, 10) : "—"}</td><td className="px-5 py-4"><button onClick={() => generateLink(row)} disabled={linkBusyId === row.car_id} className="rounded-lg bg-orange-100 px-3 py-1.5 text-xs font-semibold text-orange-700 transition hover:bg-orange-200 disabled:opacity-50">{linkBusyId === row.car_id ? "กำลังสร้าง..." : "สร้างลิงก์"}</button></td></tr>)}</tbody></table></div>
      </section>

      {linkModal ? <RepairLinkModal link={linkModal} onClose={() => setLinkModal(null)} onCopied={showCopyNotice} /> : null}
      {copyNotice ? (
        <div role="status" className="fixed bottom-6 right-6 z-[60] rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-lg">
          ✓ คัดลอกลิงก์เรียบร้อย
        </div>
      ) : null}
    </div>
  );
}
