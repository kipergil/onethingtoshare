/**
 * The Google Drive folder, reached through a small Apps Script web app that runs as the folder's
 * owner (docs/whatsapp-import/drive-bridge.gs). A service account can't delete files in a
 * personal Drive, so the script does the listing, downloading and deleting for us.
 *
 * Every call carries the shared secret; the script answers only for its one folder.
 */
export interface ExportFile {
  id: string;
  name: string;
  /** ISO time the file was added. */
  created: string;
}

export interface ExportFolder {
  list(): Promise<ExportFile[]>;
  download(id: string): Promise<Uint8Array>;
  remove(id: string): Promise<void>;
}

export function createDriveBridge(url: string, token: string, fetchImpl: typeof fetch = fetch): ExportFolder {
  const call = async <T>(body: Record<string, unknown>): Promise<T> => {
    // Apps Script answers a POST with a redirect to the result; fetch follows it with a GET.
    const res = await fetchImpl(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, token }), redirect: "follow" });
    if (!res.ok) throw new Error(`Drive bridge: HTTP ${res.status}`);
    const json = (await res.json()) as T & { error?: string };
    if (json.error) throw new Error(`Drive bridge: ${json.error}`);
    return json;
  };
  return {
    async list() {
      const { files } = await call<{ files: ExportFile[] }>({ action: "list" });
      return [...files].sort((a, b) => a.created.localeCompare(b.created));
    },
    async download(id) {
      const { data } = await call<{ data: string }>({ action: "get", id });
      return new Uint8Array(Buffer.from(data, "base64"));
    },
    async remove(id) {
      await call<{ ok: boolean }>({ action: "delete", id });
    },
  };
}
