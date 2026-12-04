import { signOut } from "@/auth";
import PendingButton from "./PendingButton";

export default function LogoutButton() {
  return (
    <form
      action={async () => {
        "use server";
        await signOut({ redirectTo: "/login" });
      }}
    >
      <PendingButton
        pendingText="Keluar..."
        className="w-full rounded-md border border-stone-600 px-3 py-1.5 text-sm text-stone-200 hover:bg-stone-800"
      >
        Keluar
      </PendingButton>
    </form>
  );
}
