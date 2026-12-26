CREATE TABLE "server_months" (
	"month" text NOT NULL,
	"kind" text NOT NULL,
	"value" bigint NOT NULL,
	CONSTRAINT "server_months_month_kind_pk" PRIMARY KEY("month","kind")
);
--> statement-breakpoint
ALTER TABLE "server_settings" ADD COLUMN "nightly" jsonb;--> statement-breakpoint
ALTER TABLE "server_settings" ADD COLUMN "report_seen" text;--> statement-breakpoint
ALTER TABLE "server_settings" ADD COLUMN "told" jsonb;