import net from "node:net";
import { getServerEnv } from "@/lib/env";

export type ScanResult = { clean: true; engine: string } | { clean: false; engine: string; threat: string };

export interface AttachmentScanner {
  scan(buffer: Buffer): Promise<ScanResult>;
}

export class ClamAvScanner implements AttachmentScanner {
  async scan(buffer: Buffer): Promise<ScanResult> {
    const env = getServerEnv();
    return new Promise((resolve, reject) => {
      const socket = net.createConnection({ host: env.CLAMAV_HOST, port: env.CLAMAV_PORT });
      const chunks: Buffer[] = [];
      const timeout = setTimeout(() => socket.destroy(new Error("Tempo limite do antivírus excedido.")), 60_000);
      socket.on("connect", () => {
        socket.write("zINSTREAM\0");
        for (let offset = 0; offset < buffer.length; offset += 64 * 1024) {
          const chunk = buffer.subarray(offset, Math.min(offset + 64 * 1024, buffer.length));
          const size = Buffer.alloc(4);
          size.writeUInt32BE(chunk.length);
          socket.write(size);
          socket.write(chunk);
        }
        socket.end(Buffer.alloc(4));
      });
      socket.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
      socket.on("error", reject);
      socket.on("close", () => {
        clearTimeout(timeout);
        const response = Buffer.concat(chunks).toString("utf8").replace(/\0/g, "").trim();
        if (response.endsWith("OK")) resolve({ clean: true, engine: "clamav" });
        else if (response.includes("FOUND")) resolve({ clean: false, engine: "clamav", threat: response });
        else reject(new Error(`Resposta inválida do antivírus: ${response || "vazia"}`));
      });
    });
  }
}

export class DevelopmentScanner implements AttachmentScanner {
  async scan(): Promise<ScanResult> {
    return { clean: true, engine: "development-bypass" };
  }
}

export function getAttachmentScanner(): AttachmentScanner {
  return getServerEnv().CLAMAV_ENABLED ? new ClamAvScanner() : new DevelopmentScanner();
}
