export const REVIEW_SORTS = {
  oldest: "Сначала старые",
  newest: "Сначала новые",
  ascending: "По имени · А–Я",
  descending: "По имени · Я–А",
} as const;

export type ReviewSort = keyof typeof REVIEW_SORTS;
export type ReviewQuery = { tab?: string; sort?: string };

export function reviewSort(value?: string): ReviewSort {
  return value && Object.hasOwn(REVIEW_SORTS, value) ? value as ReviewSort : "oldest";
}

export function reviewQuery(tab: string | undefined, sort: ReviewSort) {
  const params = new URLSearchParams();
  if (tab && tab !== "all") params.set("tab", tab);
  if (sort !== "oldest") params.set("sort", sort);
  return params.toString();
}

export function reviewPath({ tab, sort }: ReviewQuery, path = "/profile/reviews") {
  const query = reviewQuery(tab, reviewSort(sort));
  return path + (query ? "?" + query : "");
}
