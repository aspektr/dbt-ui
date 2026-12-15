import oracle from "oracledb";
import { decrypt, InputError } from "./connectors";
import type { Connector, QueryResult } from "./types";

const maxBytes = 1024 * 1024;

function result(columns: string[], rows: unknown[][], limit: number): QueryResult {
  const data = {columns, truncated: rows.length > limit, rows: rows.slice(0, limit).map(row =>
    row.map(cell => cell == null ? null : typeof cell === "object" ? JSON.stringify(cell) : String(cell)))};
  if (Buffer.byteLength(JSON.stringify(data)) > maxBytes) throw new InputError("Результат превышает 1 МБ. Уточните запрос.");
  return data;
}

async function json(response: Response) {
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new InputError(`Сервер базы вернул HTTP ${response.status}. Проверьте запрос и реквизиты.`);
  }
  const chunks: Uint8Array[] = [];
  let length = 0;
  for await (const part of response.body) {
    length += part.length;
    if (length > maxBytes * 2) throw new InputError("Слишком большой ответ базы. Уточните запрос.");
    chunks.push(part);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function connectorPassword(connector: Connector & {secret:string}) {
  const endpoints = (process.env.SQL_CONNECTOR_ENDPOINTS || "").split(",").map(s => s.trim().replace(/\/$/, ""));
  if (!endpoints.includes(connector.endpoint)) throw new InputError("Администратору нужно разрешить адрес в SQL_CONNECTOR_ENDPOINTS.");
  return decrypt(connector.secret);
}

export async function withOracleConnection<T>(connector: Connector & {secret:string}, run: (connection: oracle.Connection) => Promise<T>) {
  const password = connectorPassword(connector);
  const connection = await oracle.getConnection({user:connector.username,password,
    connectString:connector.endpoint + "?connect_timeout=10&retry_count=0"});
  try {
    connection.callTimeout = 30000;
    return await run(connection);
  } finally { await connection.close(); }
}

export async function execute(connector: Connector & {secret:string}, statement: string, limit: number) {
  if (connector.kind === "oracle") {
    return withOracleConnection(connector, async connection => {
      const info = await connection.getStatementInfo(statement);
      if (info.statementType !== oracle.STMT_TYPE_SELECT) throw new InputError("Ожидается SELECT.");
      const data = await connection.execute<unknown[]>(statement, [], {maxRows:limit+1, fetchTypeHandler: meta =>
        (meta.dbType === oracle.DB_TYPE_CLOB || meta.dbType === oracle.DB_TYPE_NCLOB) ? {type:oracle.STRING} : undefined});
      return result((data.metaData || []).map(c => c.name), data.rows || [], limit);
    });
  }

  const password = connectorPassword(connector);
  const headers = {Authorization:"Basic " + Buffer.from(connector.username + ":" + password).toString("base64")};
  const signal = AbortSignal.timeout(45000);
  if (connector.kind === "clickhouse") {
    const url = new URL(connector.endpoint);
    url.search = new URLSearchParams({default_format:"JSONCompact",readonly:"1",max_execution_time:"30",
      limit:String(limit+1),max_result_rows:String(limit+1),result_overflow_mode:"break",wait_end_of_query:"1"}).toString();
    const data = await json(await fetch(url, {method:"POST",headers,body:statement,redirect:"error",signal}));
    return result(data.meta.map((c:{name:string}) => c.name), data.data, limit);
  }

  const api = (path:string, method = "GET", body?:object) => fetch(connector.endpoint + "/api/v1" + path, {
    method, headers:{...headers,"Content-Type":"application/json"}, redirect:"error",
    signal:method === "DELETE" ? AbortSignal.timeout(5000) : signal, ...(body ? {body:JSON.stringify(body)} : {})
  });
  const session = await json(await api("/sessions", "POST", {configs:{}}));
  const path = "/sessions/" + encodeURIComponent(session.identifier);
  try {
    const op = await json(await api(path + "/operations/statement","POST",{statement,runAsync:false,queryTimeout:30}));
    const operation = "/operations/" + encodeURIComponent(op.identifier);
    const metadata = await json(await api(operation + "/resultsetmetadata"));
    const data = await json(await api(operation + "/rowset?maxrows=" + (limit+1)));
    return result(metadata.columns.map((c:{columnName:string}) => c.columnName),
      data.rows.map((r:{fields:{value:unknown}[]}) => r.fields.map(f => f.value)), limit);
  } finally { await (await api(path, "DELETE")).body?.cancel(); }
}
