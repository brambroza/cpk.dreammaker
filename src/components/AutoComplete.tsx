import React, { useEffect, useMemo, useRef, useState } from "react";

type TireOption = {
  id: string;
  label: string;
};

export function AutoCompleteSelect({
  label,
  value,
  options,
  placeholder = "กรุณาเลือก...",
  onChange,
}: {
  label: string;
  value: string;
  options: TireOption[];
  placeholder?: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selected = useMemo(
    () => options.find((x) => x.id === value) ?? null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return options;
    return options.filter((o) => o.label.toLowerCase().includes(s));
  }, [options, q]);

  useEffect(() => {
    const onDocDown = (e: MouseEvent) => {
      if (!wrapRef.current) return;
      if (!wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocDown);
    return () => document.removeEventListener("mousedown", onDocDown);
  }, []);

  useEffect(() => {
    if (open) setQ(selected?.label ?? "");
  }, [open, selected]);

  const commit = (id: string) => {
    onChange(id);
    setOpen(false);
    const picked = options.find((x) => x.id === id);
    setQ(picked?.label ?? "");
  };

  return (
    <div ref={wrapRef} className="relative">
      <label className="text-sm font-semibold text-slate-600">{label}</label>
      <div className="mt-2">
        <div
          className={[
            "flex items-center gap-2 rounded-xl border bg-white px-3 py-2 text-sm",
            open ? "border-blue-300 ring-4 ring-blue-100" : "border-blue-100",
          ].join(" ")}
          onClick={() => {
            setOpen(true);
            requestAnimationFrame(() => inputRef.current?.focus());
          }}
        >
          <input
            ref={inputRef}
            value={open ? q : selected?.label ?? ""}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            placeholder={placeholder}
            className="w-full bg-transparent outline-none placeholder:text-slate-400"
          />

          {value ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
                setQ("");
                setOpen(false);
              }}
              className="rounded-md px-1 text-slate-400 hover:text-slate-600"
              aria-label="clear"
              title="ล้าง"
            >
              ✕
            </button>
          ) : null}

          <span className="select-none text-slate-400">▾</span>
        </div>
      </div>

      {open && (
        <div className="absolute z-20 mt-2 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="max-h-64 overflow-auto py-1">
            <button
              type="button"
              onClick={() => commit("")}
              className="w-full px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-50"
            >
              {placeholder}
            </button>

            {filtered.length ? (
              filtered.map((opt, idx) => {
                const active = opt.id === value;
                return (
                  <button
                    key={`${opt.id}-${opt.label}-${idx}`}
                    type="button"
                    onClick={() => commit(opt.id)}
                    className={[
                      "w-full px-3 py-2 text-left text-sm",
                      active
                        ? "bg-blue-50 text-blue-700"
                        : "text-slate-700 hover:bg-slate-50",
                    ].join(" ")}
                  >
                    {opt.label}
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-3 text-sm text-slate-500">ไม่พบข้อมูลที่ค้นหา</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function TireSearchSelect({
  label = "ยาง (รุ่น/ขนาด)",
  value,
  options,
  placeholder = "กรุณาเลือก...",
  onChange,
}: {
  label?: string;
  value: string; // opt.id
  options: TireOption[];
  placeholder?: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

 

  const selected = useMemo(
    () => options.find((x) => x.id === value) ?? null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return options;
    return options.filter((o) => o.label.toLowerCase().includes(s));
  }, [options, q]);

  // ปิด dropdown เมื่อคลิกนอกกรอบ
  useEffect(() => {
    const onDocDown = (e: MouseEvent) => {
      if (!wrapRef.current) return;
      if (!wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocDown);
    return () => document.removeEventListener("mousedown", onDocDown);
  }, []);

  // เวลาเปิด ให้ sync q เป็น label ที่เลือกไว้ (หรือว่าง)
  useEffect(() => {
    if (open) setQ(selected?.label ?? "");
  }, [open, selected]);

  const commit = (id: string) => {
    onChange(id);
    setOpen(false);
    // หลังเลือก กรอง q เป็น label ที่เลือกไว้
    const picked = options.find((x) => x.id === id);
    setQ(picked?.label ?? "");
  };

  return (
    <div ref={wrapRef} className="relative">
      <label className="text-sm font-semibold text-slate-600">{label}</label>

      {/* Input (แทน select) */}
      <div className="mt-2">
        <div
          className={[
            "flex items-center gap-2 rounded-xl border bg-white px-3 py-2 text-sm",
            open ? "border-blue-300 ring-4 ring-blue-100" : "border-blue-100",
          ].join(" ")}
          onClick={() => {
            setOpen(true);
            requestAnimationFrame(() => inputRef.current?.focus());
          }}
        >
          <input
            ref={inputRef}
            value={open ? q : selected?.label ?? ""}
            onChange={(e) => {

              setQ(e.target.value);
              setOpen(true);
            }}
            placeholder={placeholder}
            className="w-full bg-transparent outline-none placeholder:text-slate-400"
          />

          {/* Clear */}
          {value ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
                setQ("");
                setOpen(false);
              }}
              className="rounded-md px-1 text-slate-400 hover:text-slate-600"
              aria-label="clear"
              title="ล้าง"
            >
              ✕
            </button>
          ) : null}

          {/* Chevron */}
          <span className="select-none text-slate-400">▾</span>
        </div>
      </div>

      {/* Dropdown */}
      {open && (
        <div className="absolute z-20 mt-2 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="max-h-64 overflow-auto py-1">
            {/* ตัวเลือก default */}
            <button
              type="button"
              onClick={() => commit("")}
              className="w-full px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-50"
            >
              {placeholder}
            </button>

            {filtered.length ? (
              filtered.map((opt) => {
                const active = opt.id === value;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => commit(opt.id)}
                    className={[
                      "w-full px-3 py-2 text-left text-sm",
                      active
                        ? "bg-blue-50 text-blue-700"
                        : "text-slate-700 hover:bg-slate-50",
                    ].join(" ")}
                  >
                    {opt.label}
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-3 text-sm text-slate-500">
                ไม่พบข้อมูลที่ค้นหา
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Autocomplete แบบเลือกได้หลายรายการ — พิมพ์เพื่อกรอง, ติ๊ก checkbox เลือก,
 * มีปุ่ม "เลือกทั้งหมด" (เลือกเฉพาะรายการที่ตรงกับคำค้นในขณะนั้น) และแสดงเป็น chip
 */
export function AutoCompleteMultiSelect({
  label,
  values,
  options,
  placeholder = "พิมพ์เพื่อค้นหา...",
  hint,
  allLabel = "ทุกบริษัท",
  maxChips = 3,
  onChange,
}: {
  label: string;
  values: string[];
  options: TireOption[];
  placeholder?: string;
  hint?: string;
  /** ข้อความ chip เมื่อเลือกครบทุกรายการ */
  allLabel?: string;
  /** จำนวน chip สูงสุดที่แสดง ที่เหลือยุบเป็น "+N" */
  maxChips?: number;
  onChange: (ids: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedSet = useMemo(() => new Set(values), [values]);

  const selectedOptions = useMemo(
    () => options.filter((o) => selectedSet.has(o.id)),
    [options, selectedSet]
  );

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return options;
    return options.filter((o) => o.label.toLowerCase().includes(s));
  }, [options, q]);

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((o) => selectedSet.has(o.id));
  const allSelected = options.length > 0 && options.every((o) => selectedSet.has(o.id));

  useEffect(() => {
    const onDocDown = (e: MouseEvent) => {
      if (!wrapRef.current) return;
      if (!wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocDown);
    return () => document.removeEventListener("mousedown", onDocDown);
  }, []);

  /** ติ๊ก/ยกเลิกรายการเดียว */
  const toggle = (id: string) => {
    if (selectedSet.has(id)) onChange(values.filter((v) => v !== id));
    else onChange([...values, id]);
  };

  /** เลือก/ยกเลิกทุกรายการที่ตรงกับคำค้น (ไม่มีคำค้น = ทุกรายการ) */
  const toggleAllFiltered = () => {
    const filteredIds = filtered.map((o) => o.id);
    if (allFilteredSelected) {
      const remove = new Set(filteredIds);
      onChange(values.filter((v) => !remove.has(v)));
    } else {
      onChange(Array.from(new Set([...values, ...filteredIds])));
    }
  };

  const hasQuery = q.trim().length > 0;
  const visibleChips = selectedOptions.slice(0, maxChips);
  const hiddenChipCount = selectedOptions.length - visibleChips.length;

  return (
    <div ref={wrapRef} className="relative">
      <div className="flex items-center justify-between gap-2">
        <label className="text-sm font-semibold text-slate-600">{label}</label>
        {options.length > 0 && (
          <button
            type="button"
            onClick={() => onChange(allSelected ? [] : options.map((o) => o.id))}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700"
          >
            {allSelected ? "ล้างทั้งหมด" : `เลือก${allLabel} (${options.length})`}
          </button>
        )}
      </div>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}

      <div className="mt-2">
        <div
          className={[
            "flex flex-wrap items-center gap-2 rounded-xl border bg-white px-3 py-2 text-sm",
            open ? "border-blue-300 ring-4 ring-blue-100" : "border-blue-100",
          ].join(" ")}
          onClick={() => {
            setOpen(true);
            requestAnimationFrame(() => inputRef.current?.focus());
          }}
        >
          {allSelected ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 px-2.5 py-0.5 text-xs font-semibold text-white shadow-sm">
              ✓ {allLabel} ({options.length})
            </span>
          ) : (
            <>
              {visibleChips.map((opt) => (
                <span
                  key={opt.id}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700"
                >
                  {opt.label}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggle(opt.id);
                    }}
                    className="text-blue-400 hover:text-blue-700"
                    aria-label={`เอา ${opt.label} ออก`}
                  >
                    ✕
                  </button>
                </span>
              ))}
              {hiddenChipCount > 0 && (
                <span
                  className="inline-flex items-center rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600"
                  title={selectedOptions.slice(maxChips).map((o) => o.label).join(", ")}
                >
                  +{hiddenChipCount} บริษัท
                </span>
              )}
            </>
          )}

          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !q && values.length) {
                onChange(values.slice(0, -1));
              }
              if (e.key === "Escape") setOpen(false);
            }}
            placeholder={values.length ? "" : placeholder}
            className="min-w-[8rem] flex-1 bg-transparent outline-none placeholder:text-slate-400"
          />

          {values.length ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange([]);
                setQ("");
              }}
              className="rounded-md px-1 text-slate-400 hover:text-slate-600"
              aria-label="clear"
              title="ล้าง"
            >
              ✕
            </button>
          ) : null}

          <span className="select-none text-slate-400">▾</span>
        </div>
      </div>

      {open && (
        <div className="absolute z-20 mt-2 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="max-h-64 overflow-auto py-1">
            {filtered.length ? (
              <>
                <label className="flex cursor-pointer items-center gap-2 border-b border-slate-100 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleAllFiltered}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  {hasQuery
                    ? `เลือกทั้งหมดที่ค้นพบ (${filtered.length})`
                    : `เลือกทั้งหมด (${filtered.length})`}
                </label>

                {filtered.map((opt) => {
                  const active = selectedSet.has(opt.id);
                  return (
                    <label
                      key={opt.id}
                      className={[
                        "flex cursor-pointer items-center gap-2 px-3 py-2 text-sm",
                        active ? "bg-blue-50 text-blue-700" : "text-slate-700 hover:bg-slate-50",
                      ].join(" ")}
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggle(opt.id)}
                        className="h-4 w-4 rounded border-slate-300"
                      />
                      {opt.label}
                    </label>
                  );
                })}
              </>
            ) : (
              <div className="px-3 py-3 text-sm text-slate-500">ไม่พบข้อมูลที่ค้นหา</div>
            )}
          </div>
          <div className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">
            เลือกแล้ว {values.length} / {options.length}
          </div>
        </div>
      )}
    </div>
  );
}
