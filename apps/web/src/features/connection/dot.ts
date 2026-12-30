/** The Octo cloud assistant has its own connection. Its URL carries no server or conversation data. */
export const isDotWindow =
  typeof window !== "undefined" &&
  /[?&](?:octo|dot)=1(?:&|$)/.test(window.location.search);
