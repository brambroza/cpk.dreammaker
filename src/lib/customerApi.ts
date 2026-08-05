/**
 * API client สำหรับ Customer Portal
 *
 * แยกจาก `@/lib/api` (ของ staff) โดยสิ้นเชิง — คนละ localStorage key
 * เพื่อให้เปิดระบบ admin กับระบบลูกค้าพร้อมกันบนเบราว์เซอร์เดียวได้โดยไม่ตีกัน
 * และ token ของสองระบบใช้ข้ามกันไม่ได้อยู่แล้วที่ backend (claim `typ`)
 */

export const apiBase =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5001";

const TOKEN_KEY = "customer_access_token";
const USER_KEY = "customer_user";

export type CustomerUser = {
  user_id: string;
  user_name: string;
  display_name?: string;
  company_id?: string;
  user_role?: string;
};

/** อ่าน JWT ของลูกค้าจาก localStorage (คืน null บน server) */
export function getCustomerToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

/** เก็บ token และข้อมูลลูกค้าหลัง login สำเร็จ */
export function saveCustomerAuth(token: string, customer: CustomerUser) {
  if (typeof window === "undefined") return;
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(customer));
}

/** ล้างข้อมูล session ของลูกค้า */
export function clearCustomerAuth() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

/** อ่านข้อมูลลูกค้าที่เก็บไว้ตอน login (คืน null ถ้าไม่มีหรือ parse ไม่ได้) */
export function getStoredCustomer(): CustomerUser | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as CustomerUser;
  } catch {
    return null;
  }
}

/**
 * เรียก API ฝั่งลูกค้า พร้อมแนบ Bearer token ให้อัตโนมัติ
 *
 * @param path path ที่ขึ้นต้นด้วย `/api/customer/...`
 * @param options ตัวเลือกของ fetch ตามปกติ
 * @throws Error พร้อมข้อความจาก backend เมื่อ response ไม่ ok
 */
export async function customerApiFetch<T>(path: string, options: RequestInit = {}) {
  const token = getCustomerToken();
  const headers = new Headers(options.headers || {});

  const method = (options.method || "GET").toUpperCase();
  const hasBody = options.body !== undefined && options.body !== null;
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;

  if (hasBody && !headers.has("Content-Type") && !isFormData) {
    headers.set("Content-Type", "application/json");
  }
  if (/\bngrok\b/i.test(apiBase)) {
    headers.set("ngrok-skip-browser-warning", "true");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`${apiBase}${path}`, { ...options, headers, mode: "cors" });

  if (res.status === 401) {
    clearCustomerAuth();
    if (typeof window !== "undefined") {
      window.location.href = "/customer/login";
    }
  }

  if (!res.ok) {
    let message = "Request failed";
    try {
      const err = await res.json();
      message = err.message || message;
    } catch {
      // ไม่มี body เป็น JSON — ใช้ข้อความ default
    }
    throw new Error(message);
  }

  if (method === "DELETE" || res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}
