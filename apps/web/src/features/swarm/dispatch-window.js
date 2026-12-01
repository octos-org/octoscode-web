// This script runs in the submitting window's own realm. Its fetch must
// survive a reload of the workspace that created it.
{
  const script = document.currentScript;
  const { url, init, finish, unavailable, complete, failed } =
    script.submission;
  delete script.submission;
  async function submit() {
    try {
      const response = await fetch(url, init);
      const body = await response.text();
      document.body.textContent = response.ok ? complete : failed;
      finish(response.status, body);
    } catch {
      document.body.textContent = failed;
      unavailable();
    }
  }
  void submit();
}
