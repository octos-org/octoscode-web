import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  OctosUiProtocolError,
  type OctosUiClient,
} from "@octos-org/octoscode-client/transport";
import {
  CORE_UI_METHODS,
  isRecord,
  parseConnectorField,
  type ConnectorRequestScope,
} from "@octos-org/octoscode-client/protocol";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./ConnectorFieldPrompt.module.css";

type Field = NonNullable<ReturnType<typeof parseConnectorField>>;
interface Prompt {
  state: "open" | "sending" | "invalid";
  field: Field;
  scope: ConnectorRequestScope;
  respond(value: string | null): void;
}

interface Props {
  client: OctosUiClient;
  profileId: string;
  sessionId: string;
  activeTurnId: string | null;
  currentTurnId(): string | null;
  claimRequest(turnId: string, id: string): boolean;
  composerRef: RefObject<HTMLTextAreaElement | null>;
}

export function ConnectorFieldPrompt({
  client,
  profileId,
  sessionId,
  activeTurnId,
  currentTurnId,
  claimRequest,
  composerRef,
}: Props) {
  const t = useUiText();
  const owner = useRef({ currentTurnId, claimRequest });
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  useLayoutEffect(() => {
    owner.current = { currentTurnId, claimRequest };
  });
  useLayoutEffect(() => {
    const pending = new Map<string, Prompt>();
    let turn: string | null = null;
    let connected = true;
    const publish = () => setPrompts([...pending.values()]);
    const unsubscribeStatus = client.subscribeStatus((status) => {
      if (status === "connected") return;
      connected = false;
      pending.clear();
      publish();
    });
    const unsubscribe = client.subscribeNotifications(({ method, params }) => {
      if (!connected || !isRecord(params)) return;
      if (
        method === CORE_UI_METHODS.TURN_COMPLETED &&
        params.session_id === sessionId &&
        params.turn_id === turn
      ) {
        pending.clear();
        publish();
        return;
      }
      if (
        method !== "mcp/elicitation/requested" &&
        method !== "mcp/elicitation/closed"
      )
        return;
      if (
        params.profile_id !== profileId ||
        params.session_id !== sessionId ||
        typeof params.turn_id !== "string" ||
        !params.turn_id ||
        params.turn_id !== owner.current.currentTurnId() ||
        typeof params.request_id !== "string" ||
        !params.request_id.trim()
      )
        return;
      if (turn !== params.turn_id) {
        turn = params.turn_id;
        pending.clear();
      }
      const id = params.request_id;
      if (method === "mcp/elicitation/closed") {
        if (typeof params.reason !== "string" || !params.reason.trim()) return;
        owner.current.claimRequest(turn, id);
        if (pending.delete(id)) publish();
        return;
      }
      const field = parseConnectorField(params);
      if (!field || !owner.current.claimRequest(turn, id)) return;
      const scope = {
        profile_id: profileId,
        session_id: sessionId,
        turn_id: turn,
        request_id: id,
      };
      const prompt: Prompt = {
        field,
        scope,
        state: "open",
        async respond(value) {
          if (
            !connected ||
            scope.turn_id !== owner.current.currentTurnId() ||
            pending.get(id) !== prompt ||
            prompt.state === "sending"
          )
            return;
          prompt.state = "sending";
          publish();
          setUnconfirmed(null);
          composerRef.current?.focus();
          try {
            await client.respondConnectorField(
              value === null
                ? { ...scope, action: "cancel" }
                : {
                    ...scope,
                    action: "accept",
                    content: { [field.name]: value },
                  },
            );
          } catch (error) {
            if (
              !connected ||
              scope.turn_id !== owner.current.currentTurnId() ||
              pending.get(id) !== prompt
            )
              return;
            if (
              error instanceof OctosUiProtocolError &&
              error.code === -32602
            ) {
              prompt.state = "invalid";
              publish();
              return;
            }
            setUnconfirmed(scope.turn_id);
          }
          if (pending.get(id) === prompt) {
            pending.delete(id);
            publish();
          }
        },
      };
      pending.set(id, prompt);
      publish();
    });
    return () => {
      unsubscribe();
      unsubscribeStatus();
      // A retained session can keep the original socket alive after navigation.
      // Release its outstanding handles with no field content on that socket.
      if (connected && client.status === "connected") {
        for (const { scope, state } of pending.values()) {
          if (state === "sending") continue;
          void client
            .respondConnectorField({ ...scope, action: "cancel" })
            .catch(() => {});
        }
      }
      connected = false;
      pending.clear();
    };
  }, [client, profileId, sessionId, composerRef]);

  const prompt = prompts.find((item) => item.scope.turn_id === activeTurnId);
  return (
    <>
      {prompt && (
        <FieldForm key={JSON.stringify(prompt.scope)} prompt={prompt} />
      )}
      {unconfirmed && unconfirmed === activeTurnId && (
        <p role="alert">
          {t("The connector response could not be confirmed.")}
        </p>
      )}
    </>
  );
}

function FieldForm({ prompt }: { prompt: Prompt }) {
  const t = useUiText();
  const [value, setValue] = useState("");
  const fieldRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const messageId = useId();
  const invalid = prompt.state === "invalid";
  const sending = prompt.state === "sending";
  useLayoutEffect(() => {
    if (prompt.state !== "sending") fieldRef.current?.focus();
  }, [prompt.state]);
  return (
    <form
      className={styles.form}
      aria-labelledby={titleId}
      onSubmit={(event) => {
        event.preventDefault();
        if (value.trim()) prompt.respond(value);
      }}
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          !event.nativeEvent.isComposing &&
          event.keyCode !== 229
        ) {
          event.preventDefault();
          event.stopPropagation();
          prompt.respond(null);
        }
      }}
    >
      <strong id={titleId}>
        {t("{connector} needs a response", {
          connector: prompt.field.connector,
        })}
      </strong>
      <p id={messageId}>{prompt.field.message}</p>
      <label>
        {prompt.field.title}
        <input
          ref={fieldRef}
          disabled={sending}
          autoComplete="off"
          required
          type="text"
          value={value}
          aria-describedby={messageId}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      {invalid && (
        <p role="alert">
          {t("The connector could not accept this value. Edit it or cancel.")}
        </p>
      )}
      <div className={styles.actions}>
        <button
          type="button"
          className="button button-sm"
          disabled={sending}
          onClick={() => prompt.respond(null)}
        >
          {t("Cancel")}
        </button>
        <button
          type="submit"
          className="button button-sm button-primary"
          disabled={!value.trim() || sending}
        >
          {t("Send")}
        </button>
      </div>
    </form>
  );
}
