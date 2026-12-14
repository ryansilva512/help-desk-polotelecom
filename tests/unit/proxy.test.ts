import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "@/proxy";

describe("proxy de autenticação", () => {
  it("aceita o cookie com o prefixo configurado no Better Auth", () => {
    const request = new NextRequest("http://localhost:3000/", {
      headers: { cookie: "polo-desk.session_token=session-token" },
    });

    const response = proxy(request);

    expect(response.headers.get("location")).toBeNull();
  });

  it("redireciona requisições sem sessão para o login", () => {
    const response = proxy(new NextRequest("http://localhost:3000/chamados"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/login");
  });
});
