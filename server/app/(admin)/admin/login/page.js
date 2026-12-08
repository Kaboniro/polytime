"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import LoginScatter from "@/components/admin/LoginScatter";
import { btnPrimary, input, panel } from "@/lib/ui";

export default function AdminLoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function submit(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Login failed.");
      setLoading(false);
      return;
    }
    const data = await res.json().catch(() => ({}));
    router.push(data.next || "/admin/verify");
    router.refresh();
  }

  return (
    <div className={`mx-auto mt-12 max-w-sm p-6 ${panel}`}>
      <LoginScatter />
      <h1 className="mb-5 text-2xl font-black tracking-tight text-ink">Admin login</h1>
      <form onSubmit={submit} className="space-y-4">
        <input
          type="password"
          autoFocus
          aria-label="Password"
          className={input}
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button type="submit" disabled={loading} className={`w-full ${btnPrimary}`}>
          {loading ? "hmmm....." : "Continue"}
        </button>
      </form>
    </div>
  );
}
