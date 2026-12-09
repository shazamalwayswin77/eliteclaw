"use client";

import { useEffect, useState } from "react";
import { IntakeView } from "@/components/IntakeView";
import { ReviewWorkspace } from "@/components/ReviewWorkspace";
import { buildApiUrl, resolveApiOrigin } from "@/lib/api";
import { AnalyzeResponse } from "@/lib/types";

export default function HomePage() {
  const [lastRequest, setLastRequest] = useState("");
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [apiOrigin, setApiOrigin] = useState("");

  useEffect(() => {
    setApiOrigin(resolveApiOrigin());
  }, []);

  async function handleAnalyze(requestText: string) {
    setLastRequest(requestText);
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const resp = await fetch(buildApiUrl("/api/analyze", apiOrigin), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request_text: requestText }),
      });

      const body = await resp.json().catch(() => null);

      if (!resp.ok) {
        const detail =
          (body && typeof body.detail === "string" && body.detail) ||
          (Array.isArray(body?.detail) && body.detail[0]?.msg) ||
          `Server returned ${resp.status}. No brief was generated.`;
        setErrorMessage(detail);
        return;
      }

      setResult(body as AnalyzeResponse);
    } catch {
      setErrorMessage(
        "Network error reaching the verification backend. Please retry."
      );
    } finally {
      setIsLoading(false);
    }
  }

  if (result) {
    return (
      <ReviewWorkspace
        initialResult={result}
        onStartNew={() => {
          setResult(null);
          setErrorMessage(null);
        }}
      />
    );
  }

  return (
    <IntakeView
      initialText={lastRequest}
      isLoading={isLoading}
      errorMessage={errorMessage}
      onSubmit={handleAnalyze}
    />
  );
}
