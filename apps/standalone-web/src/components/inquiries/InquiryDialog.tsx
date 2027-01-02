"use client";

import { isValidElement, useState, useId, type ReactNode } from "react";
import { CheckCircle2, Loader2, Mail } from "lucide-react";
import { usePathname } from "next/navigation";
import { useMutation } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import {
  DialogRoot,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useForm, zodResolver } from "@/components/ui/form-new";
import { z } from "zod";
import { inquiryFields, type InquiryKind } from "@/lib/inquiries";
import type { SponsorPlacement } from "@/lib/sponsorship";
import { useDomainClient, type RouterInputs } from "@/domain/react";
import { useBotCheck } from "@/hooks/useBotCheck";

const SPONSORSHIP_EMAIL = "paw@swipestats.io";
const GENERAL_CONTACT_EMAIL = "kris@swipestats.io";

function Field({
  label,
  children,
  optional,
}: {
  label: string;
  children: ReactNode;
  optional?: boolean;
}) {
  return (
    <label className="dark:text-foreground grid gap-1.5 text-sm font-medium text-gray-800">
      <span className="flex items-center justify-between gap-3">
        {label}
        {optional && (
          <span className="dark:text-muted-foreground text-xs font-normal text-gray-400">
            Optional
          </span>
        )}
      </span>
      {children}
    </label>
  );
}

