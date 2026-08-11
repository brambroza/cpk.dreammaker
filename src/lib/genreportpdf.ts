import { NextResponse } from "next/server";
import path from "path";
import fs from "fs";
import { request } from "undici";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatThaiCurrency } from "@/utils/format-number";

type Params = { carId: string; checkId: string };

/** ข้อมูลยาง 1 เส้นที่ได้จาก API report */
type TireRow = {
    index?: string;
    position?: string;
    brand_name?: string;
    serial?: string;
    tire_size?: string;
    tire_identity?: string;
    price?: string;
    tread_new?: string;
    tread_first?: string;
    depth?: string;
    tread_used?: string;
    avg_km_per_mm?: string;
    cpk?: string;
    predict?: string;
    condition?: string;
    remark?: string;
};

/** จุดข้อมูลกราฟย้อนหลัง (backend key: history) */
type HistoryPoint = {
    label?: string;
    round?: number;
    mile?: string;
    avg_cpk?: number;
    avg_depth?: number;
};

/** ตำแหน่งล้อที่ถอดความจาก label ภาษาไทย เช่น "ตำแหน่งที่ 2 ซ้ายนอก" */
type ParsedPosition = {
    axle: number;
    side: "left" | "right";
    slot: "single" | "inner" | "outer";
    displayOrder: string;
};

type TireView = {
    raw: TireRow;
    pos: ParsedPosition;
    depth: number;
    treadNew: number;
    treadUsed: number;
    psi: number;
    cpk: number;
    status: { label: string; color: [number, number, number] };
};

// ---------------------------------------------------------------- palette ---

const NAVY: [number, number, number] = [15, 44, 82];
const BLUE: [number, number, number] = [27, 79, 156];
const LINE: [number, number, number] = [214, 222, 234];
const SOFT: [number, number, number] = [244, 247, 251];
const TEXT: [number, number, number] = [31, 41, 55];
const MUTED: [number, number, number] = [107, 114, 128];
const GREEN: [number, number, number] = [22, 163, 74];
const AMBER: [number, number, number] = [217, 119, 6];
const RED: [number, number, number] = [220, 38, 38];
const GREY: [number, number, number] = [148, 163, 184];
const WHITE: [number, number, number] = [255, 255, 255];
const PALE_BLUE: [number, number, number] = [186, 205, 232];
const SOFT_BLUE: [number, number, number] = [203, 220, 239];

// ------------------------------------------------------------------ http ---

async function httpGetJson(url: string, headers: Record<string, string>) {
    const res = await request(url, { method: "GET", headers });
    const text = await res.body.text();

    if (res.statusCode < 200 || res.statusCode >= 300) {
        return { ok: false as const, status: res.statusCode, text };
    }

    try {
        return { ok: true as const, status: res.statusCode, json: JSON.parse(text) };
    } catch {
        return { ok: false as const, status: 500, text: "Invalid JSON from upstream" };
    }
}

async function httpGetBuffer(url: string, headers: Record<string, string>) {
    const res = await request(url, { method: "GET", headers });
    const buf = Buffer.from(await res.body.arrayBuffer());

    if (res.statusCode < 200 || res.statusCode >= 300) {
        return { ok: false as const, status: res.statusCode, buf };
    }
    return { ok: true as const, status: res.statusCode, buf };
}

/** เดา mime จากนามสกุลไฟล์ แล้วแปลงเป็น data URL */
function toDataUrlImage(buf: Buffer, url: string) {
    const u = url.toLowerCase();
    const isJpg = u.endsWith(".jpg") || u.endsWith(".jpeg");
    const mime = isJpg ? "image/jpeg" : "image/png";
    return `data:${mime};base64,${buf.toString("base64")}`;
}

// ------------------------------------------------------------- primitives ---

/**
 * วาดข้อความไทยทีละอักขระ เพื่อจัดตำแหน่งวรรณยุกต์เหนือสระบน
 * (jsPDF ไม่รองรับ shaping ของไทย)
 */
function drawThaiText(
    doc: jsPDF,
    text: string,
    x: number,
    y: number,
    opts: { bold?: boolean } = {}
): void {
    const sara = ["่", "้", "๊", "๋", "์"];
    const pushers = ["ิ", "ี", "ึ", "ื", "ำ", "ั"];

    let charPositionX = x;
    let before = false;

    for (let i = 0; i < text.length; i += 1) {
        const c = text.charAt(i);
        const isSara = sara.includes(c);
        const isPusher = pushers.includes(c);

        if (isSara && !before) {
            before = pushers.includes(text.charAt(i + 1));
        }

        if (isSara && before) {
            doc.text(c, charPositionX, y - 0.65);
            if (opts.bold) doc.text(c, charPositionX + 0.12, y - 0.65);
        } else {
            doc.text(c, charPositionX, y);
            if (opts.bold) doc.text(c, charPositionX + 0.12, y);
            charPositionX += doc.getTextWidth(c);
        }

        before = isPusher;
    }
}

/** ความกว้างจริงของข้อความไทย (ไม่นับวรรณยุกต์ที่ลอยอยู่ด้านบน) */
function thaiWidth(doc: jsPDF, text: string): number {
    const sara = ["่", "้", "๊", "๋", "์"];
    const pushers = ["ิ", "ี", "ึ", "ื", "ำ", "ั"];
    let w = 0;
    let before = false;

    for (let i = 0; i < text.length; i += 1) {
        const c = text.charAt(i);
        const isSara = sara.includes(c);
        if (isSara && !before) before = pushers.includes(text.charAt(i + 1));
        if (!(isSara && before)) w += doc.getTextWidth(c);
        before = pushers.includes(c);
    }
    return w;
}

/** วาดข้อความไทยกึ่งกลางแนวนอนรอบจุด cx */
function drawThaiCenter(
    doc: jsPDF,
    text: string,
    cx: number,
    y: number,
    opts: { bold?: boolean } = {}
): void {
    drawThaiText(doc, text, cx - thaiWidth(doc, text) / 2, y, opts);
}

