"use client";

import { useSyncExternalStore } from "react";

const TOKEN_KEY = "customer_access_token";

function subscribe(onStoreChange: () => void) {
  function handleStorage(event: StorageEvent) {
    if (!event.key || event.key === TOKEN_KEY) {
      onStoreChange();
    }
  }

  window.addEventListener("storage", handleStorage);
  return () => window.removeEventListener("storage", handleStorage);
}

function getClientSnapshot() {
  return window.localStorage.getItem(TOKEN_KEY);
}

function getServerSnapshot(): string | null {
  return null;
}

/**
 * อ่าน token ของลูกค้าแบบปลอดภัยต่อ SSR
 *
 * อ่าน `localStorage` ตรง ๆ ตอน render ไม่ได้ เพราะฝั่ง server ไม่มีค่านี้
 * ทำให้ HTML ที่ server กับ client สร้างออกมาไม่ตรงกัน (hydration error)
 * `useSyncExternalStore` แก้ปัญหานี้ด้วยการใช้ค่าจาก server ในรอบ hydrate
 * แล้วค่อยซิงก์เป็นค่าจริงในรอบถัดไป — และยัง sync ข้ามแท็บให้ด้วย
 */
export function useCustomerToken() {
  return useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
}
