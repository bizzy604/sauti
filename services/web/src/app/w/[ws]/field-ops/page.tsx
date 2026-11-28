"use client";
import { Suspense } from "react";
import { FieldOpsView } from "@/features/fieldops/FieldOpsView";

export default function FieldOpsPage() {
  return <Suspense><FieldOpsView /></Suspense>;
}
