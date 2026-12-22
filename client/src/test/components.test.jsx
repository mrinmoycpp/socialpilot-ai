import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { Badge } from "../components/Badge.jsx";
import { Button } from "../components/Button.jsx";
import { EmptyState } from "../components/EmptyState.jsx";
import { StatCard } from "../components/StatCard.jsx";
import { ToastProvider } from "../context/ToastContext.jsx";
import { LoginPage } from "../pages/LoginPage.jsx";

vi.mock("../context/AuthContext.jsx", () => ({
  useAuth: () => ({ login: vi.fn() }),
}));

describe("Reusable UI components", () => {
  it("renders Badge, StatCard, and EmptyState content cleanly", () => {
    render(
      <>
        <Badge tone="success">LIVE API</Badge>
        <StatCard label="Published Posts" value={12} caption="All verified" />
        <EmptyState title="No drafts" description="Generate your first post." />
      </>
    );

    expect(screen.getByText("LIVE API")).toBeInTheDocument();
    expect(screen.getByText("Published Posts")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("No drafts")).toBeInTheDocument();
  });

  it("disables Button while loading", () => {
    const onClick = vi.fn();
    render(
      <Button isLoading onClick={onClick}>
        Save
      </Button>
    );
    const btn = screen.getByRole("button", { name: /save/i });
    expect(btn).toBeDisabled();
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("shows Zod validation errors on LoginPage when submitted empty", async () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <LoginPage />
        </ToastProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText(/valid email/i)).toBeInTheDocument();
      expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    });
  });
});
