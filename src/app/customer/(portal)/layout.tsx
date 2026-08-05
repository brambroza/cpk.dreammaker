import CustomerAuthGate from "@/components/customer/CustomerAuthGate";

/** Layout ของหน้าจอลูกค้าที่ต้อง login แล้ว (ไม่ครอบหน้า /customer/login) */
export default function CustomerPortalLayout({ children }: { children: React.ReactNode }) {
  return <CustomerAuthGate>{children}</CustomerAuthGate>;
}