/** วาดข้อความไทยชิดขวาที่จุด rx */
function drawThaiRight(
    doc: jsPDF,
    text: string,
    rx: number,
    y: number,
    opts: { bold?: boolean } = {}
): void {
    drawThaiText(doc, text, rx - thaiWidth(doc, text), y, opts);
}

/** ตัดข้อความไทยให้พอดีความกว้าง แล้วเติม … ท้ายถ้าเกิน */
function clipThai(doc: jsPDF, text: string, maxWidth: number): string {
    if (thaiWidth(doc, text) <= maxWidth) return text;
    let out = text;
    while (out.length > 1 && thaiWidth(doc, `${out}…`) > maxWidth) {
        out = out.slice(0, -1);
    }
    return `${out}…`;
}

/** ตัดคำไทยหลายบรรทัดตามความกว้างที่กำหนด */
function wrapThai(doc: jsPDF, text: string, maxWidth: number): string[] {
    const t = String(text ?? "").replace(/\s+/g, " ").trim();
    if (!t) return [];

    const out: string[] = [];
    let line = "";
    for (let i = 0; i < t.length; i += 1) {
        const ch = t[i];
        const candidate = line + ch;
        if (thaiWidth(doc, candidate) <= maxWidth || line.length === 0) {
            line = candidate;
            continue;
        }
        out.push(line.trimEnd());
        line = ch === " " ? "" : ch;
    }
    if (line.trim().length) out.push(line.trimEnd());
    return out;
}

/** กล่องพื้นหลังมุมมน + เส้นขอบ */
function panel(
    doc: jsPDF,
    x: number,
    y: number,
    w: number,
    h: number,
    opts: {
        fill?: [number, number, number] | null;
        stroke?: [number, number, number] | null;
        radius?: number;
        lineWidth?: number;
    } = {}
) {
    const { fill = [255, 255, 255], stroke = LINE, radius = 1.6, lineWidth = 0.3 } = opts;
    if (fill) doc.setFillColor(...fill);
    if (stroke) doc.setDrawColor(...stroke);
    doc.setLineWidth(lineWidth);

    const style = fill && stroke ? "FD" : fill ? "F" : "S";
    doc.roundedRect(x, y, w, h, radius, radius, style);
}

/**
 * วางรูปแบบ "contain" ในกรอบที่กำหนด — คงสัดส่วนเดิม ไม่ยืด/บีบ แล้วจัดกึ่งกลางกรอบ
 * @returns กรอบจริงของรูปที่วาด (ใช้จัดตำแหน่ง caption ต่อได้)
 */
function drawImageFit(
    doc: jsPDF,
    dataUrl: string,
    x: number,
    y: number,
    w: number,
    h: number,
    opts: { frame?: boolean } = {}
) {
    const isJpeg = dataUrl.startsWith("data:image/jpeg");

    let ratio = w / h;
    try {
        const props = doc.getImageProperties(dataUrl);
        if (props?.width && props?.height) ratio = props.width / props.height;
    } catch {
        // อ่าน metadata ไม่ได้ ให้ใช้สัดส่วนกรอบไปก่อน
    }

    const drawW = ratio >= w / h ? w : h * ratio;
    const drawH = ratio >= w / h ? w / ratio : h;
    const dx = x + (w - drawW) / 2;
    const dy = y + (h - drawH) / 2;

    if (opts.frame) panel(doc, x, y, w, h, { fill: SOFT, stroke: LINE, radius: 1.2 });
    doc.addImage(dataUrl, isJpeg ? "JPEG" : "PNG", dx, dy, drawW, drawH);

    return { x: dx, y: dy, w: drawW, h: drawH };
}

// -------------------------------------------------------------- data prep ---

/** แปลงค่าเป็นตัวเลขแบบปลอดภัย */
function num(v: unknown, fallback = 0): number {
    if (v === null || v === undefined) return fallback;
    const n = Number(String(v).replace(/,/g, "").trim());
    return Number.isFinite(n) ? n : fallback;
}

/** อ่านตำแหน่งล้อจาก label ไทย -> เพลา/ฝั่ง/นอก-ใน + เลขลำดับสำหรับแสดงผล */
function parsePosition(label: string, index: number, displayOrder: string): ParsedPosition {
    const text = String(label ?? "");
    const axleMatch = text.match(/(\d+)/);
    const axle = axleMatch ? Number(axleMatch[1]) : Math.floor(index / 2) + 1;
    const side: "left" | "right" = text.includes("ขวา") ? "right" : "left";
    const slot: "single" | "inner" | "outer" = text.includes("ใน")
        ? "inner"
        : text.includes("นอก")
            ? "outer"
            : "single";

    return { axle, side, slot, displayOrder };
}

/** ประเมินสถานะยางจากดอกยางคงเหลือเทียบดอกยางใหม่ */
function tireStatus(depth: number, treadNew: number, usedRatioVsAvg: number) {
    if (depth <= 0 && treadNew <= 0) return { label: "ไม่มีข้อมูล", color: GREY };
    const ratio = treadNew > 0 ? depth / treadNew : 1;

    if (depth > 0 && (depth <= 4 || ratio <= 0.3)) return { label: "ควรเปลี่ยน", color: RED };
    if (ratio <= 0.5 || usedRatioVsAvg >= 1.5) return { label: "เฝ้าระวัง", color: AMBER };
    return { label: "ปกติ", color: GREEN };
}

/** เลือกไฟล์ผังรถจากจำนวนล้อใน car_type เช่น "3 เพลา 10 ล้อ" */
function pickLayoutImage(carType: string): string | null {
    const dir = path.join(process.cwd(), "public", "assets", "images");
    const available = [6, 10, 18, 22, 24];

    const match = String(carType ?? "").match(/(\d+)\s*เพลา\s*(\d+)\s*ล้อ/);
    const wheels = match ? Number(match[2]) : 0;

    const target =
        available.includes(wheels)
            ? wheels
            : available.reduce((best, w) => (Math.abs(w - wheels) < Math.abs(best - wheels) ? w : best), 10);

    const file = path.join(dir, `${target}w.jpg`);
    return fs.existsSync(file) ? file : null;
}

