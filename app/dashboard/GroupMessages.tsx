"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import {
  createGroupMessage,
  getGroupMessageOverview,
  readGroupMessages,
} from "@/app/actions/groupMessageActions";
import { countMessageWords, MAX_MESSAGE_BYTES } from "@/app/lib/groupMessageLimits";

type Overview = Awaited<ReturnType<typeof getGroupMessageOverview>>;
type Message = Awaited<ReturnType<typeof readGroupMessages>>[number];

export default function GroupMessages({ role }: { role: "owner" | "viewer" }) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [overviewError, setOverviewError] = useState("");
  const [body, setBody] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [messageError, setMessageError] = useState("");
  const [isPending, startTransition] = useTransition();
  const dialogRef = useRef<HTMLDialogElement>(null);

  const refreshOverview = useCallback(async () => {
    try {
      setOverview(await getGroupMessageOverview());
      setOverviewError("");
    } catch (cause: unknown) {
      console.error("Unable to load message overview:", cause);
      setOverviewError("Unable to load group messages. Please try again.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    getGroupMessageOverview().then((result) => {
      if (active) setOverview(result);
    }).catch((cause: unknown) => {
      console.error("Unable to load message overview:", cause);
      if (active) setOverviewError("Unable to load group messages. Please try again.");
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (dialogOpen && !dialog.open) dialog.showModal();
    if (!dialogOpen && dialog.open) dialog.close();
  }, [dialogOpen]);

  const loadMessages = async () => {
    setMessages(null);
    setMessageError("");
    try {
      setMessages(await readGroupMessages());
      await refreshOverview();
    } catch (cause: unknown) {
      console.error("Unable to open group messages:", cause);
      setMessageError("Unable to open group messages. Please try again.");
    }
  };

  const openMessages = () => {
    setDialogOpen(true);
    void loadMessages();
  };

  const postMessage = () => {
    setNotice("");
    setError("");
    startTransition(async () => {
      try {
        await createGroupMessage(body);
        setBody("");
        setNotice("Message posted to your group.");
        await refreshOverview();
      } catch (cause: unknown) {
        setError(cause instanceof Error ? cause.message : "Unable to post the message.");
      }
    });
  };

  const words = countMessageWords(body);
  const tooLarge = new TextEncoder().encode(body).length > MAX_MESSAGE_BYTES;

  return (
    <section aria-labelledby="group-messages-heading" className="rounded-2xl border border-[#dbe8dc] bg-[#f5faf5] p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="group-messages-heading" className="text-xl font-bold text-[#243d33]">
            Group messages
          </h2>
          <p role="status" className="mt-1 text-sm text-[#526b5c]">
            {overviewError || (!overview
              ? "Loading messages..."
              : role === "viewer" && overview.unread > 0
                ? `${overview.unread} new message${overview.unread === 1 ? "" : "s"} from your Owner.`
                : `${overview.total} message${overview.total === 1 ? "" : "s"} in your group.`)}
          </p>
        </div>
        {overviewError ? (
          <button type="button" onClick={() => void refreshOverview()} className="rounded-lg border border-[#315d4d] px-4 py-2 text-sm font-semibold text-[#315d4d]">
            Retry
          </button>
        ) : (
          <button
            type="button"
            disabled={!overview}
            onClick={openMessages}
            className="rounded-lg bg-[#315d4d] px-4 py-2 text-sm font-semibold text-white hover:bg-[#254c3e] disabled:opacity-60"
          >
            {role === "viewer" && overview && overview.unread > 0 ? "Open new messages" : "View messages"}
          </button>
        )}
      </div>
      {role === "owner" && overview ? (
        <div className="mt-4">
          <label htmlFor="group-message-body" className="block text-sm font-semibold text-[#315d4d]">
            Post a message to your Viewers
          </label>
          <textarea
            id="group-message-body"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            rows={4}
            aria-describedby="group-message-limit"
            className="mt-2 w-full rounded-xl border border-[#cbd8cb] bg-white p-3 text-sm text-[#243d33] focus:outline-2 focus:outline-[#426f5c]"
          />
          <p id="group-message-limit" className="mt-1 text-sm text-[#526b5c]">
            {words} / {overview.wordLimit} words. Maximum size: 256 KiB.
          </p>
          {tooLarge ? <p className="mt-1 text-sm text-red-700">Message exceeds the size limit.</p> : null}
          <button
            type="button"
            disabled={isPending || !words || words > overview.wordLimit || tooLarge}
            onClick={postMessage}
            className="mt-3 rounded-lg bg-[#315d4d] px-4 py-2 text-sm font-semibold text-white hover:bg-[#254c3e] disabled:opacity-50"
          >
            {isPending ? "Posting..." : "Post message"}
          </button>
          {notice ? <p role="status" className="mt-2 text-sm text-[#315d4d]">{notice}</p> : null}
          {error ? <p role="alert" className="mt-2 text-sm text-red-700">{error}</p> : null}
        </div>
      ) : null}
      <dialog
        ref={dialogRef}
        onClose={() => setDialogOpen(false)}
        aria-labelledby="message-dialog-heading"
        className="m-auto max-h-[85vh] w-[min(90vw,42rem)] overflow-y-auto rounded-2xl border border-[#dbe8dc] bg-white p-0 shadow-xl backdrop:bg-black/50"
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 id="message-dialog-heading" className="text-xl font-bold text-[#243d33]">
              Group messages
            </h2>
            <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-[#cbd8cb] px-3 py-2 text-sm font-semibold text-[#315d4d]">
              Close
            </button>
          </div>
          {messageError ? (
            <div role="alert" className="mt-4 text-sm text-red-700">
              <p>{messageError}</p>
              <button type="button" onClick={() => void loadMessages()} className="mt-2 font-semibold underline">Retry</button>
            </div>
          ) : !messages ? (
            <p role="status" className="mt-4 text-sm text-[#68756d]">Loading messages...</p>
          ) : messages.length === 0 ? (
            <p className="mt-4 text-sm text-[#68756d]">No messages are available.</p>
          ) : (
            <ol className="mt-4 space-y-3">
              {messages.map((message) => (
                <li key={message.id} className="rounded-xl border border-[#e5e7df] bg-[#fafbf8] p-4">
                  <p className="text-sm font-semibold text-[#315d4d]">
                    {message.author} · <time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString()}</time>
                  </p>
                  <p className={`mt-2 whitespace-pre-wrap break-words text-sm text-[#243d33] ${role === "viewer" ? "italic" : ""}`}>
                    {message.body}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>
      </dialog>
    </section>
  );
}
