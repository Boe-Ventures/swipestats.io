"use client";

import { Controller } from "react-hook-form";
import {
  useCreateAccount,
  type CreateAccount,
  useSignIn,
  type SignIn,
  accountDefaults,
} from "@/components/auth/account-forms";
import Link from "next/link";
import { ClientAuthForm } from "../../../components/auth/ClientAuthForm";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, Mail, Sparkles, Users } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel } from "@/components/ui/form-new";
import { Dialog } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { authClient } from "@/server/better-auth/client";
import { useDomain } from "@/domain/react";
import { useMutation } from "@tanstack/react-query";
import {
  generateUniqueAnonymousEmail,
  isAnonymousEmail,
} from "@/lib/utils/auth";
import { useUsernameAvailability } from "@/hooks/useUsernameAvailability";
import { UsernameField } from "@/components/auth/UsernameField";
import { CollapsibleEmailField } from "@/components/auth/CollapsibleEmailField";

interface ConversionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConverted?: () => void | Promise<void>;
  initialEmail?: string; // Pre-fill email if provided (e.g., from newsletter signup)
}

const BENEFITS = [
  { icon: Check, text: "Keep all your saved profiles" },
  { icon: Users, text: "Access from any device" },
  { icon: Sparkles, text: "Unlock premium features" },
];

