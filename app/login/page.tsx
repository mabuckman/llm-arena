import { LoginForm } from "@/components/login-form";

function getLoginErrorMessage(error?: string | string[]) {
  if (error === "invalid-password") {
    return "That password did not match.";
  }

  return null;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const resolvedSearchParams = await searchParams;
  const errorMessage = getLoginErrorMessage(resolvedSearchParams.error);

  return (
    <main className="pageContainer authPage">
      <section className="panel authPanel stack">
        <LoginForm errorMessage={errorMessage} />
      </section>
    </main>
  );
}
