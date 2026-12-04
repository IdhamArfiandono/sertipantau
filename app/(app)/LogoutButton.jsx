import { signOut } from "@/auth";

export default function LogoutButton() {
  return (
    <form
      action={async () => {
        "use server";
        await signOut({ redirectTo: "/login" });
      }}
    >
      <button
        type="submit"
        className="w-full rounded-md border border-stone-600 px-3 py-1.5 text-sm text-stone-200 hover:bg-stone-800"
      >
        Keluar
      </button>
    </form>
  );
}
