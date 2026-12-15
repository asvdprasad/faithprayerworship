export default function DateTimeBox() {
  const today = new Date();

  const formattedDate = today.toLocaleDateString(undefined, {
    weekday: "short",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div className="rounded-2xl border border-[#e5e3d9] bg-white p-5 shadow-sm">
      <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-[#66806e]">
        Today
      </h2>
      <p className="mt-2 text-base font-semibold text-[#31483c]">
        {formattedDate}
      </p>
    </div>
  );
}