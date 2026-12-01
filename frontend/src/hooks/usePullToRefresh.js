import { useRef, useState } from "react";
import { queryClient } from "../queryClient";

const PULL_THRESHOLD = 72;

export default function usePullToRefresh(queryKeys) {
  const startY = useRef(null);
  const pullRef = useRef(0);
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  function onTouchStart(event) {
    if (!window.matchMedia("(max-width: 767px)").matches || window.scrollY > 0) return;
    startY.current = event.touches[0]?.clientY ?? null;
    pullRef.current = 0;
    setPullDistance(0);
  }

  function onTouchMove(event) {
    if (startY.current === null || refreshing) return;
    const distance = Math.max(0, Math.min(110, event.touches[0].clientY - startY.current));
    pullRef.current = distance;
    setPullDistance(distance);
  }

  async function onTouchEnd() {
    startY.current = null;
    if (pullRef.current >= PULL_THRESHOLD && !refreshing) {
      setRefreshing(true);
      try {
        await Promise.all(queryKeys.map((queryKey) =>
          queryClient.invalidateQueries({ queryKey })
        ));
      } finally {
        setRefreshing(false);
      }
    }
    pullRef.current = 0;
    setPullDistance(0);
  }

  function onTouchCancel() {
    startY.current = null;
    pullRef.current = 0;
    setPullDistance(0);
  }

  return {
    refreshing,
    pullDistance,
    handlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel,
    },
  };
}
