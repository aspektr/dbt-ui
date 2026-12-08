import Link from "next/link";
import { redirect } from "next/navigation";
import { account } from "@/lib/auth/session";

export async function EditorAccess({ path, children }: { path: string; children: React.ReactNode }) {
  const user = await account();
  if (!user) redirect("/login?returnTo=" + encodeURIComponent(path));
  if (user.editor) return children;
  return <main className="mx-auto max-w-lg space-y-4 p-8">
    <h1 className="text-xl font-semibold">Для редактирования требуется роль редактора</h1>
    <Link className="underline" href="/">Вернуться в каталог</Link>
  </main>;
}
