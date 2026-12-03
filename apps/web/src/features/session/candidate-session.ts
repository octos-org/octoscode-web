import type {
  RpcNotification,
  SessionHydrateParams,
  SessionHydrateResult,
  SessionOpened,
  SessionOpenParams,
  SessionOpenResult,
} from "@octos-org/octoscode-client/protocol";

export interface CandidateSessionClient {
  connect(): Promise<void>;
  disconnect(): void;
  subscribeNotifications(
    listener: (notification: RpcNotification) => void,
  ): () => void;
  openSession(params: SessionOpenParams): Promise<SessionOpenResult>;
  hydrateSession(params: SessionHydrateParams): Promise<SessionHydrateResult>;
}

export interface CandidateSessionSnapshot<
  Client extends CandidateSessionClient = CandidateSessionClient,
> {
  client: Client;
  opened: SessionOpened;
  hydrated: SessionHydrateResult;
  notifications: readonly RpcNotification[];
}

/**
 * A fully connected and hydrated candidate whose transport is still isolated
 * from the active product Session.
 *
 * `release` transfers transport ownership to the caller. Before release,
 * `dispose` (or aborting the supplied signal) always disconnects the candidate.
 */
export interface PreparedCandidateSession<
  Client extends CandidateSessionClient = CandidateSessionClient,
> {
  release(): CandidateSessionSnapshot<Client>;
  dispose(): void;
}
