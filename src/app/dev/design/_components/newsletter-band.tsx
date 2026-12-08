"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Container, Grid, Section } from "@/components/ui/layout";
import { toast } from "@/components/ui/toast-store";

import { SectionHeader } from "./section-header";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * The blueprint band, at most one per page: the accent becomes the ground and the primary button
 * turns paper. The form validates like a real one but sends nothing.
 */
export function NewsletterBand() {
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    if (!EMAIL_PATTERN.test(email)) {
      setError("Enter an email address like name@example.com.");
      return;
    }
    setError(null);
    toast({ tone: "success", title: "Address accepted", description: "This sheet is a sample: no email was stored or sent." });
  };

  return (
    <Section ground="blueprint" aria-labelledby="newsletter-title">
      <Container>
        <SectionHeader
          index={12}
          label="Blueprint band"
          headingId="newsletter-title"
          title="Notes from the listening room, once a month."
          intro="New arrivals, measurements and the records we test with. One email a month; unsubscribe from any issue."
        />
        <Grid>
          <form
            onSubmit={handleSubmit}
            noValidate
            className="col-span-4 flex flex-col gap-4 md:col-span-6 md:flex-row md:items-start lg:col-span-6 lg:col-start-4"
          >
            <Field label="Email" error={error} className="flex-1">
              <Input type="email" name="email" autoComplete="email" placeholder="you@example.com" />
            </Field>
            {/* Clears the label row (text-small line height + the Field's 0.5rem gap) to sit level with the input. */}
            <Button type="submit" size="md" className="md:mt-[calc(var(--text-small)*1.5+0.5rem)]">
              Subscribe
            </Button>
          </form>
        </Grid>
      </Container>
    </Section>
  );
}
