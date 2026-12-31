import Link from "next/link";
import { getReadOnlyGroupAccess } from "@/app/lib/groupAccess";
import { getDatabase } from "@/app/lib/db";
import { listGroupMessages } from "@/app/lib/groupMessageStore";
import { normalizeYouTubeChannelUrl } from "@/app/lib/youtubeChannel";
import GroupAccessForm from "./GroupAccessForm";

const planCardClass =
  "group flex items-start gap-3 rounded-2xl border border-[#dce9df] bg-[#f5faf6] p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-[#a9c7b1] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d]";

export default async function GroupAccessPage() {
  const access = await getReadOnlyGroupAccess();
  let group: { name: string; youtube_channel_url: string | null } | undefined;
  let messages: Awaited<ReturnType<typeof listGroupMessages>> = [];
  if (access) {
    const client = await getDatabase().connect();
    try {
      const result = await client.query<{ name: string; youtube_channel_url: string | null }>(
        `SELECT g.name, u.youtube_channel_url FROM owner_groups g
         JOIN app_users u ON u.owner_group_id = g.id AND u.role = 'owner'
         WHERE g.id = $1`,
        [access.groupId]
      );
      group = result.rows[0];
      messages = await listGroupMessages(client, access.groupId);
    } finally {
      client.release();
    }
  }
  const youtubeUrl = group?.youtube_channel_url
    ? normalizeYouTubeChannelUrl(group.youtube_channel_url)
    : null;
  if (group?.youtube_channel_url && !youtubeUrl) {
    throw new Error("The Owner's YouTube channel URL is invalid.");
  }

  return (
    <div className="space-y-6">
      {!group ? <GroupAccessForm active={false} /> : null}
      {group ? (
        <section className="rounded-2xl bg-white p-6 shadow">
          <h1 className="text-xl font-bold text-blue-900">{group.name}</h1>
          <p className="mt-1 text-sm text-gray-600">Read-only access</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <Link href="/worship/current-week" className={planCardClass}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e1f0e5] text-[#315d4d]">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
                  <rect x="3" y="5" width="18" height="16" rx="2" />
                  <path d="M7 3v4m10-4v4M3 10h18m-13 5 2 2 4-4" />
                </svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-[#243d33]">This week&apos;s plan</span>
                <span className="mt-1 block text-sm leading-5 text-[#526b5c]">See the songs for this week&apos;s worship.</span>
              </span>
              <span aria-hidden="true" className="text-[#668b72] transition-transform group-hover:translate-x-1">→</span>
            </Link>
            <Link href="/plan" className={planCardClass}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e1f0e5] text-[#315d4d]">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
                  <rect x="3" y="5" width="18" height="16" rx="2" />
                  <path d="M7 3v4m10-4v4M3 10h18m5 5h8m-8 3h5" />
                </svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-[#243d33]">Future Worship Plans</span>
                <span className="mt-1 block text-sm leading-5 text-[#526b5c]">Explore the worship ahead.</span>
              </span>
              <span aria-hidden="true" className="text-[#668b72] transition-transform group-hover:translate-x-1">→</span>
            </Link>
            {youtubeUrl ? (
              <a
                href={youtubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`${planCardClass} sm:col-span-2`}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e1f0e5] text-[#315d4d]">
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
                    <path d="M21.5 7.3a2.8 2.8 0 0 0-2-2C17.8 4.8 12 4.8 12 4.8s-5.8 0-7.5.5a2.8 2.8 0 0 0-2 2A29 29 0 0 0 2 12a29 29 0 0 0 .5 4.7 2.8 2.8 0 0 0 2 2c1.7.5 7.5.5 7.5.5s5.8 0 7.5-.5a2.8 2.8 0 0 0 2-2A29 29 0 0 0 22 12a29 29 0 0 0-.5-4.7ZM10 15.1V8.9l5.3 3.1-5.3 3.1Z" />
                  </svg>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-[#243d33]">Prayer Group Owner&apos;s YouTube Channel</span>
                  <span className="mt-1 block text-sm leading-5 text-[#526b5c]">Watch and worship together on YouTube.</span>
                  <span className="sr-only">Opens in a new tab.</span>
                </span>
                <span aria-hidden="true" className="text-[#668b72] transition-transform group-hover:translate-x-1">↗</span>
              </a>
            ) : null}
          </div>
          <h3 className="mt-6 font-semibold">Group messages</h3>
          {messages.length ? (
            <ol className="mt-3 space-y-3">
              {messages.map((message) => (
                <li key={message.id} className="rounded-xl border p-4">
                  <p className="text-sm font-semibold">{message.author} · <time dateTime={message.createdAt}>{message.createdAt.slice(0, 10)}</time></p>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm">{message.body}</p>
                </li>
              ))}
            </ol>
          ) : <p className="mt-2 text-sm text-gray-600">No messages are available.</p>}
          <GroupAccessForm active />
        </section>
      ) : null}
    </div>
  );
}
