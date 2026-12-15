"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import {
  getGroupMessageSettings,
  removeExpiredGroupMessages,
  saveGroupMessageSettings,
} from "@/app/actions/groupMessageActions";
import { MAX_MESSAGE_RETENTION_DAYS, MAX_MESSAGE_WORD_LIMIT } from "@/app/lib/groupMessageLimits";

type Settings = Awaited<ReturnType<typeof getGroupMessageSettings>>;

export default function MessageSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [wordLimit, setWordLimit] = useState("");
  const [retention, setRetention] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const result = await getGroupMessageSettings();
        if (active) {
          setSettings(result);
          setWordLimit(String(result.wordLimit));
          setRetention(String(result.retentionDays));
          setLoadError(false);
        }
      } catch (cause: unknown) {
        console.error("Unable to load message settings:", cause);
        if (active) setLoadError(true);
      }
    }
    void load();
    return () => { active = false; };
  }, [attempt]);

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice("");
    setError("");
    startTransition(async () => {
      try {
        const result = await saveGroupMessageSettings(Number(wordLimit), Number(retention));
        setSettings(result);
        setWordLimit(String(result.wordLimit));
        setRetention(String(result.retentionDays));
        setNotice("Message settings saved.");
      } catch (cause: unknown) {
        setError(cause instanceof Error ? cause.message : "Unable to save message settings.");
      }
    });
  };

  const cleanup = () => {
    if (!window.confirm("Permanently delete all messages that exceed the saved retention period? This cannot be undone.")) return;
    setNotice("");
    setError("");
    startTransition(async () => {
      try {
        const result = await removeExpiredGroupMessages();
        setSettings(result.settings);
        setNotice(`Deleted ${result.deleted} expired message${result.deleted === 1 ? "" : "s"}.`);
      } catch (cause: unknown) {
        setError(cause instanceof Error ? cause.message : "Unable to delete expired messages.");
      }
    });
  };

  return (
    <section aria-labelledby="message-settings-heading" className="rounded-2xl border border-[#e5e3d9] bg-white p-5 shadow-sm">
      <h2 id="message-settings-heading" className="text-xl font-bold text-[#243d33]">
        Group message settings
      </h2>
      {loadError ? (
        <div role="alert" className="mt-3 text-sm text-red-700">
          <p>Unable to load message settings.</p>
          <button type="button" onClick={() => setAttempt((value) => value + 1)} className="mt-2 font-semibold underline">Retry</button>
        </div>
      ) : !settings ? (
        <p role="status" className="mt-3 text-sm text-[#68756d]">Loading message settings...</p>
      ) : (
        <>
          <form onSubmit={save} className="mt-4 flex flex-wrap items-end gap-3">
            <label className="text-sm font-semibold text-[#40544a]">
              Word limit
              <input
                type="number" min={1} max={MAX_MESSAGE_WORD_LIMIT} required
                value={wordLimit} onChange={(event) => setWordLimit(event.target.value)}
                className="mt-1 block min-h-11 w-36 rounded-lg border border-[#cbd8cb] px-3 py-2 font-normal"
              />
            </label>
            <label className="text-sm font-semibold text-[#40544a]">
              Retention (days)
              <input
                type="number" min={1} max={MAX_MESSAGE_RETENTION_DAYS} required
                value={retention} onChange={(event) => setRetention(event.target.value)}
                className="mt-1 block min-h-11 w-36 rounded-lg border border-[#cbd8cb] px-3 py-2 font-normal"
              />
            </label>
            <button type="submit" disabled={isPending} className="min-h-11 rounded-lg bg-[#315d4d] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
              Save settings
            </button>
          </form>
          <p className="mt-3 text-sm text-[#68756d]">
            Retention changes apply to existing messages. Expired messages are hidden until an Admin deletes them.
          </p>
          <div className="mt-4 rounded-xl border border-[#e5e7df] bg-[#fafbf8] p-4">
            <p className="text-sm font-semibold text-[#40544a]">
              {settings.expiredCount} expired message{settings.expiredCount === 1 ? "" : "s"} awaiting cleanup
            </p>
            <button
              type="button"
              disabled={isPending || settings.expiredCount === 0}
              onClick={cleanup}
              className="mt-2 rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              Delete expired messages
            </button>
          </div>
          {notice ? <p role="status" className="mt-3 text-sm text-[#315d4d]">{notice}</p> : null}
          {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
        </>
      )}
    </section>
  );
}
