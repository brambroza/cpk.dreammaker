"use client";

import { useEffect, useMemo, useState } from "react";
import { apiBase, apiFetch } from "@/lib/api";

type CarDetail = {
  car_company_label: string;
  car_registration_number: string;
  car_brand_name: string;
  car_driver: string;
  car_type: string;
  car_pic_profile1?: string;
  car_pic_profile2?: string;
  car_pic_profile3?: string;
};

type Summary = {
  latest_date: string;
  latest_distance: string;
  first_date: string;
  first_distance: string;
};

type TireOption = {
  id: string;
  label: string;
  brand_id: string;
  brand_name: string;
  size: string;
  identity: string;
  generation: string;
};

type TireEntry = {
  position: string;
  brand: string;
  gen: string;
  brand_name: string;
  size: string;
  code: string;
  temperature: string;
  tread: string;
  depth: string;
  pressure: string;
  price: string;
};

type PositionNode = {
  id: string;
  label: string;
  axle: number;
  side: "left" | "right";
  slot: "single" | "inner" | "outer";
};

function buildPositions(carType: string): PositionNode[] {
 // const match = carType.match(/(\\d+)\\s*เพลา\\s*(\\d+)\\s*ล้อ/);
  const match = carType.match(/(\d+)\s*เพลา\s*(\d+)\s*ล้อ/);
 
  if (!match) {
    return [
      { id: "1", label: "ตำแหน่งที่ 1 ซ้าย", axle: 1, side: "left", slot: "single" },
      { id: "2", label: "ตำแหน่งที่ 1 ขวา", axle: 1, side: "right", slot: "single" },
    ];
  }
  const axles = Number(match[1]);
  const wheels = Number(match[2]);
  if (!axles || !wheels) return [];

  const positions: PositionNode[] = [];
  let idx = 1;

  const addPair = (axle: number, left: string, right: string) => {
    positions.push({ id: String(idx++), label: left, axle, side: "left", slot: "single" });
    positions.push({ id: String(idx++), label: right, axle, side: "right", slot: "single" });
  };
  const addDual = (axle: number) => {
    positions.push({ id: String(idx++), label: `ตำแหน่งที่ ${axle} ซ้ายนอก`, axle, side: "left", slot: "outer" });
    positions.push({ id: String(idx++), label: `ตำแหน่งที่ ${axle} ซ้ายใน`, axle, side: "left", slot: "inner" });
    positions.push({ id: String(idx++), label: `ตำแหน่งที่ ${axle} ขวาใน`, axle, side: "right", slot: "inner" });
    positions.push({ id: String(idx++), label: `ตำแหน่งที่ ${axle} ขวานอก`, axle, side: "right", slot: "outer" });
  };

  addPair(1, "ตำแหน่งที่ 1 ซ้าย", "ตำแหน่งที่ 1 ขวา");

  const rearAxles = Math.max(axles - 1, 0);
  let remaining = wheels - 2;

  const rearConfig: ("dual" | "single")[] = [];
  if (rearAxles > 0) {
    if (remaining === rearAxles * 4) {
      for (let i = 0; i < rearAxles; i += 1) rearConfig.push("dual");
    } else if (remaining === (rearAxles - 1) * 4 + 2) {
      for (let i = 0; i < rearAxles - 1; i += 1) rearConfig.push("dual");
      rearConfig.push("single");
    } else if (remaining === rearAxles * 2) {
      for (let i = 0; i < rearAxles; i += 1) rearConfig.push("single");
    } else {
      for (let i = 0; i < rearAxles; i += 1) {
        if (remaining >= 4) {
          rearConfig.push("dual");
          remaining -= 4;
        } else if (remaining >= 2) {
          rearConfig.push("single");
          remaining -= 2;
        }
      }
    }
  }

  for (let axle = 2; axle <= axles; axle += 1) {
    const cfg = rearConfig[axle - 2] || "single";
    if (cfg === "dual") {
      addDual(axle);
    } else {
      addPair(axle, `ตำแหน่งที่ ${axle} ซ้าย`, `ตำแหน่งที่ ${axle} ขวา`);
    }
  }

  return positions;
}

