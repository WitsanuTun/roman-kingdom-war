import { redirect } from "next/navigation";

export default function Home({ searchParams }: { searchParams: Promise<{ room?: string }> }) {
  return searchParams.then(({ room }) => redirect(room ? "/arena.html?room=" + encodeURIComponent(room) : "/arena.html"));
}

