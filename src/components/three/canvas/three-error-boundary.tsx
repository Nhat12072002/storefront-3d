"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";

/**
 * Catches anything a 3D subtree throws (a failed GLB fetch, a shader that does not compile, a
 * lost context) and shows `fallback` instead, so a broken model never takes the page down.
 */
export interface ThreeErrorBoundaryProps {
  fallback: ReactNode;
  onError?: (error: unknown) => void;
  /** Changing it (e.g. another product) clears a previous failure and tries again. */
  resetKey?: string;
  children: ReactNode;
}

interface ThreeErrorBoundaryState {
  hasFailed: boolean;
  resetKey: string | undefined;
}

export class ThreeErrorBoundary extends Component<ThreeErrorBoundaryProps, ThreeErrorBoundaryState> {
  state: ThreeErrorBoundaryState = { hasFailed: false, resetKey: this.props.resetKey };

  static getDerivedStateFromError(): Partial<ThreeErrorBoundaryState> {
    return { hasFailed: true };
  }

  static getDerivedStateFromProps(props: ThreeErrorBoundaryProps, state: ThreeErrorBoundaryState): Partial<ThreeErrorBoundaryState> | null {
    return props.resetKey === state.resetKey ? null : { hasFailed: false, resetKey: props.resetKey };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    this.props.onError?.(error);
    if (process.env.NODE_ENV !== "production") {
      console.warn("3D view failed; showing the still image instead.", error, info.componentStack);
    }
  }

  render() {
    return this.state.hasFailed ? this.props.fallback : this.props.children;
  }
}
