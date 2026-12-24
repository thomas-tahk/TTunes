import { Fragment, useCallback, useEffect, useState } from "react";
import type { NowPlaying } from "../../lib/schedule.ts";
import { readLayout, type Layout } from "./layout.ts";
import { SettingsMenu } from "./SettingsMenu.tsx";
import { Drawer, DrawerPanel, type DrawerTab } from "./Drawer.tsx";
import { OwnerPanel, SignInLink, useOwner } from "./OwnerPanel.tsx";
import { Player } from "./Player.tsx";
import { RequestBox } from "./RequestBox.tsx";
import { RequestSettings } from "./RequestSettings.tsx";
import { RequestFeed } from "./RequestFeed.tsx";
import { type Action, useOwnerRequests } from "./useOwnerRequests.ts";
import { type PostedRequest, requestActive, useRequests } from "./useRequests.ts";
import { shouldPoll } from "./timing.ts";
import { useStation } from "./useStation.ts";
import { useWash } from "./useWash.ts";
import { PlayerStage } from "./PlayerStage.tsx";

/** Longer titles get smaller type so the whole title always fits the window. */
function titleSize(title: string) {
  if (title.length <= 22) return "xl";
  if (title.length <= 44) return "l";
  if (title.length <= 80) return "m";
  return "s";
}

function Title({ playing }: { playing: NowPlaying }) {
  const title = playing.current!.title;
  return (
    <div className="titles">
      <p className="label">Now playing</p>
      <h1 data-testid="now-title" className={`title-${titleSize(title)}`}>{title}</h1>
    </div>
  );
}

function UpNext({ playing, requestsOpen }: { playing: NowPlaying; requestsOpen: boolean }) {
  return (
    <p className="up-next">
      <span className="label">Up next</span>
      <b data-testid="next-title">{playing.next?.title ?? "Shuffling the library"}</b>
      {requestsOpen && <span className="request-line">Anyone can request a song.</span>}
    </p>
  );
}

const HINT_KEY = "ttunes.requestHintSeen";
function readFlag() {
  try {
    return localStorage.getItem(HINT_KEY) === "1";
  } catch {
    return false; // storage blocked: the hint still works for this visit
  }
}

/** First-visit tip: gone for good once closed or once the drawer has been opened. */
function useHintDismissed(drawerOpen: boolean): [boolean, () => void] {
  const [gone, setGone] = useState(readFlag);
  const dismiss = useCallback(() => {
    setGone(true);
    try {
      localStorage.setItem(HINT_KEY, "1");
    } catch {
      /* nothing to do: not remembered */
    }
  }, []);
  useEffect(() => {
    if (drawerOpen) dismiss();
  }, [drawerOpen, dismiss]);
  return [gone, dismiss];
}

