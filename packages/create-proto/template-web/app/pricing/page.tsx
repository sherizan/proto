import Link from "next/link";
import { BillingToggle } from "@/components/billing-toggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

const plans = [
  { name: "Free", price: "$0", note: "For trying it out", perks: ["One calendar", "Daily review"] },
  { name: "Pro", price: "$8", note: "For your whole week", perks: ["Unlimited calendars", "Focus mode", "Weekly insights"] },
];

export default function Pricing() {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Pick a plan</h1>
        <p className="text-muted-foreground">Change or cancel any time.</p>
      </div>
      <BillingToggle />
      <div className="grid gap-4 sm:grid-cols-2">
        {plans.map((plan) => (
          <Card key={plan.name}>
            <CardHeader>
              <CardTitle>{plan.name}</CardTitle>
              <CardDescription>{plan.note}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <p className="text-3xl font-semibold">
                {plan.price}
                <span className="text-base font-normal text-muted-foreground"> / month</span>
              </p>
              <ul className="flex flex-col gap-1 text-sm">
                {plan.perks.map((perk) => (
                  <li key={perk}>{perk}</li>
                ))}
              </ul>
            </CardContent>
            <CardFooter>
              <Button asChild className="w-full" variant={plan.name === "Pro" ? "default" : "outline"}>
                <Link href="/settings">Choose {plan.name}</Link>
              </Button>
            </CardFooter>
          </Card>
        ))}
      </div>
    </div>
  );
}