/** สร้างคำแนะนำจากผลตรวจ (สี = ระดับความสำคัญ) */
function buildRecommendations(
    tires: TireView[],
    swapLogs: string[],
    distanceUsed: number
): { color: [number, number, number]; text: string }[] {
    const items: { color: [number, number, number]; text: string }[] = [];

    const replace = tires.filter((t) => t.status.label === "ควรเปลี่ยน");
    const watch = tires.filter((t) => t.status.label === "เฝ้าระวัง");

    if (replace.length) {
        items.push({
            color: RED,
            text: `ควรเปลี่ยนยาง ${replace.length} เส้น (${replace.map((t) => t.pos.displayOrder).join(", ")}) ดอกยางเหลือน้อย`,
        });
    }
    if (watch.length) {
        items.push({
            color: AMBER,
            text: `เฝ้าระวัง ${watch.length} เส้น (${watch.map((t) => t.pos.displayOrder).join(", ")}) ดอกยางลดเร็วกว่าเส้นอื่น`,
        });
    }
    if (!replace.length && !watch.length) {
        items.push({ color: GREEN, text: "สภาพยางโดยรวมอยู่ในเกณฑ์ปกติ ยังไม่จำเป็นต้องเปลี่ยนยาง" });
    }

    // แรงดันลม: เทียบกับค่ากลางของรถคันนี้เอง (ไม่ fix ค่ามาตรฐานข้ามประเภทรถ)
    const psiList = tires.map((t) => t.psi).filter((v) => v > 0).sort((a, b) => a - b);
    if (psiList.length >= 3) {
        const median = psiList[Math.floor(psiList.length / 2)];
        const offset = tires.filter((t) => t.psi > 0 && Math.abs(t.psi - median) / median > 0.15);
        if (offset.length) {
            items.push({
                color: AMBER,
                text: `แรงดันลมผิดปกติ ${offset.map((t) => `${t.pos.displayOrder} (${t.psi})`).join(", ")} ควรเติม/ปล่อยลมให้ได้ราว ${median} PSI`,
            });
        } else {
            items.push({ color: GREEN, text: "แรงดันลมยางทุกเส้นอยู่ในเกณฑ์ใกล้เคียงกัน" });
        }
    }

    swapLogs.filter(Boolean).slice(0, 2).forEach((line) => {
        items.push({ color: BLUE, text: line });
    });

    if (distanceUsed > 0) {
        items.push({
            color: BLUE,
            text: `ระยะทางสะสมตั้งแต่ตรวจครั้งแรก ${formatThaiCurrency(distanceUsed, { showSymbol: false, decimals: 0 })} กม.`,
        });
    }

    return items.slice(0, 5);
}

// ------------------------------------------------------------- components ---

/** แถบหัวรายงานสีน้ำเงินเข้ม พร้อมโลโก้และวันที่ตรวจ */
function drawHeader(
    doc: jsPDF,
    pageW: number,
    logoDataUrl: string | null,
    lastDate: string,
    round: string
) {
    doc.setFillColor(...NAVY);
    doc.rect(0, 0, pageW, 20, "F");

    if (logoDataUrl) {
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(6, 3.5, 40, 13, 1.5, 1.5, "F");
        doc.addImage(logoDataUrl, "PNG", 8, 5, 36, 10);
    }

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(15);
    drawThaiText(doc, "รายงานการตรวจเช็ครถและยาง", 52, 11, { bold: true });
    doc.setFontSize(7.5);
    doc.setTextColor(186, 205, 232);
    doc.text("CPK VEHICLE INSPECTION REPORT", 52.5, 16);

    // ชิปข้อมูลด้านขวา
    const chip = (x: number, w: number, label: string, value: string) => {
        doc.setFillColor(24, 62, 108);
        doc.roundedRect(x, 3.5, w, 13, 1.5, 1.5, "F");
        doc.setFontSize(6.5);
        doc.setTextColor(170, 195, 225);
        drawThaiText(doc, label, x + 4, 8);
        doc.setFontSize(9.5);
        doc.setTextColor(255, 255, 255);
        drawThaiText(doc, value, x + 4, 14, { bold: true });
    };

    chip(196, 62, "วันที่ตรวจครั้งล่าสุด", lastDate || "-");
    chip(261, 30, "ครั้งที่ตรวจ", round || "-");
}

/** การ์ดสรุปตัวเลข 1 ใบ */
function drawStatCard(
    doc: jsPDF,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    value: string,
    unit: string,
    opts: { variant?: "light" | "dark" } = {}
) {
    const dark = opts.variant === "dark";
    panel(doc, x, y, w, h, {
        fill: dark ? NAVY : WHITE,
        stroke: dark ? BLUE : LINE,
        lineWidth: dark ? 0.45 : 0.3,
    });

    const compact = h < 25;

    doc.setFontSize(compact ? 6.4 : 7.5);
    doc.setTextColor(...(dark ? PALE_BLUE : MUTED));
    drawThaiCenter(doc, label, x + w / 2, compact ? y + 4.8 : y + 8);

    doc.setFontSize(compact ? 10.5 : 15);
    doc.setTextColor(...(dark ? WHITE : NAVY));
    drawThaiCenter(doc, value, x + w / 2, compact ? y + 11.8 : y + h / 2 + 5.5, { bold: true });

    doc.setFontSize(compact ? 5.7 : 7);
    doc.setTextColor(...(dark ? SOFT_BLUE : MUTED));
    drawThaiCenter(doc, unit, x + w / 2, compact ? y + h - 2.2 : y + h - 4);
}

