import "server-only";
import { Types } from "mongoose";
import { HttpError } from "./http";

export function idParam(params: Record<string, string>, key = "id"): string {
  const id = params[key];
  if (!id || !Types.ObjectId.isValid(id) || String(new Types.ObjectId(id)) !== id) throw new HttpError(404, "Not found.");
  return id;
}

/** Reads list filters from a URL's query string. */
export function filtersFrom(sp: URLSearchParams | Record<string, string | string[] | undefined>) {
  const get = (k: string) => {
    const v = sp instanceof URLSearchParams ? sp.get(k) : sp[k];
    return (Array.isArray(v) ? v[0] : v) ?? undefined;
  };
  return {
    q: get("q"),
    source: get("source"),
    status: get("status"),
    service: get("service"),
    priority: get("priority"),
    tag: get("tag"),
    from: get("from"),
    to: get("to"),
    sort: get("sort"),
    page: Number(get("page")) || 1,
  };
}
