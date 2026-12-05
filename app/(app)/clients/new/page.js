import { requireRole } from "@/lib/auth/session";
import { createClient } from "../actions";
import ClientForm from "../ClientForm";
import { EMPTY_CLIENT_VALUES, loadClientFormOptions, selectableLembagas } from "../formOptions";

export const metadata = { title: "Tambah Klien | SertiPantau" };

export default async function NewClientPage() {
  await requireRole(["admin", "pengawas"]);
  const options = await loadClientFormOptions();

  return (
    <main className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold text-stone-900">Tambah Klien</h1>
      <ClientForm
        action={createClient}
        initialValues={EMPTY_CLIENT_VALUES}
        cancelHref="/clients"
        {...options}
        lembagaOptions={selectableLembagas(options.lembagaOptions)}
      />
    </main>
  );
}
