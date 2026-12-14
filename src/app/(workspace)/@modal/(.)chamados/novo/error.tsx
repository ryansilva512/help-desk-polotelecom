"use client";

import { TicketCreationError } from "@/components/ticket-creation-error";

export default function Error({ reset }: { reset: () => void }) { return <TicketCreationError reset={reset} modal />; }
