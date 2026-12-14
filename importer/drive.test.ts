import { createDriveBridge } from "./drive.js";

function fakeFetch(answer: (body: Record<string, unknown>) => unknown) {
  const calls: Array<Record<string, unknown>> = [];
  const impl = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    calls.push(body);
    return new Response(JSON.stringify(answer(body)), { status: 200 });
  }) as unknown as typeof fetch;
  return { impl, calls };
}

describe("drive bridge", () => {
  it("sends the secret with every call and lists the oldest export first", async () => {
    const { impl, calls } = fakeFetch(() => ({ files: [{ id: "b", name: "b.zip", created: "2026-03-08T00:00:00Z" }, { id: "a", name: "a.zip", created: "2026-03-01T00:00:00Z" }] }));
    const files = await createDriveBridge("https://bridge.example", "s3cret", impl).list();
    expect(files.map((f) => f.id)).toEqual(["a", "b"]);
    expect(calls[0]).toEqual({ action: "list", token: "s3cret" });
  });

  it("decodes downloads and surfaces the script's errors", async () => {
    const { impl } = fakeFetch((b) => (b.action === "get" ? { data: Buffer.from("hello").toString("base64") } : { error: "unauthorised" }));
    const bridge = createDriveBridge("https://bridge.example", "s3cret", impl);
    expect(Buffer.from(await bridge.download("a")).toString()).toBe("hello");
    await expect(bridge.remove("a")).rejects.toThrow(/unauthorised/);
  });
});
