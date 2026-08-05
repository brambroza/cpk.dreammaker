"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getCustomerToken } from "@/lib/customerApi";
import { useCustomerToken } from "@/lib/useCustomerToken";

/**
 * ป้องกันหน้าจอของ Customer Portal — ต้องมี token ของลูกค้าเท่านั้น
 *
 * แยกจาก `AuthGate` ของ staff เพราะใช้คนละ localStorage key
 * (staff = `access_token`, ลูกค้า = `customer_access_token`)
 */
export default function CustomerAuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  // ใช้กับการ render เท่านั้น — ค่ารอบ hydrate เป็น null เสมอเพื่อให้ตรงกับ HTML ฝั่ง server
  const token = useCustomerToken();

  useEffect(() => {
    // effect ทำงานหลัง mount แล้ว จึงอ่าน localStorage ได้ค่าจริงทันที
    // ไม่ใช้ค่าจาก render เพราะรอบแรกยังเป็น null ตามข้อจำกัดของ SSR
    if (!getCustomerToken()) {
      router.replace("/customer/login");
    }
  }, [router]);

  if (!token) {
    return (
      <div className="flex min-h-screen items-center justify-center text-slate-500">
        กำลังโหลด...
      </div>
    );
  }

  return <>{children}</>;
}
