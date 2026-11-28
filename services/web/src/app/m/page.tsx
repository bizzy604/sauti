import { redirect } from "next/navigation";

/** /m → last-used workspace. Mocks have one candidate workspace; the real app reads it from localStorage or shows a picker. */
export default function MobileIndex() {
  redirect("/m/ekusi-senate-2027");
}
