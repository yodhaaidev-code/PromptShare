import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { JsonTreeView } from "./json-tree-view";

afterEach(cleanup);

describe("JsonTreeView", () => {
  it("renders keys and primitive values", () => {
    render(<JsonTreeView data={{ role: "assistant", temperature: 0.7, stream: true, stop: null }} />);
    expect(screen.getByText("role:")).toBeInTheDocument();
    expect(screen.getByText('"assistant"')).toBeInTheDocument();
    expect(screen.getByText("0.7")).toBeInTheDocument();
    expect(screen.getByText("true")).toBeInTheDocument();
    expect(screen.getByText("null")).toBeInTheDocument();
  });

  it("expands nested objects and arrays by default", () => {
    render(<JsonTreeView data={{ messages: [{ role: "user", content: "hi" }] }} />);
    expect(screen.getByText("messages:")).toBeInTheDocument();
    expect(screen.getByText("role:")).toBeInTheDocument();
    expect(screen.getByText('"user"')).toBeInTheDocument();
  });

  it("collapses a node on click, hiding its children, and expands again on a second click", () => {
    render(<JsonTreeView data={{ config: { role: "assistant" } }} />);
    const toggle = screen.getByRole("button", { name: /config/ });

    expect(screen.getByText("role:")).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(screen.queryByText("role:")).not.toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggle);
    expect(screen.getByText("role:")).toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "true");
  });

  it("renders empty objects and arrays inline without their own toggle", () => {
    render(<JsonTreeView data={{ tags: [], meta: {} }} />);
    // Only the non-empty root gets a toggle — its two empty children don't.
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByText("tags:")).toBeInTheDocument();
    expect(screen.getByText("[]")).toBeInTheDocument();
    expect(screen.getByText("meta:")).toBeInTheDocument();
    expect(screen.getByText("{}")).toBeInTheDocument();
  });

  it("shows array indices as labels", () => {
    render(<JsonTreeView data={["a", "b"]} />);
    expect(screen.getByText("0:")).toBeInTheDocument();
    expect(screen.getByText("1:")).toBeInTheDocument();
  });
});