function IdleFrame({ videoId, text }: { videoId?: string; text: string }) {
  return (
    <>
      <div className="player-frame idle">
        <div className="player-host">{videoId && <img className="idle-art" src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`} alt="" />}</div>
      </div>
      <p className="song-indicator idle">
        <span>{text}</span>
      </p>
    </>
  );
}

function Message({ title, body, action }: { title: string; body?: string; action?: { label: string; run: () => void } }) {
  return (
    <section className="message" role={action ? "alert" : "status"}>
      <h1>{title}</h1>
      {body && <p>{body}</p>}
      {action && (
        <button type="button" className="btn" onClick={action.run}>
          {action.label}
        </button>
      )}
    </section>
  );
}

export function App() {
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>("requests");
  const [layout, setLayout] = useState<Layout>(readLayout);
  const stacked = layout === "stacked";
  const [drawerSlides, setDrawerSlides] = useState(false);
  const toggleDrawer = useCallback(() => {
    setDrawerSlides(true);
    setDrawerOpen((open) => !open);
  }, []);
  const changeLayout = (next: Layout) => {
    setDrawerSlides(false);
    setLayout(next);
  };
  const ownerState = useOwner();
  const owner = ownerState === "owner";
  const [waitingOnRequest, setWaitingOnRequest] = useState(false); // mirrors `mine`, which needs the station's view first
  const { view, serverTime, retry, show } = useStation(shouldPoll({ started, paused, owner, requestActive: waitingOnRequest }));
  const playingNow = view.status === "ready" ? view.playing : null;
  const live = !!playingNow?.current;
  const { feed, mine, afterPost, reloadFeed } = useRequests(playingNow);
  useEffect(() => setWaitingOnRequest(requestActive(mine)), [mine]);
  const [hintGone, dismissHint] = useHintDismissed(drawerOpen);
  useWash(playingNow?.current?.videoId);
  const ownerRequests = useOwnerRequests(owner, playingNow);
  const moderation = { note: ownerRequests.note, kept: ownerRequests.kept, busyId: ownerRequests.busyId, onAct: (id: number, action: Action) => void ownerRequests.moderate(id, action) };

  // The public feed is CDN-cached, so the owner's own box follows the owner's uncached mode.
  const modeFeed = owner ? ownerRequests.feed : feed;
  const boxMode = modeFeed.status === "ready" ? modeFeed.mode : null;
  const posted = async (post?: PostedRequest) => {
    await afterPost(post);
    if (owner) await ownerRequests.reload();
  };

  // The request bar, its drawer and the tip follow the player, Play and title in the DOM on a phone (Side), so Tab follows the picture.
  // Stacked: the same pieces in page flow, the tip right above the request box, every section shown (no tabs).
  const shownTab = stacked ? "all" : drawerTab;
  const drawer = (
      <Drawer label={boxMode === "off" ? "Requests" : "Request a song"} open={drawerOpen && !stacked} owner={owner} tab={shownTab} stacked={stacked} slide={drawerSlides} onTab={setDrawerTab} onToggle={toggleDrawer}>
        <DrawerPanel id="requests" tab={owner ? shownTab : "requests"} owner={owner}>
          <div className="requests">
            {owner && <RequestSettings feed={ownerRequests.feed} onMode={(mode) => void ownerRequests.setMode(mode)} onReload={() => void ownerRequests.reload()} />}
            {owner ? (
              <>
                {/* A new key per visit: each time the owner opens this list, undecided requests lead again. */}
                <RequestFeed key={`${drawerOpen}-${drawerTab}`} feed={ownerRequests.feed} retry={() => void ownerRequests.reload()} moderation={moderation} />
                {boxMode !== "off" && <RequestBox mine={mine} mode={boxMode} owner onPosted={posted} />}
              </>
            ) : (
              <>
                {boxMode !== "off" && <RequestBox mine={mine} mode={boxMode} onPosted={posted} />}
                <RequestFeed feed={feed} retry={() => void reloadFeed()} titled={boxMode !== "off"} />
              </>
            )}
          </div>
        </DrawerPanel>
        {owner && <OwnerPanel playing={playingNow} onPlaying={(playing) => void show(playing)} requests={ownerRequests} tab={shownTab} />}
      </Drawer>
  );
  const showHint = ownerState === "listener" && playingNow?.current && (stacked || !drawerOpen) && boxMode !== "off" && !hintGone;
  const hint = showHint && (
    <div className="hint-bubble" role="region" aria-label="Tip">
      <p>Got a song? Request it here.</p>
      <button type="button" aria-label="Close tip" onClick={dismissHint}>
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );

  const playButton = !started && (
    <button type="button" className="btn play" onClick={() => setStarted(true)}>
      <span aria-hidden="true" className="play-icon" />
      <span className="play-label">Play</span>
    </button>
  );

  // One flat list of keyed siblings: switching layout only reorders them, so nothing unmounts (typed text and focus survive).
  // Play comes right after the player in both layouts, so it is on the first screen before it is pressed (#52).
  // Side: player, Play, titles, request bar + drawer, tip, up next. Stacked: player, Play, titles, up next, tip, requests.
  const parts: Record<string, React.ReactNode> = { requests: drawer, hint };
  let order: string[];
  if (view.status === "loading") {
    parts.message = <Message title="Finding out what's on air." />;
    parts.player = <PlayerStage><IdleFrame text="Tuning in" /></PlayerStage>;
    order = ["player", "message", "requests"];
  } else if (view.status === "error") {
    parts.message = <Message title="Can't reach the station" body="The schedule didn't load. Check your connection." action={{ label: "Try again", run: () => void retry() }} />;
    order = stacked ? ["message", "requests"] : ["player", "message", "requests"]; // Side reserves the empty frame; Stacked keeps the recovery button above the fold
    parts.player = <PlayerStage><IdleFrame text="No signal" /></PlayerStage>;
  } else if (!view.playing.current) {
    parts.message = <Message title="Off air" body="Nothing is in the library yet. Check back soon." action={{ label: "Check again", run: () => void retry() }} />;
    order = stacked ? ["message", "requests"] : ["player", "message", "requests"];
    parts.player = <PlayerStage><IdleFrame text="Off air" /></PlayerStage>;
  } else {
    parts.player = (
      <PlayerStage>
        {started ? <Player playing={view.playing} serverTime={serverTime} onPausedChange={setPaused} /> : <IdleFrame videoId={view.playing.current.videoId} text="Press Play to tune in" />}
      </PlayerStage>
    );
    parts.title = <Title playing={view.playing} />;
    parts.upnext = <UpNext playing={view.playing} requestsOpen={boxMode !== "off"} />;
    parts.play = playButton;
    order = stacked ? ["player", "play", "title", "upnext", "hint", "requests"] : ["player", "play", "title", "requests", "hint", "upnext"];
  }
  const body = order.map((key) => <Fragment key={key}>{parts[key]}</Fragment>);

  return (
    <div className={`shell${drawerOpen && !stacked ? " drawer-open" : ""}`}>
      <header>
        <span className="wordmark">TTunes</span>
        {view.status === "loading" ? (
          <span className="on-air off pending" aria-hidden="true">Off air</span>
        ) : live ? (
          <span className="on-air">
            <i aria-hidden="true" /> Live
          </span>
        ) : (
          <span className="on-air off">Off air</span>
        )}
        {owner && <SignInLink owner />}
        <SettingsMenu layout={layout} onLayout={changeLayout} />
      </header>
      <main>{body}</main>
      <footer>{ownerState === "listener" && <SignInLink owner={false} />}</footer>
    </div>
  );
}
