"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

/** URL query state (03 §6.4): read a param, and patch several at once (null removes). */
export function useQuery() {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const set = useCallback((patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    const q = next.toString();
    router.replace(q ? `${path}?${q}` : path, { scroll: false });
  }, [sp, router, path]);
  return { get: (k: string) => sp.get(k), set };
}
