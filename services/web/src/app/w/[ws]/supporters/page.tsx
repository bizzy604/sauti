import { Suspense } from "react";
import { ContactsScreen } from "@/features/supporters/ContactsScreen";

export default function SupportersPage() {
  return (
    <Suspense>
      <ContactsScreen mode="supporters" />
    </Suspense>
  );
}
