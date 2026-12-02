import { apiRequest, clearSession, getAccessToken, getStoredUser, refreshSession, saveSession } from "./api";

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

  test("sends a saved access token as a bearer credential", async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ items: [] }),
    });
    saveSession("test-access-token", { id: "buyer", role: "USER" });

    await apiRequest("/cart");

    const [, options] = global.fetch.mock.calls[0];
    expect(options.headers.Authorization).toBe("Bearer test-access-token");
  });

  test("does not reuse a refresh request started before a newer sign-in", async () => {
    const pending = [];
    global.fetch.mockImplementation(() => new Promise((resolve, reject) => {
      pending.push({ resolve, reject });
    }));

    const initialRefresh = refreshSession();
    saveSession("new-access-token", { email: "buyer@example.test" });
    const refreshAfterSignIn = refreshSession();

    expect(global.fetch).toHaveBeenCalledTimes(2);
    pending[1].resolve({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        accessToken: "rotated-access-token",
        user: { email: "buyer@example.test" },
      }),
    });
    await expect(refreshAfterSignIn).resolves.toMatchObject({ accessToken: "rotated-access-token" });
    pending[0].reject(Object.assign(new Error("No refresh cookie"), { status: 401 }));
    await expect(initialRefresh).rejects.toMatchObject({ status: 401 });
    expect(getAccessToken()).toBe("rotated-access-token");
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

  test("clears an invalid session after the refreshed token is also rejected", async () => {
    saveSession("invalid-access-token", { id: "buyer", role: "USER" });
    global.fetch.mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => JSON.stringify({ message: "Unauthorized" }),
    });

    await expect(apiRequest("/cart", { token: "invalid-access-token" }, false))
      .rejects.toThrow("Unauthorized");
    expect(getAccessToken()).toBe("");
  });
});
