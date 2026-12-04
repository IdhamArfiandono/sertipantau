"use server";

import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { safeRedirectPath } from "@/lib/auth/permissions";

export async function login(_prevState, formData) {
  try {
    await signIn("credentials", {
      username: formData.get("username"),
      password: formData.get("password"),
      redirectTo: safeRedirectPath(formData.get("callbackUrl")),
    });
  } catch (error) {
    // Login gagal (username/password salah) dilempar sebagai AuthError.
    // Login berhasil juga "dilempar", sebagai redirect: itu harus diteruskan.
    if (error instanceof AuthError) {
      return { error: "Username atau password salah." };
    }
    throw error;
  }
  return {};
}
