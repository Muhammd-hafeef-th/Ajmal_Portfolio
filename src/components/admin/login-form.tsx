"use client";

import { useActionState, useState } from "react";
import { login } from "@/actions/auth";
import { Button, Field, Input } from "./ui";

export function LoginForm() {
  const [error, action, pending] = useActionState(login, null);
  // Controlled so the email survives React's form reset after a failed attempt.
  const [email, setEmail] = useState("");
  return (
    <form action={action} className="space-y-5">
      <Field label="Email">
        <Input
          name="email"
          type="email"
          autoComplete="username"
          required
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      <Field label="Password">
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      {error && (
        <p role="alert" className="text-[13px] text-red-700">
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-full py-3">
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