export function InquiryDialog({
  kind,
  placement,
  trigger,
  open,
  onOpenChange,
}: {
  kind: InquiryKind;
  placement?: SponsorPlacement;
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const client = useDomainClient();
  const pathname = usePathname();
  const [internalOpen, setInternalOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const isSponsorship = kind === "SPONSORSHIP";
  const id = useId();
  const form = useForm({
    resolver: zodResolver(
      inquiryFields.extend({
        website: z.union([z.literal(""), inquiryFields.shape.website]),
        company: isSponsorship
          ? z.string().trim().min(1, "Enter the brand or company.").max(180)
          : inquiryFields.shape.company,
      }),
    ),
    shouldUnregister: true,
  });
  function inputProps(name: keyof z.input<typeof inquiryFields>) {
    const error = form.formState.errors[name];
    return {
      ...form.register(name),
      "aria-invalid": !!error,
      "aria-describedby": error ? `${id}-${name}` : undefined,
    };
  }
  function messageFor(name: keyof z.input<typeof inquiryFields>) {
    const error = form.formState.errors[name];
    return (
      error && (
        <span
          role="alert"
          className="text-destructive text-sm"
          id={`${id}-${name}`}
        >
          {error.message}
        </span>
      )
    );
  }
  const dialogOpen = open ?? internalOpen;
  const setDialogOpen = onOpenChange ?? setInternalOpen;
  const emailSubject = isSponsorship
    ? "SwipeStats sponsorship inquiry"
    : "SwipeStats contact inquiry";
  const contactEmail = isSponsorship
    ? SPONSORSHIP_EMAIL
    : GENERAL_CONTACT_EMAIL;
  const emailHref = `mailto:${contactEmail}?subject=${encodeURIComponent(emailSubject)}`;
  const botCheck = useBotCheck("inquiry");
  const mutation = useMutation({
    mutationFn: async (
      input: Omit<RouterInputs["inquiry"]["submit"], "turnstileToken">,
    ) =>
      client.inquiry.submit({
        ...input,
        turnstileToken: await botCheck.getToken(),
      }),
    onSuccess: () => setSubmitted(true),
    onError: (error) =>
      toast.error(error.message || "Could not send your inquiry"),
  });
  const handleOpenChange = (next: boolean) => {
    setDialogOpen(next);
    if (!next) {
      setSubmitted(false);
      mutation.reset();
      form.reset();
    }
  };

  const submit = form.handleSubmit(
    ({ name, email, message, company, website, budget }) => {
      mutation.mutate({
        kind,
        name,
        email,
        message,
        company: company || undefined,
        website: website || undefined,
        budget: budget || undefined,
        sourcePath: pathname,
        placement,
      });
    },
  );

  return (
    <DialogRoot open={dialogOpen} onOpenChange={handleOpenChange}>
      {isValidElement(trigger) ? (
        <DialogTrigger render={trigger} />
      ) : (
        trigger && <DialogTrigger>{trigger}</DialogTrigger>
      )}
      <DialogContent
        data-inquiry-dialog={kind.toLowerCase()}
        className="dark:border-border dark:bg-card rounded-2xl border-gray-200 bg-white sm:max-w-lg"
      >
        {submitted ? (
          <div className="grid justify-items-center gap-4 py-8 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
              <CheckCircle2 className="size-6" />
            </span>
            <div>
              <DialogTitle>Thanks, we have it</DialogTitle>
              <DialogDescription className="mt-2 max-w-sm">
                We&apos;ll review your note and reply to the email you provided.
              </DialogDescription>
            </div>
            <Button variant="outline" onClick={() => handleOpenChange(false)}>
              Done
            </Button>
          </div>
        ) : (
          <form noValidate onSubmit={submit}>
            <DialogHeader>
              <div className="font-mono text-[11px] font-medium tracking-[0.07em] text-rose-600 uppercase dark:text-rose-400">
                {isSponsorship
                  ? "Partner with SwipeStats"
                  : "Contact SwipeStats"}
              </div>
              <DialogTitle className="text-2xl tracking-[-0.02em]">
                {isSponsorship
                  ? "Tell us about your campaign"
                  : "How can we help?"}
              </DialogTitle>
              <DialogDescription>
                {isSponsorship
                  ? "Share the essentials and we'll follow up with suitable placements and next steps."
                  : "Send a short note and we'll route it to the right person."}
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 py-6 sm:grid-cols-2">
              <Field label="Your name">
                <Input
                  {...inputProps("name")}
                  required
                  minLength={2}
                  autoComplete="name"
                />
                {messageFor("name")}
              </Field>
              <Field label={isSponsorship ? "Work email" : "Email"}>
                <Input
                  {...inputProps("email")}
                  type="email"
                  required
                  autoComplete="email"
                />
                {messageFor("email")}
              </Field>
              <Field
                label={isSponsorship ? "Brand or company" : "Company"}
                optional={!isSponsorship}
              >
                <Input
                  {...inputProps("company")}
                  required={isSponsorship}
                  autoComplete="organization"
                />
                {messageFor("company")}
              </Field>
              {isSponsorship && (
                <Field label="Website" optional>
                  <Input
                    {...inputProps("website")}
                    type="url"
                    placeholder="https://"
                  />
                  {messageFor("website")}
                </Field>
              )}
              {isSponsorship && (
                <div className="sm:col-span-2">
                  <Field label="Approximate campaign budget" optional>
                    <select
                      {...inputProps("budget")}
                      className="dark:border-border dark:bg-card h-9 rounded-md border border-gray-200 bg-white px-3 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:focus:ring-rose-800"
                    >
                      <option value="">Not sure yet</option>
                      <option value="under-1000">Under $1,000</option>
                      <option value="1000-2500">$1,000–$2,500</option>
                      <option value="2500-5000">$2,500–$5,000</option>
                      <option value="5000-plus">$5,000+</option>
                    </select>
                    {messageFor("budget")}
                  </Field>
                </div>
              )}
              <div className="sm:col-span-2">
                <Field
                  label={
                    isSponsorship
                      ? "What would you like to promote?"
                      : "Your message"
                  }
                >
                  <Textarea
                    {...inputProps("message")}
                    required
                    minLength={10}
                    rows={5}
                    placeholder={
                      isSponsorship
                        ? "Tell us about the product, audience, timing, and goal."
                        : "A little context helps us respond properly."
                    }
                  />
                  {messageFor("message")}
                </Field>
              </div>
            </div>

            <div className="dark:border-border dark:bg-background dark:text-muted-foreground rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-3 text-sm text-gray-600">
              <Mail className="dark:text-muted-foreground mr-2 inline size-4 text-gray-400" />
              Prefer email? Write directly to{" "}
              <a
                className="font-medium text-rose-600 underline underline-offset-2 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-400"
                href={emailHref}
              >
                {contactEmail}
              </a>
              .
            </div>

            {botCheck.slot}

            <DialogFooter className="mt-2 px-0 pb-0">
              <p className="dark:text-muted-foreground mr-auto self-center text-xs text-gray-500">
                We only use these details to respond to your inquiry.
              </p>
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending && (
                  <Loader2 className="size-4 animate-spin" />
                )}
                Send inquiry
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </DialogRoot>
  );
}
