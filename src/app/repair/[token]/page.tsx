"use client";

import { ChangeEvent, DragEvent, FormEvent, use, useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";

type LinkInfo = { registration: string; company: string; repair_types: string[] };

function formatFileSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function AttachmentDropzone({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  const [dragging, setDragging] = useState(false);

  function addFiles(selectedFiles: FileList | null) {
    if (!selectedFiles?.length) return;
    onChange([...files, ...Array.from(selectedFiles)]);
  }

  function selectFiles(event: ChangeEvent<HTMLInputElement>) {
    addFiles(event.target.files);
    event.target.value = "";
  }

  function dropFiles(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    addFiles(event.dataTransfer.files);
  }

  return (
    <div className="space-y-3">
      <label
        onDragEnter={() => setDragging(true)}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={() => setDragging(false)}
        onDrop={dropFiles}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-7 text-center transition ${dragging ? "border-orange-500 bg-orange-50" : "border-orange-200 bg-orange-50/40 hover:border-orange-400 hover:bg-orange-50"}`}
      >
        <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" onChange={selectFiles} className="sr-only" />
        <span className="text-2xl">📎</span>
        <span className="mt-2 text-sm font-semibold text-slate-700">ลากไฟล์มาวางที่นี่ หรือคลิกเพื่อเลือกไฟล์</span>
        <span className="mt-1 text-xs text-slate-500">รองรับ PDF, รูปภาพ และ Word สูงสุด 10 ไฟล์ (ไม่เกิน 10 MB ต่อไฟล์)</span>
      </label>

      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-semibold text-sky-700 transition hover:border-sky-300 hover:bg-sky-100 active:scale-[0.99]">
        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={selectFiles}
          className="sr-only"
        />
        <span aria-hidden="true" className="text-lg">📷</span>
        <span>ถ่ายรูปด้วยกล้อง</span>
      </label>
      <p className="text-center text-xs text-slate-400">บนมือถือ ระบบจะเปิดกล้องหลังเพื่อถ่ายรูปเอกสารหรือจุดที่ต้องซ่อม</p>

      {files.length ? (
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500">เลือกแล้ว {files.length} ไฟล์</p>
          {files.map((file, index) => (
            <div key={`${file.name}-${file.size}-${file.lastModified}-${index}`} className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
              <div className="min-w-0"><p className="truncate text-sm font-semibold text-emerald-800">{file.name}</p><p className="mt-0.5 text-xs text-emerald-700">{formatFileSize(file.size)}</p></div>
              <button type="button" onClick={() => onChange(files.filter((_, fileIndex) => fileIndex !== index))} className="shrink-0 rounded-lg px-2 py-1 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100">ลบ</button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function DriverRepairPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);

  const [info, setInfo] = useState<LinkInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [linkError, setLinkError] = useState("");

  const [mileage, setMileage] = useState("");
  const [estimatedCost, setEstimatedCost] = useState("");
  const [repairType, setRepairType] = useState("");
  const [description, setDescription] = useState("");
  const [attachments, setAttachments] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const loadInfo = useCallback(async () => {
    setLoading(true);
    setLinkError("");
    try {
      const data = await apiFetch<LinkInfo>(`/api/public/repair/${encodeURIComponent(token)}`);
      setInfo(data);
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : "ลิงก์ไม่ถูกต้องหรือหมดอายุ");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadInfo();
  }, [loadInfo]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!repairType || !description.trim()) return;
    setSubmitting(true);
    setError("");
    try {
      const body = new FormData();
      body.append("mileage", mileage);
      body.append("estimated_cost", estimatedCost);
      body.append("repair_type", repairType);
      body.append("description", description.trim());
      attachments.forEach((file) => body.append("attachments", file));
      await apiFetch(`/api/public/repair/${encodeURIComponent(token)}`, { method: "POST", body });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ส่งข้อมูลไม่สำเร็จ");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto w-full max-w-lg">
        {loading ? (
          <p className="py-20 text-center text-slate-500">กำลังโหลด...</p>
        ) : linkError ? (
          <div className="rounded-3xl border border-rose-100 bg-white p-8 text-center shadow-sm">
            <div className="text-4xl">⚠️</div>
            <h1 className="mt-3 text-lg font-semibold text-slate-800">เปิดลิงก์ไม่ได้</h1>
            <p className="mt-1 text-sm text-slate-500">{linkError}</p>
            <p className="mt-4 text-xs text-slate-400">กรุณาติดต่อผู้ดูแลเพื่อขอลิงก์ใหม่</p>
          </div>
        ) : submitted ? (
          <div className="rounded-3xl border border-emerald-100 bg-white p-8 text-center shadow-sm">
            <div className="text-4xl">✅</div>
            <h1 className="mt-3 text-lg font-semibold text-slate-800">ส่งแจ้งซ่อมเรียบร้อย</h1>
            <p className="mt-1 text-sm text-slate-500">รายการของคุณถูกส่งให้ผู้ดูแลตรวจสอบแล้ว</p>
            <button
              onClick={() => {
                setSubmitted(false);
                setMileage("");
                setEstimatedCost("");
                setRepairType("");
                setDescription("");
                setAttachments([]);
              }}
              className="mt-5 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700"
            >
              แจ้งซ่อมรายการใหม่
            </button>
          </div>
        ) : (
          <section className="overflow-hidden rounded-3xl border border-orange-100 bg-white shadow-sm">
            <div className="bg-gradient-to-r from-orange-600 via-amber-500 to-yellow-400 px-6 py-6 text-white">
              <h1 className="text-xl font-semibold">แจ้งซ่อมรถ</h1>
              <p className="mt-1 text-sm text-white/85">
                {info?.company} · ทะเบียน {info?.registration}
              </p>
            </div>
            <form onSubmit={submit} className="space-y-4 p-5 sm:p-6">
              <label className="block text-sm font-semibold text-slate-600">
                เลขไมล์
                <input
                  value={mileage}
                  onChange={(e) => setMileage(e.target.value)}
                  inputMode="decimal"
                  placeholder="เช่น 125000"
                  className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 font-normal outline-none focus:ring-4 focus:ring-orange-100"
                />
              </label>

              <label className="block text-sm font-semibold text-slate-600">
                ค่าซ่อมโดยประมาณ (บาท)
                <input
                  value={estimatedCost}
                  onChange={(e) => setEstimatedCost(e.target.value)}
                  inputMode="decimal"
                  placeholder="เช่น 2,500"
                  className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 font-normal outline-none focus:ring-4 focus:ring-orange-100"
                />
              </label>

              <label className="block text-sm font-semibold text-slate-600">
                รายการซ่อม
                <select
                  value={repairType}
                  onChange={(e) => setRepairType(e.target.value)}
                  required
                  className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 font-normal outline-none focus:ring-4 focus:ring-orange-100"
                >
                  <option value="">เลือกรายการซ่อม...</option>
                  {(info?.repair_types || []).map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm font-semibold text-slate-600">
                รายละเอียดการซ่อม / อาการเสีย
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                  rows={4}
                  placeholder="ระบุอาการหรือรายละเอียดเพิ่มเติม"
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal outline-none focus:ring-4 focus:ring-orange-100"
                />
              </label>

              <div className="block text-sm font-semibold text-slate-600">
                ไฟล์แนบ (ถ้ามี)
                <div className="mt-2">
                  <AttachmentDropzone files={attachments} onChange={setAttachments} />
                </div>
              </div>

              {error ? (
                <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
              ) : null}

              <button
                disabled={submitting || !repairType || !description.trim()}
                className="w-full rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:opacity-50"
              >
                {submitting ? "กำลังส่ง..." : "ส่งแจ้งซ่อม"}
              </button>
            </form>
          </section>
        )}
      </div>
    </div>
  );
}
