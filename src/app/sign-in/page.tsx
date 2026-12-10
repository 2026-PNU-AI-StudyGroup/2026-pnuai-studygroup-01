import { redirect } from "next/navigation";

export default async function SignInPage({
  searchParams,
}: {
  searchParams?: Promise<{ mockLogin?: string; next?: string }>;
}) {
  const params = await searchParams;
  if (params?.mockLogin === "seed-required") redirect("/?mockLogin=seed-required");
  redirect(params?.next ? `/?next=${encodeURIComponent(params.next)}` : "/");
}
