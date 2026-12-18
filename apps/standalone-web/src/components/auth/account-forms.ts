import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

export const signInSchema = z.object({
  username: z.string().min(1, "Enter your username."),
  password: z.string().min(8, "Use at least 8 characters."),
});

export const createAccountSchema = signInSchema.extend({
  username: z
    .string()
    .min(3, "Use at least 3 characters.")
    .max(32, "Use at most 32 characters.")
    .regex(/^[^@]+$/, "Username cannot contain @ symbols."),
  name: z.string(),
  email: z.union([
    z.literal(""),
    z.email({
      pattern: z.regexes.html5Email,
      error: "Enter a valid email address.",
    }),
  ]),
  termsAccepted: z.boolean().refine(Boolean, "Accept the terms to continue."),
  subscribeNewsletter: z.boolean(),
});

export type CreateAccount = z.output<typeof createAccountSchema>;
export type SignIn = z.output<typeof signInSchema>;

export function accountDefaults(email = ""): CreateAccount {
  return {
    username: "",
    password: "",
    name: "",
    email,
    termsAccepted: false,
    subscribeNewsletter: true,
  };
}

export function useCreateAccount(email?: string) {
  return useForm({
    resolver: zodResolver(createAccountSchema),
    defaultValues: accountDefaults(email),
  });
}
export function useSignIn() {
  return useForm({
    resolver: zodResolver(signInSchema),
    defaultValues: { username: "", password: "" },
  });
}