/** ผังตำแหน่งยาง: รูปรถมุมบน + กล่องค่าซ้าย/ขวา */
function drawTireLayout(
    doc: jsPDF,
    x: number,
    y: number,
    w: number,
    h: number,
    truckDataUrl: string | null,
    tires: TireView[]
) {
    panel(doc, x, y, w, h, { fill: [255, 255, 255], stroke: LINE });

    doc.setFontSize(8.5);
    doc.setTextColor(...NAVY);
    drawThaiText(doc, "ผังตำแหน่งยาง (TIRE LAYOUT)", x + 4, y + 6, { bold: true });

    const innerTop = y + 9;
    const innerH = h - 12;
    const cx = x + w / 2;

    const spanH = innerH - 4;                 // พื้นที่แนวตั้งสำหรับวางกล่องซ้าย/ขวา
    const imgW = Math.min(22, w * 0.22);
    const imgH = Math.min(spanH, imgW * 2.2);
    if (truckDataUrl) {
        doc.addImage(truckDataUrl, "JPEG", cx - imgW / 2, innerTop + 2 + (spanH - imgH) / 2, imgW, imgH);
    }

    const left = tires.filter((t) => t.pos.side === "left");
    const right = tires.filter((t) => t.pos.side === "right");
    const sortFn = (a: TireView, b: TireView) =>
        a.pos.axle - b.pos.axle || (a.pos.slot === "outer" ? -1 : 1);
    left.sort(sortFn);
    right.sort(sortFn);

    const perSide = Math.max(left.length, right.length, 1);
    const orderW = 9;             // ป้ายเลขลำดับวางนอกกล่อง กันทับตัวเลข
    const boxW = Math.min(30, (w - imgW) / 2 - orderW - 8);
    const slotH = spanH / perSide;
    const compact = slotH < 9;
    const boxH = Math.min(slotH - 2, compact ? 6.5 : 10);

    const drawBox = (t: TireView, bx: number, by: number, side: "left" | "right") => {
        panel(doc, bx, by, boxW, boxH, { fill: [255, 255, 255], stroke: t.status.color, radius: 1.2, lineWidth: 0.5 });

        const midY = by + boxH / 2;

        // เส้นโยงไปตัวรถ
        doc.setDrawColor(...LINE);
        doc.setLineWidth(0.25);
        if (side === "left") doc.line(bx + boxW, midY, cx - imgW / 2, midY);
        else doc.line(cx + imgW / 2, midY, bx, midY);

        // ป้ายรหัสตำแหน่ง (อยู่ด้านนอกของกล่อง)
        doc.setFillColor(...NAVY);
        const orderX = side === "left" ? bx - orderW - 1.5 : bx + boxW + 1.5;
        doc.roundedRect(orderX, midY - 2.2, orderW, 4.4, 0.8, 0.8, "F");
        doc.setFontSize(6);
        doc.setTextColor(255, 255, 255);
        drawThaiCenter(doc, t.pos.displayOrder, orderX + orderW / 2, midY + 1.5, { bold: true });

        doc.setTextColor(...TEXT);
        if (compact) {
            doc.setFontSize(Math.max(Math.min(5.4, boxH * 1.5), 4));
            const full = `${t.depth || "-"} มม. · ${t.psi || "-"} PSI · CPK ${t.raw.cpk ?? "-"}`;
            const short = `${t.depth || "-"} มม. · ${t.psi || "-"} PSI`;
            const label = thaiWidth(doc, full) <= boxW - 5 ? full : short;
            drawThaiText(doc, clipThai(doc, label, boxW - 5), bx + 1.6, by + boxH / 2 + 1);
        } else {
            doc.setFontSize(6.2);
            drawThaiText(doc, `${t.depth || "-"} มม.`, bx + 2, by + boxH / 2 - 0.3, { bold: true });
            doc.setTextColor(...MUTED);
            drawThaiText(doc, `/ ${t.psi || "-"} PSI`, bx + 11, by + boxH / 2 - 0.3);
            doc.setTextColor(...TEXT);
            doc.setFontSize(5.9);
            drawThaiText(doc, `CPK ${t.raw.cpk ?? "-"}`, bx + 2, by + boxH - 1.5);
        }

        // จุดสถานะ
        doc.setFillColor(...t.status.color);
        doc.circle(bx + boxW - 2.4, by + boxH - 2.2, 1.1, "F");
    };

    left.forEach((t, i) => drawBox(t, x + 4 + orderW + 1.5, innerTop + 2 + i * slotH, "left"));
    right.forEach((t, i) =>
        drawBox(t, x + w - 4 - orderW - 1.5 - boxW, innerTop + 2 + i * slotH, "right")
    );
}

/** กราฟเส้นแนวโน้ม CPK */
function drawTrendChart(
    doc: jsPDF,
    x: number,
    y: number,
    w: number,
    h: number,
    history: HistoryPoint[]
) {
    panel(doc, x, y, w, h, { fill: [255, 255, 255], stroke: LINE });
    doc.setFontSize(7.5);
    doc.setTextColor(...NAVY);
    drawThaiText(doc, "กราฟแนวโน้ม CPK (CPK TREND)", x + 3, y + 5, { bold: true });

    const points = history.filter((p) => num(p.avg_cpk) > 0);
    const plotX = x + 10;
    const plotY = y + 8;
    const plotW = w - 14;
    const plotH = h - 16;

    if (points.length < 2) {
        doc.setFontSize(7);
        doc.setTextColor(...MUTED);
        drawThaiCenter(doc, "ยังไม่มีข้อมูลย้อนหลังเพียงพอ", x + w / 2, y + h / 2);
        return;
    }

    const values = points.map((p) => num(p.avg_cpk));
    const maxV = Math.max(...values);
    const minV = Math.min(...values);
    const span = maxV - minV || maxV || 1;
    const top = maxV + span * 0.25;
    const bottom = Math.max(minV - span * 0.25, 0);

    // แกน
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.25);
    doc.line(plotX, plotY, plotX, plotY + plotH);
    doc.line(plotX, plotY + plotH, plotX + plotW, plotY + plotH);

    doc.setFontSize(5.5);
    doc.setTextColor(...MUTED);
    drawThaiRight(doc, top.toFixed(2), plotX - 1, plotY + 1.5);
    drawThaiRight(doc, bottom.toFixed(2), plotX - 1, plotY + plotH);

    const stepX = points.length > 1 ? plotW / (points.length - 1) : plotW;
    const toY = (v: number) => plotY + plotH - ((v - bottom) / (top - bottom || 1)) * plotH;

    doc.setDrawColor(...BLUE);
    doc.setLineWidth(0.6);
    for (let i = 1; i < points.length; i += 1) {
        doc.line(plotX + (i - 1) * stepX, toY(values[i - 1]), plotX + i * stepX, toY(values[i]));
    }

    points.forEach((p, i) => {
        const px = plotX + i * stepX;
        const py = toY(values[i]);
        doc.setFillColor(...BLUE);
        doc.circle(px, py, 0.9, "F");

        doc.setFontSize(5.5);
        doc.setTextColor(...NAVY);
        drawThaiCenter(doc, values[i].toFixed(2), px, py - 2);

        doc.setTextColor(...MUTED);
        doc.setFontSize(5);
        drawThaiCenter(doc, String(p.label ?? "").slice(0, 5), px, plotY + plotH + 3.5);
    });
}

