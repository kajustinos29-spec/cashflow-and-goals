import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Verdin — Controle financeiro" },
      { name: "description", content: "Controle financeiro completo: gastos, cashflow, metas e cartões." },
      { property: "og:title", content: "Verdin — Controle financeiro" },
      { property: "og:description", content: "Controle financeiro completo: gastos, cashflow, metas e cartões." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
});
