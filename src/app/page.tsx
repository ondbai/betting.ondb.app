import { HydrateClient } from "~/trpc/server";
import { Dashboard } from "~/app/_components/Dashboard";

export default function Home() {
  return (
    <HydrateClient>
      <Dashboard />
    </HydrateClient>
  );
}