/** กราฟแท่งดอกยางเฉลี่ย */
function drawDepthChart(
    doc: jsPDF,
    x: number,
    y: number,
    w: number,
    h: number,
    history: HistoryPoint[]
) {
    panel(doc, x, y, w, h, { fill: [255, 255, 255], stroke: LINE });
    doc.setFontSize(7.5);
    doc.setTextColor(...NAVY);
    drawThaiText(doc, "กราฟดอกยางเฉลี่ย (AVG. TREAD DEPTH)", x + 3, y + 5, { bold: true });

    const points = history.filter((p) => num(p.avg_depth) > 0);
    const plotX = x + 10;
    const plotY = y + 8;
    const plotW = w - 14;
    const plotH = h - 16;

    if (!points.length) {
        doc.setFontSize(7);
        doc.setTextColor(...MUTED);
        drawThaiCenter(doc, "ยังไม่มีข้อมูลย้อนหลัง", x + w / 2, y + h / 2);
        return;
    }

    const values = points.map((p) => num(p.avg_depth));
    const maxV = Math.max(...values) * 1.25 || 1;

    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.25);
    doc.line(plotX, plotY, plotX, plotY + plotH);
    doc.line(plotX, plotY + plotH, plotX + plotW, plotY + plotH);

    doc.setFontSize(5.5);
    doc.setTextColor(...MUTED);
    drawThaiRight(doc, maxV.toFixed(0), plotX - 1, plotY + 1.5);
    drawThaiRight(doc, "0", plotX - 1, plotY + plotH);

    const slot = plotW / points.length;
    const barW = Math.min(slot * 0.55, 7);

    points.forEach((p, i) => {
        const barH = (values[i] / maxV) * plotH;
        const bx = plotX + slot * i + (slot - barW) / 2;
        const by = plotY + plotH - barH;

        doc.setFillColor(...BLUE);
        doc.rect(bx, by, barW, barH, "F");

        doc.setFontSize(5.5);
        doc.setTextColor(...NAVY);
        drawThaiCenter(doc, values[i].toFixed(1), bx + barW / 2, by - 1.5);

        doc.setFontSize(5);
        doc.setTextColor(...MUTED);
        drawThaiCenter(doc, String(p.label ?? "").slice(0, 5), bx + barW / 2, plotY + plotH + 3.5);
    });
}

// ---------------------------------------------------------------- render ----

/** ข้อมูลรายงานดิบจาก API (ใช้ทั้ง route จริงและสคริปต์ทดสอบ layout) */
export type ReportData = Record<string, unknown> & {
    car?: Record<string, string>;
    check?: Record<string, string | number>;
    summary?: Record<string, string | number>;
    tires?: TireRow[];
    history?: HistoryPoint[];
    swap_logs?: string[];
};

/** ทรัพยากรภาพ/ฟอนต์ที่ต้องเตรียมก่อนวาด PDF */
export type ReportAssets = {
    fontBase64: string;
    logoDataUrl: string | null;
    imgDataUrls: string[];
};

/**
 * วาดรายงาน infographic หน้าเดียว (A4 แนวนอน) ลง jsPDF
 * @param report ข้อมูลจาก /api/cars/:id/checks/:id/report
 * @param assets ฟอนต์ + รูป (โลโก้ / รูปตรวจเช็ค) แบบ dataURL
 * @returns jsPDF document ที่วาดเสร็จแล้ว
 */
