import { RefObject, useEffect, useRef } from "react";

import { GameEngine, type GameEngineOptions } from "./GameEngine";

export function useGameEngine({
  containerRef,
  options,
  onError,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  options: Omit<GameEngineOptions, "container"> | null;
  onError: () => void;
}) {
  const engineRef = useRef<GameEngine | null>(null);

  useEffect(() => {
    if (!options) {
      return undefined;
    }

    const container = containerRef.current;
    if (!container) return;

    try {
      const engine = new GameEngine({ container, ...options });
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
  }, [containerRef, options, onError]);

  return engineRef;
}
