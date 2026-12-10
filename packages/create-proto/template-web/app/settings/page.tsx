import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function Settings() {
  return (
    <div className="flex max-w-lg flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
        <p className="text-muted-foreground">Tell Lumen how your week looks.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>This is how teammates see you.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <label className="flex flex-col gap-2 text-sm font-medium">
            Name
            <Input placeholder="Alex Chen" />
          </label>
          <label className="flex flex-col gap-2 text-sm font-medium">
            Work starts at
            <Input placeholder="9:00" />
          </label>
        </CardContent>
        <CardFooter className="justify-between">
          <Button asChild variant="ghost">
            <Link href="/">Cancel</Link>
          </Button>
          <Button>Save changes</Button>
        </CardFooter>
      </Card>
    </div>
  );
}
