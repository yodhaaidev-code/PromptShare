import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PromptBodyView } from "./prompt-body-view";

afterEach(cleanup);

describe("PromptBodyView", () => {
  it("shows no toggle for raw/txt formats — just the plain body", () => {
    render(<PromptBodyView body="plain text prompt" sourceFormat="raw" />);
    expect(screen.queryByText("preview")).not.toBeInTheDocument();
    expect(screen.queryByText("raw")).not.toBeInTheDocument();
    expect(screen.getByText("plain text prompt")).toBeInTheDocument();
  });

  it("defaults to a rendered preview for markdown, with a toggle to raw", () => {
    render(<PromptBodyView body={"## Role\nYou are a helpful assistant."} sourceFormat="md" />);
    expect(screen.getByRole("heading", { name: "Role" })).toBeInTheDocument();
    expect(screen.getByText("preview")).toHaveClass("chip-on");
  });

  it("switching to raw for markdown shows the unrendered source", () => {
    render(<PromptBodyView body={"## Role\nYou are a helpful assistant."} sourceFormat="md" />);
    fireEvent.click(screen.getByText("raw"));
    expect(screen.queryByRole("heading", { name: "Role" })).not.toBeInTheDocument();
    expect(screen.getByText(/## Role/)).toBeInTheDocument();
  });

  it("renders valid JSON as an interactive tree in preview", () => {
    render(<PromptBodyView body={JSON.stringify({ role: "assistant" })} sourceFormat="json" />);
    expect(screen.getByText("role:")).toBeInTheDocument();
    expect(screen.getByText('"assistant"')).toBeInTheDocument();
  });

  it("falls back to a clear error, not a crash, for invalid JSON", () => {
    render(<PromptBodyView body={"{not valid json"} sourceFormat="json" />);
    expect(screen.getByText(/doesn't parse as valid JSON/)).toBeInTheDocument();
  });
});
