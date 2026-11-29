/** The app keeps a standard pick in memory while the phone drawer is closed. */
export interface ArchiveSelection {
  scope: string;
  tabFile: File | null;
}

/** The only persistent value is a user-selected file handle. */
export interface ArchiveHandle extends FileSystemFileHandle {
  queryPermission(): Promise<PermissionState>;
  requestPermission(): Promise<PermissionState>;
}

type FilePicker = (options: {
  types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<ArchiveHandle[]>;

export function filePicker(): FilePicker | undefined {
  return (
    window as Window & { showOpenFilePicker?: FilePicker }
  ).showOpenFilePicker?.bind(window);
}

async function selections(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("octoscode-web.import-file-selections", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("files");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function selectedFile(
  scope: string,
  update?: ArchiveHandle | null,
): Promise<ArchiveHandle | undefined> {
  const db = await selections();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(
        "files",
        update === undefined ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("files");
      const request =
        update === undefined
          ? store.get(scope)
          : update === null
            ? store.delete(scope)
            : store.put(update, scope);
      tx.oncomplete = () =>
        resolve(
          update === undefined
            ? (request.result as ArchiveHandle | undefined)
            : undefined,
        );
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
