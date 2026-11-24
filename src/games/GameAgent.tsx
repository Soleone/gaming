import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Gamepad2,
  ImageOff,
  PenLine,
  RotateCcw,
  Save,
} from "lucide-react";
import { z } from "zod";
import {
  AgentModelFields,
  AgentPanel,
  type AgentReferences,
  type AgentTool,
} from "@/components/soleone/agent";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSidebar } from "@/components/ui/sidebar";
import { CoverDialogContent, CoverTile } from "@/components/variants/CoverChoice";
import { agentSnapshotSchema, type AgentRequest, type AgentSnapshot } from "./agent-protocol";
import { researchTarget } from "./collection";
import type { GameDraft } from "./draft";
import { releaseLabel, type Game } from "./model";
import { researchProposalSchema, type ResearchProposal } from "./research";

async function responseJson(response: Response): Promise<unknown> {
  const data: unknown = await response.json();
  if (!response.ok) {
    const parsed = z.object({ error: z.string() }).safeParse(data);
    throw new Error(parsed.success ? parsed.data.error : "The agent request failed. Try again.");
  }
  return data;
}

// Tiles crop to the calendar's 16:9 card; the large preview shows the whole image.
function CoverImage({
  src,
  alt = "",
  whole = false,
}: {
  src: string;
  alt?: string;
  whole?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <span className="flex aspect-video w-full items-center justify-center rounded-md bg-muted text-muted-foreground">
      <ImageOff aria-label="Preview unavailable" />
    </span>
  ) : (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      className={
        whole
          ? "max-h-[70svh] w-full rounded-md object-contain"
          : "aspect-video w-full rounded-md bg-muted object-cover"
      }
      onError={() => setFailed(true)}
    />
  );
}

