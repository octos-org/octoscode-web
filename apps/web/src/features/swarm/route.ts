export function swarmLocation(url: URL): string | null {
  return url.searchParams.get("swarm");
}

export function writeSwarmLocation(id: string | null) {
  const url = new URL(window.location.href);
  if (id === null) url.searchParams.delete("swarm");
  else url.searchParams.set("swarm", id);
  if (url.href !== window.location.href)
    window.history.replaceState(window.history.state, "", url);
}
