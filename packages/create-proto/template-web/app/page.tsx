import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const features = [
  { title: "Plan your week", body: "Drag tasks into the days that work for you." },
  { title: "Focus mode", body: "Hide everything except the one thing you are doing." },
  { title: "Daily review", body: "Two minutes every evening to close the loop." },
];

export default function Home() {
  return (
    <div className="flex flex-col gap-12">
      <section className="flex flex-col items-start gap-4">
        <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">New in Lumen</span>
        <h1 className="text-4xl font-semibold tracking-tight">Calm planning for busy weeks.</h1>
        <p className="max-w-xl text-lg text-muted-foreground">
          Lumen turns your to-do pile into a week you can actually finish.
        </p>
        <div className="flex gap-3">
          <Button asChild size="lg">
            <Link href="/pricing">See plans</Link>
          </Button>
          <Button variant="outline" size="lg">
            Watch the demo
          </Button>
        </div>
      </section>
      <section className="grid gap-4 sm:grid-cols-3">
        {features.map((f) => (
          <Card key={f.title}>
            <CardHeader>
              <CardTitle>{f.title}</CardTitle>
              <CardDescription>{f.body}</CardDescription>
            </CardHeader>
          </Card>
        ))}
      </section>
      <Card>
        <CardContent className="flex items-center justify-between pt-6">
          <p className="font-medium">Ready to try it?</p>
          <Button asChild variant="secondary">
            <Link href="/settings">Set up your week</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
