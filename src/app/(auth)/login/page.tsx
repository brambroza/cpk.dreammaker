"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiBase, saveAuth } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
    
      const res = await fetch(`${apiBase}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({ message: "Login failed" }));
        throw new Error(data.message || "Login failed");
      }
      
      const data = await res.json();
    
      saveAuth(data.token, data.user);
      router.replace("/dashboard");
    } catch (err) {
      console.log("Login error", err);
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[radial-gradient(circle_at_top,_#e0f2fe,_#f8fafc_55%,_#ffffff_100%)] px-6 py-10 flex items-center justify-center">
      <div className="pointer-events-none absolute -top-20 -left-20 h-72 w-72 rounded-full bg-gradient-to-br from-sky-300/40 to-blue-500/30 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-10 h-80 w-80 rounded-full bg-gradient-to-br from-indigo-300/30 to-cyan-400/40 blur-3xl" />
      <div className="pointer-events-none absolute top-20 right-16 h-24 w-24 rounded-3xl border border-white/60 bg-white/50 backdrop-blur rotate-12 shadow-[0_20px_50px_rgba(15,23,42,0.08)]" />

      <div className="w-full max-w-5xl rounded-[28px] border border-white/70 bg-white/80 shadow-[0_30px_80px_rgba(15,23,42,0.15)] backdrop-blur">
        <div className="grid md:grid-cols-[1.05fr_1fr]">
          <div className="relative order-2 md:order-1 overflow-hidden rounded-[28px] md:rounded-r-none bg-gradient-to-br from-blue-700 via-sky-600 to-cyan-500 p-7 sm:p-8 md:p-10 text-white">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-white/15 text-white flex items-center justify-center font-bold text-lg">
                D
              </div>
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">Dreammaker</h1>
                
              </div>
            </div>

            <div className="mt-8 sm:mt-10">
              <div className="relative overflow-hidden rounded-3xl border border-white/20 bg-white/5">
                <img
                  src={`${apiBase}/static/images/9053b6_8384ca08c3cd4187b188c512882c7b85_mv3.jpg`}
                  alt="Hero"
                  className="h-56 w-full object-cover opacity-60 sm:h-64"
                  loading="lazy"
                />
              </div>
            </div>

      {/*       <div className="mt-8 sm:mt-10 grid grid-cols-3 gap-3 text-xs text-white/90">
              <div className="rounded-2xl bg-white/10 px-3 py-3">
                <p className="font-semibold text-base">99.9%</p>
                <p className="text-white/70">ความเสถียร</p>
              </div>
              <div className="rounded-2xl bg-white/10 px-3 py-3">
                <p className="font-semibold text-base">24/7</p>
                <p className="text-white/70">ซัพพอร์ต</p>
              </div>
              <div className="rounded-2xl bg-white/10 px-3 py-3">
                <p className="font-semibold text-base">SOC2</p>
                <p className="text-white/70">มาตรฐาน</p>
              </div>
            </div> */}

            <div className="pointer-events-none absolute -bottom-14 -right-14 h-48 w-48 rounded-full border border-white/20 bg-white/10" />
          </div>

          <div className="order-1 md:order-2 p-7 sm:p-8 md:p-10">
            <div className="mb-6">
              <p className="text-sm font-medium text-slate-500">ยินดีต้อนรับกลับมา</p>
              <h3 className="text-2xl font-semibold text-slate-900">เข้าสู่ระบบบัญชีของคุณ</h3>
              <p className="text-sm text-slate-500 mt-2">
                ใช้บัญชีบริษัทเพื่อดำเนินการต่อ
              </p>
            </div>

            <form onSubmit={onSubmit} className="space-y-5">
              <div>
                <label className="text-sm font-medium text-slate-600">ชื่อผู้ใช้หรืออีเมล</label>
                <div className="mt-2 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100">
                  <svg
                    aria-hidden="true"
                    className="h-4 w-4 text-slate-400"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path d="M2 5.5a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v.32l-7.26 4.54a2 2 0 0 1-2.12 0L2 5.82V5.5Z" />
                    <path d="M2 7.96V14.5a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7.96l-6.62 4.14a4 4 0 0 1-4.24 0L2 7.96Z" />
                  </svg>
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                    placeholder="ชื่อผู้ใช้หรืออีเมล"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-slate-600">รหัสผ่าน</label>
                <div className="mt-2 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100">
                  <svg
                    aria-hidden="true"
                    className="h-4 w-4 text-slate-400"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path
                      fillRule="evenodd"
                      d="M5 8a5 5 0 0 1 10 0v2h.5A1.5 1.5 0 0 1 17 11.5v5A1.5 1.5 0 0 1 15.5 18h-11A1.5 1.5 0 0 1 3 16.5v-5A1.5 1.5 0 0 1 4.5 10H5V8Zm2 2h6V8a3 3 0 0 0-6 0v2Z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <input
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    type={showPassword ? "text" : "password"}
                    className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                    placeholder="กรอกรหัสผ่าน"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                    aria-pressed={showPassword}
                    title={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                    className="shrink-0 rounded-lg p-1 text-slate-400 transition hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                  >
                    {showPassword ? (
                      <svg
                        aria-hidden="true"
                        className="h-4 w-4"
                        viewBox="0 0 20 20"
                        fill="currentColor"
                      >
                        <path d="M3.28 2.22a.75.75 0 1 0-1.06 1.06l14.5 14.5a.75.75 0 1 0 1.06-1.06l-2.3-2.3A9.8 9.8 0 0 0 18.6 10.4a1.1 1.1 0 0 0 0-.8C17.3 6.4 13.9 4.2 10 4.2c-1.32 0-2.57.25-3.71.7L3.28 2.22Zm5.1 5.1 3.3 3.3a2.5 2.5 0 0 0-3.3-3.3Z" />
                        <path d="M12.63 14.75 9.9 12.02a2.5 2.5 0 0 1-1.92-1.92L4.63 6.75A9.77 9.77 0 0 0 1.4 9.6a1.1 1.1 0 0 0 0 .8c1.3 3.2 4.7 5.4 8.6 5.4.92 0 1.8-.12 2.63-.35v-.7Z" />
                      </svg>
                    ) : (
                      <svg
                        aria-hidden="true"
                        className="h-4 w-4"
                        viewBox="0 0 20 20"
                        fill="currentColor"
                      >
                        <path d="M10 4.2c-3.9 0-7.3 2.2-8.6 5.4a1.1 1.1 0 0 0 0 .8c1.3 3.2 4.7 5.4 8.6 5.4s7.3-2.2 8.6-5.4a1.1 1.1 0 0 0 0-.8C17.3 6.4 13.9 4.2 10 4.2Zm0 9a3 3 0 1 1 0-6 3 3 0 0 1 0 6Z" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>
              <div className="flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                <label className="flex items-center gap-2 text-slate-500">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    defaultChecked
                  />
                  จำฉันไว้
                </label>
                <button type="button" className="text-blue-600 hover:text-blue-700 font-medium">
                  ลืมรหัสผ่าน?
                </button>
              </div>
              {error && (
                <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600">
                  {error}
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className="group w-full rounded-2xl bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-500 text-white py-3 text-sm font-semibold shadow-[0_15px_35px_rgba(37,99,235,0.35)] hover:opacity-95 transition disabled:opacity-70"
              >
                <span className="inline-flex items-center gap-2">
                  {loading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}
                  <span className="text-white/70 group-hover:text-white transition">→</span>
                </span>
              </button>
              <p className="text-xs text-slate-400">
                การดำเนินการต่อถือว่าคุณยอมรับเงื่อนไขการใช้งานและนโยบายความเป็นส่วนตัว
              </p>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
