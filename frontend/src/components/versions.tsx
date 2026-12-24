import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useImmer } from "use-immer";
import { timestampDate } from "@bufbuild/protobuf/wkt";
import { VersionsService, type VersionsResponse } from "@pbgen/versions/v1/versions_pb";
import { useClient } from "@/hooks/use-client";
import "./versions.css";

interface CommitGroup {
  commit: string;
  buildTime: Date | undefined;
  instances: Omit<VersionsResponse, "$typeName">[];
  /** 0 = newest build, 1 = oldest build. */
  staleness: number;
  isNewest: boolean;
  isOldest: boolean;
}

export interface VersionsProps {
  /** Application to show instances for. Not used yet. */
  appName: string;
}

const UNKNOWN_COMMIT = "unknown";

function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}

/** Green (newest) through yellow to red (oldest). */
function stalenessColor(staleness: number): string {
  const hue = Math.round(120 * (1 - staleness));
  return `hsl(${hue} 70% 45%)`;
}

function groupByCommit(instances: Omit<VersionsResponse, "$typeName">[]): CommitGroup[] {
  const byCommit = new Map<string, Omit<VersionsResponse, "$typeName">[]>();
  for (const instance of instances) {
    const key = instance.commit || UNKNOWN_COMMIT;
    const list = byCommit.get(key) ?? [];
    list.push(instance);
    byCommit.set(key, list);
  }

  const groups = [...byCommit.entries()].map(([commit, list]) => ({
    commit,
    // Every instance of a commit should share a build time; take the earliest just in case.
    buildTime: list
      .map((i) => i.buildTime && timestampDate(i.buildTime))
      .filter((t): t is Date => t !== undefined)
      .sort((a, b) => a.getTime() - b.getTime())[0],
    instances: list.sort((a, b) => a.hostname.localeCompare(b.hostname)),
  }));

  // Newest first; groups without a build time sink to the bottom (treated as oldest).
  groups.sort(
    (a, b) => (b.buildTime?.getTime() ?? -Infinity) - (a.buildTime?.getTime() ?? -Infinity),
  );

  const times = groups
    .map((g) => g.buildTime?.getTime())
    .filter((t): t is number => t !== undefined);
  const newest = Math.max(...times);
  const oldest = Math.min(...times);
  const span = newest - oldest;

  return groups.map((g, index) => {
    const t = g.buildTime?.getTime();
    let staleness: number;
    if (groups.length === 1) staleness = 0;
    else if (t === undefined) staleness = 1;
    else if (span > 0) staleness = (newest - t) / span;
    else staleness = index / (groups.length - 1);
    return {
      ...g,
      staleness,
      isNewest: groups.length > 1 && index === 0,
      isOldest: groups.length > 1 && index === groups.length - 1,
    };
  });
}

/** Current time, refreshed on an interval so relative ages stay accurate. */
function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function ChainIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

export function Versions({ appName }: VersionsProps) {
  const versionsClient = useClient(VersionsService);
  const now = useNow();
  const [instances, updateInstances] = useImmer<
    Record<string, Omit<VersionsResponse, "$typeName">>
  >({});

  const fetchVersions = useCallback(
    async (signal: AbortSignal) => {
      updateInstances({});
      for await (const version of versionsClient.versions({ appName }, { signal })) {
        updateInstances((draft) => {
          draft[version.hostname] = {
            hostname: version.hostname,
            appName: version.appName,
            commit: version.commit,
            buildTime: version.buildTime,
          };
        });
      }
    },
    [versionsClient, updateInstances, appName],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchVersions(controller.signal).catch((err: unknown) => {
      if (!controller.signal.aborted) console.error(err);
    });
    return () => controller.abort();
  }, [fetchVersions]);

  const groups = useMemo(() => groupByCommit(Object.values(instances)), [instances]);
  const total = Object.keys(instances).length;
  const newestTime = groups[0]?.buildTime;
  const anchorId = `app-${slugify(appName)}`;
  const headingId = `${anchorId}-title`;
  const sectionRef = useRef<HTMLElement>(null);

  // The page renders client-side, so the browser may try to scroll to the hash before this section exists.
  useEffect(() => {
    if (window.location.hash === `#${anchorId}`) sectionRef.current?.scrollIntoView();
  }, [anchorId]);

  return (
    <section ref={sectionRef} id={anchorId} className="versions" aria-labelledby={headingId}>
      <h2 id={headingId} className="versions-title">
        <span className="versions-title-label">App</span>
        {appName}
        <a className="versions-anchor" href={`#${anchorId}`} aria-label={`Link to ${appName}`} title="Link to this app">
          <ChainIcon />
        </a>
      </h2>
      <header className="versions-summary">
        <div>
          <span className="versions-stat">{total}</span> instance{total === 1 ? "" : "s"}
        </div>
        <div>
          <span className="versions-stat">{groups.length}</span> version
          {groups.length === 1 ? "" : "s"}
        </div>
        {groups.length > 1 ? (
          <div className="versions-status versions-status--drift">
            Version drift: instances are running different commits
          </div>
        ) : groups.length === 1 ? (
          <div className="versions-status versions-status--ok">
            All instances are on the same commit
          </div>
        ) : null}
      </header>

      {total === 0 && <p className="versions-empty">Waiting for instances…</p>}

      <ol className="versions-groups">
        {groups.map((group) => {
          const color = stalenessColor(group.staleness);
          const behind =
            group.buildTime && newestTime
              ? newestTime.getTime() - group.buildTime.getTime()
              : undefined;
          return (
            <li
              key={group.commit}
              className={`versions-group${group.isOldest ? " versions-group--oldest" : ""}`}
              style={{ "--age-color": color } as CSSProperties}
            >
              <div className="versions-group-header">
                <span className="versions-swatch" aria-hidden />
                <code title={group.commit}>{group.commit.slice(0, 12)}</code>
                {group.isNewest && (
                  <span className="versions-badge versions-badge--newest">newest</span>
                )}
                {group.isOldest && (
                  <span className="versions-badge versions-badge--oldest">oldest</span>
                )}
                <span className="versions-count">
                  {group.instances.length}/{total} instance{group.instances.length === 1 ? "" : "s"}
                </span>
              </div>
              <div className="versions-group-meta">
                {group.buildTime ? (
                  <>
                    built{" "}
                    <time
                      dateTime={group.buildTime.toISOString()}
                      title={group.buildTime.toLocaleString()}
                    >
                      {formatDuration(now - group.buildTime.getTime())} ago
                    </time>
                    {behind !== undefined && behind > 0 && (
                      <> · {formatDuration(behind)} behind newest</>
                    )}
                  </>
                ) : (
                  "build time unknown"
                )}
              </div>
              <ul className="versions-instances">
                {group.instances.map((instance) => (
                  <li key={instance.hostname} title={instance.appName}>
                    {instance.hostname}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
