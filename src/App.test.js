import React from "react";
import { render, screen } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import App from "./App";

describe("gallery app", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    global.fetch = jest.fn((url) => {
      if (String(url).includes("/auth/refresh")) {
        return Promise.resolve({ ok: false, status: 401, text: async () => "" });
      }
      if (String(url).includes("/paintings?")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ items: [], page: 0, size: 8, totalItems: 0, totalPages: 0 }),
        });
      }
      if (String(url).includes("api.nbp.pl")) {
        return Promise.resolve({ ok: false, status: 503, text: async () => "" });
      }
      return Promise.reject(new Error(`Unexpected request: ${url}`));
    });
  });

  test("renders the bilingual-capable public gallery shell and hero", async () => {
    render(<BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><App /></BrowserRouter>);
    expect(screen.getAllByText("Nurt Art").length).toBeGreaterThan(0);
    expect(await screen.findByRole("heading", { name: /Art that makes room to feel/i })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: /See live auctions/i })).toBeInTheDocument();
  });
});
