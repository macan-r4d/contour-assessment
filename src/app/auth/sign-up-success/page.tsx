import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function Page() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">Check your inbox</CardTitle>
        <CardDescription>
          Your account has been created.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">
          Confirm your email address using the link we have just sent you, then
          sign in to book your first consultation.
        </p>
      </CardContent>
    </Card>
  );
}
