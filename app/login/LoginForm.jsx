"use client";

import { useActionState } from "react";
import { login } from "./actions";

export default function LoginForm({ callbackUrl }) {
  const [state, formAction, pending] = useActionState(login, {});

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="callbackUrl" value={callbackUrl ?? ""} />

      <label className="flex flex-col gap-1 text-sm font-medium text-stone-700">
        Username
        <input
          name="username"
          autoComplete="username"
          required
          className="rounded-md border border-stone-300 px-3 py-2 text-base font-normal text-stone-900 focus:border-amber-700 focus:outline-none focus:ring-2 focus:ring-amber-200"
        />
      </label>

      <label className="flex flex-col gap-1 text-sm font-medium text-stone-700">
        Password
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="rounded-md border border-stone-300 px-3 py-2 text-base font-normal text-stone-900 focus:border-amber-700 focus:outline-none focus:ring-2 focus:ring-amber-200"
        />
      </label>

      {state?.error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-amber-800 px-4 py-2 font-medium text-white hover:bg-amber-900 disabled:opacity-60"
      >
        {pending ? "Memproses..." : "Masuk"}
      </button>
    </form>
  );
}
