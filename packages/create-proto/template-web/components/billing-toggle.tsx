"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function BillingToggle() {
  const [yearly, setYearly] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <Button variant={yearly ? "outline" : "default"} size="sm" onClick={() => setYearly(false)}>
        Monthly
      </Button>
      <Button variant={yearly ? "default" : "outline"} size="sm" onClick={() => setYearly(true)}>
        Yearly
      </Button>
      <span className="text-sm text-muted-foreground">{yearly ? "Two months free" : "Billed every month"}</span>
    </div>
  );
}
