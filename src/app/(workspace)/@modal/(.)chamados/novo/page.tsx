import { NewTicketDialog } from "@/components/new-ticket-dialog";
import { TicketCreation } from "@/components/ticket-creation";

export default function NewTicketModalPage() {
  return <NewTicketDialog><TicketCreation modal /></NewTicketDialog>;
}
