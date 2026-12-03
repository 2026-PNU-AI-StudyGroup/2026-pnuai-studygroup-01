import { TestAccessClient } from "./_components/test-access-client";

export default async function TestAccessPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <TestAccessClient token={token} />;
}
