"use client";

// Tombol submit yang otomatis menampilkan spinner dan teks lain selama form diproses.
// useFormStatus membaca status form terdekat, jadi tombol ini harus berada di dalam <form>.
import { useFormStatus } from "react-dom";
import Spinner from "./Spinner";

export default function PendingButton({ children, pendingText, className }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-disabled={pending}
      className={`inline-flex items-center justify-center gap-2 disabled:cursor-wait disabled:opacity-70 ${className}`}
    >
      {pending && <Spinner />}
      {pending ? pendingText : children}
    </button>
  );
}
