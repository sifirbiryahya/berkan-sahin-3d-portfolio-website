"use client";

import { Component, type ReactNode } from "react";

export interface SceneErrorBoundaryProps {
  children: ReactNode;
  /** Called once when the scene (chunk download or rendering) throws. */
  onError: () => void;
}

interface SceneErrorBoundaryState {
  failed: boolean;
}

/**
 * Catches everything the scene can throw: a failed chunk download, a renderer that cannot start,
 * an error while drawing. The page then switches to the 2D fallback instead of crashing.
 */
export class SceneErrorBoundary extends Component<
  SceneErrorBoundaryProps,
  SceneErrorBoundaryState
> {
  override state: SceneErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): SceneErrorBoundaryState {
    return { failed: true };
  }

  override componentDidCatch(error: Error): void {
    // The scene handles no personal data, so the message is safe to log and tells a failed chunk
    // download from a shader error or a missing texture.
    console.error(`[scene] The 3D scene failed: ${error.name}: ${error.message}`);
    this.props.onError();
  }

  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}
