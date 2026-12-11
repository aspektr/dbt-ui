export type FaqMessage = {
  id: string;
  kind: "answer" | "clarification";
  author_name: string;
  body: string;
};

export type FaqThread = {
  id: string;
  title: string;
  question: string;
  author_name: string;
  mine: boolean;
  answered: boolean;
  messages: FaqMessage[];
};

export type ObjectFaq = { canModerate: boolean; canManageThreads: boolean; threads: FaqThread[] };
export type ProfileQuestion = {
  id: string;
  title: string;
  object_id: string;
  object_name: string;
  answered: boolean;
};

export function faqPath(objectId: string, threadId?: string) {
  const path = `/objects/${encodeURIComponent(objectId)}/faq`;
  return threadId ? path + "?thread=" + encodeURIComponent(threadId) : path;
}

export function faqStatus(answered: boolean) {
  return answered ? "Есть ответ" : "Ожидает ответа";
}
