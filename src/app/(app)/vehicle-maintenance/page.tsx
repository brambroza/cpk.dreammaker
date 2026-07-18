"use client";

import { ChangeEvent, DragEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiBase, apiFetch } from "@/lib/api";
import { AutoCompleteSelect } from "@/components/AutoComplete";
import CarDocumentsPanel from "@/components/CarDocumentsPanel";
import Drawer from "@/components/Drawer";
import { useStoredUser } from "@/lib/useStoredUser";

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

type RepairStatus = "pending" | "approved" | "rejected";

type RepairHistoryRow = {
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
};

type RepairHistoryResponse = {
  items: RepairHistoryRow[];
  total: number;
  total_cost: number;
};

type DocumentSummary = {
  total_cars: number;
  tax_due_soon: number;
  tax_missing: number;
  act_due_soon: number;
  act_missing: number;
  insurance_due_soon: number;
  insurance_missing: number;
  cars_missing_any: number;
};

type MaintenanceResponse = {
  items: RecordRow[];
  summary: DocumentSummary;
};

type ReminderResponse = {
  due_documents: number;
  sent: number;
  failed: number;
  skipped: number;
  missing_recipient: number;
  selected_cars: number | null;
  selected_document_types: ReminderDocumentType[] | null;
  matched_cars: number;
};

type ReminderDocumentType = "tax" | "act" | "insurance";

type TwilioStatus = {
  ready: boolean;
  configured: boolean;
  reminder_log_ready: boolean;
  missing_settings: string[];
};

const EMPTY_DOCUMENT_SUMMARY: DocumentSummary = {
  total_cars: 0,
  tax_due_soon: 0,
  tax_missing: 0,
  act_due_soon: 0,
  act_missing: 0,
  insurance_due_soon: 0,
  insurance_missing: 0,
  cars_missing_any: 0,
};

const REMINDER_DOCUMENT_TYPES: { value: ReminderDocumentType; label: string }[] = [
  { value: "tax", label: "ภาษี" },
  { value: "act", label: "พ.ร.บ." },
  { value: "insurance", label: "ประกัน" },
];

const REPAIR_STATUS_LABEL: Record<RepairStatus, string> = {
  pending: "รอตรวจ",
  approved: "อนุมัติแล้ว",
  rejected: "ปฏิเสธ",
};

const REPAIR_STATUS_STYLE: Record<RepairStatus, string> = {
  pending: "bg-amber-100 text-amber-700",
  approved: "bg-emerald-100 text-emerald-700",
  rejected: "bg-rose-100 text-rose-700",
};

function formatFileSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value: string | null) {
  if (!value) return "—";
  const [year, month, day] = value.slice(0, 10).split("-");
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
}

function formatRepairDate(value: string | null) {
  if (!value) return "—";
  const date = formatDate(value);
  const time = value.slice(11, 16);
  return `${date}${time ? ` ${time} น.` : ""}`;
}

function repairAttachmentUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path;
  return `${apiBase.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
}

function expiryState(value: string | null) {
  if (!value) return { label: "ยังไม่บันทึก", style: "bg-slate-100 text-slate-500" };

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((new Date(`${value}T00:00:00`).getTime() - today.getTime()) / 86400000);
  if (days < 0) return { label: `หมดอายุ ${Math.abs(days)} วัน`, style: "bg-rose-100 text-rose-700" };
  if (days === 0) return { label: "หมดอายุวันนี้", style: "bg-amber-100 text-amber-700" };
  if (days <= 60) return { label: `ใกล้หมดอายุ ${days} วัน`, style: "bg-amber-100 text-amber-700" };
  return { label: "ปกติ", style: "bg-emerald-100 text-emerald-700" };
}

function ExpiryBadge({ value }: { value: string | null }) {
  const state = expiryState(value);
  return (
    <span className={`inline-flex min-w-28 flex-col rounded-xl px-3 py-2 text-xs font-semibold ${state.style}`}>
      <span>{state.label}</span>
      {value ? <span className="mt-0.5 font-normal opacity-80">{formatDate(value)}</span> : null}
    </span>
  );
}

function SummaryCard({
  label,
  value,
  detail,
  style,
}: {
  label: string;
  value: number;
  detail: string;
  style: string;
}) {
  return (
    <div className={`rounded-2xl border p-4 shadow-sm ${style}`}>
      <p className="text-sm font-semibold opacity-80">{label}</p>
      <p className="mt-2 text-3xl font-bold tracking-tight">{value.toLocaleString("th-TH")}</p>
      <p className="mt-1 text-xs font-medium opacity-70">{detail}</p>
    </div>
  );
}

function ReminderConfirmModal({
  carCount,
  documentLabels,
  onClose,
  onConfirm,
}: {
  carCount: number;
  documentLabels: string[];
  onClose: () => void;
  onConfirm: () => void;
}) {
  const estimatedMessages = carCount * documentLabels.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reminder-confirm-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-2xl shadow-slate-950/25" onClick={(event) => event.stopPropagation()}>
        <div className="bg-gradient-to-br from-sky-600 via-blue-600 to-indigo-700 px-6 py-6 text-white">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-sm font-black tracking-wide ring-1 ring-white/25">SMS</div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-100">Twilio notification</p>
              <h3 id="reminder-confirm-title" className="mt-1 text-xl font-bold">ยืนยันส่งข้อความแจ้งเตือน</h3>
              <p className="mt-1 text-sm text-white/80">ตรวจสอบรายการให้เรียบร้อยก่อนส่งถึงลูกค้า</p>
            </div>
          </div>
        </div>

        <div className="space-y-4 p-6">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-sky-100 bg-sky-50 px-4 py-3">
              <p className="text-xs font-semibold text-sky-700">รถที่เลือก</p>
              <p className="mt-1 text-2xl font-bold text-sky-950">{carCount.toLocaleString("th-TH")} <span className="text-sm font-semibold">คัน</span></p>
            </div>
            <div className="rounded-2xl border border-indigo-100 bg-indigo-50 px-4 py-3">
              <p className="text-xs font-semibold text-indigo-700">SMS สูงสุดโดยประมาณ</p>
              <p className="mt-1 text-2xl font-bold text-indigo-950">{estimatedMessages.toLocaleString("th-TH")} <span className="text-sm font-semibold">ข้อความ</span></p>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-500">ประเภทเอกสารที่เลือก</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {documentLabels.map((label) => (
                <span key={label} className="rounded-full bg-sky-100 px-3 py-1.5 text-xs font-bold text-sky-800">✓ {label}</span>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold text-slate-500">ตัวอย่างข้อความ</p>
            <p className="mt-2 text-sm leading-6 text-slate-700">
              แจ้งเตือน Dreamaker: <span className="font-semibold text-slate-900">[ประเภทเอกสาร]</span> รถทะเบียน <span className="font-semibold text-slate-900">[ทะเบียน]</span> ของ <span className="font-semibold text-slate-900">[บริษัท]</span> จะหมดอายุวันที่ <span className="font-semibold text-slate-900">[วัน/เดือน/ปี]</span>
            </p>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-800">
            ส่งเฉพาะเอกสารที่หมดอายุภายใน 60 วัน และระบบจะข้ามรายการที่ส่งไปแล้วในวันนี้ จำนวนจริงอาจน้อยกว่าค่าประมาณ
          </div>

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50">
              ยกเลิก
            </button>
            <button type="button" onClick={onConfirm} className="rounded-xl bg-gradient-to-r from-sky-600 to-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-200 transition hover:from-sky-700 hover:to-blue-800">
              ยืนยันส่ง SMS
            </button>
          </div>
        </div>
      </div>
    </div>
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

function RepairHistoryModal({
  car,
  items,
  totalCost,
  loading,
  error,
  onClose,
}: {
  car: RecordRow;
  items: RepairHistoryRow[];
  totalCost: number;
  loading: boolean;
  error: string;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="repair-history-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-6"
      onClick={onClose}
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-5 sm:px-7">
          <div>
            <h3 id="repair-history-title" className="text-xl font-semibold text-slate-800">ประวัติการซ่อม — {car.car_registration_number}</h3>
            <p className="mt-1 text-sm text-slate-500">{car.company}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="ปิดประวัติการซ่อม" className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-50">ปิด</button>
        </div>

        <div className="overflow-y-auto px-5 py-5 sm:px-7">
          {loading ? (
            <div className="py-16 text-center text-sm text-slate-500">กำลังโหลดประวัติการซ่อม...</div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-4 text-sm text-rose-700">{error}</div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 px-4 py-16 text-center text-sm text-slate-500">รถคันนี้ยังไม่มีประวัติการซ่อม</div>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap gap-2 text-sm">
                <span className="rounded-full bg-slate-100 px-3 py-1.5 font-semibold text-slate-600">ทั้งหมด {items.length.toLocaleString("th-TH")} รายการ</span>
                <span className="rounded-full bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-700">ค่าซ่อมที่อนุมัติ {totalCost.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} บาท</span>
              </div>
              <div className="space-y-3">
                {items.map((item) => (
                  <article key={item.repair_id} className="rounded-2xl border border-slate-200 p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-slate-400">{formatRepairDate(item.created_at)}</p>
                        <h4 className="mt-1 font-semibold text-slate-800">{item.repair_type || "บันทึกการซ่อม"}</h4>
                      </div>
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${REPAIR_STATUS_STYLE[item.status]}`}>{REPAIR_STATUS_LABEL[item.status]}</span>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">{item.description || "—"}</p>
                    <dl className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-3 text-sm sm:grid-cols-3">
                      <div><dt className="text-xs text-slate-400">เลขไมล์</dt><dd className="mt-1 font-semibold text-slate-700">{item.mileage != null ? item.mileage.toLocaleString("th-TH") : "—"}</dd></div>
                      <div><dt className="text-xs text-slate-400">ค่าซ่อม</dt><dd className="mt-1 font-semibold text-slate-700">{item.cost != null ? `${item.cost.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} บาท` : "—"}</dd></div>
                      <div><dt className="text-xs text-slate-400">ผู้แจ้ง</dt><dd className="mt-1 font-semibold text-slate-700">{item.source === "driver" ? "คนขับ" : "พนักงาน"}</dd></div>
                    </dl>
                    <div className="mt-4 flex justify-end">
                      {item.attachment_path ? (
                        <a href={repairAttachmentUrl(item.attachment_path)} target="_blank" rel="noreferrer" className="rounded-xl bg-orange-100 px-4 py-2 text-sm font-semibold text-orange-700 transition hover:bg-orange-200">เปิดไฟล์แนบ ↗</a>
                      ) : (
                        <span className="text-xs text-slate-400">ไม่มีไฟล์แนบ</span>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function VehicleMaintenancePage() {
  const user = useStoredUser();
  const canSendReminders = user?.user_role === "R0001";
  const [cars, setCars] = useState<CarOption[]>([]);
  const [rows, setRows] = useState<RecordRow[]>([]);
  const [documentSummary, setDocumentSummary] = useState<DocumentSummary>(EMPTY_DOCUMENT_SUMMARY);
  const [carId, setCarId] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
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
  const [historyCar, setHistoryCar] = useState<RecordRow | null>(null);
  const [historyItems, setHistoryItems] = useState<RepairHistoryRow[]>([]);
  const [historyTotalCost, setHistoryTotalCost] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [documentCar, setDocumentCar] = useState<RecordRow | null>(null);
  const [documentDrawerOpen, setDocumentDrawerOpen] = useState(false);
  const [selectedReminderCarIds, setSelectedReminderCarIds] = useState<Set<string>>(() => new Set());
  const [selectedReminderDocumentTypes, setSelectedReminderDocumentTypes] = useState<Set<ReminderDocumentType>>(
    () => new Set(REMINDER_DOCUMENT_TYPES.map((item) => item.value))
  );
  const [manualConfirmOpen, setManualConfirmOpen] = useState(false);
  const [reminderSendingMode, setReminderSendingMode] = useState<"batch" | "manual" | null>(null);
  const [twilioStatus, setTwilioStatus] = useState<TwilioStatus | null>(null);
  const [twilioStatusError, setTwilioStatusError] = useState("");
  const historyRequestId = useRef(0);

  const loadCars = useCallback(async () => {
    try {
      const options = await apiFetch<{ cars: CarOption[] }>("/api/vehicle-maintenance/options");
      setCars(options.cars || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ไม่สามารถโหลดรายการรถได้");
    }
  }, []);

  const loadRows = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      const query = params.toString();
      const records = await apiFetch<MaintenanceResponse>(`/api/vehicle-maintenance${query ? `?${query}` : ""}`);
      setRows(records.items || []);
      setDocumentSummary(records.summary || EMPTY_DOCUMENT_SUMMARY);
    } catch (err) {
      setRows([]);
      setError(err instanceof Error ? err.message : "ไม่สามารถโหลดข้อมูลได้");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    loadCars();
  }, [loadCars]);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  useEffect(() => {
    if (!canSendReminders) return;
    let active = true;
    setTwilioStatusError("");
    apiFetch<TwilioStatus>("/api/vehicle-maintenance/reminders/status")
      .then((status) => {
        if (active) setTwilioStatus(status);
      })
      .catch((err) => {
        if (!active) return;
        setTwilioStatus(null);
        setTwilioStatusError(err instanceof Error ? err.message : "ตรวจสอบ SMS ไม่สำเร็จ");
      });
    return () => {
      active = false;
    };
  }, [canSendReminders]);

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
      await loadRows();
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

  async function openRepairHistory(row: RecordRow) {
    const requestId = historyRequestId.current + 1;
    historyRequestId.current = requestId;
    setHistoryCar(row);
    setHistoryItems([]);
    setHistoryTotalCost(0);
    setHistoryError("");
    setHistoryLoading(true);
    try {
      const data = await apiFetch<RepairHistoryResponse>(`/api/vehicle-maintenance/cars/${encodeURIComponent(row.car_id)}/repairs`);
      if (historyRequestId.current !== requestId) return;
      const items = (data.items || []).filter(
        (item) => item.car_id === row.car_id && item.registration === row.car_registration_number
      );
      setHistoryItems(items);
      setHistoryTotalCost(
        items.reduce((total, item) => total + (item.status === "approved" ? item.cost || 0 : 0), 0)
      );
    } catch (err) {
      if (historyRequestId.current !== requestId) return;
      setHistoryError(err instanceof Error ? err.message : "ไม่สามารถโหลดประวัติการซ่อมได้");
    } finally {
      if (historyRequestId.current === requestId) setHistoryLoading(false);
    }
  }

  function closeRepairHistory() {
    historyRequestId.current += 1;
    setHistoryCar(null);
  }

  function openDocuments(row: RecordRow) {
    setDocumentCar(row);
    setDocumentDrawerOpen(true);
  }

  function toggleReminderCar(carIdToToggle: string) {
    setSelectedReminderCarIds((current) => {
      const next = new Set(current);
      if (next.has(carIdToToggle)) next.delete(carIdToToggle);
      else next.add(carIdToToggle);
      return next;
    });
  }

  function toggleAllVisibleReminderCars() {
    setSelectedReminderCarIds((current) => {
      const next = new Set(current);
      const allVisibleSelected = rows.length > 0 && rows.every((row) => next.has(row.car_id));
      rows.forEach((row) => {
        if (allVisibleSelected) next.delete(row.car_id);
        else next.add(row.car_id);
      });
      return next;
    });
  }

  function toggleReminderDocumentType(documentType: ReminderDocumentType) {
    setSelectedReminderDocumentTypes((current) => {
      const next = new Set(current);
      if (next.has(documentType)) next.delete(documentType);
      else next.add(documentType);
      return next;
    });
  }

  function showReminderResult(result: ReminderResponse, prefix: string) {
    setMessage(
      `${prefix} · พบ ${result.due_documents} เอกสาร · ส่งสำเร็จ ${result.sent} · ส่งแล้ววันนี้ ${result.skipped} · ไม่มีเบอร์โทร ${result.missing_recipient} · ไม่สำเร็จ ${result.failed}`
    );
  }

  function openManualReminderConfirm() {
    if (selectedReminderCarIds.size === 0 || selectedReminderDocumentTypes.size === 0 || !twilioStatus?.ready) return;
    setManualConfirmOpen(true);
  }

  async function sendDocumentReminders() {
    if (!window.confirm("ส่ง SMS/LINE แจ้งเตือนเอกสารที่กำลังหมดอายุภายใน 60 วันหรือไม่?")) return;

    setReminderSendingMode("batch");
    setError("");
    setMessage("");
    try {
      const result = await apiFetch<ReminderResponse>("/api/vehicle-maintenance/reminders/send", {
        method: "POST",
        body: JSON.stringify({ days: 60 }),
      });
      showReminderResult(result, "ส่งแจ้งเตือนทั้งหมดแล้ว");
    } catch (err) {
      setError(err instanceof Error ? err.message : "ส่งข้อความแจ้งเตือนไม่สำเร็จ");
    } finally {
      setReminderSendingMode(null);
    }
  }

  async function sendSelectedDocumentReminders() {
    const carIds = Array.from(selectedReminderCarIds);
    const documentTypes = REMINDER_DOCUMENT_TYPES.filter((item) => selectedReminderDocumentTypes.has(item.value));
    if (carIds.length === 0 || documentTypes.length === 0 || !twilioStatus?.ready) return;
    const documentLabels = documentTypes.map((item) => item.label).join(", ");

    setManualConfirmOpen(false);
    setReminderSendingMode("manual");
    setError("");
    setMessage("");
    try {
      const result = await apiFetch<ReminderResponse>("/api/vehicle-maintenance/reminders/send", {
        method: "POST",
        body: JSON.stringify({
          days: 60,
          car_ids: carIds,
          document_types: documentTypes.map((item) => item.value),
        }),
      });
      showReminderResult(result, `ส่ง SMS แบบเลือก ${result.selected_cars || carIds.length} คัน · ${documentLabels}`);
      setSelectedReminderCarIds(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : "ส่ง SMS แบบเลือกไม่สำเร็จ");
    } finally {
      setReminderSendingMode(null);
    }
  }

  function showCopyNotice() {
    setCopyNotice(true);
    window.setTimeout(() => setCopyNotice(false), 3000);
  }

  const selectedReminderDocumentLabels = REMINDER_DOCUMENT_TYPES
    .filter((item) => selectedReminderDocumentTypes.has(item.value))
    .map((item) => item.label);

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

      <section aria-label="สรุปสถานะเอกสารรถ" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <SummaryCard label="รถทั้งหมด" value={documentSummary.total_cars} detail="รถที่ใช้งานอยู่ในสิทธิ์ของคุณ" style="border-sky-200 bg-sky-50 text-sky-800" />
        <SummaryCard label="ภาษีใกล้หมดอายุ" value={documentSummary.tax_due_soon} detail={`ยังไม่บันทึก ${documentSummary.tax_missing.toLocaleString("th-TH")} คัน`} style="border-amber-200 bg-amber-50 text-amber-800" />
        <SummaryCard label="พ.ร.บ. ใกล้หมดอายุ" value={documentSummary.act_due_soon} detail={`ยังไม่บันทึก ${documentSummary.act_missing.toLocaleString("th-TH")} คัน`} style="border-orange-200 bg-orange-50 text-orange-800" />
        <SummaryCard label="ประกันใกล้หมดอายุ" value={documentSummary.insurance_due_soon} detail={`ยังไม่บันทึก ${documentSummary.insurance_missing.toLocaleString("th-TH")} คัน`} style="border-violet-200 bg-violet-50 text-violet-800" />
        <SummaryCard label="เอกสารยังไม่ครบ" value={documentSummary.cars_missing_any} detail="ขาดอย่างน้อย 1 รายการ" style="border-rose-200 bg-rose-50 text-rose-800" />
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
        <div className="flex flex-col gap-4 border-b border-slate-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-slate-800">สถานะรถและเอกสาร</h2>
            <p className="mt-1 text-sm text-slate-500">แดง = หมดอายุ · เหลือง = เหลือไม่เกิน 60 วัน · เขียว = ปกติ</p>
            {canSendReminders ? (
              <p className={`mt-2 text-xs font-semibold ${twilioStatus?.ready ? "text-emerald-700" : "text-rose-600"}`}>
                {twilioStatus?.ready
                  ? "● SMS พร้อมส่ง · เบอร์ผู้รับใช้ข้อมูลเบอร์โทรของบริษัท"
                  : twilioStatusError
                    ? `● ตรวจสอบ Twilio ไม่สำเร็จ: ${twilioStatusError}`
                    : twilioStatus
                      ? `● SMS ยังไม่พร้อม${twilioStatus.missing_settings.length ? ` · ขาด ${twilioStatus.missing_settings.join(", ")}` : " · ยังไม่มีตารางบันทึกการส่ง"}`
                      : "● กำลังตรวจสอบ Twilio..."}
              </p>
            ) : null}
          </div>
          <div className="flex w-full flex-col gap-2 sm:max-w-4xl sm:flex-row">
            <label className="min-w-0 flex-1">
              <span className="sr-only">ค้นหารถ</span>
              <input
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="ค้นหา ทะเบียน / รหัสรถ / บริษัท / สาขา"
                className="h-11 w-full rounded-xl border border-orange-100 bg-slate-50 px-3 text-sm outline-none transition focus:bg-white focus:ring-4 focus:ring-orange-100"
              />
            </label>
            {canSendReminders ? (
              <>
                <button
                  type="button"
                  onClick={openManualReminderConfirm}
                  disabled={reminderSendingMode !== null || selectedReminderCarIds.size === 0 || selectedReminderDocumentTypes.size === 0 || !twilioStatus?.ready}
                  title={!twilioStatus?.ready ? "ต้องตั้งค่า Twilio และตารางบันทึกการส่งให้พร้อมก่อน" : selectedReminderDocumentTypes.size === 0 ? "เลือกประเภทเอกสารอย่างน้อย 1 รายการ" : undefined}
                  className="h-11 shrink-0 rounded-xl bg-sky-600 px-4 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {reminderSendingMode === "manual" ? "กำลังส่ง Twilio..." : `ส่งข้อความแจ้งเตือนต่ออายุ (${selectedReminderCarIds.size})`}
                </button>
                <button type="button" onClick={sendDocumentReminders} disabled={reminderSendingMode !== null} className="h-11 shrink-0 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50">
                  {reminderSendingMode === "batch" ? "กำลังส่ง..." : "ส่งทั้งหมด 60 วัน"}
                </button>
              </>
            ) : null}
          </div>
        </div>
        {canSendReminders ? (
          <div className="border-b border-sky-100 bg-sky-50/60 px-6 py-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="text-xs font-semibold text-sky-900">Manual เลือกประเภทเอกสาร:</span>
              {REMINDER_DOCUMENT_TYPES.map((item) => (
                <label key={item.value} className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={selectedReminderDocumentTypes.has(item.value)}
                    onChange={() => toggleReminderDocumentType(item.value)}
                    aria-label={`เลือกส่งแจ้งเตือน${item.label}`}
                    className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                  />
                  {item.label}
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              ตัวอย่าง: แจ้งเตือน Dreamaker: [ประเภทเอกสาร] รถทะเบียน [ทะเบียน] ของ [บริษัท] จะหมดอายุวันที่ [วัน/เดือน/ปี]
            </p>
          </div>
        ) : null}
        <div className="overflow-x-auto">
          <table className="min-w-[1120px] w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                {canSendReminders ? (
                  <th className="w-12 px-4 py-4 text-center font-semibold">
                    <input
                      type="checkbox"
                      checked={rows.length > 0 && rows.every((row) => selectedReminderCarIds.has(row.car_id))}
                      onChange={toggleAllVisibleReminderCars}
                      aria-label="เลือกรถทั้งหมดที่แสดงสำหรับส่ง SMS"
                      className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                  </th>
                ) : null}
                <th className="px-6 py-4 font-semibold">บริษัท</th>
                <th className="px-5 py-4 font-semibold">ทะเบียนรถ</th>
                <th className="px-5 py-4 font-semibold">ภาษี</th>
                <th className="px-5 py-4 font-semibold">พรบ.</th>
                <th className="px-5 py-4 font-semibold">ประกัน</th>
                <th className="px-5 py-4 font-semibold">ซ่อมล่าสุด</th>
                <th className="px-5 py-4 font-semibold">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={canSendReminders ? 8 : 7} className="px-6 py-12 text-center text-slate-500">กำลังโหลดข้อมูล...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={canSendReminders ? 8 : 7} className="px-6 py-12 text-center text-slate-500">{search ? `ไม่พบรถที่ตรงกับ “${search}”` : "ไม่พบข้อมูลรถ"}</td></tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.car_id} className="hover:bg-orange-50/30">
                    {canSendReminders ? (
                      <td className="px-4 py-4 text-center">
                        <input
                          type="checkbox"
                          checked={selectedReminderCarIds.has(row.car_id)}
                          onChange={() => toggleReminderCar(row.car_id)}
                          aria-label={`เลือกทะเบียน ${row.car_registration_number} สำหรับส่ง Twilio`}
                          className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                        />
                      </td>
                    ) : null}
                    <td className="px-6 py-4 font-medium text-slate-700">{row.company}</td>
                    <td className="px-5 py-4 font-semibold text-slate-800">{row.car_registration_number}</td>
                    <td className="px-5 py-4"><ExpiryBadge value={row.tax_expiry} /></td>
                    <td className="px-5 py-4"><ExpiryBadge value={row.act_expiry} /></td>
                    <td className="px-5 py-4"><ExpiryBadge value={row.insurance_expiry} /></td>
                    <td className="px-5 py-4 text-slate-600">{row.last_repair_at ? row.last_repair_at.slice(0, 10) : "—"}</td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <button type="button" onClick={() => openDocuments(row)} className="rounded-lg bg-blue-100 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-200">ตรวจสอบ/อัปเดตเอกสาร</button>
                        <button type="button" onClick={() => openRepairHistory(row)} className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-200">ดูประวัติซ่อม</button>
                        <button type="button" onClick={() => generateLink(row)} disabled={linkBusyId === row.car_id} className="rounded-lg bg-orange-100 px-3 py-1.5 text-xs font-semibold text-orange-700 transition hover:bg-orange-200 disabled:opacity-50">{linkBusyId === row.car_id ? "กำลังสร้าง..." : "สร้างลิงก์"}</button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Drawer
        open={documentDrawerOpen}
        title={documentCar ? `ตรวจสอบและอัปเดตเอกสาร: ${documentCar.car_registration_number}` : "ตรวจสอบและอัปเดตเอกสาร"}
        onClose={() => setDocumentDrawerOpen(false)}
      >
        {documentCar ? <CarDocumentsPanel key={documentCar.car_id} carId={documentCar.car_id} onSaved={loadRows} /> : null}
      </Drawer>

      {historyCar ? <RepairHistoryModal car={historyCar} items={historyItems} totalCost={historyTotalCost} loading={historyLoading} error={historyError} onClose={closeRepairHistory} /> : null}
      {linkModal ? <RepairLinkModal link={linkModal} onClose={() => setLinkModal(null)} onCopied={showCopyNotice} /> : null}
      {manualConfirmOpen ? (
        <ReminderConfirmModal
          carCount={selectedReminderCarIds.size}
          documentLabels={selectedReminderDocumentLabels}
          onClose={() => setManualConfirmOpen(false)}
          onConfirm={sendSelectedDocumentReminders}
        />
      ) : null}
      {copyNotice ? (
        <div role="status" className="fixed bottom-6 right-6 z-[60] rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-lg">
          ✓ คัดลอกลิงก์เรียบร้อย
        </div>
      ) : null}
    </div>
  );
}
