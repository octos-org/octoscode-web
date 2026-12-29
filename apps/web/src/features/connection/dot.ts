/** The cloud assistant has its own connection. Its URL carries no server or conversation data. */
export const isDotWindow =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("dot") === "1";
