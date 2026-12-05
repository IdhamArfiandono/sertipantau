import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import prisma from "@/lib/prisma";
import { updateClient } from "../../actions";
import ClientForm from "../../ClientForm";
import { clientToFormValues, loadClientFormOptions, selectableLembagas } from "../../formOptions";
import { parseClientId } from "@/lib/clients/query";

export const metadata = { title: "Edit Klien | SertiPantau" };

export default async function EditClientPage({ params }) {
  await requireRole(["admin", "pengawas"]);
  const id = parseClientId((await params).id);
  if (!id) notFound();

  const [client, options] = await Promise.all([prisma.client.findUnique({ where: { id } }), loadClientFormOptions()]);
  if (!client) notFound();

  return (
    <main className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold text-stone-900">Edit Klien</h1>
      <ClientForm
        action={updateClient.bind(null, id)}
        initialValues={clientToFormValues(client)}
        cancelHref={`/clients/${id}`}
        {...options}
        lembagaOptions={selectableLembagas(options.lembagaOptions, client.lembagaId)}
      />
    </main>
  );
}
