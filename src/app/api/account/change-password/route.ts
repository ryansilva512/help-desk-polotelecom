import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema/auth";
import { auth } from "@/lib/auth";

const schema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(10).max(128),
});

export async function POST(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) return Response.json({ error: "Sessão expirada." }, { status: 401 });
    const body = schema.parse(await request.json());
    await auth.api.changePassword({
      headers: request.headers,
      body: { currentPassword: body.currentPassword, newPassword: body.newPassword, revokeOtherSessions: true },
    });
    await db.update(users).set({ mustChangePassword: false }).where(eq(users.id, session.user.id));
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "A senha atual está incorreta ou a nova senha não atende aos requisitos." }, { status: 400 });
  }
}
