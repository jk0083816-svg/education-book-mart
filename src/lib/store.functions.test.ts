import { afterEach, describe, expect, it, vi } from "vitest";
import { readWithFallback } from "./store.functions";

describe("public book loading fallback", () => {
  afterEach(() => vi.restoreAllMocks());

  it("returns an empty book list when the catalogue read fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    const books = await readWithFallback(
      async () => {
        throw new Error("database unavailable");
      },
      [] as string[],
      "Could not load books",
    );

    expect(books).toEqual([]);
  });

  it("keeps the fetched books when the read succeeds", async () => {
    const books = await readWithFallback(async () => [{ id: "book-1" }], [], "Could not load books");

    expect(books).toEqual([{ id: "book-1" }]);
  });
});