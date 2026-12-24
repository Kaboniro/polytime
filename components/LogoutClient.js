"use client";

import { useRouter } from "next/navigation";

export default function LogoutClient() {
  const router = useRouter();

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={logout}
      className="rounded-full bg-white px-3.5 py-1.5 text-[13px] font-extrabold text-ink transition-colors hover:bg-go"
    >
      Log out
    </button>
  );
}