export function renderCarReportDoc(report: ReportData, assets: ReportAssets): jsPDF {
    {
        const { fontBase64, logoDataUrl, imgDataUrls } = assets;
        const car = report?.car ?? {};
        const summary = report?.summary ?? {};
        const check = report?.check ?? {};
        const history: HistoryPoint[] = Array.isArray(report?.history) ? report.history : [];
        const swapLogs: string[] = Array.isArray(report?.swap_logs) ? report.swap_logs : [];
        const tiresRaw: TireRow[] = Array.isArray(report?.tires) ? report.tires : [];

        // ผังรถตามจำนวนล้อ
        const layoutPath = pickLayoutImage(car?.type ?? "");
        const truckDataUrl = layoutPath
            ? `data:image/jpeg;base64,${fs.readFileSync(layoutPath).toString("base64")}`
            : null;

        // เตรียม view model ของยาง
        const usedList = tiresRaw.map((t) => num(t.tread_used));
        const usedAvg = usedList.filter((v) => v > 0).reduce((a, b) => a + b, 0) /
            (usedList.filter((v) => v > 0).length || 1);

        const tires: TireView[] = tiresRaw.map((t, i) => {
            const depth = num(t.depth);
            const treadNew = num(t.tread_new);
            const treadUsed = num(t.tread_used);
            const usedRatio = usedAvg > 0 ? treadUsed / usedAvg : 0;
            const displayOrder = String(t.index ?? "").trim() || String(i + 1);
            return {
                raw: t,
                pos: parsePosition(t.position ?? "", i, displayOrder),
                depth,
                treadNew,
                treadUsed,
                psi: num(t.condition),
                cpk: num(t.cpk),
                status: tireStatus(depth, treadNew, usedRatio),
            };
        });

        const cpkValues = tires.map((t) => t.cpk).filter((v) => v > 0);
        const avgCpk = cpkValues.length ? cpkValues.reduce((a, b) => a + b, 0) / cpkValues.length : 0;
        const predictValues = tires.map((t) => num(t.raw.predict)).filter((v) => v > 0);
        const avgPredict = predictValues.length
            ? predictValues.reduce((a, b) => a + b, 0) / predictValues.length
            : 0;

        // 4) สร้าง PDF (A4 แนวนอน หน้าเดียว)
        const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
        doc.addFileToVFS("NotoSansThai-Regular.ttf", fontBase64);
        doc.addFont("NotoSansThai-Regular.ttf", "TH", "normal");
        doc.setFont("TH", "normal");

        const pageW = doc.internal.pageSize.getWidth();   // 297
        const pageH = doc.internal.pageSize.getHeight();  // 210
        const M = 6;

        doc.setFillColor(...SOFT);
        doc.rect(0, 0, pageW, pageH, "F");

        // --- header ---
        drawHeader(doc, pageW, logoDataUrl, String(summary.last_date ?? ""), String(summary.round ?? ""));

        // --- band A: ข้อมูลรถ + การ์ดสรุป ---
        const bandAY = 23;
        const bandAH = 40;
        const infoW = 140;

        panel(doc, M, bandAY, infoW, bandAH);
        doc.setFontSize(8.5);
        doc.setTextColor(...NAVY);
        drawThaiText(doc, "ข้อมูลรถ (VEHICLE INFORMATION)", M + 4, bandAY + 6, { bold: true });

        if (imgDataUrls.length) {
            drawImageFit(doc, imgDataUrls[0], M + 4, bandAY + 8.5, 44, 28, { frame: true });
        } else {
            panel(doc, M + 4, bandAY + 8.5, 44, 28, { fill: SOFT, stroke: LINE });
            doc.setFontSize(7);
            doc.setTextColor(...MUTED);
            drawThaiCenter(doc, "ไม่มีรูปรถ", M + 26, bandAY + 25);
        }

        const infoRows: [string, string][] = [
            ["ทะเบียนรถ", car.registration_number ?? "-"],
            ["ประเภทรถ", car.type ?? "-"],
            ["ยี่ห้อ / รุ่น", car.brand_name || "-"],
            ["บริษัท", car.company_name ?? "-"],
            ["สาขา", car.branch_name ?? "-"],
            ["ผู้ขับ", car.driver || "-"],
            ["วันที่เช็คครั้งแรก", String(summary.start_date ?? "-")],
        ];

        const infoX = M + 52;
        const valueX = infoX + 26;
        const maxValueW = M + infoW - 4 - valueX;
        infoRows.forEach(([label, value], i) => {
            const ry = bandAY + 11 + i * 4.4;
            doc.setFontSize(7);
            doc.setTextColor(...MUTED);
            drawThaiText(doc, `${label} :`, infoX, ry);
            doc.setFontSize(7.5);
            doc.setTextColor(...TEXT);
            drawThaiText(doc, clipThai(doc, String(value ?? "-"), maxValueW), valueX, ry, { bold: true });
        });

        // การ์ดสรุป 6 ใบ: แถวแรกเรียงเลขไมล์ครั้งแรก -> ล่าสุด -> ระยะที่ใช้ไป
        const cardsX = M + infoW + 4;
        const cardsW = pageW - M - cardsX;
        const gap = 2.5;
        const cardW = (cardsW - gap * 2) / 3;
        const cardH = (bandAH - gap) / 2;
        const cardStepX = cardW + gap;
        const secondRowY = bandAY + cardH + gap;

        drawStatCard(doc, cardsX, bandAY, cardW, cardH, "เลขไมล์ครั้งแรก",
            formatThaiCurrency(summary.start_mile, { showSymbol: false, decimals: 0 }), "km");
        drawStatCard(doc, cardsX + cardStepX, bandAY, cardW, cardH, "เลขไมล์ล่าสุด",
            formatThaiCurrency(summary.last_mile, { showSymbol: false, decimals: 0 }), "km");
        drawStatCard(doc, cardsX + cardStepX * 2, bandAY, cardW, cardH, "เลขไมล์ที่ใช้ไป",
            formatThaiCurrency(summary.distance_used, { showSymbol: false, decimals: 0 }), "km", { variant: "dark" });
        drawStatCard(doc, cardsX, secondRowY, cardW, cardH, "จำนวนยางทั้งหมด",
            String(tires.length), "เส้น");
        drawStatCard(doc, cardsX + cardStepX, secondRowY, cardW, cardH, "CPK เฉลี่ย (ปัจจุบัน)",
            avgCpk ? avgCpk.toFixed(2) : "-", "บาท / กม.", { variant: "dark" });
        drawStatCard(doc, cardsX + cardStepX * 2, secondRowY, cardW, cardH, "อายุยางคาดการณ์",
            avgPredict ? formatThaiCurrency(avgPredict, { showSymbol: false, decimals: 0 }) : "-", "km (โดยประมาณ)",
            { variant: "dark" });

        // --- band B: ผังยาง + คำแนะนำ (ซ้าย) / ตาราง + กราฟ (ขวา) ---
        const bandBY = bandAH + bandAY + 3;   // 69
        const leftW = 104;
        const rightX = M + leftW + 4;
        const rightW = pageW - M - rightX;

        const layoutH = 66;
        drawTireLayout(doc, M, bandBY, leftW, layoutH, truckDataUrl, tires);

        // คำแนะนำ
        const recY = bandBY + layoutH + 3;
        const recH = 27;
        const bandBBottom = recY + recH;      // ฐานล่างของคอลัมน์ซ้าย = ฐานตาราง
        panel(doc, M, recY, leftW, recH);
        doc.setFontSize(8.5);
        doc.setTextColor(...NAVY);
        drawThaiText(doc, "คำแนะนำ (RECOMMENDATION)", M + 4, recY + 6, { bold: true });

        const recommendations = buildRecommendations(tires, swapLogs, num(summary.distance_used));
        let recLineY = recY + 11;
        doc.setFontSize(6.8);
        recommendations.forEach((item) => {
            if (recLineY > recY + recH - 2) return;
            doc.setFillColor(...item.color);
            doc.circle(M + 6, recLineY - 1, 1.1, "F");
            doc.setTextColor(...TEXT);
            const lines = wrapThai(doc, item.text, leftW - 14);
            lines.slice(0, 2).forEach((line, li) => {
                drawThaiText(doc, line, M + 9.5, recLineY + li * 3.2);
            });
            recLineY += Math.min(lines.length, 2) * 3.2 + 1.6;
        });

        // ตารางประวัติยาง (สูงเต็มคอลัมน์ขวา ฐานตรงกับกล่องคำแนะนำ)
        const tableY = bandBY;
        const tablePanelH = bandBBottom - tableY;
        const tableMaxH = tablePanelH - 8;
        panel(doc, rightX, tableY, rightW, tablePanelH);
        doc.setFontSize(8.5);
        doc.setTextColor(...NAVY);
        drawThaiText(doc, "ประวัติข้อมูลยาง (TIRE HISTORY)", rightX + 4, tableY + 6, { bold: true });

        // ใช้ความสูงแถวปกติ 4.8 มม. — บีบเฉพาะกรณีแถวเยอะจนล้นหน้า (รถ 22-24 ล้อ)
        const rowCount = Math.max(tires.length, 1);
        const headH = 11;   // หัวตาราง 2 บรรทัด + ระยะเผื่อขอบล่าง
        const rowH = Math.max(Math.min(4.8, (tableMaxH - headH) / rowCount), 2.2);
        const cellFont = Math.max(Math.min(6.8, rowH * 1.5), 3.8);
        const cellPad = Math.max((rowH - cellFont * 0.353) / 2, 0.2);

        const head = [[
            "ตำแหน่ง", "ยี่ห้อ", "Serial", "ขนาดยาง", "ลายยาง",
            "ดอกใหม่\n(มม.)", "ดอก ณ วันตรวจ\n(มม.)", "ใช้ไป\n(มม.)",
            "อัตราเฉลี่ย\n(กม./มม.)", "CPK\n(บาท/กม.)", "คาดการณ์\n(กม.)", "ลมยาง\n(PSI)", "สถานะ",
        ]];

        const body = tires.map((t) => ([
            t.pos.displayOrder,
            t.raw.brand_name || "-",
            t.raw.serial || "-",
            t.raw.tire_size || "-",
            t.raw.tire_identity || "-",
            t.treadNew ? String(t.raw.tread_new) : "0",
            t.depth ? String(t.raw.depth) : "0",
            formatThaiCurrency(t.treadUsed, { showSymbol: false, decimals: 2 }),
            t.raw.avg_km_per_mm || "0",
            t.raw.cpk || "0",
            t.raw.predict || "0",
            t.psi ? String(t.psi) : "-",
            t.status.label,
        ]));

        autoTable(doc, {
            startY: tableY + 8,
            head,
            body,
            theme: "grid",
            styles: {
                font: "TH",
                fontSize: cellFont,
                cellPadding: cellPad,
                minCellHeight: rowH,
                overflow: "hidden",
                valign: "middle",
                halign: "center",
                lineColor: LINE,
                lineWidth: 0.15,
                textColor: TEXT,
            },
            headStyles: {
                font: "TH",
                fontStyle: "normal",
                fillColor: NAVY,
                textColor: [255, 255, 255],
                fontSize: Math.max(cellFont - 0.6, 4.4),
                halign: "center",
                valign: "middle",
                minCellHeight: 6,
            },
            alternateRowStyles: { fillColor: [249, 251, 254] },
            columnStyles: {
                0: { cellWidth: 12, fontStyle: "normal", textColor: NAVY },
                1: { cellWidth: 16, halign: "left" },
                2: { cellWidth: 15 },
                3: { cellWidth: 15 },
                4: { cellWidth: 14 },
                5: { cellWidth: 10 },
                6: { cellWidth: 14 },
                7: { cellWidth: 10 },
                8: { cellWidth: 14 },
                9: { cellWidth: 12 },
                10: { cellWidth: 14 },
                11: { cellWidth: 10 },
                12: { cellWidth: 15 },
            },
            margin: { left: rightX + 3, right: M + 3 },
            tableWidth: rightW - 6,
            // ระบายสีคอลัมน์สถานะตามระดับความเสี่ยง
            didParseCell: (data) => {
                if (data.section === "body" && data.column.index === 12) {
                    const t = tires[data.row.index];
                    if (t) data.cell.styles.textColor = t.status.color;
                }
            },
        });

        // --- band C: รูปประกอบ (ซ้าย) + กราฟ 2 ใบ (ขวา) อยู่แถวเดียวกัน ---
        const bandCY = bandBBottom + 3;
        const bandCH = pageH - bandCY - 9;
        const photoPanelW = 108;
        panel(doc, M, bandCY, photoPanelW, bandCH);

        doc.setFontSize(8.5);
        doc.setTextColor(...NAVY);
        drawThaiText(doc, "รูปประกอบการตรวจเช็ค (INSPECTION PHOTOS)", M + 4, bandCY + 5.5, { bold: true });

        const captions = ["สภาพรถโดยรวม", "ภาพตรวจเช็ค 2", "ภาพตรวจเช็ค 3"];
        const photos = imgDataUrls.slice(0, 3);
        const photoH = bandCH - 14;
        const photoW = photoH * 1.4;              // กรอบ 1.4:1 พอดีกับรูปถ่ายแนวนอนทั่วไป
        const photoGap = 4;
        let px = M + 5;
        photos.forEach((url, i) => {
            drawImageFit(doc, url, px, bandCY + 7, photoW, photoH, { frame: true });
            doc.setFontSize(6.2);
            doc.setTextColor(...MUTED);
            drawThaiCenter(doc, captions[i] ?? `ภาพที่ ${i + 1}`, px + photoW / 2, bandCY + bandCH - 2.5);
            px += photoW + photoGap;
        });

        if (!imgDataUrls.length) {
            doc.setFontSize(7);
            doc.setTextColor(...MUTED);
            drawThaiText(doc, "ไม่มีรูปประกอบการตรวจเช็ค", M + 6, bandCY + bandCH / 2);
        }

        // กราฟ 2 ใบ ต่อจากกล่องรูป สูงเท่ากัน
        const chartX = M + photoPanelW + 3;
        const chartsW = pageW - M - chartX;
        const chartW = (chartsW - 3) / 2;

        drawTrendChart(doc, chartX, bandCY, chartW, bandCH, history);
        drawDepthChart(doc, chartX + chartW + 3, bandCY, chartW, bandCH, history);

        // ช่องเซ็นผู้ตรวจสอบ
        const signX = pageW - M - 90;
        doc.setFontSize(8);
        doc.setTextColor(...NAVY);
       /*  drawThaiText(doc, "ผู้ตรวจสอบ", signX, bandCY + 7, { bold: true });
        doc.setDrawColor(...LINE);
        doc.setLineWidth(0.3);
        doc.line(signX, bandCY + 15, signX + 70, bandCY + 15);
        doc.line(signX, bandCY + 22, signX + 70, bandCY + 22);
        doc.setFontSize(6.5);
        doc.setTextColor(...MUTED);
        drawThaiText(doc, `( ${check.user_id ?? ""} )`, signX, bandCY + 20);
        drawThaiText(doc, "ตำแหน่ง", signX, bandCY + 26);
 */
        // --- footer ---
        doc.setFontSize(6);
        doc.setTextColor(...MUTED);
        drawThaiText(doc, "หมายเหตุ : ข้อมูลนี้จัดทำจากระบบ CPK Dreammaker", M, pageH - 4);
        drawThaiCenter(doc, "https://cpk-dreammaker-thai.vercel.app", pageW / 2, pageH - 4);
        drawThaiRight(
            doc,
            `พิมพ์วันที่ ${new Date().toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" })}`,
            pageW - M,
            pageH - 4
        );

        return doc;
    }
}

