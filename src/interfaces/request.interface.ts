export interface ValidatedRequestData {
  body?: unknown;
  params: Record<string, string>;
  query: Record<string, unknown>;
}
