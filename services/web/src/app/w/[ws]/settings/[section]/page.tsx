import { notFound } from "next/navigation";
import { SettingsScreen } from "@/features/settings/SettingsScreen";
import { isSection } from "@/features/settings/sections";

export default async function SettingsSectionPage({ params }: PageProps<"/w/[ws]/settings/[section]">) {
  const { section } = await params;
  if (!isSection(section)) notFound();
  return <SettingsScreen section={section} />;
}
