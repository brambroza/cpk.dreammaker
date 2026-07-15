"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";

type DocumentType = "tax" | "act" | "insurance";

const documentLabels: Record<DocumentType, string> = { tax: "ภาษี", act: "พรบ.", insurance: "ประกัน" };

function dueStyle(value: string) {
  if (!value) return "bg-slate-100 text-slate-500";
  const days = Math.ceil((new Date(`${value}T00:00:00`).getTime() - Date.now()) / 86400000);
  return days < 0 ? "bg-rose-100 text-rose-700" : days <= 30 ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700";
}

/**
 * แผงจัดการวันหมดอายุเอกสาร (ภาษี / พรบ. / ประกัน) ต่อคันรถ
 * ใช้ในหน้า cars ผ่าน Drawer — อ่านและบันทึกคอลัมน์วันหมดอายุในข้อมูล car โดยตรง
 * @param carId - รหัสรถ (car_id)
 * @param onSaved - callback หลังบันทึกสำเร็จ (เช่น reload ตารางหลัก)
 */
export default function CarDocumentsPanel({ carId, onSaved }: { carId: string; onSaved?: () => void }) {
  const [expiry, setExpiry] = useState<Record<DocumentType, string>>({ tax: "", act: "", insurance: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<DocumentType | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<{ documents: Record<DocumentType, string | null> }>(
        `/api/cars/${encodeURIComponent(carId)}/documents`
      );
      setExpiry({
        tax: data.documents.tax ?? "",
        act: data.documents.act ?? "",
        insurance: data.documents.insurance ?? "",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "โหลดข้อมูลเอกสารไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [carId]);

  useEffect(() => {
    load();
  }, [load]);

  async function save(type: DocumentType) {
    if (!expiry[type]) return;
    setSaving(type);
    setError("");
    setMessage("");
    try {
      await apiFetch(`/api/cars/${encodeURIComponent(carId)}/documents`, {
        method: "POST",
        body: JSON.stringify({ document_type: type, expiry_date: expiry[type] }),
      });
      setMessage(`บันทึกวันหมดอายุ${documentLabels[type]}แล้ว`);
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกเอกสารไม่สำเร็จ");
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">แดง = หมดอายุ · เหลือง = เหลือไม่เกิน 30 วัน · เขียว = ปกติ</p>
      {error ? <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
      {message ? <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{message}</div> : null}
      {loading ? (
        <p className="text-sm text-slate-500">กำลังโหลดข้อมูล...</p>
      ) : (
        (Object.keys(documentLabels) as DocumentType[]).map((type) => (
          <div key={type} className="rounded-2xl bg-slate-50 p-4">
            <div className="flex items-center justify-between">
              <label className="block text-sm font-semibold text-slate-700">{documentLabels[type]}</label>
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${dueStyle(expiry[type])}`}>
                {expiry[type] || "ยังไม่บันทึก"}
              </span>
            </div>
            <input
              type="date"
              value={expiry[type]}
              onChange={(e) => setExpiry((current) => ({ ...current, [type]: e.target.value }))}
              className="mt-2 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-normal outline-none focus:ring-4 focus:ring-blue-100"
            />
            <button
              disabled={saving !== null || !expiry[type]}
              onClick={() => save(type)}
              type="button"
              className="mt-3 text-sm font-semibold text-blue-700 hover:text-blue-800 disabled:opacity-50"
            >
              {saving === type ? "กำลังบันทึก..." : `บันทึก${documentLabels[type]}`}
            </button>
          </div>
        ))
      )}
    </div>
  );
}
