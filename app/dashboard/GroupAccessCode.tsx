"use client";

import { useEffect, useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { getManagedGroupAccessCode, resetManagedGroupAccessCode } from "@/app/actions/groupAccessActions";
import { createGroupAccessLink } from "@/app/lib/groupAccessLink";

type CodeInfo = Awaited<ReturnType<typeof getManagedGroupAccessCode>>;
const DAY_MS = 24 * 60 * 60 * 1000;

export default function GroupAccessCode() {
  const [info, setInfo] = useState<CodeInfo | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [origin, setOrigin] = useState("");
  const qrRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let active = true;
    getManagedGroupAccessCode().then((result) => {
      if (active) {
        setOrigin(window.location.origin);
        setInfo(result);
      }
    }).catch((cause: unknown) => {
      console.error("Unable to load group access code:", cause);
      if (active) setError("Unable to load the Prayer Group Access code.");
    });
    return () => { active = false; };
  }, []);

  async function reset() {
    if (!window.confirm("Reset this code and QR link? Everyone using them will need the new ones.")) return;
    setPending(true);
    setError("");
    try {
      setInfo(await resetManagedGroupAccessCode());
      setNotice("Code and QR link reset. Share the new ones with your readers.");
    } catch (cause) {
      console.error("Unable to reset group access code:", cause);
      setError("Unable to reset the Prayer Group Access code. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function copyLink() {
    setError("");
    try {
      if (!info || !origin) throw new Error("The access link is not ready.");
      await navigator.clipboard.writeText(createGroupAccessLink(origin, info.code));
      setNotice("Access link copied. Anyone with this link can view your group.");
    } catch (cause) {
      console.error("Unable to copy the group access link:", cause);
      setError("Unable to copy the Prayer Group Access link. Download the QR code or share the code instead.");
    }
  }

  function downloadQr() {
    if (!qrRef.current) {
      setError("The QR code is not ready. Please try again.");
      return;
    }
    setError("");
    try {
      const link = document.createElement("a");
      link.href = qrRef.current.toDataURL("image/png");
      link.download = "group-access-qr.png";
      link.click();
    } catch (cause) {
      console.error("Unable to download the group QR code:", cause);
      setError("Unable to download the QR code. Please try again or share the code instead.");
    }
  }

  const expiresAt = info ? new Date(new Date(info.createdAt).getTime() + 90 * DAY_MS) : null;
  const daysLeft = expiresAt ? Math.ceil((expiresAt.getTime() - Date.now()) / DAY_MS) : null;
  const shareUrl = info && origin ? createGroupAccessLink(origin, info.code) : "";
  const localAddress = origin && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname);

  return (
    <section className="rounded-2xl bg-white p-6 shadow">
      <h2 className="text-xl font-bold text-blue-900">Read-only Prayer Group Access</h2>
      {info && expiresAt ? (
        <>
          <p className="mt-2 text-sm text-gray-600">
            Share the QR code or link for direct access, or give readers the code to enter manually.
            Anyone with the QR code, link, or code can view your group.
          </p>
          {shareUrl ? (
            <div className="mt-4 inline-block rounded-xl border border-gray-200 bg-white p-3">
              <QRCodeCanvas ref={qrRef} value={shareUrl} size={200} marginSize={4} role="img" aria-label="QR code for read-only Prayer Group Access" />
            </div>
          ) : null}
          <p className="mt-3 break-all text-xl font-bold tracking-wider">{info.code.replace(/(.{4})(?=.)/g, "$1 ")}</p>
          {localAddress ? (
            <p className="mt-2 text-sm text-amber-800">A localhost QR link only works on this computer. Use your deployed website to share with other devices.</p>
          ) : null}
          <p className="mt-2 text-sm text-gray-600">
            Expires {expiresAt.toLocaleDateString()}. Readers will need the new QR code, link, or code after rotation.
          </p>
          {daysLeft !== null && daysLeft <= 7 ? (
            <p role="status" className="mt-2 text-sm font-medium text-amber-800">
              This code will expire within 7 days.
            </p>
          ) : null}
          {info.rotated ? <p className="mt-2 text-sm text-blue-800">Access has been reset. Share the current QR code or code with your readers.</p> : null}
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" disabled={pending || !shareUrl} onClick={downloadQr} className="rounded border px-4 py-2 text-sm disabled:opacity-60">Download QR code</button>
            <button type="button" disabled={pending || !shareUrl} onClick={() => void copyLink()} className="rounded border px-4 py-2 text-sm disabled:opacity-60">Copy access link</button>
            <button type="button" disabled={pending} onClick={() => void reset()} className="rounded border border-red-700 px-4 py-2 text-sm text-red-700 disabled:opacity-60">Reset code</button>
          </div>
        </>
      ) : !error ? <p className="mt-2 text-sm text-gray-600">Loading access code...</p> : (
        <button type="button" disabled={pending} onClick={() => void reset()} className="mt-3 rounded border border-red-700 px-4 py-2 text-sm text-red-700 disabled:opacity-60">
          Reset code
        </button>
      )}
      {notice ? <p role="status" className="mt-3 text-sm text-green-700">{notice}</p> : null}
      {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
    </section>
  );
}
