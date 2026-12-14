import type { PostalAddress } from "@/db/schema/clients";
import { cell, normalizedName, parseImportedNotes } from "@/lib/client-import";
import { sanitizeRichHtml } from "@/lib/content";
import { isObservationField } from "@/lib/client-observations";

export function ClientAddress({ address }: { address: PostalAddress | null }) {
  if (!address || !Object.values(address).some(Boolean)) return null;
  return <address className="client-address">{[address.street, address.number].filter(Boolean).join(", ")}{address.complement ? ` · ${address.complement}` : ""}<br />{[address.district, [address.city, address.state].filter(Boolean).join(" / "), address.postalCode ? `CEP ${address.postalCode}` : ""].filter(Boolean).join(" · ")}</address>;
}

export function ClientInformation({ notes, hideObservations = false }: { notes: string | null; hideObservations?: boolean }) {
  if (!notes) return null;
  const imported = parseImportedNotes(notes);
  if (!imported) return hideObservations ? null : <div className="client-original-notes">{notes}</div>;
  return (
    <details className="client-information">
      <summary>Informações completas</summary>
      <div className="client-information-body">
        {!hideObservations && imported.previousNotes ? <div className="client-original-notes">{imported.previousNotes}</div> : null}
        {imported.sections.filter(({ rows }) => rows.length).map((section) => (
          <section key={section.name}>
            <h3>{section.name}</h3>
            {section.rows.map((row) => (
              <div className="client-source-record" key={row.row}>
                {section.rows.length > 1 ? <h4>{cell(row, "Cliente")}</h4> : null}
                <dl className="client-facts">
                  {Object.entries(row.values).filter(([label, value]) => value.trim() && value.trim() !== "-" && !(hideObservations && isObservationField(label))).map(([label, value]) => (
                    <div className={normalizedName(label) === "observacao" ? "client-fact-wide" : undefined} key={label}>
                      <dt>{label}</dt>
                      <dd>{normalizedName(label) === "observacao" ? <details className="client-observation"><summary>Ver observações</summary><div className="rich-text" dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(value) }} /></details> : value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </section>
        ))}
      </div>
    </details>
  );
}
