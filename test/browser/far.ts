// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// A server as if it were far. Chrome's own slow network leaves WebSockets as fast as ever, and what
// is sent would show before its answer came.
import { type AddressInfo, connect, createServer, type Socket } from "node:net";

/** Another address of the server at `port`, where a question and its answer take `roundTrip` ms. */
export const farFrom = async (port: number, roundTrip: number) => {
  const sockets = new Set<Socket>();
  const late = (from: Socket, to: Socket) => {
    const after = (work: () => void) => setTimeout(work, roundTrip / 2);
    sockets.add(from);
    from.on("data", (bytes) => after(() => to.writable && to.write(bytes)));
    from.on("end", () => after(() => to.end()));
    from.on("error", () => to.destroy());
    from.on("close", () => {
      sockets.delete(from);
      after(() => to.destroy());
    });
  };
  const server = createServer({ allowHalfOpen: true }, (near) => {
    const far = connect({ port, host: "127.0.0.1", allowHalfOpen: true });
    late(near, far);
    late(far, near);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    site: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    stop() {
      server.close();
      for (const socket of sockets) socket.destroy();
    },
  };
};
