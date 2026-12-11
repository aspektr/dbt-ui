export type Kind = "oracle" | "clickhouse" | "kyuubi";
export type Connector = { id: string; name: string; kind: Kind; endpoint: string; username: string };
export type QueryResult = { columns: string[]; rows: (string | null)[][]; truncated: boolean };
export type SavedQuery = {
  id: string; connector: string; name: string; statement: string; comment: string; result: QueryResult | null;
};
