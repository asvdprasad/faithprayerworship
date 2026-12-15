"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { updateOwnYouTubeChannel } from "@/app/actions/userActions";

export default function YouTubeChannelForm({ initialUrl }: { initialUrl: string }) {
  const [url, setUrl] = useState(initialUrl);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">("success");
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    startTransition(async () => {
      try {
        const result = await updateOwnYouTubeChannel(url);
        setMessage(result.message);
        setMessageType(result.success ? "success" : "error");
        if (result.success) {
          router.refresh();
        }
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Unable to update the channel.");
        setMessageType("error");
      }
    });
  }

  return (
    <div className="mx-auto max-w-lg rounded-2xl bg-white p-6 shadow">
      <h1 className="mb-2 text-2xl font-bold text-[#243d33]">YouTube channel</h1>
      <p className="mb-5 text-sm text-[#68756d]">
        Add your channel to your menu. Leave the field blank to remove it.
      </p>
      <form onSubmit={handleSubmit} className="space-y-4">
        <label htmlFor="youtube-channel" className="block text-sm font-medium">
          YouTube channel URL
        </label>
        <input
          id="youtube-channel"
          type="url"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://www.youtube.com/@yourchannel"
          className="w-full rounded-xl border border-[#dfe3da] px-3 py-2"
        />
        <button
          type="submit"
          disabled={isPending}
          className="rounded-xl bg-[#315d4d] px-4 py-2 font-semibold text-white hover:bg-[#254c3e] disabled:opacity-60"
        >
          {isPending ? "Saving..." : "Save channel"}
        </button>
        {message ? (
          <p role="status" className={messageType === "error" ? "text-red-700" : "text-green-700"}>
            {message}
          </p>
        ) : null}
      </form>
    </div>
  );
}
