"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { VietQRCheckoutBody } from "@/components/vietqr-modal";

function BuyPageContent() {
  const searchParams = useSearchParams();
  const planId = searchParams.get("plan") || "monthly_30d";

  return (
    <div className="mx-auto max-w-2xl py-6 md:py-10">
      <div className="surface-card p-5 md:p-8 shadow-sm">
        <VietQRCheckoutBody initialPlanId={planId} embedded />
      </div>
    </div>
  );
}

export default function BuyPage() {
  return (
    <Suspense fallback={<div className="py-16 text-center text-sm text-[var(--muted)]">Loading...</div>}>
      <BuyPageContent />
    </Suspense>
  );
}
