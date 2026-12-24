import { useEffect, useRef, useState } from "react";
import { type Moderation, ModerationActions } from "./ModerationActions.tsx";
import { minutes } from "./ownerFetch.ts";
import type { Action } from "./useOwnerRequests.ts";
import type { FeedItem, FeedState, Mode, RequestStatus } from "./useRequests.ts";

const MODE_LABEL: Record<Mode, string> = { open: "Open", approve: "Approval on", off: "Requests off" };
const STATUS_LABEL: Record<RequestStatus, string> = {
  waiting: "Waiting for approval",
  queued: "Coming up",
  playing: "Playing now",
  played: "Played",
  expired: "Expired",
  denied: "Denied",
};

/** Owner view: requests waiting for a decision lead; order is otherwise kept.
 *  One decided while this list is open keeps its place, so the next one to decide stays beside it.
 *  Coming back to the browser tab starts over: Stacked never closes the list, so that is its only "reopen". */
function useWaitingFirst(items: FeedItem[]) {
  const led = useRef(new Set<number>());
  const [, reorder] = useState(0);
  useEffect(() => {
    const startOver = () => {
      if (document.hidden) return;
      led.current.clear();
      reorder((n) => n + 1);
    };
    document.addEventListener("visibilitychange", startOver);
    return () => document.removeEventListener("visibilitychange", startOver);
  }, []);
  for (const item of items) if (item.status === "waiting") led.current.add(item.id);
  return [...items.filter((i) => led.current.has(i.id)), ...items.filter((i) => !led.current.has(i.id))];
}

function Row({ item, moderation }: { item: FeedItem; moderation?: Moderation }) {
  const li = useRef<HTMLLIElement>(null);
  const acted = useRef(false);
  const busyId = moderation?.busyId ?? null;
  // When a tap settles, the pressed button may be gone (approve, deny, keep): put focus on the row, but only if it fell to the page.
  // Always forget the tap here, so a later status change can never move focus.
  useEffect(() => {
    if (busyId !== null || !acted.current) return;
    acted.current = false;
    const active = document.activeElement;
    if (li.current && (!active || active === document.body)) li.current.focus();
  }, [busyId]);
  const tracked = moderation && { ...moderation, onAct: (id: number, action: Action) => { acted.current = true; moderation.onAct(id, action); } };
  return (
    <li className="feed-row" data-testid="feed-row" ref={li} tabIndex={moderation ? -1 : undefined}>
      <img src={item.thumbnail} alt="" width={64} height={36} loading="lazy" />
      <div className="feed-body">
        <p className="feed-name">{item.name}</p>
        <p className="feed-title">{item.title} <span className="feed-len">{minutes(item.durationSec)}</span></p>
        {item.dedication && <p className="feed-dedication">{item.dedication}</p>}
      </div>
      <span className={`chip status-${item.status}`}>{STATUS_LABEL[item.status]}</span>
      {tracked && <ModerationActions item={item} moderation={tracked} />}
    </li>
  );
}

/** `titled` false: the drawer heading already reads "Requests" (listener, requests off), so the list drops its own. */
export function RequestFeed({ feed, retry, moderation, titled = true }: { feed: FeedState; retry: () => void; moderation?: Moderation; titled?: boolean }) {
  const requests = feed.status === "ready" ? feed.requests : [];
  const ownerOrder = useWaitingFirst(requests);
  return (
    <section className="feed" aria-labelledby={moderation ? "request-settings-h" : titled ? "feed-h" : "drawer-h"}>
      {/* The owner's settings block above already names this list and shows the mode. */}
      {!moderation && (
        <div className="feed-head">
          {titled ? <h3 id="feed-h">Requests</h3> : <span />}
          {feed.status === "ready" && <span className={`chip mode-${feed.mode}`} data-testid="mode-chip">{MODE_LABEL[feed.mode]}</span>}
        </div>
      )}
      {moderation?.note && (
        <p className={moderation.note.error ? "owner-error" : "owner-done"} role="status" data-testid="mod-note">
          {moderation.note.text}
        </p>
      )}
      {feed.status === "loading" && <p className="feed-note" role="status">Loading requests…</p>}
      {feed.status === "error" && (
        <div role="alert" className="feed-note">
          <p>The requests didn't load.</p>
          <button type="button" className="btn small ghost" onClick={retry}>Try again</button>
        </div>
      )}
      {feed.status === "ready" && requests.length === 0 && <p className="feed-note">No requests yet. Be the first.</p>}
      {requests.length > 0 && (
        <ul className="feed-list" data-testid="feed">
          {(moderation ? ownerOrder : requests).map((item) => <Row key={item.id} item={item} moderation={moderation} />)}
        </ul>
      )}
    </section>
  );
}
