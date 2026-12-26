import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTransitionNavigate } from "../useViewTransition.js";
import { FieldLabel } from "../components/FilterControls.js";
import { Icon } from "../components/Icon.js";
import { LocationPicker, type LocationStatus } from "../components/LocationPicker";
import { searchArea } from "../components/filterLabels.js";
import { isCompleteCode, sessionCodeFrom } from "@wherever/shared";
import type { SessionFilters } from "@wherever/shared";
import { LandingPreview } from "../components/LandingPreview.js";
import { Modal } from "../components/Modal.js";
import { ScanQr } from "../components/ScanQr.js";
import { qrScanSupported } from "../qrScan.js";
import { createSession, rememberName, recallName, DEFAULT_FILTERS } from "../api.js";

const inputClass =
  "w-full rounded-2xl bg-black/40 border border-white/10 px-4 py-3 text-lg outline-none focus:border-ember transition-colors";

const steps = [
  {
    icon: "group",
    title: "Gather the hungry",
    copy: "Share a room link or code. Everyone gets the same places.",
  },
  {
    icon: "deck",
    title: "Pick your favorites",
    copy: "A yes earns one point. You get one double-point super-like and one veto to take a place out.",
  },
  {
    icon: "bowl",
    title: "Go eat something",
    copy: "The top score wins. Send the plan to your friends and get directions.",
  },
] as const;

function CreateForm({ openRoom }: { openRoom: (code: string) => void }) {
  const [name, setName] = useState(recallName);
  const [filters, setFilters] = useState<SessionFilters>(DEFAULT_FILTERS);
  const [locationStatus, setLocationStatus] = useState<LocationStatus>("idle");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  const createRequest = useRef<AbortController | null>(null);
  const attempt = useRef<{ name: string; filters: SessionFilters; clientId: string } | null>(null);
  useLayoutEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      createRequest.current?.abort();
    };
  }, []);

  const usingExplicitCenter = Boolean(filters.area) || (filters.lat != null && filters.lng != null);
  const canCreate = Boolean(name.trim()) && !busy && locationStatus === "idle";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canCreate || createRequest.current) return;
    setBusy(true);
    setError(null);
    try {
      rememberName(name.trim());
      const controller = new AbortController();
      createRequest.current = controller;
      // An interrupted response can hide an already-created room. Reuse its seat for the same submission.
      if (!attempt.current || attempt.current.name !== name.trim() || attempt.current.filters !== filters) {
        attempt.current = { name: name.trim(), filters, clientId: crypto.randomUUID() };
      }
      const code = await createSession(
        name.trim(),
        {
          ...filters,
          ...(usingExplicitCenter ? {} : { locationLabel: "New York City" }),
        },
        controller.signal,
        attempt.current.clientId,
      );
      if (alive.current) openRoom(code);
    } catch (err) {
      if (!alive.current) return;
      createRequest.current = null;
      setError(err instanceof Error ? err.message : "Couldn’t create the room. Try again.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <label className="flex flex-col gap-2">
        <FieldLabel>Your name</FieldLabel>
        <input
          className={inputClass}
          aria-label="Your name"
          name="displayName"
          placeholder="e.g. Alex…"
          value={name}
          maxLength={24}
          autoComplete="name"
          onChange={(e) => setName(e.target.value)}
          autoFocus={window.matchMedia("(pointer: fine)").matches}
        />
      </label>
      {/* Location only. Everything else is set in the lobby, where the group can see it and where
          somebody is waiting for people to join anyway. */}
      <fieldset disabled={busy} className="min-w-0">
        <LocationPicker filters={filters} onChange={setFilters} onLocationStatusChange={setLocationStatus} />
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-flare">
          {error}
        </p>
      )}
      {locationStatus === "idle" && (
        <p className="rounded-xl bg-white/5 px-3 py-2 text-sm text-muted" role="status">
          Search area: <strong className="font-semibold text-cream">{searchArea(filters)}</strong>
          {!usingExplicitCenter && (
            <span className="block text-xs">Choose Near me or search to change it.</span>
          )}
        </p>
      )}
      <button
        type="submit"
        disabled={!canCreate}
        className="rounded-2xl bg-ember px-6 py-3 text-lg font-semibold text-ink disabled:opacity-50 hover:brightness-110 transition"
      >
        {busy ? "Creating room…" : locationStatus === "searching" ? "Finding an area…" : "Create room"}
      </button>
    </form>
  );
}

