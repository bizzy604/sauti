import { Suspense } from "react";
import { ContactsScreen } from "@/features/supporters/ContactsScreen";

export default function ConstituentsPage() {
  return (
    <Suspense>
      <ContactsScreen mode="constituents" />
    </Suspense>
  );
}
