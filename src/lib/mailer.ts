import nodemailer from "nodemailer";
import { getServerEnv } from "@/lib/env";

let transporter: nodemailer.Transporter | undefined;

function getTransporter() {
  const env = getServerEnv();
  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
  });
  return transporter;
}

export async function sendPasswordResetEmail(input: { email: string; name: string; resetUrl: string }) {
  const env = getServerEnv();
  await getTransporter().sendMail({
    from: env.SMTP_FROM,
    to: input.email,
    subject: "Redefina sua senha no Polo Desk",
    text: [
      `Olá, ${input.name}.`,
      "",
      "Recebemos uma solicitação para redefinir sua senha no Polo Desk.",
      `Acesse o link: ${input.resetUrl}`,
      "",
      "Se você não fez essa solicitação, ignore esta mensagem.",
    ].join("\n"),
  });
}
