import { apiRequest, clearSession, getAccessToken, getStoredUser, saveSession } from "./api";

describe("API client", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    global.fetch = jest.fn();
  });

  test("sends the browser language and credentials and parses JSON", async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ items: [] }),
    });
    await expect(apiRequest("/paintings")).resolves.toEqual({ items: [] });
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/api\/v1\/paintings$/);
    expect(options.credentials).toBe("include");
    expect(options.headers["Accept-Language"]).toBe(navigator.language || "en");
  });

  test("stores and clears the browser session", () => {
    saveSession("access-token", { id: "buyer", role: "USER" });
    expect(getAccessToken()).toBe("access-token");
    expect(getStoredUser()).toEqual({ id: "buyer", role: "USER" });
    clearSession();
    expect(getAccessToken()).toBe("");
    expect(getStoredUser()).toBeNull();
  });

  test("surfaces API errors without hiding the server message", async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      status: 409,
      text: async () => JSON.stringify({ message: "Painting is no longer available" }),
    });
    await expect(apiRequest("/cart/items", { method: "POST", body: { paintingId: "id" }, token: "" }))
      .rejects.toThrow("Painting is no longer available");
  });
});
