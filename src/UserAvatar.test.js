import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import UserAvatar from "./UserAvatar";

describe("UserAvatar", () => {
  test("loads the Google photo without sending a referrer", () => {
    render(<UserAvatar name="Gallery User" src="https://lh3.googleusercontent.com/profile-photo" />);
    const image = screen.getByRole("img", { name: "Gallery User profile" });
    expect(image).toHaveAttribute("referrerpolicy", "no-referrer");
  });

  test("shows the user's initial when the remote photo cannot load", () => {
    render(<UserAvatar name="Gallery User" src="https://lh3.googleusercontent.com/profile-photo" />);
    fireEvent.error(screen.getByRole("img"));
    expect(screen.getByLabelText("Gallery User")).toHaveTextContent("G");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  test("shows a fallback immediately when no photo URL is available", () => {
    render(<UserAvatar name="Gallery User" />);
    expect(screen.getByLabelText("Gallery User")).toHaveTextContent("G");
  });
});
