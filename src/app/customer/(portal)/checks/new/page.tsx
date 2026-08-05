"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AutoCompleteSelect } from "@/components/AutoComplete";
import { customerApiFetch } from "@/lib/customerApi";

type CarItem = {
  car_id: string;
  registration: string;
  car_type: string;
  wheel_count: number;
  last_odometer: number | null;
};

type Position = { value: string; label: string };

type CarDetail = {
  car_id: string;
  registration: string;
  wheel_count: number;
  positions: Position[];
  last_odometer: number | null;
};

type TireModel = {
  tire_id: string;
  brand_id: string;
  brand_name: string;
  generation: string;
  tread: string;
  size: string;
};

type TireOptions = {
  brands: { id: string; name: string }[];
  models: TireModel[];
  allowed_total: number;
};

type FormRow = {
  wheel_position: string;
  brand_tire_id: string;
  tire_id: string;
  tire_serial: string;
  tread: string;
};

function emptyRow(): FormRow {
  return { wheel_position: "", brand_tire_id: "", tire_id: "", tire_serial: "", tread: "" };
}

/** ฟอร์มบันทึกการเช็ครถของลูกค้า — เลือกรถ กรอกเลขไมล์ แล้วเพิ่มข้อมูลยางทีละตำแหน่งล้อ */
export default function NewCheckPage() {
  const router = useRouter();
  const [cars, setCars] = useState<CarItem[]>([]);
  const [carId, setCarId] = useState("");
  const [detail, setDetail] = useState<CarDetail | null>(null);
  const [options, setOptions] = useState<TireOptions | null>(null);
  const [odometer, setOdometer] = useState("");
  const [note, setNote] = useState("");
  const [rows, setRows] = useState<FormRow[]>([emptyRow()]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [carRes, optRes] = await Promise.all([
          customerApiFetch<{ items: CarItem[] }>("/api/customer/cars?per_page=100"),
          customerApiFetch<TireOptions>("/api/customer/tire-options"),
        ]);
        setCars(carRes.items);
        setOptions(optRes);
      } catch (err) {
        setError(err instanceof Error ? err.message : "โหลดข้อมูลไม่สำเร็จ");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) {
      setDetail(null);
      setOdometer("");
      return;
    }
    try {
      const car = await customerApiFetch<CarDetail>(`/api/customer/cars/${id}`);
      setDetail(car);
      // เติมเลขไมล์ล่าสุดให้เป็นค่าตั้งต้น — ปกติเลขใหม่มากกว่าเดิมไม่มาก
      // ลูกค้าจึงแก้ต่อจากตัวเลขนี้ได้เลย ไม่ต้องพิมพ์ใหม่ทั้งหมด
      setOdometer(car.last_odometer !== null ? String(car.last_odometer) : "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "โหลดข้อมูลรถไม่สำเร็จ");
    }
  }, []);

  useEffect(() => {
    loadDetail(carId);
  }, [carId, loadDetail]);

  /** ตัวเลือกสำหรับ autocomplete — ค้นได้ทั้งทะเบียนและรหัสรถ */
  const carOptions = useMemo(
    () =>
      cars.map((car) => ({
        id: car.car_id,
        label: `${car.registration || car.car_id} · ${car.wheel_count} ล้อ · ${car.car_id}`,
      })),
    [cars]
  );

  const modelsByBrand = useMemo(() => {
    const map = new Map<string, TireModel[]>();
    for (const model of options?.models ?? []) {
      const list = map.get(model.brand_id) ?? [];
      list.push(model);
      map.set(model.brand_id, list);
    }
    return map;
  }, [options]);

  function updateRow(index: number, patch: Partial<FormRow>) {
    setRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, ...patch } : row))
    );
  }

  function usedPositions(exceptIndex: number) {
    return new Set(
      rows.filter((_, i) => i !== exceptIndex).map((r) => r.wheel_position).filter(Boolean)
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const filled = rows.filter((row) => row.wheel_position);
    if (!carId) return setError("กรุณาเลือกรถ");
    if (!odometer) return setError("กรุณากรอกเลขไมล์");
    if (filled.length === 0) return setError("กรุณาเพิ่มข้อมูลยางอย่างน้อย 1 ตำแหน่ง");

    setSaving(true);
    try {
      const res = await customerApiFetch<{ check_id: string }>("/api/customer/checks", {
        method: "POST",
        body: JSON.stringify({
          car_id: carId,
          odometer: Number(odometer),
          note,
          items: filled,
        }),
      });
      router.replace(`/customer/checks/${res.check_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
      setSaving(false);
    }
  }

  const minOdometer = detail?.last_odometer ?? null;

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-7">
      <div className="mx-auto w-full max-w-2xl space-y-5">
        <header className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-semibold text-slate-900">บันทึกการเช็ครถ</h1>
          <Link
            href="/customer"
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

        {!loading && options?.allowed_total === 0 && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
            ผู้ดูแลยังไม่ได้กำหนดยางที่ใช้ได้สำหรับบัญชีนี้ — บันทึกได้แต่จะเลือกยี่ห้อ/รุ่นยางไม่ได้
          </div>
        )}

        {!loading && (
          <form onSubmit={onSubmit} className="space-y-5">
            <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div>
                <AutoCompleteSelect
                  label="ทะเบียนรถ"
                  value={carId}
                  options={carOptions}
                  placeholder="พิมพ์ทะเบียนเพื่อค้นหา..."
                  onChange={(id) => {
                    setCarId(id);
                    // ตำแหน่งล้อขึ้นกับรถแต่ละคัน — เปลี่ยนรถแล้วต้องล้างของเดิม
                    setRows((prev) => prev.map((row) => ({ ...row, wheel_position: "" })));
                  }}
                />
                <p className="mt-1.5 text-xs text-slate-500">
                  มีรถที่เข้าถึงได้ {cars.length} คัน
                </p>
              </div>

              <div>
                <label htmlFor="odometer" className="text-sm font-medium text-slate-600">
                  เลขไมล์ (กม.)
                </label>
                <input
                  id="odometer"
                  type="number"
                  inputMode="numeric"
                  min={minOdometer ?? 1}
                  value={odometer}
                  onChange={(e) => setOdometer(e.target.value)}
                  className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-base outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                  placeholder="เช่น 316500"
                  required
                />
                {minOdometer !== null && (
                  <p className="mt-1.5 text-xs text-slate-500">
                    ครั้งล่าสุด {minOdometer.toLocaleString()} กม. — ต้องกรอกไม่น้อยกว่านี้
                  </p>
                )}
              </div>
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-600">ข้อมูลยาง</h2>
                <button
                  type="button"
                  onClick={() => setRows((prev) => [...prev, emptyRow()])}
                  className="rounded-xl bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-100"
                >
                  + เพิ่มล้อ
                </button>
              </div>

              {rows.map((row, index) => {
                const taken = usedPositions(index);
                const models = modelsByBrand.get(row.brand_tire_id) ?? [];
                return (
                  <div
                    key={index}
                    className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-400">
                        รายการที่ {index + 1}
                      </span>
                      {rows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setRows((prev) => prev.filter((_, i) => i !== index))}
                          className="text-xs text-red-500 hover:text-red-600"
                        >
                          ลบ
                        </button>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="text-xs text-slate-500">ตำแหน่งล้อ</label>
                        <select
                          value={row.wheel_position}
                          onChange={(e) => updateRow(index, { wheel_position: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                          disabled={!detail}
                        >
                          <option value="">— เลือก —</option>
                          {detail?.positions.map((pos) => (
                            <option
                              key={pos.value}
                              value={pos.value}
                              disabled={taken.has(pos.value)}
                            >
                              {pos.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs text-slate-500">ยี่ห้อยาง</label>
                        <select
                          value={row.brand_tire_id}
                          onChange={(e) =>
                            updateRow(index, { brand_tire_id: e.target.value, tire_id: "" })
                          }
                          className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                        >
                          <option value="">— เลือก —</option>
                          {options?.brands.map((brand) => (
                            <option key={brand.id} value={brand.id}>
                              {brand.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs text-slate-500">รุ่นยาง</label>
                        <select
                          value={row.tire_id}
                          onChange={(e) => {
                            const model = models.find((m) => m.tire_id === e.target.value);
                            updateRow(index, {
                              tire_id: e.target.value,
                              tread: model?.tread || row.tread,
                            });
                          }}
                          className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                          disabled={!row.brand_tire_id}
                        >
                          <option value="">— เลือก —</option>
                          {models.map((model) => (
                            <option key={model.tire_id} value={model.tire_id}>
                              {model.generation || model.size || model.tire_id}
                              {model.tread ? ` (ดอก ${model.tread})` : ""}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-xs text-slate-500">เลขยาง</label>
                        <input
                          value={row.tire_serial}
                          onChange={(e) => updateRow(index, { tire_serial: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                          placeholder="เช่น DOT2325A"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="text-xs text-slate-500">ดอกยาง</label>
                        <input
                          value={row.tread}
                          onChange={(e) => updateRow(index, { tread: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                          placeholder="เช่น 15"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <label htmlFor="note" className="text-sm font-medium text-slate-600">
                หมายเหตุ
              </label>
              <textarea
                id="note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                className="mt-2 w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500"
                placeholder="ไม่บังคับ"
              />
            </section>

            {error && (
              <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 py-3.5 text-base font-semibold text-white shadow-lg shadow-emerald-500/25 transition hover:opacity-95 disabled:opacity-70"
            >
              {saving ? "กำลังบันทึก..." : "บันทึก"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
