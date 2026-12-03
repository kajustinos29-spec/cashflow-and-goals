import { createFileRoute } from "@tanstack/react-router";
import { Panel } from "@/components/app/widgets";

export const Route = createFileRoute("/_authenticated/calculadora")({
  head: () => ({ meta: [{ title: "Verdin" }, { name: "description", content: "Verdin" }, { property: "og:title", content: "Verdin" }, { property: "og:description", content: "Verdin" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: () => <Panel><p className="text-sm text-muted-foreground">Esta tela ainda será concluída.</p></Panel>,
});
