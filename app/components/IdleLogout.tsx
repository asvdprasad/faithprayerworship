"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { logoutUser as clearServerSession } from "@/app/actions/userActions";
import {
  getLastUserActivity,
  getUser,
  logoutUser as clearLocalUser,
  recordUserActivity,
} from "@/app/lib/auth";

const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const ACTIVITY_WRITE_INTERVAL_MS = 5 * 1000;
const ACTIVITY_EVENTS = ["pointerdown", "pointermove", "keydown", "scroll", "touchstart"] as const;

export default function IdleLogout() {
  const router = useRouter();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let loggingOut = false;

    const scheduleLogout = () => {
      if (timer) clearTimeout(timer);
      if (!getUser()) return;

      const lastActivity = getLastUserActivity();
      if (lastActivity === null) {
        recordUserActivity();
        timer = setTimeout(() => void scheduleLogout(), IDLE_TIMEOUT_MS);
        return;
      }

      const remaining = IDLE_TIMEOUT_MS - (Date.now() - lastActivity);
      if (remaining <= 0) {
        void logout();
        return;
      }
      timer = setTimeout(() => scheduleLogout(), remaining);
    };

    const logout = async () => {
      if (loggingOut || !getUser()) return;
      loggingOut = true;
      try {
        await clearServerSession();
      } catch (error) {
        console.error("Unable to clear the server session after inactivity:", error);
      } finally {
        clearLocalUser();
        router.replace("/login");
        router.refresh();
      }
    };

    const recordActivity = () => {
      if (!getUser()) return;
      const lastActivity = getLastUserActivity();
      if (lastActivity === null || Date.now() - lastActivity >= ACTIVITY_WRITE_INTERVAL_MS) {
        recordUserActivity();
        scheduleLogout();
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") scheduleLogout();
    };

    const handleAuthChange = () => {
      loggingOut = false;
      scheduleLogout();
    };

    const handleStorage = () => scheduleLogout();

    scheduleLogout();
    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, recordActivity, { passive: true });
    }
    window.addEventListener("focus", scheduleLogout);
    window.addEventListener("auth-changed", handleAuthChange);
    window.addEventListener("storage", handleStorage);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      if (timer) clearTimeout(timer);
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, recordActivity);
      }
      window.removeEventListener("focus", scheduleLogout);
      window.removeEventListener("auth-changed", handleAuthChange);
      window.removeEventListener("storage", handleStorage);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [router]);

  return null;
}
