"use client";
import { Suspense } from "react";
import { Forbidden } from "@/components/ui";
import { GeoScreen } from "@/features/geo/GeoScreen";
import { useSession } from "@/lib/session";

export default function GeoPage() {
  const s = useSession();
  if (!s.can("geo.read")) return <Forbidden what="Geo-Intelligence" />;
  return <Suspense fallback={null}><GeoScreen /></Suspense>;
}
