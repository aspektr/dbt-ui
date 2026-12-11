import { SqlConnectors } from "@/components/catalog/sql-connectors";
import { listConnectors } from "@/lib/object-sql/connectors";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FavoritesLink } from "@/components/catalog/favorites";
import { ProfileThemeSwitch, ReviewLink } from "@/components/catalog/profile";
import { AppHeader } from "@/components/catalog/app-header";
import { account } from "@/lib/auth/session";
import { profileFaq } from "@/lib/catalog/faq";
import { faqPath, faqStatus, type ProfileQuestion } from "@/lib/catalog/faq-types";

function QuestionList({ questions }: { questions: ProfileQuestion[] }) {
  return <ul className="divide-y rounded-md border">
    {questions.map(q => <li key={q.id}>
      <Link className="block space-y-1 p-3 hover:bg-muted" href={faqPath(q.object_id, q.id)}>
        <span className="block break-words font-medium">{q.title}</span>
        <span className="text-sm text-muted-foreground">{q.object_name} · {faqStatus(q.answered)}</span>
      </Link>
    </li>)}
  </ul>;
}

export default async function ProfilePage() {
  const user = await account();
  if (!user) redirect("/login?returnTo=/profile");
  const { mine, pending } = await profileFaq(user);
  const groups = new Map<string, ProfileQuestion[]>();
  for (const q of pending) {
    if (!groups.has(q.object_id)) groups.set(q.object_id, []);
    groups.get(q.object_id)!.push(q);
  }
  return <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
    <AppHeader />
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-2xl font-semibold">Профиль · {user.name}</h1>
      <ProfileThemeSwitch />
      <div className="flex flex-wrap gap-4"><ReviewLink /><FavoritesLink /></div>
      {user.editor && <SqlConnectors initial={await listConnectors(user)} />}
      {groups.size > 0 && <section className="space-y-3">
        <h2 className="text-lg font-semibold">Ожидают вашего ответа · {pending.length}</h2>
        {Array.from(groups, ([id, questions]) => <div key={id} className="space-y-2">
          <h3><Link href={faqPath(id)} className="underline">{questions[0].object_name}</Link></h3>
          <QuestionList questions={questions} />
        </div>)}
      </section>}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Мои вопросы по данным</h2>
        {mine.length ? <QuestionList questions={mine} /> : <p>Вы пока не задавали вопросов.</p>}
      </section>
    </div>
  </main>;
}