export default function CarCheckFull({ carId }: { carId: string }) {
  const [detail, setDetail] = useState<CarDetail | null>(null);
  const [summary, setSummary] = useState<Summary>({
    latest_date: "",
    latest_distance: "",
    first_date: "",
    first_distance: "",
  });
  const [distance, setDistance] = useState("");
  const [positions, setPositions] = useState<PositionNode[]>([]);
  const [tires, setTires] = useState<TireEntry[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [swapLog, setSwapLog] = useState<string[]>([]);
  const [tireOptions, setTireOptions] = useState<TireOption[]>([]);
  const [images, setImages] = useState<{ image1?: File | null; image2?: File | null; image3?: File | null }>({});
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    apiFetch<CarDetail>(`/api/cars/${carId}`).then((data) => {
      setDetail(data);
      const pos = buildPositions(data.car_type || "");
      setPositions(pos);
      setTires(
        pos.map((p) => ({
          position: p.label,
          brand: "",
          gen: "",
          brand_name: "",
          size: "",
          code: "",
          temperature: "",
          tread: "",
          depth: "",
          pressure: "",
          price: "",
        }))
      );
      setActiveIndex(0);
    });
    apiFetch<Summary>(`/api/cars/${carId}/check-summary`).then((data) => setSummary(data));
    apiFetch<{ items: TireOption[] }>(`/api/tires/simple`).then((data) => setTireOptions(data.items));
  }, [carId]);

  const activeTire = tires[activeIndex];

  const preview1 = images.image1 ? URL.createObjectURL(images.image1) : "";
  const preview2 = images.image2 ? URL.createObjectURL(images.image2) : "";
  const preview3 = images.image3 ? URL.createObjectURL(images.image3) : "";

  function handleCheckFile(key: "image1" | "image2" | "image3", file: File | null) {
    setImages((prev) => ({ ...prev, [key]: file }));
  }

  function handleCheckDrop(key: "image1" | "image2" | "image3", e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(null);
    const file = e.dataTransfer.files?.[0] || null;
    handleCheckFile(key, file);
  }

  function handleDrop(targetIndex: number) {
    if (dragIndex === null || dragIndex === targetIndex) return;
    setTires((prev) => {
      const next = [...prev];
      const from = next[dragIndex];
      const to = next[targetIndex];
      next[dragIndex] = { ...to, position: positions[dragIndex]?.label || to.position };
      next[targetIndex] = { ...from, position: positions[targetIndex]?.label || from.position };
      return next;
    });
    const fromLabel = positions[dragIndex]?.label || "";
    const toLabel = positions[targetIndex]?.label || "";
    setSwapLog((prev) => [`เส้นที่ ${dragIndex + 1} ${fromLabel} ย้ายไป ${toLabel}`, ...prev].slice(0, 6));
    setDragIndex(null);
  }

  function updateActive(key: keyof TireEntry, value: string) {
    setTires((prev) => {
      const next = [...prev];
      next[activeIndex] = { ...next[activeIndex], [key]: value };
      return next;
    });
  }

  function onSelectTireGen(value: string) {
    const opt = tireOptions.find((item) => item.id === value);
    setTires((prev) => {
      const next = [...prev];
      next[activeIndex] = {
        ...next[activeIndex],
        gen: value,
        brand: opt?.brand_id || next[activeIndex].brand,
        brand_name: opt?.brand_name || next[activeIndex].brand_name,
        size: opt?.size || next[activeIndex].size,
        code: opt?.identity || next[activeIndex].code,
      };
      return next;
    });
  }

  async function onSave() {
    setError("");
    setSuccess("");
    if (!distance.trim()) {
      setError("กรุณากรอกเลขไมล์ปัจจุบัน");
      return;
    }
    setSaving(true);
    try {
      const payload = tires.map((t) => ({
        position: t.position,
        brand: t.brand,
        gen: t.gen,
        brand_name: t.brand_name,
        size: t.size,
        code: t.code,
        temperature: t.temperature,
        tread: t.tread,
        depth: t.depth,
        pressure: t.pressure,
        price: t.price,
      }));
      const body = new FormData();
      body.append("distance", distance.trim());
      body.append("tires", JSON.stringify(payload));
      body.append("swap_log", JSON.stringify(swapLog));
      if (images.image1) body.append("image1", images.image1);
      if (images.image2) body.append("image2", images.image2);
      if (images.image3) body.append("image3", images.image3);

      await apiFetch(`/api/cars/${carId}/checks`, {
        method: "POST",
        body,
      });
      setSuccess("บันทึกข้อมูลเรียบร้อย");
      setDistance("");
      apiFetch<Summary>(`/api/cars/${carId}/check-summary`).then((data) => setSummary(data));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  const carImage = (path?: string) => {
    if (!path) return "";
    if (path.startsWith("http")) return path;
    return `${apiBase}${path}`;
  };

  const layoutRows = useMemo(() => {
     

    const rows: { axle: number; left: PositionNode[]; right: PositionNode[] }[] = [];
    const grouped = positions.reduce((acc, node) => {
      acc[node.axle] = acc[node.axle] || [];
      acc[node.axle].push(node);
      return acc;
    }, {} as Record<number, PositionNode[]>);
    Object.keys(grouped)
      .map((k) => Number(k))
      .sort((a, b) => a - b)
      .forEach((axle) => {
        const nodes = grouped[axle];
        const left = nodes.filter((n) => n.side === "left");
        const right = nodes.filter((n) => n.side === "right");
        rows.push({ axle, left, right });
      });
    return rows;
  }, [positions]);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-800">ข้อมูลรถ</h2>
        <div className="mt-4 grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-sm font-semibold text-slate-600">รหัสรถ</label>
                <input
                  readOnly
                  value={carId}
                  className="mt-2 w-full rounded-xl border border-blue-100 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-sm font-semibold text-slate-600">เลขทะเบียนรถ</label>
                <input
                  readOnly
                  value={detail?.car_registration_number || ""}
                  className="mt-2 w-full rounded-xl border border-blue-100 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-sm font-semibold text-slate-600">ยี่ห้อรถ</label>
                <input
                  readOnly
                  value={detail?.car_brand_name || ""}
                  className="mt-2 w-full rounded-xl border border-blue-100 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-sm font-semibold text-slate-600">ผขร.</label>
                <input
                  readOnly
                  value={detail?.car_driver || ""}
                  className="mt-2 w-full rounded-xl border border-blue-100 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-sm font-semibold text-slate-600">ประเภทรถ</label>
                <input
                  readOnly
                  value={detail?.car_type || ""}
                  className="mt-2 w-full rounded-xl border border-blue-100 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-base font-semibold text-slate-800">วันที่เช็คสภาพรถ</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-sm font-semibold text-slate-600">วันที่เช็คล่าสุด</label>
                  <input
                    readOnly
                    value={summary.latest_date || "ไม่มีรายการล่าสุด"}
                    className="mt-2 w-full rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-sm font-semibold text-slate-600">เลขไมล์ที่เช็คล่าสุด</label>
                  <input
                    readOnly
                    value={summary.latest_distance || "ไม่มีรายการล่าสุด"}
                    className="mt-2 w-full rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-sm font-semibold text-slate-600">วันที่เช็คครั้งแรก</label>
                  <input
                    readOnly
                    value={summary.first_date || "ยังไม่มีการเช็คครั้งแรก"}
                    className="mt-2 w-full rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-sm font-semibold text-slate-600">เลขไมล์ที่เช็คครั้งแรก</label>
                  <input
                    readOnly
                    value={summary.first_distance || "0"}
                    className="mt-2 w-full rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="text-sm font-semibold text-slate-600">เลขไมล์ปัจจุบัน</label>
              <div className="mt-2 flex items-center gap-2">
                <input
                  value={distance}
                  onChange={(e) => setDistance(e.target.value)}
                  className="w-full rounded-xl border border-blue-100 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-4 focus:ring-blue-100"
                  placeholder="เช่น 150000"
                />
                <span className="text-sm text-slate-500">ก.ม.</span>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <label className="text-sm font-semibold text-slate-600">รูปถ่ายรถ</label>
            <div className="grid gap-3">
              <img
                src={carImage(detail?.car_pic_profile1) || "/file.svg"}
                alt=""
                className="h-40 w-full rounded-2xl border border-blue-100 object-cover"
              />
              <img
                src={carImage(detail?.car_pic_profile2) || "/file.svg"}
                alt=""
                className="h-40 w-full rounded-2xl border border-blue-100 object-cover"
              />
              <img
                src={carImage(detail?.car_pic_profile3) || "/file.svg"}
                alt=""
                className="h-40 w-full rounded-2xl border border-blue-100 object-cover"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-800">รูปการตรวจเช็ค</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {[
            { key: "image1", label: "รูปที่ 1", preview: preview1 },
            { key: "image2", label: "รูปที่ 2", preview: preview2 },
            { key: "image3", label: "รูปที่ 3", preview: preview3 },
          ].map((item) => (
            <div key={item.key} className="space-y-2">
              <label className="text-sm font-semibold text-slate-600">{item.label}</label>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(item.key);
                }}
                onDragLeave={() => setDragOver(null)}
                onDrop={(e) => handleCheckDrop(item.key as "image1" | "image2" | "image3", e)}
                className={`flex h-40 cursor-pointer items-center justify-center rounded-2xl border border-dashed ${
                  dragOver === item.key ? "border-blue-500 bg-blue-50" : "border-blue-200 bg-slate-50"
                } transition`}
                onClick={() => document.getElementById(item.key)?.click()}
              >
                {item.preview ? (
                  <img src={item.preview} alt="" className="h-full w-full rounded-2xl object-cover" />
                ) : (
                  <div className="text-center text-xs text-slate-500">
                    <p className="font-semibold text-slate-600">ลากรูปมาวางที่นี่</p>
                    <p>หรือแตะเพื่อเลือกรูป</p>
                  </div>
                )}
                <input
                  id={item.key}
                  type="file"
                  className="hidden"
                  onChange={(e) => handleCheckFile(item.key as "image1" | "image2" | "image3", e.target.files?.[0] || null)}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-800">ตำแหน่งล้อ</h2>
          <p className="text-xs text-slate-500 mt-1">ลากสลับตำแหน่งเพื่อบันทึกการย้ายยาง</p>
          <div className="mt-5 space-y-5">
            {layoutRows.map((row) => (
              <div key={row.axle} className="flex items-center justify-center gap-3">
                <div className="flex gap-2">
                  {row.left.map((node) => {
                    const index = positions.findIndex((p) => p.id === node.id);
                    const tire = tires[index];
                    return (
                      <div
                        key={node.id}
                        draggable
                        onDragStart={() => setDragIndex(index)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDrop(index)}
                        onClick={() => setActiveIndex(index)}
                        className={`h-28 w-20 cursor-pointer rounded-2xl border border-slate-900/10 bg-slate-900 text-white text-[10px] leading-tight shadow ${
                          activeIndex === index ? "ring-2 ring-blue-400" : ""
                        }`}
                      >
                        <div className="flex h-full flex-col items-center justify-center gap-1 px-2 text-center">
                          <span className="font-semibold">{tire?.pressure ? `${tire.pressure} KPa` : "ยังไม่ตรวจวัด"}</span>
                          <span>{tire?.temperature ? `${tire.temperature}°` : "ยังไม่ตรวจวัด"}</span>
                          <span className="text-xs font-semibold">{index + 1}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="h-2 w-28 rounded-full bg-slate-400" />
                <div className="flex gap-2">
                  {row.right.map((node) => {
                    const index = positions.findIndex((p) => p.id === node.id);
                    const tire = tires[index];
                    return (
                      <div
                        key={node.id}
                        draggable
                        onDragStart={() => setDragIndex(index)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDrop(index)}
                        onClick={() => setActiveIndex(index)}
                        className={`h-28 w-20 cursor-pointer rounded-2xl border border-slate-900/10 bg-slate-900 text-white text-[10px] leading-tight shadow ${
                          activeIndex === index ? "ring-2 ring-blue-400" : ""
                        }`}
                      >
                        <div className="flex h-full flex-col items-center justify-center gap-1 px-2 text-center">
                          <span className="font-semibold">{tire?.pressure ? `${tire.pressure} KPa` : "ยังไม่ตรวจวัด"}</span>
                          <span>{tire?.temperature ? `${tire.temperature}°` : "ยังไม่ตรวจวัด"}</span>
                          <span className="text-xs font-semibold">{index + 1}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {swapLog.length > 0 && (
            <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-xs text-slate-600">
              <p className="font-semibold text-slate-700">ประวัติการสลับยาง</p>
              <ul className="mt-1 space-y-1">
                {swapLog.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-lg font-semibold text-slate-800">ข้อมูลยางตำแหน่งที่ {activeIndex + 1}</h2>
          <p className="text-xs text-slate-500">{positions[activeIndex]?.label}</p>

          <div>
            <label className="text-sm font-semibold text-slate-600">ยาง (รุ่น/ขนาด)</label>
            <select
              value={activeTire?.gen || ""}
              onChange={(e) => onSelectTireGen(e.target.value)}
              className="mt-2 w-full rounded-xl border border-blue-100 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-4 focus:ring-blue-100"
            >
              <option value="">กรุณาเลือก...</option>
              {tireOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="text-sm font-semibold text-slate-600">ราคา</label>
              <input
                value={activeTire?.price || ""}
                onChange={(e) => updateActive("price", e.target.value)}
                className="mt-2 w-full rounded-xl border border-blue-100 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-semibold text-slate-600">รหัสยาง</label>
              <input
                value={activeTire?.code || ""}
                onChange={(e) => updateActive("code", e.target.value)}
                className="mt-2 w-full rounded-xl border border-blue-100 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-semibold text-slate-600">อุณหภูมิ</label>
              <input
                value={activeTire?.temperature || ""}
                onChange={(e) => updateActive("temperature", e.target.value)}
                className="mt-2 w-full rounded-xl border border-blue-100 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-semibold text-slate-600">แรงดัน (KPa)</label>
              <input
                value={activeTire?.pressure || ""}
                onChange={(e) => updateActive("pressure", e.target.value)}
                className="mt-2 w-full rounded-xl border border-blue-100 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-semibold text-slate-600">ดอกยาง</label>
              <input
                value={activeTire?.tread || ""}
                onChange={(e) => updateActive("tread", e.target.value)}
                className="mt-2 w-full rounded-xl border border-blue-100 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-semibold text-slate-600">ความลึก</label>
              <input
                value={activeTire?.depth || ""}
                onChange={(e) => updateActive("depth", e.target.value)}
                className="mt-2 w-full rounded-xl border border-blue-100 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
              {error}
            </div>
          )}
          {success && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              {success}
            </div>
          )}

          <div className="flex justify-end">
            <button
              onClick={onSave}
              disabled={saving}
              className="rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-blue-200"
            >
              {saving ? "Saving..." : "บันทึก"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
