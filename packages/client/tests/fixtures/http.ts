/** Capture the request seen by fetch, preserving URL, method and normalized headers. */
export function httpResponses(...responses: Response[]) {
  const requests: Request[] = [];
  const fetch: typeof globalThis.fetch = async (input, init) => {
    requests.push(new Request(input, init));
    const response = responses.shift();
    if (!response) throw new Error("Unexpected HTTP request");
    return response;
  };
  return { fetch, requests };
}
