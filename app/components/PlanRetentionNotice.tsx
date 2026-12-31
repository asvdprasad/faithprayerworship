import { PLAN_RETENTION_DAYS } from "@/app/lib/worshipPlanDates";

export default function PlanRetentionNotice() {
  return (
    <p className="mt-2 text-sm text-gray-600">
      Future worship plans dated {PLAN_RETENTION_DAYS} or more days ago (UTC) are
      deleted when the group&apos;s future worship plans are opened with JavaScript enabled.
    </p>
  );
}
