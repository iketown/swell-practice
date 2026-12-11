"use client";

import { useActionState } from "react";

import { unlockVenues } from "@/app/venues/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function VenueAccessForm() {
  const [error, action, pending] = useActionState(unlockVenues, null);
  return (
    <main className="swell-shell grid min-h-[100dvh] place-items-center px-6 py-12">
      <Card className="mx-auto w-full max-w-sm">
        <CardHeader>
          <CardTitle><h1>Venue history</h1></CardTitle>
          <CardDescription>Enter the password to open the venue map.</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={action} className="flex flex-col gap-4">
            <FieldGroup>
              <Field data-invalid={Boolean(error)}>
                <FieldLabel htmlFor="venue-password">Password</FieldLabel>
                <Input
                  id="venue-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? "venue-password-error" : undefined}
                  autoFocus
                  required
                />
                {error && <FieldError id="venue-password-error">{error}</FieldError>}
              </Field>
            </FieldGroup>
            <Button type="submit" disabled={pending}>{pending ? "Opening…" : "Open venue map"}</Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