export function ConversionModal({
  open,
  onOpenChange,
  initialEmail,
  onConverted,
}: ConversionModalProps) {
  const router = useRouter();
  const { data: _session } = authClient.useSession();
  const [activeTab, setActiveTab] = useState<"create" | "signin">("create");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useCreateAccount(initialEmail);
  const username = form.watch("username");
  const termsAccepted = form.watch("termsAccepted");
  const [showEmailField, setShowEmailField] = useState(!!initialEmail);
  const { isAvailable: usernameAvailable, isChecking: checkingUsername } =
    useUsernameAvailability(username);

  // Sign in form fields
  const signIn = useSignIn();
  // Newsletter subscribe mutation
  const domain = useDomain();
  const newsletterSubscribeMutation = useMutation(
    domain.newsletter.subscribe.mutationOptions(),
  );

  const handleCreateAccount = async ({
    username,
    password,
    name,
    email: contact,
    subscribeNewsletter,
  }: CreateAccount) => {
    const email = contact || generateUniqueAnonymousEmail();
    setIsLoading(true);
    setError(null);

    try {
      const { data, error: signUpError } = await authClient.signUp.email({
        email,
        password,
        name,
        username,
      });

      if (signUpError) {
        setError(signUpError.message ?? "Failed to create account");
        setIsLoading(false);
        return;
      }

      if (data) {
        // Subscribe to newsletter if opted in with a real email
        if (subscribeNewsletter && !isAnonymousEmail(email)) {
          newsletterSubscribeMutation.mutate({
            email,
            topic: "newsletter-general",
            source: "account_conversion",
            path:
              typeof window !== "undefined"
                ? window.location.pathname
                : undefined,
          });
        }

        // Better Auth automatically triggers onLinkAccount for anonymous users
        // Data transfer happens in the backend hook
        if (onConverted) await onConverted();
        else router.push("/app/dashboard");
        router.refresh();
        onOpenChange(false);
      }
    } catch (err) {
      console.error("Sign up error:", err);
      setError(
        err instanceof Error ? err.message : "An error occurred during sign up",
      );
      setIsLoading(false);
    }
  };

  const handleSignIn = async ({
    username: signinUsername,
    password: signinPassword,
  }: SignIn) => {
    setIsLoading(true);
    setError(null);

    try {
      const { data, error: signInError } = await authClient.signIn.username({
        username: signinUsername,
        password: signinPassword,
      });

      if (signInError) {
        setError(signInError.message ?? "Failed to sign in");
        setIsLoading(false);
        return;
      }

      if (data) {
        // Better Auth automatically triggers onLinkAccount for anonymous users
        // Data transfer happens in the backend hook
        if (onConverted) await onConverted();
        else router.push("/app/dashboard");
        router.refresh();
        onOpenChange(false);
      }
    } catch (err) {
      console.error("Sign in error:", err);
      setError(
        err instanceof Error ? err.message : "An error occurred during sign in",
      );
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    setError(null);
    form.reset(accountDefaults(initialEmail));
    signIn.reset();
    setActiveTab("create");
    setIsLoading(false);

    setShowEmailField(!!initialEmail);

    onOpenChange(false);
  };
  return (
    <Dialog
      open={open}
      onOpenChange={handleClose}
      title="Create a free account"
      description="Save your profiles and access them from any device"
      size="sm"
    >
      <div className="space-y-6 py-2">
        {/* Error alert */}
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* Benefits list */}
        <div className="space-y-3">
          {BENEFITS.map((benefit, index) => (
            <div key={index} className="flex items-center gap-3">
              <div className="bg-primary/10 text-primary flex h-8 w-8 items-center justify-center rounded-full">
                <benefit.icon className="h-4 w-4" />
              </div>
              <span className="text-muted-foreground text-sm">
                {benefit.text}
              </span>
            </div>
          ))}
        </div>

        {/* Tabs for Create Account / Sign In */}
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v)}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="create">Create Account</TabsTrigger>
            <TabsTrigger value="signin">Sign In</TabsTrigger>
          </TabsList>

          {/* Create Account Tab */}
          <TabsContent value="create" className="mt-4 space-y-4">
            <ClientAuthForm
              noValidate
              onSubmit={form.handleSubmit(handleCreateAccount)}
              className="flex flex-col gap-4"
            >
              <UsernameField
                form={form}
                disabled={isLoading}
                isChecking={checkingUsername}
                isAvailable={usernameAvailable}
              />

              <Field>
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  {...form.register("password")}
                  aria-invalid={!!form.formState.errors.password}
                  aria-describedby={
                    form.formState.errors.password
                      ? "password-error"
                      : undefined
                  }
                  required
                  minLength={8}
                  placeholder="At least 8 characters"
                  disabled={isLoading}
                />{" "}
                {form.formState.errors.password && (
                  <span
                    id="password-error"
                    className="text-destructive text-sm"
                    role="alert"
                  >
                    {form.formState.errors.password.message}
                  </span>
                )}
              </Field>

              <Field>
                <FieldLabel htmlFor="name">
                  Name{" "}
                  <span className="text-muted-foreground font-normal">
                    (optional)
                  </span>
                </FieldLabel>
                <Input
                  id="name"
                  type="text"
                  autoComplete="nickname"
                  {...form.register("name")}
                  aria-invalid={!!form.formState.errors.name}
                  aria-describedby={
                    form.formState.errors.name ? "name-error" : undefined
                  }
                  placeholder="Your name"
                  disabled={isLoading}
                />{" "}
                {form.formState.errors.name && (
                  <span
                    id="name-error"
                    className="text-destructive text-sm"
                    role="alert"
                  >
                    {form.formState.errors.name.message}
                  </span>
                )}
              </Field>

              <CollapsibleEmailField
                form={form}
                showEmailField={showEmailField}
                onShowEmailFieldChange={setShowEmailField}
                disabled={isLoading}
              >
                <label className="flex items-center gap-2">
                  <Controller
                    control={form.control}
                    name="subscribeNewsletter"
                    render={({ field }) => (
                      <Checkbox
                        checked={field.value}
                        ref={field.ref}
                        onBlur={field.onBlur}
                        onCheckedChange={(checked) =>
                          field.onChange(checked === true)
                        }
                      />
                    )}
                  />
                  <span className="text-muted-foreground text-xs">
                    Subscribe to SwipeStats newsletter
                  </span>
                </label>
              </CollapsibleEmailField>

              <label className="text-muted-foreground flex cursor-pointer items-start gap-2.5 text-[13px] leading-5">
                <Controller
                  control={form.control}
                  name="termsAccepted"
                  render={({ field }) => (
                    <Checkbox
                      checked={field.value}
                      ref={field.ref}
                      onBlur={field.onBlur}
                      onCheckedChange={(checked) =>
                        field.onChange(checked === true)
                      }
                      className="mt-0.5 shrink-0"
                    />
                  )}
                />
                <span>
                  I agree to the{" "}
                  <Link
                    href="/tos"
                    target="_blank"
                    className="text-primary hover:underline"
                  >
                    terms
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/privacy"
                    target="_blank"
                    className="text-primary hover:underline"
                  >
                    privacy policy
                  </Link>
                  .
                </span>
              </label>

              <Button
                type="submit"
                className="w-full"
                disabled={
                  isLoading ||
                  checkingUsername ||
                  usernameAvailable === false ||
                  !termsAccepted
                }
              >
                <Mail className="mr-2 h-4 w-4" />
                {isLoading ? "Creating..." : "Create Account"}
              </Button>
            </ClientAuthForm>
          </TabsContent>

          {/* Sign In Tab */}
          <TabsContent value="signin" className="mt-4 space-y-4">
            <ClientAuthForm
              noValidate
              onSubmit={signIn.handleSubmit(handleSignIn)}
              className="flex flex-col gap-4"
            >
              <Field>
                <FieldLabel htmlFor="signin-username">Username</FieldLabel>
                <Input
                  id="signin-username"
                  type="text"
                  autoComplete="username"
                  {...signIn.register("username")}
                  aria-invalid={!!signIn.formState.errors.username}
                  aria-describedby={
                    signIn.formState.errors.username
                      ? "signinUsername-error"
                      : undefined
                  }
                  required
                  placeholder="your username"
                  disabled={isLoading}
                />{" "}
                {signIn.formState.errors.username && (
                  <span
                    id="signinUsername-error"
                    className="text-destructive text-sm"
                    role="alert"
                  >
                    {signIn.formState.errors.username.message}
                  </span>
                )}
              </Field>

              <Field>
                <FieldLabel htmlFor="signin-password">Password</FieldLabel>
                <Input
                  id="signin-password"
                  type="password"
                  autoComplete="current-password"
                  {...signIn.register("password")}
                  aria-invalid={!!signIn.formState.errors.password}
                  aria-describedby={
                    signIn.formState.errors.password
                      ? "signinPassword-error"
                      : undefined
                  }
                  required
                  disabled={isLoading}
                />{" "}
                {signIn.formState.errors.password && (
                  <span
                    id="signinPassword-error"
                    className="text-destructive text-sm"
                    role="alert"
                  >
                    {signIn.formState.errors.password.message}
                  </span>
                )}
              </Field>
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? "Signing in..." : "Sign In"}
              </Button>
            </ClientAuthForm>
          </TabsContent>
        </Tabs>

        {/* Skip option */}
        <button
          onClick={handleClose}
          className="text-muted-foreground hover:text-foreground w-full text-center text-sm underline-offset-4 hover:underline"
        >
          Maybe later
        </button>
      </div>
    </Dialog>
  );
}
