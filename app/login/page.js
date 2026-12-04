import LoginForm from "./LoginForm";

export const metadata = { title: "Masuk | SertiPantau" };

export default async function LoginPage({ searchParams }) {
  const { callbackUrl } = await searchParams;

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-xl border border-stone-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold text-stone-900">SertiPantau</h1>
        <p className="mt-1 mb-6 text-sm text-stone-600">
          Monitoring kepatuhan Lembaga Sertifikasi Kopi Lestari
        </p>
        <LoginForm callbackUrl={typeof callbackUrl === "string" ? callbackUrl : ""} />
      </div>
    </main>
  );
}
