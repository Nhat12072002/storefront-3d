"use client";

import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { submitContactMessageAction } from "@/actions/contact";
import { FormNotice, useActionForm } from "@/components/account/form-notice";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ICON_PROPS } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { RadioCard, RadioGroup } from "@/components/ui/radio";
import { Textarea } from "@/components/ui/textarea";
import { CONTACT_COPY, CONTACT_TOPIC_NOTES, EXAMPLE_ORDER_NUMBER } from "@/content/support";
import {
  CONTACT_MESSAGE_MAX_LENGTH,
  CONTACT_NAME_MAX_LENGTH,
  CONTACT_TOPICS,
  HONEYPOT_FIELD,
} from "@/lib/validation/engagement";

/** What the form opens with: the signed-in customer's name and email, a topic and order from the link. */
export interface ContactFormDefaults {
  name: string;
  email: string;
  topic: string;
  orderNumber: string;
}

/** The message, with a running count against the limit. Remounts with the form, so the count starts over. */
function MessageField({ defaultValue, error }: { defaultValue: string; error: string | undefined }) {
  const [length, setLength] = useState(defaultValue.length);
  return (
    <Field
      label="Message"
      error={error}
      isRequired
      hint={
        <>
          <span className="type-figure">
            {length} / {CONTACT_MESSAGE_MAX_LENGTH}
          </span>
          <span className="sr-only"> characters</span>
        </>
      }
    >
      <Textarea
        name="message"
        rows={7}
        maxLength={CONTACT_MESSAGE_MAX_LENGTH}
        defaultValue={defaultValue}
        onChange={(event) => setLength(event.currentTarget.value.length)}
      />
    </Field>
  );
}

/**
 * The contact form: who is writing, what about, the order if there is one, and the message. It posts
 * to submitContactMessageAction; a refused attempt keeps what was typed and puts each problem under
 * its field. Once sent, the confirmation takes the form's place, with the way back to a new message.
 * A honeypot field, hidden from people, catches naive bots.
 */
export function ContactForm({ defaults }: { defaults: ContactFormDefaults }) {
  const { state, values, formAction, isPending, formRef, noticeRef, handleSubmit, fieldError, noticeMessage, dismiss } =
    useActionForm(submitContactMessageAction);
  const nameRef = useRef<HTMLInputElement>(null);
  const shouldFocusNameRef = useRef(false);
  const topic = values.topic ?? defaults.topic;

  // "Write another message" removes the button that had focus; the first field takes it.
  useEffect(() => {
    if (state.status !== "idle" || !shouldFocusNameRef.current) return;
    shouldFocusNameRef.current = false;
    nameRef.current?.focus();
  }, [state.status]);

  if (state.status === "success") {
    return (
      <div className="flex flex-col items-start gap-8">
        <FormNotice ref={noticeRef} tone="success">
          <p>{noticeMessage}</p>
          <p className="mt-2 text-fg-muted">{CONTACT_COPY.responseNote}</p>
        </FormNotice>
        <Button
          variant="secondary"
          onClick={() => {
            shouldFocusNameRef.current = true;
            dismiss();
          }}
        >
          Write another message
        </Button>
      </div>
    );
  }

  return (
    <form ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate className="flex flex-col gap-8">
      <div aria-hidden="true" className="absolute -left-[9999px]">
        <label>
          Leave this field empty
          <input type="text" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div className="grid gap-6 sm:grid-cols-2 sm:gap-x-gutter">
        <Field label="Name" error={fieldError("name")} isRequired>
          <Input
            ref={nameRef}
            name="name"
            autoComplete="name"
            maxLength={CONTACT_NAME_MAX_LENGTH}
            defaultValue={values.name ?? defaults.name}
          />
        </Field>
        <Field label="Email" error={fieldError("email")} isRequired>
          <Input
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            defaultValue={values.email ?? defaults.email}
          />
        </Field>
      </div>
      <RadioGroup legend="Topic" error={fieldError("topic")}>
        <div className="grid gap-2 sm:grid-cols-2">
          {CONTACT_TOPICS.map((option) => (
            <RadioCard
              key={option.value}
              name="topic"
              value={option.value}
              defaultChecked={option.value === topic}
              aria-invalid={fieldError("topic") ? true : undefined}
              title={option.label}
              description={CONTACT_TOPIC_NOTES[option.value]}
            />
          ))}
        </div>
      </RadioGroup>
      <Field label="Order number" error={fieldError("orderNumber")} isOptional hint="For a question about an order or a return.">
        <Input
          name="orderNumber"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder={EXAMPLE_ORDER_NUMBER}
          defaultValue={values.orderNumber ?? defaults.orderNumber}
          className="type-figure uppercase"
        />
      </Field>
      <MessageField defaultValue={values.message ?? ""} error={fieldError("message")} />
      <div className="flex flex-col gap-6">
        {state.status === "error" ? (
          <FormNotice ref={noticeRef} tone="error">
            {noticeMessage}
          </FormNotice>
        ) : null}
        <div>
          <Button
            type="submit"
            size="lg"
            className="w-full sm:w-auto"
            isLoading={isPending}
            iconEnd={isPending ? undefined : <ArrowRight {...ICON_PROPS} className="size-4" />}
          >
            {isPending ? "Sending the message" : "Send the message"}
          </Button>
        </div>
      </div>
    </form>
  );
}