// ------------------------------------------------------------------ main ----

/**
 * สร้าง PDF รายงานตรวจเช็ครถ/ยาง (ดึงข้อมูลจาก Flask แล้ววาดด้วย renderCarReportDoc)
 * @param req request เดิม (ใช้ส่งต่อ Authorization/Cookie ไป Flask)
 * @param params carId + checkId ของรายงาน
 */
export async function generateCarReportPdf(req: Request, params: Params | Promise<Params>) {
    try {
        const { carId, checkId } = await params;

        const flaskBase = process.env.FLASK_API_BASE || process.env.NEXT_PUBLIC_API_BASE_URL;
        if (!flaskBase) return new NextResponse("Missing FLASK_API_BASE", { status: 500 });

        const auth = req.headers.get("authorization") ?? "";
        const cookie = req.headers.get("cookie") ?? "";

        if (!auth && !cookie) {
            return NextResponse.json({ message: "Missing token" }, { status: 401 });
        }

        const upstreamHeaders: Record<string, string> = {
            ...(auth ? { Authorization: auth } : {}),
            ...(cookie ? { Cookie: cookie } : {}),
        };

        // 1) ดึง report json
        const reportUrl = `${flaskBase}/api/cars/${carId}/checks/${checkId}/report`;
        const r1 = await httpGetJson(reportUrl, upstreamHeaders);
        if (!r1.ok) {
            return new NextResponse(r1.text || "Failed to load report from Flask", { status: r1.status });
        }

        const report = r1.json?.data ?? r1.json;
        if (!report?.car) {
            return new NextResponse("Invalid report shape (missing car)", { status: 500 });
        }

        // 2) ฟอนต์ไทย
        const fontPath = path.join(process.cwd(), "public", "fonts", "NotoSansThai-Regular.ttf");
        if (!fs.existsSync(fontPath)) {
            return new NextResponse(`Thai font not found: ${fontPath}`, { status: 500 });
        }
        const fontBase64 = fs.readFileSync(fontPath).toString("base64");

        // 3) โลโก้ + รูปประกอบ
        const logoUrl = `${flaskBase}/static/images/logo2.png`;
        let logoDataUrl: string | null = null;
        const logoRes = await httpGetBuffer(logoUrl, upstreamHeaders);
        if (logoRes.ok) logoDataUrl = toDataUrlImage(logoRes.buf, logoUrl);

        const imgUrlsRaw: string[] = [
            report?.images?.check_1 ? `${flaskBase}${report.images.check_1}` : "",
            report?.images?.check_2 ? `${flaskBase}${report.images.check_2}` : "",
            report?.images?.check_3 ? `${flaskBase}${report.images.check_3}` : "",
        ].filter(Boolean);

        const imgDataUrls: string[] = [];
        for (const u of imgUrlsRaw) {
            const imgRes = await httpGetBuffer(u, upstreamHeaders);
            if (imgRes.ok) imgDataUrls.push(toDataUrlImage(imgRes.buf, u));
        }

        // 4) วาด แล้วส่งออกเป็น Buffer
        const doc = renderCarReportDoc(report, { fontBase64, logoDataUrl, imgDataUrls });
        const pdfBuffer = Buffer.from(doc.output("arraybuffer"));

        return new NextResponse(new Uint8Array(pdfBuffer), {
            status: 200,
            headers: {
                "Content-Type": "application/pdf",
                "Content-Disposition": `attachment; filename="car-report-${checkId}.pdf"`,
                "Cache-Control": "no-store",
            },
        });
    } catch (e: unknown) {
        console.error("PDF_ROUTE_ERROR:", e);
        const message = e instanceof Error ? e.message : "PDF generation failed";
        return new NextResponse(message, { status: 500 });
    }
}
