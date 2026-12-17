"use client";

import { startTransition, useEffect, useState } from "react";
import { cleanupExpiredPlans } from "@/app/actions/planCleanupActions";

export default function ExpiredPlanCleanup({ groupId }: { groupId: string }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    startTransition(async () => {
      try {
        await cleanupExpiredPlans(groupId);
      } catch (error) {
        console.error("Could not delete expired worship plans:", error);
        setFailed(true);
      }
    });
  }, [groupId]);

  return failed ? (
    <p role="alert" className="text-sm text-red-700">
      Expired plans could not be deleted. Please reload this page to retry.
    </p>
  ) : null;
}