function JoinForm({ openRoom, initialCode }: { openRoom: (code: string) => void; initialCode: string }) {
  const [name, setName] = useState(recallName);
  const [code, setCode] = useState(initialCode);
  const [scanning, setScanning] = useState(false);
  /* Asked once, on mount. The answer needs a promise, and a button that appears three seconds late is
     worse than one that was never offered. */
  const [canScan, setCanScan] = useState(false);
  useEffect(() => {
    let alive = true;
    void qrScanSupported().then((ok) => {
      if (alive) setCanScan(ok);
    });
    return () => {
      alive = false;
    };
  }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !isCompleteCode(code)) return;
    rememberName(name.trim());
    openRoom(code);
  }

  /* The name still has to be filled in, so a scan fills the code and stops rather than jumping into
     the room. Scanning is the tedious half; typing your own name is not. */
  function scanned(raw: string) {
    setScanning(false);
    setCode(sessionCodeFrom(raw));
  }

  if (scanning) return <ScanQr onCode={scanned} onClose={() => setScanning(false)} />;

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label className="flex flex-col gap-2">
        <FieldLabel>Your name</FieldLabel>
        <input
          className={inputClass}
          aria-label="Your name"
          name="displayName"
          placeholder="e.g. Alex…"
          value={name}
          maxLength={24}
          autoComplete="name"
          onChange={(e) => setName(e.target.value)}
          autoFocus={(!initialCode || !name.trim()) && window.matchMedia("(pointer: fine)").matches}
        />
      </label>
      {/* No maxLength: a pasted invite link has to arrive whole for the parser to find the code in it. */}
      <label className="flex flex-col gap-2">
        <FieldLabel>Room code</FieldLabel>
        <input
          className={`${inputClass} tracking-[0.4em] uppercase`}
          aria-label="Room code"
          name="code"
          placeholder="e.g. ABCDEF…"
          // Not a field any password manager or address book has a value for.
          autoComplete="off"
          value={code}
          inputMode="text"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          autoFocus={Boolean(initialCode && name.trim()) && window.matchMedia("(pointer: fine)").matches}
          onChange={(e) => setCode(sessionCodeFrom(e.target.value))}
        />
      </label>
      <button
        type="submit"
        disabled={!name.trim() || !isCompleteCode(code)}
        className="rounded-2xl border border-white/15 px-6 py-3 text-lg font-semibold disabled:opacity-50 hover:bg-white/5 transition"
      >
        Join room
      </button>
      {canScan ? (
        <button
          type="button"
          onClick={() => setScanning(true)}
          className="text-sm text-muted transition hover:text-cream"
        >
          Scan a QR code
        </button>
      ) : null}
    </form>
  );
}

export default function Landing({ needsRoomReload }: { needsRoomReload: () => boolean }) {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const go = useTransitionNavigate();
  const modal = params.has("new") ? "create" : params.has("join") ? "join" : null;
  const initialCode = typeof state?.inviteCode === "string" ? sessionCodeFrom(state.inviteCode) : "";
  function openRoom(code: string) {
    const invite = `/s/${code}`;
    // A browser can remember a failed module download until the next document load.
    if (needsRoomReload()) window.location.assign(invite);
    else go(invite);
  }

  function setModal(next: "create" | "join" | null) {
    if (next === null && state?.landingDialog === true) {
      void navigate(-1);
      return;
    }
    const updated = new URLSearchParams(params);
    updated.delete("new");
    updated.delete("join");
    if (next) updated.set(next === "create" ? "new" : "join", "1");
    setParams(updated, {
      replace: next === null,
      preventScrollReset: true,
      state: { landingDialog: next !== null },
    });
  }

  return (
    <main id="main-content" tabIndex={-1} className="landing">
      <div className="landing-hero">
        <section className="landing-intro">
          <h1>
            Big appetites.
            <br />
            Tiny{" "}
            <span className="opinion">
              opinions.
              <svg viewBox="0 0 284 21" preserveAspectRatio="none" aria-hidden>
                <path
                  d="M4 16Q86 -2 279 8Q202 8 107 18"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                  stroke="currentColor"
                />
              </svg>
            </span>
          </h1>
          <p className="landing-description">
            Swipe on nearby restaurants with friends. The place with the most points wins.
          </p>
          <div className="landing-actions">
            <button
              type="button"
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                setModal("create");
              }}
              className="landing-start"
            >
              <Icon name="plus" size={20} /> Create a room
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                setModal("join");
              }}
              className="landing-join"
            >
              <Icon name="join" size={18} /> Join with a code
            </button>
          </div>
          <p className="landing-footnote">No account needed. Just a name.</p>
        </section>
        <section className="example-stack" aria-label="Interactive example of restaurant voting">
          <LandingPreview suspended={modal !== null} />
        </section>
      </div>
      <section id="how" tabIndex={-1} className="landing-how" aria-label="How it works">
        {steps.map(({ icon, title, copy }) => (
          <div key={icon} className="how-step">
            <Icon name={icon} size={30} />
            <div>
              <h2>{title}</h2>
              <p>{copy}</p>
            </div>
          </div>
        ))}
      </section>

      {modal === "create" && (
        <Modal title="Create a room" onClose={() => setModal(null)}>
          <CreateForm openRoom={openRoom} />
        </Modal>
      )}
      {modal === "join" && (
        <Modal title="Join a room" onClose={() => setModal(null)}>
          <JoinForm openRoom={openRoom} initialCode={initialCode} />
        </Modal>
      )}
    </main>
  );
}
