import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import { AuthProvider, useAuth } from "./auth";
import { saveSession } from "./api";

function SessionProbe() {
  const { user, isRestoring } = useAuth();
  return <div>
    <span data-testid="user">{user?.email || "signed-out"}</span>
    <span data-testid="restoring">{String(isRestoring)}</span>
  </div>;
}

describe("session restoration", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    global.fetch = jest.fn();
  });

  test("a failed startup refresh cannot clear a newer Google sign-in", async () => {
    let rejectRefresh;
    global.fetch.mockImplementation(() => new Promise((_, reject) => {
      rejectRefresh = reject;
    }));

    render(<AuthProvider><SessionProbe /></AuthProvider>);
    await waitFor(() => expect(rejectRefresh).toBeDefined());

    act(() => {
      saveSession("fresh-access-token", { email: "buyer@example.test", role: "USER" });
    });
    await act(async () => {
      rejectRefresh(Object.assign(new Error("No refresh cookie"), { status: 401 }));
    });

    expect(screen.getByTestId("user")).toHaveTextContent("buyer@example.test");
    expect(window.sessionStorage.getItem("nurt.accessToken")).toBe("fresh-access-token");
    expect(screen.getByTestId("restoring")).toHaveTextContent("false");
  });
});
