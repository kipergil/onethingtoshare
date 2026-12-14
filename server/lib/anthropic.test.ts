import { describe, expect, it } from "vitest";
import { readingFromSearchReply } from "./anthropic.js";

const search = (...urls: string[]) => ({
  type: "web_search_tool_result",
  content: urls.map((url) => ({ type: "web_search_result", url, title: "t", encrypted_content: "x", page_age: null })),
});

describe("readingFromSearchReply", () => {
  it("takes the JSON answer and keeps a link the search returned", () => {
    const out = readingFromSearchReply([
      { type: "server_tool_use" },
      search("https://www.imdb.com/title/tt13238346/", "https://letterboxd.com/film/past-lives/"),
      { type: "text", text: 'Found it.\n{"kind":"movie","title":"Past Lives","creator":"Celine Song","categories":["drama","romance"],"image_is_item":false,"note":"A quiet drama about two childhood friends.","link_url":"https://www.imdb.com/title/tt13238346/"}' },
    ]);
    expect(out).toMatchObject({ kind: "movie", title: "Past Lives", link_url: "https://www.imdb.com/title/tt13238346/" });
  });

  it("drops a link that no search returned (made up)", () => {
    const out = readingFromSearchReply([
      search("https://letterboxd.com/film/past-lives/"),
      { type: "text", text: '{"kind":"movie","title":"Past Lives","creator":null,"categories":[],"image_is_item":false,"note":null,"link_url":"https://www.imdb.com/title/tt9999999/"}' },
    ]);
    expect(out?.link_url).toBeNull();
    expect(out?.title).toBe("Past Lives");
  });

  it("reads the answer across paused turns, and gives up on a reply with no JSON", () => {
    const out = readingFromSearchReply([
      search("https://openlibrary.org/works/OL893415W"),
      { type: "text", text: "Searching more…" },
      search("https://en.wikipedia.org/wiki/Dune_(novel)"),
      { type: "text", text: '{"kind":"book","title":"Dune","creator":"Frank Herbert","categories":[],"image_is_item":false,"note":null,"link_url":"https://openlibrary.org/works/OL893415W"}' },
    ]);
    expect(out?.link_url).toBe("https://openlibrary.org/works/OL893415W");
    expect(readingFromSearchReply([{ type: "text", text: "Sorry, I couldn't tell." }])).toBeNull();
  });
});
