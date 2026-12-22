CREATE TABLE "menus" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"hlc" text NOT NULL,
	"field_hlc" jsonb,
	"deleted_at" bigint,
	"server_rev" bigint NOT NULL,
	"household_id" text,
	"collection_key" text NOT NULL,
	"slug" text NOT NULL,
	"texts" jsonb NOT NULL,
	"serve_at" text NOT NULL,
	"servings" double precision NOT NULL,
	"courses" jsonb NOT NULL
);
--> statement-breakpoint
CREATE INDEX "menus_server_rev" ON "menus" USING btree ("server_rev");