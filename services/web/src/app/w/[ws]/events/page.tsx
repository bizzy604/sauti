"use client";
import { Suspense } from "react";
import { EventsView } from "@/features/events/EventsView";

export default function EventsPage() {
  return <Suspense><EventsView /></Suspense>;
}