// Selecting "current" leaves the game's cover as it is.
export function ProposalCard({
  proposal,
  current,
  action,
  description,
  note,
  locked,
  onSave,
  onEdit,
}: {
  proposal: ResearchProposal;
  current: string | null;
  action: string;
  description: string;
  note: string | undefined;
  locked: boolean;
  onSave: (cover: number | null) => void;
  onEdit: (cover: number | null) => void;
}) {
  const options = [
    ...(current ? [{ key: "current", src: current, label: "Current cover" }] : []),
    ...proposal.covers.map((candidate, index) => ({
      key: String(index),
      src: candidate.url,
      label: candidate.label,
    })),
  ];
  const [selected, setSelected] = useState(options[0]?.key);
  const [viewing, setViewing] = useState<number | null>(null);
  const cover = selected === undefined || selected === "current" ? null : Number(selected);
  const shown = viewing === null ? undefined : options[viewing];
  const flip = (step: number) =>
    setViewing((index) =>
      index === null ? null : (index + step + options.length) % options.length,
    );
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{proposal.title}</CardTitle>
        <CardDescription>{proposal.summary}</CardDescription>
        <CardAction>
          <Badge variant="secondary">{releaseLabel(proposal.release)}</Badge>
        </CardAction>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-3">
          {proposal.covers.length > 0 && (
            <ul aria-label="Cover" className="grid grid-cols-2 gap-2">
              {options.map((option, index) => (
                <li key={option.key} className="flex min-w-0">
                  <CoverTile
                    selected={selected === option.key}
                    className="w-full"
                    aria-label={`Preview ${option.label}`}
                    onClick={() => setViewing(index)}
                  >
                    <CoverImage src={option.src} />
                    <span className="truncate">{option.label}</span>
                  </CoverTile>
                </li>
              ))}
            </ul>
          )}
          <Dialog open={shown !== undefined} onOpenChange={(open) => !open && setViewing(null)}>
            {shown && (
              <CoverDialogContent>
                <DialogHeader>
                  <DialogTitle>{shown.label}</DialogTitle>
                  <DialogDescription>
                    {proposal.title} · {viewing! + 1} of {options.length}
                  </DialogDescription>
                </DialogHeader>
                <CoverImage key={shown.src} src={shown.src} alt={shown.label} whole />
                <DialogFooter>
                  {options.length > 1 && (
                    <div className="flex gap-2 sm:mr-auto">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label="Previous cover"
                        onClick={() => flip(-1)}
                      >
                        <ChevronLeft />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label="Next cover"
                        onClick={() => flip(1)}
                      >
                        <ChevronRight />
                      </Button>
                    </div>
                  )}
                  <Button
                    type="button"
                    disabled={locked || selected === shown.key}
                    onClick={() => {
                      setSelected(shown.key);
                      setViewing(null);
                    }}
                  >
                    <Check data-icon="inline-start" />
                    {selected === shown.key ? "Selected" : "Use this cover"}
                  </Button>
                </DialogFooter>
              </CoverDialogContent>
            )}
          </Dialog>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" disabled={locked} onClick={() => onSave(cover)}>
              <Save data-icon="inline-start" />
              {action}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={locked}
              onClick={() => onEdit(cover)}
            >
              <PenLine data-icon="inline-start" />
              Review in form
            </Button>
            <Button
              variant="link"
              size="sm"
              nativeButton={false}
              render={<a href={proposal.source} target="_blank" rel="noopener noreferrer" />}
            >
              <ExternalLink data-icon="inline-start" />
              Source
            </Button>
          </div>
          <p role="status" className="text-xs text-muted-foreground">
            {note ?? description}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

export function GameAgent({
  draft,
  games,
  prompt,
  onPromptChange,
  disabled,
  onSave,
  onEdit,
  onOpenGame,
}: {
  draft: GameDraft | null;
  games: Game[];
  prompt: string;
  onPromptChange: Dispatch<SetStateAction<string>>;
  disabled: boolean;
  onSave: (proposal: ResearchProposal, cover?: string) => Promise<void>;
  onEdit: (
    proposal: ResearchProposal,
    cover: string | undefined,
    draftId: string | null,
  ) => boolean;
  onOpenGame: (id: string) => void;
}) {
  const { isMobile, open: dockOpen, openMobile, setOpenMobile } = useSidebar();
  const visible = isMobile ? openMobile : dockOpen;
  const [connection, setConnection] = useState<{
    token: string;
    id: number;
    signal: AbortSignal;
  } | null>(null);
  const [snapshot, setSnapshot] = useState<AgentSnapshot | null>(null);
  const [error, setError] = useState("");
  const [connectionError, setConnectionError] = useState("");
  const [pending, setPending] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const epoch = useRef(0);
  const retry = useRef<{ text: string; id: string } | null>(null);
  // Polling pauses while nobody can see the dock and no work is running.
  const watching = useRef(visible);
  const resume = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    watching.current = visible;
    if (visible && document.visibilityState === "visible") resume.current?.();
  }, [visible]);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const wake = () => {
      if (watching.current && document.visibilityState === "visible") resume.current?.();
    };
    document.addEventListener("visibilitychange", wake);
    async function open() {
      try {
        const session = z
          .object({ token: z.string() })
          .parse(await responseJson(await fetch("/__dev/agent", { signal: controller.signal })));
        const opened = agentSnapshotSchema.parse(
          await responseJson(
            await fetch("/__dev/agent", {
              method: "POST",
              signal: controller.signal,
              headers: { "Content-Type": "application/json", "X-Gaming-Agent": session.token },
              body: JSON.stringify({ action: "open", key: "collection" }),
            }),
          ),
        );
        setConnection({
          token: session.token,
          id: opened.conversationId,
          signal: controller.signal,
        });
        setSnapshot(opened);
        function schedule(busy: boolean) {
          if (controller.signal.aborted) return;
          const seen = watching.current && document.visibilityState === "visible";
          if (busy || seen) timer = setTimeout(poll, busy && seen ? 600 : 2500);
          else
            resume.current = () => {
              resume.current = null;
              void poll();
            };
        }
        async function poll() {
          const started = epoch.current;
          try {
            const current = agentSnapshotSchema.parse(
              await responseJson(
                await fetch(`/__dev/agent?conversationId=${opened.conversationId}`, {
                  headers: { "X-Gaming-Agent": session.token },
                  signal: controller.signal,
                }),
              ),
            );
            // Keep the previous object when nothing changed so an idle poll renders nothing.
            const serialized = JSON.stringify(current);
            if (started === epoch.current)
              setSnapshot((previous) =>
                JSON.stringify(previous) === serialized ? previous : current,
              );
            setConnectionError("");
            schedule(current.busy);
          } catch (error) {
            if (!controller.signal.aborted) {
              setConnectionError(
                error instanceof Error
                  ? error.message
                  : "Connection lost. Reopen the agent to retry.",
              );
              timer = setTimeout(poll, 5000);
            }
          }
        }
        schedule(opened.busy);
      } catch (error) {
        if (!controller.signal.aborted)
          setConnectionError(
            error instanceof Error
              ? error.message
              : "Could not open the agent. Close and reopen it to retry.",
          );
      }
    }
    void open();
    return () => {
      controller.abort();
      clearTimeout(timer);
      resume.current = null;
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);

  async function execute(request: AgentRequest) {
    if (!connection) throw new Error("The agent is still connecting. Reopen it if this persists.");
    epoch.current++;
    const result = await responseJson(
      await fetch("/__dev/agent", {
        method: "POST",
        signal: connection.signal,
        headers: { "Content-Type": "application/json", "X-Gaming-Agent": connection.token },
        body: JSON.stringify(request),
      }),
    );
    // Polls started during admission must not overwrite the completed action either.
    epoch.current++;
    return result;
  }

  async function action(request: AgentRequest) {
    setPending(true);
    setError("");
    try {
      setSnapshot(agentSnapshotSchema.parse(await execute(request)));
      return true;
    } catch (error) {
      if (!connection?.signal.aborted)
        setError(error instanceof Error ? error.message : "The agent request failed. Try again.");
      return false;
    } finally {
      setPending(false);
    }
  }

  // Covers download only once a proposal is saved or opened, never while previewing.
  async function download(toolId: string, index: number | null) {
    if (index === null || !connection) return undefined;
    return z
      .object({ cover: z.string().regex(/^\/covers\/[a-zA-Z0-9._-]+\.webp$/) })
      .parse(await execute({ action: "cover", conversationId: connection.id, toolId, index }))
      .cover;
  }

  async function run(toolId: string, work: () => Promise<string>) {
    if (!connection || pending || disabled) return;
    setPending(true);
    setError("");
    try {
      const note = await work();
      setNotes((current) => ({ ...current, [toolId]: note }));
    } catch (error) {
      if (!connection.signal.aborted)
        setError(
          error instanceof Error ? error.message : "Could not save the proposal. Try again.",
        );
    } finally {
      setPending(false);
    }
  }

  function renderProposal(tool: AgentTool) {
    if (tool.name !== "propose_game" || tool.status !== "complete") return undefined;
    const parsed = researchProposalSchema.safeParse(
      tool.data && typeof tool.data === "object" && "proposal" in tool.data
        ? tool.data.proposal
        : undefined,
    );
    if (!parsed.success) return undefined;
    const proposal = parsed.data;
    const target = researchTarget(games, proposal.title, draft);
    const existing =
      target.kind === "game"
        ? target.game
        : target.kind === "draft"
          ? games.find((game) => game.id === draft?.id)
          : undefined;
    return (
      <ProposalCard
        key={tool.id}
        proposal={proposal}
        current={
          (target.kind === "draft"
            ? draft?.cover
            : target.kind === "game"
              ? target.game.cover
              : null) || null
        }
        action={existing ? `Update ${existing.title}` : "Add to collection"}
        description={
          target.kind === "draft"
            ? "Saves the open form with these facts and the chosen cover."
            : existing
              ? "Updates title, release, source, and the chosen cover. Hype, play status, and reviews stay."
              : "Adds a new game with the chosen cover. Rate it later in the editor."
        }
        note={notes[tool.id]}
        locked={disabled || pending || Boolean(snapshot?.busy)}
        onSave={(index) =>
          void run(tool.id, async () => {
            await onSave(proposal, await download(tool.id, index));
            return "Saved to games.json.";
          })
        }
        onEdit={(index) => {
          const draftId = draft?.id ?? null;
          void run(tool.id, async () => {
            if (!onEdit(proposal, await download(tool.id, index), draftId))
              return "The open game changed while the cover downloaded. Choose Review in form again.";
            if (isMobile) setOpenMobile(false);
            return "Opened in the form. Review it, then Save game.";
          });
        }}
      />
    );
  }

  const choice = snapshot?.models.find((model) => model.id === snapshot.model);
  const locked = !connection || disabled || pending || Boolean(snapshot?.busy);
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 break-all text-xs text-muted-foreground">
          {snapshot
            ? draft
              ? `Editing ${draft.title || "new game"}`
              : "No game draft open"
            : connectionError
              ? "Local agent unavailable"
              : "Connecting to Pi…"}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={!connection || pending || snapshot?.busy || disabled}
          onClick={() => {
            if (
              connection &&
              window.confirm("Start a new conversation? This does not change the game form.")
            ) {
              void action({ action: "reset", conversationId: connection.id });
            }
          }}
        >
          <RotateCcw data-icon="inline-start" />
          New conversation
        </Button>
      </div>
      <AgentPanel
        messages={snapshot?.messages ?? []}
        prompt={prompt}
        onPromptChange={onPromptChange}
        busy={Boolean(snapshot?.busy || pending)}
        disabled={!connection || disabled || pending}
        error={error || connectionError || snapshot?.error}
        emptyTitle="Research games"
        emptyDescription="Find release information and artwork, then save it to your collection in one step."
        placeholder={
          draft?.title
            ? `Find release information and a cover for ${draft.title}`
            : "Which game would you like to add?"
        }
        renderTool={renderProposal}
        model={
          choice && snapshot ? { name: choice.name, thinking: snapshot.thinkingLevel } : undefined
        }
        contextTokens={snapshot?.contextTokens}
        modelPicker={
          snapshot && choice ? (
            <div className="grid min-w-0 grid-cols-1 gap-3">
              <AgentModelFields
                disabled={locked}
                models={[
                  ...snapshot.models.map((model) => ({
                    id: model.id,
                    label: `${model.name} · ${model.id.split("/")[0]}`,
                    thinkingLevels: model.thinkingLevels,
                    thinking: model.defaultThinking,
                  })),
                  ...snapshot.unavailableModels.map((id) => ({
                    id: `unavailable:${id}`,
                    label: `${id} (unavailable)`,
                    thinkingLevels: [],
                    thinking: "",
                    disabled: true,
                  })),
                ]}
                model={snapshot.model}
                thinking={snapshot.thinkingLevel}
                onChange={(model, level) => {
                  const selected = snapshot.models.find((candidate) => candidate.id === model);
                  const thinkingLevel = selected?.thinkingLevels.find(
                    (candidate) => candidate === level,
                  );
                  if (connection && thinkingLevel)
                    void action({
                      action: "configure",
                      conversationId: connection.id,
                      model,
                      thinkingLevel,
                    });
                }}
              />
              {snapshot.unavailableModels.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Unavailable models need a Pi login or a provider extension.
                </p>
              )}
            </div>
          ) : undefined
        }
        suggestions={
          draft
            ? [`Find release information and a cover for ${draft.title || "this game"}`]
            : ["Which games come out next month?", "Add Hades II to my collection"]
        }
        onSend={async (text) => {
          if (!connection || pending || disabled) return false;
          if (retry.current?.text !== text) retry.current = { text, id: crypto.randomUUID() };
          const accepted = await action({
            action: "send",
            conversationId: connection.id,
            requestId: retry.current.id,
            text,
            draft: draft
              ? {
                  title: draft.title,
                  release: `${draft.precision}: ${draft.year}/${draft.month}/${draft.day}; quarter ${draft.quarter}`,
                  source: draft.source,
                }
              : null,
            collection: games.map(({ id, title }) => ({ id, title })),
          });
          if (accepted) retry.current = null;
          return accepted;
        }}
        references={gameReferences(games, onOpenGame)}
        onStop={() => {
          if (connection && !pending)
            void action({ action: "stop", conversationId: connection.id });
        }}
      />
      <p className="text-xs text-muted-foreground">
        Runs on this computer using your Pi account. Research uses the internet. Downloaded artwork
        keeps its original ownership.
      </p>
    </div>
  );
}

/** The `gaming:game/<id>` links the agent writes, as chips that open the game. */
function gameReferences(games: Game[], open: (id: string) => void): AgentReferences {
  return (href) => {
    const id = href.match(/^gaming:game\/([a-z0-9-]+)$/)?.[1];
    const game = games.find((each) => each.id === id);
    if (!game) return undefined;
    return {
      title: `${game.title} · ${releaseLabel(game.release)}`,
      icon: <Gamepad2 />,
      onOpen: () => open(game.id),
    };
  };
}
