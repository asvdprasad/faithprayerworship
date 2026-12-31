"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { enterReadOnlyGroup, leaveReadOnlyGroup } from "@/app/actions/groupAccessActions";

function waitTime(seconds: number) {
  const minutes = Math.ceil(seconds / 60);
  return minutes >= 60 ? `${Math.ceil(minutes / 60)} hour(s)` : `${minutes} minute(s)`;
}

export default function GroupAccessForm({ active }: { active: boolean }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const router = useRouter();
  const scanRequest = useRef<ReturnType<typeof enterReadOnlyGroup> | null>(null);
  const detailsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    let activeEffect = true;
    if (!scanRequest.current) {
      const params = new URLSearchParams(window.location.hash.slice(1));
      const scannedCode = params.get("code");
      if (scannedCode === null) return;
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
      scanRequest.current = enterReadOnlyGroup(scannedCode);
    }

    const request = scanRequest.current;
    void request.then((result) => {
      if (!activeEffect) return;
      if (result.status === "limited") {
        setError(`Too many failed attempts. Please wait ${waitTime(result.retryAfterSeconds)} and open the QR link again.`);
      } else if (result.status === "invalid") {
        setError("This QR code is invalid or expired. Ask the Owner for the current QR code.");
      } else {
        setError("");
        if (detailsRef.current) detailsRef.current.open = false;
        router.refresh();
      }
    }).catch((cause: unknown) => {
      console.error("Unable to enter group access from QR code:", cause);
      if (activeEffect) setError("Unable to use Prayer Group Access. Please open the QR link again.");
    }).finally(() => {
      if (activeEffect && scanRequest.current === request) scanRequest.current = null;
    });
    return () => { activeEffect = false; };
  }, [router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (scanRequest.current) {
      setError("Please wait while the QR code is being checked.");
      return;
    }
    const details = event.currentTarget.closest("details");
    setError("");
    setPending(true);
    try {
      const result = await enterReadOnlyGroup(code.replace(/ /g, ""));
      if (result.status === "limited") {
        setError(`Too many failed attempts. Please wait ${waitTime(result.retryAfterSeconds)} and try again.`);
      } else if (result.status === "invalid") {
        setError("This code is invalid or expired. Ask the Owner for the current code.");
      } else {
        setCode("");
        if (details) details.open = false;
        router.refresh();
      }
    } catch (cause) {
      console.error("Unable to enter group access:", cause);
      setError("Unable to use Prayer Group Access. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function leave() {
    setPending(true);
    setError("");
    try {
      await leaveReadOnlyGroup();
      router.refresh();
    } catch (cause) {
      console.error("Unable to leave group access:", cause);
      setError("Unable to leave Prayer Group Access. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const form = (
    <>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <label htmlFor="group-code" className="block text-sm font-medium">Group code</label>
        <input
          id="group-code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          inputMode="numeric"
          autoComplete="off"
          pattern="[0-9 ]{16,19}"
          maxLength={19}
          required
          className="w-full max-w-xs rounded-lg border px-3 py-2"
        />
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={pending} className="rounded-lg bg-blue-900 px-4 py-2 text-white disabled:opacity-60">
            {active ? "Switch group" : "View group"}
          </button>
          {active ? (
            <button type="button" disabled={pending} onClick={() => void leave()} className="rounded-lg border px-4 py-2 disabled:opacity-60">
              Leave Prayer Group Access
            </button>
          ) : null}
        </div>
      </form>
    </>
  );

  if (active) {
    return (
      <div className="mt-6 border-t border-[#e5e7df] pt-4">
        <details ref={detailsRef}>
          <summary className="cursor-pointer text-sm font-semibold text-[#315d4d]">
            Switch or leave group
          </summary>
          {form}
        </details>
        {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
      </div>
    );
  }

  return (
    <section className="rounded-2xl bg-white p-6 shadow">
      <h1 className="text-2xl font-bold text-blue-900">Read-only Prayer Group Access</h1>
      <p className="mt-2 text-sm text-gray-600">
        Scan the Owner&apos;s QR code, or enter the 16-digit code below. No account is needed.
      </p>
      {form}
      {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
    </section>
  );
}
