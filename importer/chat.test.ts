import { zipSync, strToU8 } from "fflate";
import { anonymise, chatTextFrom, cursorAfter, fingerprint, newSince, parseChat, scrub } from "./chat.js";

// Every chat here is invented: no real members, numbers or addresses.
const IOS = [
  "[01/03/2026, 09:15:02] Group: ‎Messages and calls are end-to-end encrypted.",
  "[01/03/2026, 09:16:10] Ayla Test: Try the granola at Sample Market",
  "it's the best one",
  "[13/03/2026, 21:05:33] Bora Test: ‎image omitted",
  "[13/03/2026, 21:06:00] Bora Test: @⁨Ayla Test⁩ agreed! https://shop.example/p/12345678901",
].join("\n");

describe("parseChat", () => {
  it("reads iPhone exports, joining continuation lines", () => {
    const m = parseChat(IOS);
    expect(m).toHaveLength(4);
    expect(m[1]).toEqual({ at: "2026-03-01T09:16:10", name: "Ayla Test", text: "Try the granola at Sample Market\nit's the best one" });
    expect(m[3].at).toBe("2026-03-13T21:06:00");
  });

  it("reads Android exports with 12-hour times", () => {
    const m = parseChat("13/03/2026, 9:05 PM - Cem Test: hello\n13/03/2026, 12:10 AM - Cem Test: late");
    expect(m.map((x) => x.at)).toEqual(["2026-03-13T21:05:00", "2026-03-13T00:10:00"]);
  });

  it("reads US month-first dates when a second field passes 12", () => {
    const m = parseChat("3/14/26, 21:05 - Cem Test: a\n3/2/26, 08:00 - Cem Test: b");
    expect(m.map((x) => x.at)).toEqual(["2026-03-14T21:05:00", "2026-03-02T08:00:00"]);
  });
});

describe("scrub", () => {
  it("removes mentions, phone numbers and e-mail addresses", () => {
    const s = scrub("@⁨Ayla Test⁩ call +44 7700 900123 or @447700900123, mail a.b@example.com");
    expect(s).toBe("@someone call [number] or @someone, mail [email]");
  });

  it("keeps links whole, digits included, and business handles", () => {
    expect(scrub("see https://shop.example/p/12345678901?x=1 and @ciyasofrasi")).toBe("see https://shop.example/p/12345678901?x=1 and @ciyasofrasi");
  });
});

describe("anonymise", () => {
  it("drops system lines and bare media, and codes senders", () => {
    const out = anonymise(parseChat(IOS));
    expect(out.map((m) => m.sender)).toEqual(["M1", "M2"]);
    expect(JSON.stringify(out)).not.toMatch(/Ayla|Bora/);
    expect(out[1].text).toBe("@someone agreed! https://shop.example/p/12345678901");
  });
});

describe("chatTextFrom", () => {
  it("takes the chat text out of a zip", () => {
    const zip = zipSync({ "_chat.txt": strToU8(IOS), "a.txt": strToU8("x") });
    expect(chatTextFrom(zip)).toBe(IOS);
  });
  it("accepts a bare .txt", () => {
    expect(chatTextFrom(strToU8("abc"))).toBe("abc");
  });
});

describe("cursor", () => {
  const a = { at: "2026-03-01T10:00:00", sender: "M1", text: "a" };
  const b = { at: "2026-03-01T10:00:00", sender: "M2", text: "b" };
  const c = { at: "2026-03-02T10:00:00", sender: "M1", text: "c" };

  it("returns only messages after the cursor, including same-second ones not yet seen", () => {
    const cur = cursorAfter([a], null)!;
    expect(newSince([a, b, c], cur)).toEqual([b, c]);
  });

  it("returns everything on the first run, and keeps the cursor when nothing is new", () => {
    expect(newSince([a, c], null)).toEqual([a, c]);
    const cur = cursorAfter([a, c], null);
    expect(cursorAfter([], cur)).toBe(cur);
    expect(newSince([a, c], cur)).toEqual([]);
  });

  it("carries same-second fingerprints across runs", () => {
    const first = cursorAfter([a], null);
    const second = cursorAfter([b], first)!;
    expect(second.last_fingerprints.sort()).toEqual([fingerprint(a), fingerprint(b)].sort());
  });

  it("never stores the sender", () => {
    expect(fingerprint(a)).toBe(fingerprint({ ...a, sender: "M9" }));
  });
});
