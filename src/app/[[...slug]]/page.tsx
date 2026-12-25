import { notFound } from "next/navigation";
import GameHubApp from "@/components/GameHubApp";
import { isKnownPath } from "@/lib/pages";

export default async function Page({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug } = await params;
  const path = "/" + (slug ?? []).join("/");
  if (!isKnownPath(path)) notFound();
  return <GameHubApp />;
}
