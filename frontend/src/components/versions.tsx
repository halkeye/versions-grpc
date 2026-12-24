import { useCallback, useEffect } from "react";
import { GreetService } from "@pbgen/greet/v1/greet_pb";
import { useImmer } from "use-immer";
import { createClient } from "@connectrpc/connect";
import { createConnectTransport } from "@connectrpc/connect-web";
import type { Timestamp } from "@bufbuild/protobuf/wkt/google/protobuf/timestamp_pb.js";

class ServerInfo {
  public sha: string = "";
  public time: Timestamp | undefined;
}

const transport = createConnectTransport({
  baseUrl: window.location.origin,
});
const greetClient = createClient(GreetService, transport);

export function Versions() {
  const [versions, updateVersions] = useImmer({} as Record<string, ServerInfo>);

  const fetchVersions = useCallback(
    async (signal: AbortSignal) => {
      console.log("do work");
      updateVersions({});
      for await (const version of greetClient.versions({}, { signal: signal })) {
        updateVersions((versions) => {
          versions[version.hostname] = {
            sha: version.commit,
            time: version.buildTime,
          };
        });
      }
    },
    [updateVersions],
  );
  useEffect(() => {
    console.log("use effect");
    const controller = new AbortController();
    fetchVersions(controller.signal).catch(console.error);
    return () => controller.abort();
  }, [fetchVersions]);

  return (
    <section>
      <pre>{JSON.stringify(versions, null, 2)}</pre>
    </section>
  );
}
