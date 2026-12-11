"use client";

import { useEffect } from "react";

export function useReviewRefresh(refresh: () => void) {
  useEffect(() => {
    function visibleRefresh() {
      if (document.visibilityState === "visible") refresh();
    }
    visibleRefresh();
    const timer = window.setInterval(visibleRefresh, 30000);
    document.addEventListener("visibilitychange", visibleRefresh);
    window.addEventListener("focus", visibleRefresh);
    window.addEventListener("reviews-changed", visibleRefresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visibleRefresh);
      window.removeEventListener("focus", visibleRefresh);
      window.removeEventListener("reviews-changed", visibleRefresh);
    };
  }, [refresh]);
}
