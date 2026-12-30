import { RefObject, useEffect, useRef } from "react";

import { GameEngine } from "./GameEngine";

export interface UseGameEngineOptions {
  containerRef: RefObject<HTMLDivElement | null>;
  onTime: (seconds: number) => void;
  onError: () => void;
  onHit: (hits: number) => void;
  enabled?: boolean;
}

export function useGameEngine({
  containerRef,
  onHit,
  onTime,
  onError,
  enabled = true,
}: UseGameEngineOptions) {
  const engineRef = useRef<GameEngine | null>(null);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }

    const container = containerRef.current;
    if (!container) return;

    try {
      const engine = new GameEngine({ container, onHit, onTime });
      engineRef.current = engine;
      engine.start();
    } catch (error) {
      console.error(error);
      onError();
    }

    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [containerRef, enabled, onHit, onTime, onError]);

  return engineRef;
}
