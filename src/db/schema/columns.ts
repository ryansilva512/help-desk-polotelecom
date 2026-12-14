import { sql } from "drizzle-orm";
import { customType, datetime } from "drizzle-orm/mysql-core";

export const uuid = customType<{ data: string; driverData: string }>({
  dataType() {
    return "char(36) character set ascii collate ascii_bin";
  },
});

export const utcDateTime = (name: string) => datetime(name, { mode: "date", fsp: 3 });

export const createdAt = () =>
  utcDateTime("created_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`);

export const updatedAt = () =>
  utcDateTime("updated_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`)
    .$onUpdate(() => new Date());
