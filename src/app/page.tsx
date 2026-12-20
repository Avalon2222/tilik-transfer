import { App } from "@/components/App";
import type { Lang } from "@/lib/types";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const lang: Lang = params.lang === "en" ? "en" : "id";
  return <App initialLang={lang} />;
}
